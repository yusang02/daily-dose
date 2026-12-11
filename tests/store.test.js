import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { fakeDb } from './fake-db.js';
import { parseCsv } from '../js/csv.js';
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
  await store.grade(id, 'dose', (await store.getSession(id, 'dose')).quiz.order[0], 'right');
  assert.equal((await store.getSession(id, 'dose')).updatedAt, 200);
});

test('delete current deck picks next by name', async () => {
  const b = await store.importDeck({ name: 'B', cards: csv(1), hash: 'h' });
  const a = await store.importDeck({ name: 'A', cards: csv(1), hash: 'h' });
  await store.setSetting('currentDeck', b);
  await store.deleteDeck(b);
  assert.equal((await store.getSettings()).currentDeck, a);
});
