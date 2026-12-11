import { BACKUP_APP, BACKUP_SCHEMA, BACKUP_REMIND_DAYS } from './config.js';

export const DAY = 86400000;
const CARD_KEYS = ['id', 'deck', 'front', 'back', 'status'];

export const makeBackup = ({ decks, cards, sessions, settings }, now) => ({
  app: BACKUP_APP, schema: BACKUP_SCHEMA, exportedAt: now.toISOString(), decks, cards, sessions, settings,
});

export function backupFileName(now) {
  const p = (n) => String(n).padStart(2, '0');
  return `daily-dose-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

// v1 has no older schema to convert; add one step per version here when BACKUP_SCHEMA grows.
export const migrateBackup = (obj) => obj;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = (error) => ({ ok: false, error });

export function validateBackup(input) {
  if (!isObj(input) || input.app !== BACKUP_APP) return fail('Daily Dose 백업 파일이 아닙니다');
  if (!Number.isInteger(input.schema) || input.schema < 1) return fail('지원하지 않는 백업 버전입니다');
  if (input.schema > BACKUP_SCHEMA) return fail('앱을 업데이트한 뒤 복원하세요');
  const b = input.schema < BACKUP_SCHEMA ? migrateBackup(input) : input;
  const ok = Array.isArray(b.decks) && Array.isArray(b.cards) && Array.isArray(b.sessions) && isObj(b.settings)
    && b.cards.every((c) => isObj(c) && CARD_KEYS.every((k) => c[k] !== undefined && c[k] !== null));
  return ok ? { ok: true, counts: { decks: b.decks.length, cards: b.cards.length } } : fail('백업 파일이 손상되었습니다');
}

export const needsBackupReminder = (lastBackupAt, hasDecks, now) =>
  hasDecks && (lastBackupAt === null || now - lastBackupAt > BACKUP_REMIND_DAYS * DAY);
