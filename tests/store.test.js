import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { fakeDb } from './fake-db.js';
import { parseCsv } from '../js/csv.js';
import { validateBackup } from '../js/backup.js';
import { startQuiz } from '../js/dose.js';

const csv = n => parseCsv('front,back\n' + Array.from({ length: n }, (_, i) => `w${i},뜻${i}`).join('\n')).cards;
beforeEach(() => store.useDb(fakeDb()));

test('import then dose of N, first deck becomes current', async () => {
  await store.setSetting('dailyN', 5);
  const id = await store.importDeck({ name: 'D', cards: csv(12), hash: 'h' });
  assert.equal((await store.getSettings()).currentDeck, id);
  const s = await store.getOrCreateDose(id);
  assert.equal(s.cardIds.length, 5);
  assert.deepEqual(await store.getOrCreateDose(id), s); // fixed until nextDose
});

test('grade persists card and session position together', async () => {
  await store.setSetting('dailyN', 5);
  const id = await store.importDeck({ name: 'D', cards: csv(5), hash: 'h' });
  await store.saveSession(startQuiz(await store.getOrCreateDose(id)));
  const first = (await store.getSession(id, 'dose')).quiz.order[0];
  await store.grade(id, 'dose', first, 'wrong');
  const again = await store.getSession(id, 'dose');
  assert.equal(again.quiz.index, 1);
  assert.equal((await store.getCards(id)).find(c => c.id === first).status, 'wrong');
});

test('wrong cards carry into next dose', async () => {
  await store.setSetting('dailyN', 3);
  const id = await store.importDeck({ name: 'D', cards: csv(10), hash: 'h' });
  const d1 = await store.getOrCreateDose(id);
  await store.grade(id, 'dose', d1.cardIds[0], 'wrong');
  const d2 = await store.nextDose(id);
  assert.ok(d2.cardIds.includes(d1.cardIds[0]));
});

test('reimport by same name (any case) merges, keeps progress, prunes dose', async () => {
  await store.setSetting('dailyN', 3);
  const id = await store.importDeck({ name: 'Verbs', cards: csv(3), hash: 'h' });
  assert.equal((await store.getOrCreateDose(id)).cardIds.length, 3);
  const w0 = (await store.getCards(id)).find(c => c.front === 'w0');
  await store.grade(id, 'dose', w0.id, 'wrong');
  await store.toggleStar(w0.id);
  const id2 = await store.importDeck({ name: ' verbs ', cards: csv(2), hash: 'h2' }); // drops w2
  assert.equal(id2, id);
  const after = (await store.getCards(id)).find(c => c.front === 'w0');
  assert.deepEqual([after.status, after.starred], ['wrong', true]);
  assert.equal((await store.getSession(id, 'dose')).cardIds.length, 2);
});

test('rename keeps cards, refuses duplicate name', async () => {
  const a = await store.importDeck({ name: 'A', cards: csv(2), hash: 'h' });
  await store.importDeck({ name: 'B', cards: csv(1), hash: 'h' });
  await store.renameDeck(a, 'C');
  assert.equal((await store.getCards(a)).length, 2);
  await assert.rejects(store.renameDeck(a, 'b'), /이미 있는 이름이에요/);
});

test('merging my CSV into a repo deck unlinks repoFile', async () => {
  const id = await store.importDeck({ name: 'R', cards: csv(2), hash: 'h', repoFile: 'R.csv' });
  assert.equal((await store.findDeckByRepoFile('R.csv')).id, id);
  await store.importDeck({ name: 'R', cards: csv(2), hash: 'h2' });
  assert.equal(await store.findDeckByRepoFile('R.csv'), null);
});

test('a repoFile links to one deck only', async () => {
  const a = await store.importDeck({ name: 'A', cards: csv(1), hash: 'h', repoFile: 'R.csv' });
  const b = await store.importDeck({ name: 'B', cards: csv(1), hash: 'h', repoFile: 'R.csv' }); // repo update renamed onto B
  assert.equal((await store.findDeckByRepoFile('R.csv')).id, b);
  assert.equal((await store.listDecks()).find((d) => d.id === a).repoFile, null);
});

test('every write stamps updatedAt', async () => {
  let t = 100;
  store.useDb({ ...fakeDb(), now: () => t });
  await store.setSetting('dailyN', 3);
  const id = await store.importDeck({ name: 'D', cards: csv(3), hash: 'h' });
  const c = (await store.getCards(id))[0];
  assert.equal(c.updatedAt, 100);
  t = 200;
  await store.toggleStar(c.id);
  assert.equal((await store.getCards(id)).find(x => x.id === c.id).updatedAt, 200);
  await store.saveSession(startQuiz(await store.getOrCreateDose(id)));
  t = 300;
  const gid = (await store.getSession(id, 'dose')).quiz.order[0];
  await store.grade(id, 'dose', gid, 'right');
  assert.equal((await store.getSession(id, 'dose')).updatedAt, 300);
  assert.equal((await store.getCards(id)).find(x => x.id === gid).updatedAt, 300);
});

test('delete current deck picks next by name', async () => {
  const b = await store.importDeck({ name: 'B', cards: csv(1), hash: 'h' });
  const a = await store.importDeck({ name: 'A', cards: csv(1), hash: 'h' });
  await store.setSetting('currentDeck', b);
  await store.deleteDeck(b);
  assert.equal((await store.getSettings()).currentDeck, a);
});

test('name validation rejects asynchronously', async () => {
  await assert.rejects(store.importDeck({ name: '', cards: csv(1), hash: 'h' }), /덱 이름은 1~40자예요/);
  await assert.rejects(store.importDeck({ name: 'x'.repeat(41), cards: csv(1), hash: 'h' }), /덱 이름은 1~40자예요/);
  const a = await store.importDeck({ name: 'A', cards: csv(1), hash: 'h' });
  await assert.rejects(store.renameDeck(a, ''), /덱 이름은 1~40자예요/);
});

test('rename of unknown deck throws', async () => {
  await assert.rejects(store.renameDeck('nope', 'Z'), /덱을 찾을 수 없어요/);
  assert.deepEqual(await store.listDecks(), []);
});

test('reimport prunes wrong and starred list sessions', async () => {
  const id = await store.importDeck({ name: 'D', cards: csv(3), hash: 'h' });
  const cards = await store.getCards(id);
  const w2 = cards.find(c => c.front === 'w2');
  const w0 = cards.find(c => c.front === 'w0');
  await store.setSetting('dailyN', 5);
  await store.getOrCreateDose(id);
  await store.grade(id, 'dose', w2.id, 'wrong');
  await store.grade(id, 'dose', w0.id, 'wrong');
  await store.toggleStar(w2.id);
  await store.toggleStar(w0.id);
  assert.equal((await store.startListSession(id, 'wrong')).cardIds.length, 2);
  assert.equal((await store.startListSession(id, 'starred')).cardIds.length, 2);
  await store.importDeck({ name: 'D', cards: csv(2), hash: 'h2' });
  assert.deepEqual((await store.getSession(id, 'wrong')).cardIds, [w0.id]);
  assert.deepEqual((await store.getSession(id, 'starred')).cardIds, [w0.id]);
});

test('list sessions: reuse unfinished, null when empty, restart keeps ids', async () => {
  const id = await store.importDeck({ name: 'D', cards: csv(3), hash: 'h' });
  assert.equal(await store.startListSession(id, 'starred'), null);
  const c = (await store.getCards(id))[0];
  await store.toggleStar(c.id);
  const s1 = await store.saveSession({ ...(await store.startListSession(id, 'starred')), studyIndex: 1 }) ?? await store.getSession(id, 'starred');
  assert.deepEqual(await store.startListSession(id, 'starred'), s1); // in progress: reused
  const r = await store.restartListQuiz(id, 'starred');
  assert.deepEqual(r.cardIds, s1.cardIds);
  assert.equal(r.quiz.index, 0);
  assert.deepEqual(r.quiz.results, {});
});

test('list sessions: unstarted or finished snapshots are retaken at press time', async () => {
  const id = await store.importDeck({ name: 'D', cards: csv(4), hash: 'h' });
  const cs = await store.getCards(id);
  await store.toggleStar(cs[0].id);
  const a = await store.startListSession(id, 'starred'); // never opened
  assert.equal(a.cardIds.length, 1);
  await store.toggleStar(cs[1].id);
  assert.equal((await store.startListSession(id, 'starred')).cardIds.length, 2); // stale unstarted snapshot replaced
  await store.saveSession({ ...(await store.getSession(id, 'starred')), studyIndex: 1 });
  await store.toggleStar(cs[2].id);
  assert.equal((await store.startListSession(id, 'starred')).cardIds.length, 2); // study in progress: kept
  await store.saveSession({ ...(await store.getSession(id, 'starred')), studyDone: true });
  assert.equal((await store.startListSession(id, 'starred')).cardIds.length, 3); // study finished: rebuilt on next entry
  await store.saveSession(startQuiz(await store.getSession(id, 'starred')));
  await store.toggleStar(cs[3].id);
  assert.equal((await store.startListSession(id, 'starred')).cardIds.length, 3); // quiz running: kept
});

test('resetDeck clears progress and sessions, keeps stars', async () => {
  await store.setSetting('dailyN', 3);
  const id = await store.importDeck({ name: 'D', cards: csv(3), hash: 'h' });
  const d = await store.getOrCreateDose(id);
  await store.grade(id, 'dose', d.cardIds[0], 'wrong');
  await store.toggleStar(d.cardIds[0]);
  await store.resetDeck(id);
  for (const c of await store.getCards(id)) assert.deepEqual([c.status, c.wrongAt], ['new', null]);
  assert.equal((await store.getCards(id)).find(c => c.id === d.cardIds[0]).starred, true);
  assert.equal(await store.getSession(id, 'dose'), null);
});

test('export -> validate -> restore into fresh db', async () => {
  let t = 100;
  store.useDb({ ...fakeDb(), now: () => t });
  const id = await store.importDeck({ name: 'D', cards: csv(3), hash: 'h' });
  await store.setSetting('dailyN', 5);
  const decks = await store.listDecks();
  const cards = await store.getCards(id);
  const backup = await store.exportAll();
  assert.equal(validateBackup(backup).ok, true);
  t = 999;
  store.useDb({ ...fakeDb(), now: () => t });
  await store.restoreAll(backup);
  assert.deepEqual(await store.listDecks(), decks);
  assert.deepEqual(await store.getCards(id), cards);
  assert.equal((await store.getCards(id))[0].updatedAt, 100);
  assert.equal((await store.getSettings()).dailyN, 5);
});

test('deleting the only deck clears currentDeck and cards', async () => {
  const id = await store.importDeck({ name: 'D', cards: csv(2), hash: 'h' });
  await store.deleteDeck(id);
  assert.equal((await store.getSettings()).currentDeck, null);
  assert.deepEqual(await store.getCards(id), []);
});
