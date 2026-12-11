import { tx as realTx, req as realReq } from './db.js';
import { DAILY_N, DECK_NAME_MAX, DEFAULT_SETTINGS } from './config.js';
import { normalizeDeckName, sameDeckName } from './csv.js';
import { applyGrade, answer, buildDose, newSession, progress, quizDone, startQuiz } from './dose.js';
import { mergeSummary, planMerge, pruneSession } from './deck.js';
import { makeBackup } from './backup.js';

let db = { tx: realTx, req: realReq, now: Date.now };
export function useDb(d) { db = { tx: realTx, req: realReq, now: Date.now, ...d }; }

const STORES = ['decks', 'cards', 'sessions', 'settings'];
const byName = (a, b) => a.name.localeCompare(b.name);
const sessionKey = (deck, kind) => [deck, kind];

// Every write goes through here so updatedAt is always stamped; returns the stamped record.
async function put(os, record) {
  const stamped = { ...record, updatedAt: db.now() };
  await db.req(os.put(stamped));
  return stamped;
}
const allSettings = async (s) => {
  const rows = await db.req(s.settings.getAll());
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
};
const deckCards = (s, deckId) => db.req(s.cards.index('deck').getAll(deckId));
const deckSessions = (s, deckId) => db.req(s.sessions.index('deck').getAll(deckId));
const checkName = (name) => {
  const n = normalizeDeckName(name);
  if (!n || n.length > DECK_NAME_MAX) throw new Error(`덱 이름은 1~${DECK_NAME_MAX}자예요`);
  return n;
};
const findByName = (decks, name) => decks.find((d) => sameDeckName(d.name, name)) ?? null;

export const getSettings = () => db.tx(['settings'], 'readonly', (s) => allSettings(s));
export const setSetting = (key, value) => db.tx(['settings'], 'readwrite', async (s) => { await put(s.settings, { key, value }); });

export const listDecks = () => db.tx(['decks', 'cards'], 'readonly', async (s) => {
  const [decks, cards] = await Promise.all([db.req(s.decks.getAll()), db.req(s.cards.getAll())]);
  return decks.sort(byName).map((d) => ({ ...d, progress: progress(cards.filter((c) => c.deck === d.id)) }));
});
export const findDeckByName = (name) => db.tx(['decks'], 'readonly', async (s) => findByName(await db.req(s.decks.getAll()), name));
export const findDeckByRepoFile = (file) => db.tx(['decks'], 'readonly', async (s) =>
  (await db.req(s.decks.getAll())).find((d) => d.repoFile === file) ?? null);
export const getCards = (deckId) => db.tx(['cards'], 'readonly', (s) => deckCards(s, deckId));

export const previewImport = (name, parsed) => db.tx(['decks', 'cards'], 'readonly', async (s) => {
  const target = findByName(await db.req(s.decks.getAll()), name);
  if (!target) return { target: null, add: parsed.length, update: 0, remove: 0, removed: [] };
  const existing = await deckCards(s, target.id);
  return { target, ...mergeSummary(planMerge(target.id, existing, parsed), existing) };
});

export async function importDeck({ name, cards, hash, repoFile = null }) {
  const n = checkName(name);
  return db.tx(STORES, 'readwrite', async (s) => {
    const decks = await db.req(s.decks.getAll());
    const found = findByName(decks, n);
    const id = found?.id ?? crypto.randomUUID();
    const existing = found ? await deckCards(s, id) : [];
    const plan = planMerge(id, existing, cards);
    for (const c of [...plan.add, ...plan.update]) await put(s.cards, c);
    for (const cid of plan.remove) await db.req(s.cards.delete(cid));
    if (found) {
      const gone = new Set(plan.remove);
      for (const ses of await deckSessions(s, id)) {
        const next = pruneSession(ses, gone);
        if (next) await put(s.sessions, next);
        else await db.req(s.sessions.delete(sessionKey(id, ses.kind)));
      }
    }
    if (repoFile) for (const d of decks) if (d.id !== id && d.repoFile === repoFile) await put(s.decks, { ...d, repoFile: null }); // one deck per repo file
    await put(s.decks, { id, name: found?.name ?? n, repoFile, hash, importedAt: db.now() });
    if ((await allSettings(s)).currentDeck === null) await put(s.settings, { key: 'currentDeck', value: id });
    return id;
  });
}

export async function renameDeck(deckId, name) {
  const n = checkName(name);
  return db.tx(['decks'], 'readwrite', async (s) => {
    const decks = await db.req(s.decks.getAll());
    if (decks.some((d) => d.id !== deckId && sameDeckName(d.name, n))) throw new Error('이미 있는 이름이에요');
    const deck = decks.find((d) => d.id === deckId);
    if (!deck) throw new Error('덱을 찾을 수 없어요');
    await put(s.decks, { ...deck, name: n });
  });
}

export const getSession = (deckId, kind) => db.tx(['sessions'], 'readonly', async (s) =>
  (await db.req(s.sessions.get(sessionKey(deckId, kind)))) ?? null);

async function buildDoseSession(s, deckId) {
  const { dailyN } = await allSettings(s);
  const ids = buildDose(await deckCards(s, deckId), dailyN ?? DAILY_N.initial);
  return ids.length ? put(s.sessions, newSession(deckId, 'dose', ids)) : null;
}
export const getOrCreateDose = (deckId) => db.tx(['cards', 'sessions', 'settings'], 'readwrite', async (s) =>
  (await db.req(s.sessions.get(sessionKey(deckId, 'dose')))) ?? buildDoseSession(s, deckId));
export const nextDose = (deckId) => db.tx(['cards', 'sessions', 'settings'], 'readwrite', async (s) => {
  await db.req(s.sessions.delete(sessionKey(deckId, 'dose')));
  return buildDoseSession(s, deckId);
});

export const startListSession = (deckId, kind) => db.tx(['cards', 'sessions'], 'readwrite', async (s) => {
  const old = await db.req(s.sessions.get(sessionKey(deckId, kind)));
  // keep only a snapshot in progress (quiz running, or study begun and not finished); anything else is retaken now. The study->quiz handoff reuses the saved session via loadRun, not this.
  if (old && (old.quiz ? !quizDone(old) : old.studyIndex > 0 && !old.studyDone)) return old;
  const ids = (await deckCards(s, deckId)).filter((c) => (kind === 'wrong' ? c.status === 'wrong' : c.starred)).map((c) => c.id);
  return ids.length ? put(s.sessions, newSession(deckId, kind, ids)) : null;
});
export const restartListQuiz = (deckId, kind) => db.tx(['sessions'], 'readwrite', async (s) =>
  put(s.sessions, startQuiz(await db.req(s.sessions.get(sessionKey(deckId, kind))))));
export const saveSession = (session) => db.tx(['sessions'], 'readwrite', async (s) => { await put(s.sessions, session); });

export const grade = (deckId, kind, cardId, result) => db.tx(['cards', 'sessions'], 'readwrite', async (s) => {
  const card = await db.req(s.cards.get(cardId));
  const session = await db.req(s.sessions.get(sessionKey(deckId, kind)));
  return {
    card: await put(s.cards, applyGrade(card, result, db.now())),
    // the brief's tests grade before startQuiz; without a quiz only the card changes
    session: await put(s.sessions, session.quiz ? answer(session, cardId, result) : session),
  };
});

export const toggleStar = (cardId) => db.tx(['cards'], 'readwrite', async (s) => {
  const card = await db.req(s.cards.get(cardId));
  return (await put(s.cards, { ...card, starred: !card.starred })).starred;
});

export const resetDeck = (deckId) => db.tx(['cards', 'sessions'], 'readwrite', async (s) => {
  for (const c of await deckCards(s, deckId)) await put(s.cards, { ...c, status: 'new', wrongAt: null });
  for (const ses of await deckSessions(s, deckId)) await db.req(s.sessions.delete(sessionKey(deckId, ses.kind)));
});

export const deleteDeck = (deckId) => db.tx(STORES, 'readwrite', async (s) => {
  for (const c of await deckCards(s, deckId)) await db.req(s.cards.delete(c.id));
  for (const ses of await deckSessions(s, deckId)) await db.req(s.sessions.delete(sessionKey(deckId, ses.kind)));
  await db.req(s.decks.delete(deckId));
  if ((await allSettings(s)).currentDeck === deckId) {
    const [first] = (await db.req(s.decks.getAll())).sort(byName);
    await put(s.settings, { key: 'currentDeck', value: first?.id ?? null });
  }
});

export const exportAll = () => db.tx(STORES, 'readonly', async (s) => {
  const [decks, cards, sessions] = await Promise.all(['decks', 'cards', 'sessions'].map((n) => db.req(s[n].getAll())));
  return makeBackup({ decks, cards, sessions, settings: await allSettings(s) }, new Date(db.now()));
});

export const restoreAll = (backup) => db.tx(STORES, 'readwrite', async (s) => {
  for (const n of STORES) await db.req(s[n].clear());
  for (const n of ['decks', 'cards', 'sessions']) for (const r of backup[n]) await db.req(s[n].put(r)); // deliberate exception to put(): keep the backup's updatedAt
  for (const [key, value] of Object.entries(backup.settings)) await put(s.settings, { key, value });
});
