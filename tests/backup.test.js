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
