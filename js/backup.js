import { BACKUP_APP, BACKUP_SCHEMA, BACKUP_REMIND_DAYS, DAILY_N, DEFAULT_SETTINGS } from './config.js';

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
const isStr = (v) => typeof v === 'string';
const strArr = (v) => Array.isArray(v) && v.every(isStr);
const nullOr = (f) => (v) => v === null || f(v);
const oneOf = (...xs) => (v) => xs.includes(v);

// Every setting is checked: settings values reach the DOM (e.g. the dailyN stepper).
const SETTING_OK = {
  dailyN: nullOr((v) => Number.isInteger(v) && v >= DAILY_N.min && v <= DAILY_N.max),
  quizDirection: oneOf('front', 'back'),
  ttsAuto: (v) => typeof v === 'boolean',
  theme: oneOf('system', 'light', 'dark'),
  lastBackupAt: nullOr(Number.isFinite),
  currentDeck: nullOr(isStr),
};
const settingsOk = (s) => isObj(s) && Object.entries(s).every(([k, v]) => Object.hasOwn(DEFAULT_SETTINGS, k) && SETTING_OK[k](v));
const deckOk = (d) => isObj(d) && isStr(d.id) && isStr(d.name);
const cardOk = (c) => isObj(c) && CARD_KEYS.every((k) => c[k] !== undefined && c[k] !== null)
  && isStr(c.front) && isStr(c.back) && (c.pos === undefined || isStr(c.pos)) // senses() splits back and pos
  && oneOf('new', 'wrong', 'right')(c.status) && (c.starred === undefined || typeof c.starred === 'boolean')
  && ['forms', 'collocations'].every((k) => c[k] === undefined || strArr(c[k]));
const quizOk = (q) => q === null || (isObj(q) && strArr(q.order) && Number.isInteger(q.index) && isObj(q.results));
const sessionOk = (s) => isObj(s) && isStr(s.deck) && oneOf('dose', 'wrong', 'starred')(s.kind) && strArr(s.cardIds) && quizOk(s.quiz);

export function validateBackup(input) {
  if (!isObj(input) || input.app !== BACKUP_APP) return fail('Daily Dose 백업 파일이 아닙니다');
  if (!Number.isInteger(input.schema) || input.schema < 1) return fail('지원하지 않는 백업 버전입니다');
  if (input.schema > BACKUP_SCHEMA) return fail('앱을 업데이트한 뒤 복원하세요');
  const b = input.schema < BACKUP_SCHEMA ? migrateBackup(input) : input;
  const ok = Array.isArray(b.decks) && Array.isArray(b.cards) && Array.isArray(b.sessions) && settingsOk(b.settings)
    && b.decks.every(deckOk) && b.cards.every(cardOk) && b.sessions.every(sessionOk);
  return ok ? { ok: true, counts: { decks: b.decks.length, cards: b.cards.length } } : fail('백업 파일이 손상되었습니다');
}

export const needsBackupReminder = (lastBackupAt, hasDecks, now) =>
  hasDecks && (lastBackupAt === null || now - lastBackupAt > BACKUP_REMIND_DAYS * DAY);
