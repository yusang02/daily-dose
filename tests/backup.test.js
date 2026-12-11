import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, backupFileName, validateBackup, needsBackupReminder } from '../js/backup.js';

const data = { decks: [{ id: 'D', name: '덱' }], cards: [{ id: 'x', deck: 'D', front: 'a', back: 'b', status: 'new' }], sessions: [], settings: { dailyN: 10 } };

test('round trip validates', () => {
  const b = JSON.parse(JSON.stringify(makeBackup(data, new Date('2026-12-11T09:00:00Z'))));
  assert.deepEqual(validateBackup(b), { ok: true, counts: { decks: 1, cards: 1 } });
  assert.match(backupFileName(new Date(2026, 11, 11)), /^daily-dose-backup-2026-12-11\.json$/);
});

test('rejects wrong app, schema, broken card', () => {
  const b = makeBackup(data, new Date());
  assert.equal(validateBackup({ ...b, app: 'x' }).error, 'Daily Dose 백업 파일이 아닙니다');
  assert.equal(validateBackup({ ...b, schema: 2 }).error, '앱을 업데이트한 뒤 복원하세요');
  assert.equal(validateBackup({ ...b, schema: 0 }).error, '지원하지 않는 백업 버전입니다');
  assert.equal(validateBackup({ ...b, cards: [{ id: 'x' }] }).error, '백업 파일이 손상되었습니다');
  assert.equal(validateBackup(null).error, 'Daily Dose 백업 파일이 아닙니다');
});

test('reminder after 7 days or never, only with decks', () => {
  const day = 86400000;
  assert.equal(needsBackupReminder(null, true, 0), true);
  assert.equal(needsBackupReminder(null, false, 0), false);
  assert.equal(needsBackupReminder(0, true, 7 * day), false);
  assert.equal(needsBackupReminder(0, true, 7 * day + 1), true);
});

test('rejects unsafe or malformed settings, cards, decks, sessions', () => {
  const b = makeBackup(data, new Date());
  const bad = (patch) => validateBackup({ ...b, ...patch }).error;
  const E = '백업 파일이 손상되었습니다';
  assert.equal(bad({ settings: { dailyN: '<img src=x onerror="window.__pwn=1">' } }), E);
  assert.equal(bad({ settings: { dailyN: 51 } }), E);
  assert.equal(bad({ settings: { theme: 'neon' } }), E);
  assert.equal(bad({ settings: { other: 1 } }), E);
  assert.equal(bad({ cards: [{ ...data.cards[0], forms: 'a, b' }] }), E);
  assert.equal(bad({ cards: [{ ...data.cards[0], status: 'maybe' }] }), E);
  assert.equal(bad({ cards: [{ ...data.cards[0], back: 1 }] }), E);
  assert.equal(bad({ cards: [{ ...data.cards[0], pos: null }] }), E);
  assert.equal(bad({ decks: [{ id: 'D' }] }), E);
  assert.equal(bad({ sessions: [{ deck: 'D', kind: 'dose', cardIds: 'x', quiz: null }] }), E);
  assert.equal(bad({ sessions: [{ deck: 'D', kind: 'dose', cardIds: ['x'], quiz: { order: ['x'], index: '0', results: {} } }] }), E);
});

test('valid full backup still passes', () => {
  const full = {
    decks: [{ id: 'D', name: '덱', repoFile: null }],
    cards: [{ id: 'x', deck: 'D', front: 'a', back: 'b', status: 'wrong', starred: true, forms: ['a1'], collocations: [] }],
    sessions: [{ deck: 'D', kind: 'starred', cardIds: ['x'], studyIndex: 0, studyDone: false, quiz: { order: ['x'], index: 1, results: { x: 'right' } } }],
    settings: { dailyN: 10, quizDirection: 'back', ttsAuto: true, theme: 'dark', currentDeck: 'D', lastBackupAt: 123 },
  };
  assert.equal(validateBackup(makeBackup(full, new Date())).ok, true);
  assert.equal(validateBackup(makeBackup({ ...full, settings: { dailyN: null, currentDeck: null, lastBackupAt: null } }, new Date())).ok, true);
});
