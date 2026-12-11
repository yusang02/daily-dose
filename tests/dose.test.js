import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDose, applyGrade, progress, newSession, startQuiz, answer, quizDone, quizSummary, isFinished } from '../js/dose.js';

const c = (id, status, wrongAt = null) => ({ id, deck: 'D', status, starred: false, wrongAt });
const rng0 = () => 0;

test('wrong cards first, oldest wrongAt first, then new to fill N', () => {
  const cards = [c('w2', 'wrong', 20), c('w1', 'wrong', 10), c('r', 'right'), c('n1', 'new'), c('n2', 'new'), c('n3', 'new')];
  const ids = buildDose(cards, 4, rng0);
  assert.equal(ids.length, 4);
  assert.ok(ids.includes('w1') && ids.includes('w2'));
  assert.ok(!ids.includes('r'));
});

test('more wrong than N takes the oldest N', () => {
  const cards = [c('a', 'wrong', 3), c('b', 'wrong', 1), c('c', 'wrong', 2)];
  assert.deepEqual(buildDose(cards, 2, rng0).sort(), ['b', 'c']);
});

test('fewer cards than N, and empty when done', () => {
  assert.equal(buildDose([c('n', 'new'), c('r', 'right')], 10).length, 1);
  assert.deepEqual(buildDose([c('r', 'right')], 10), []);
});

test('example from spec: 3 wrong + 7 new', () => {
  const cards = [...['a', 'b', 'c'].map((x, i) => c(x, 'wrong', i)), ...Array.from({ length: 20 }, (_, i) => c('n' + i, 'new'))];
  const ids = buildDose(cards, 10);
  assert.equal(ids.filter(id => !id.startsWith('n')).length, 3);
  assert.equal(ids.length, 10);
});

test('grade sets status and wrongAt', () => {
  assert.deepEqual(applyGrade(c('a', 'new'), 'wrong', 5), { ...c('a', 'wrong', 5) });
  assert.deepEqual(applyGrade(c('a', 'wrong', 5), 'right', 9), { ...c('a', 'right', null) });
});

test('progress counts', () => {
  assert.deepEqual(progress([c('a', 'right'), c('b', 'wrong'), c('c', 'new')]), { total: 3, right: 1, wrong: 1 });
});

test('quiz session saves every answer and finishes', () => {
  let s = startQuiz(newSession('D', 'dose', ['a', 'b']), rng0);
  s = answer(s, s.quiz.order[0], 'wrong');
  assert.equal(s.quiz.index, 1);
  assert.equal(quizDone(s), false);
  s = answer(s, s.quiz.order[1], 'right');
  assert.equal(quizDone(s), true);
  assert.deepEqual(quizSummary(s), { right: 1, wrong: 1 });
  assert.equal(isFinished(s), true);
});

test('wrong card with null wrongAt sorts as oldest', () => {
  const cards = [c('a', 'wrong', 5), c('b', 'wrong', null), c('d', 'wrong', 1)];
  assert.deepEqual(buildDose(cards, 2, rng0).sort(), ['b', 'd']);
});
