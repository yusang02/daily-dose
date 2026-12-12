export const DAILY_N = { min: 5, max: 50, step: 5, initial: 10 };
export const BACKUP_REMIND_DAYS = 7;
export const DECK_NAME_MAX = 40;
export const REMOVED_PREVIEW_MAX = 20;
export const BACKUP_SCHEMA = 1;
export const BACKUP_APP = 'daily-dose';
export const TTS_LANG = 'en-US';
export const DB = { name: 'daily-dose', version: 1 };
export const CACHE_PREFIX = 'daily-dose-';
export const DEFAULT_SETTINGS = { dailyN: null, quizDirection: 'front', ttsAuto: false, theme: 'system', currentDeck: null, lastBackupAt: null };
export const SWIPE = { slop: 10, commit: 0.5, decel: 0.998, window: 100, enter: 30, exit: 1.1, rubber: 0.55, flick: 300 };
export const TTS_WAIT_MS = 1000;
export const SW_REPLY_MS = 1000;
// Routes at push depth 1 (slide in from the right); everything else is a tab root (depth 0)
export const NAV_DEEP = /^\/(settings$|[a-z]+\/run\/)/;
