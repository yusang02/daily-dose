import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMerge, mergeSummary, pruneSession } from '../js/deck.js';
import { cardKey } from '../js/csv.js';

const card = (front, back) => ({ front, back, pron: '', pos: '', forms: [], collocations: [], example: '', example_ko: '', nuance: '', note: '' });
const stored = (front, back, status, starred = false) => ({ ...card(front, back), id: cardKey('D', front), deck: 'D', status, starred, wrongAt: status === 'wrong' ? 1 : null });

test('keeps progress when front differs only by case/space', () => {
  const plan = planMerge('D', [stored('abandon', '버리다', 'wrong', true)], [card('Abandon ', '포기하다'), card('new one', '새')]);
  assert.equal(plan.update.length, 1);
  assert.equal(plan.update[0].status, 'wrong');
  assert.equal(plan.update[0].starred, true);
  assert.equal(plan.update[0].back, '포기하다');
  assert.equal(plan.add[0].status, 'new');
  assert.deepEqual(plan.remove, []);
});

test('removes missing cards and summarizes real changes only', () => {
  const plan = planMerge('D', [stored('a', '1', 'right'), stored('b', '2', 'new')], [card('a', '1')]);
  assert.deepEqual(plan.remove, [cardKey('D', 'b')]);
  const existing = [stored('a', '1', 'right'), stored('b', '2', 'new')];
  assert.deepEqual(mergeSummary(plan, existing), { add: 0, update: 0, remove: 1, removed: [{ front: 'b', status: 'new', starred: false }] });
});

test('pruneSession keeps index in range', () => {
  const s = { deck: 'D', kind: 'dose', cardIds: ['a', 'b', 'c'], studyIndex: 2, studyDone: false,
    quiz: { order: ['b', 'a', 'c'], index: 2, results: { b: 'right', a: 'wrong' } } };
  const p = pruneSession(s, new Set(['a', 'c']));
  assert.deepEqual(p.cardIds, ['b']);
  assert.deepEqual(p.quiz, { order: ['b'], index: 1, results: { b: 'right' } });
  assert.equal(p.studyIndex, 0);
  assert.equal(pruneSession(s, new Set(['a', 'b', 'c'])), null);
});

test('pruneSession moves studyIndex back by removed cards before it', () => {
  const s = { deck: 'D', kind: 'dose', cardIds: ['a', 'b', 'c', 'd', 'e'], studyIndex: 2, studyDone: false, quiz: null };
  assert.equal(pruneSession(s, new Set(['a', 'b'])).studyIndex, 0);
  assert.equal(pruneSession(s, new Set(['a', 'b'])).cardIds[0], 'c');
});
