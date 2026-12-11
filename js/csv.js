export const FIELDS = ['front', 'back', 'pron', 'pos', 'forms', 'collocations', 'example', 'example_ko', 'nuance', 'note'];
export const LIST_FIELDS = ['forms', 'collocations'];
export const REQUIRED = ['front', 'back'];

export function decodeCsv(buf) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder('euc-kr').decode(buf);
  }
  return text.replace(/^﻿/, '');
}

export const normalizeFront = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const cardKey = (deckId, front) => `${deckId}\u001f${normalizeFront(front)}`;
export const normalizeDeckName = (s) => s.trim();
export const sameDeckName = (a, b) => normalizeDeckName(a).toLowerCase() === normalizeDeckName(b).toLowerCase();

// State machine over characters; each record carries the line it starts on.
function readRecords(text) {
  const records = [];
  let row = [], cell = '', inQuotes = false, line = 1, start = 1;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); records.push({ line: start, cells: row }); row = []; start = line; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else {
        if (ch === '\n') line++;
        cell += ch;
      }
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') endCell();
    else if (ch === '\r') { /* CRLF: the \n ends the row */ }
    else if (ch === '\n') { line++; endRow(); }
    else cell += ch;
  }
  if (cell !== '' || row.length) endRow();
  return records;
}

const splitList = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);

// Meanings per part of speech: pos "n.|adj." pairs by position with back "경영진|경영의".
// One meaning takes every label; extra meanings stay unlabeled, extra labels are dropped.
export function senses({ pos = '', back = '' }) {
  const texts = splitList(back), labels = splitList(pos);
  if (texts.length === 1) return [{ pos: labels.join(' · '), text: texts[0] }];
  return texts.map((text, i) => ({ pos: labels[i] ?? '', text }));
}

export function parseCsv(text) {
  const records = readRecords(text).filter((r) => r.cells.some((c) => c.trim() !== ''));
  const result = { cards: [], errors: [], fatal: null };
  if (!records.length) return { ...result, fatal: 'front 열이 없습니다' };
  const header = records[0].cells.map((h) => h.trim().toLowerCase());
  for (const f of REQUIRED) {
    if (!header.includes(f)) return { ...result, fatal: `${f} 열이 없습니다` };
  }
  const seen = new Set();
  for (const { line, cells } of records.slice(1)) {
    const card = {};
    for (const f of FIELDS) {
      const i = header.indexOf(f);
      const v = i < 0 ? '' : (cells[i] ?? '').trim();
      card[f] = LIST_FIELDS.includes(f) ? splitList(v) : v;
    }
    const key = normalizeFront(card.front);
    const reason = !card.front ? 'front 없음' : !senses(card).length ? 'back 없음' : seen.has(key) ? 'front 중복' : null;
    if (reason) { result.errors.push({ row: line, reason }); continue; }
    seen.add(key);
    result.cards.push(card);
  }
  if (!result.cards.length) result.fatal = '카드가 없습니다';
  return result;
}
