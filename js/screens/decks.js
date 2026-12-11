import { DECK_NAME_MAX, REMOVED_PREVIEW_MAX } from '../config.js';
import { decodeCsv, parseCsv } from '../csv.js';
import { esc } from '../html.js';
import { deleteDeck, findDeckByRepoFile, importDeck, listDecks, previewImport, renameDeck, setSetting } from '../store.js';
import { confirmReset, confirmSheet, openSheet, showToast } from './common.js';
import { icon } from './icons.js';
import { numHtml, rollTo } from './card.js';
import { parse, route } from '../router.js';

export async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const baseName = (f) => f.replace(/\.csv$/i, '');
const pct = (n, total) => (total ? (n / total) * 100 : 0);
const status = (p) => (p.right + p.wrong === 0 ? '미학습' : p.right === p.total ? '완료' : '학습 중');

// The whole card opens the deck sheet (menu); the bar is decoration, the caption carries the numbers.
const deckRow = (d) => {
  const p = d.progress;
  return `<button type="button" class="deck-card" data-deck="${esc(d.id)}" data-act="menu" aria-haspopup="dialog">
  <span class="deck-status">${status(p)}</span>
  <span class="deck-name-line"><span class="row-name">${esc(d.name)}</span>${icon('chevronRight')}</span>
  <span class="deck-prog"><span class="bar" aria-hidden="true"><span class="bar-right" style="width:${pct(p.right, p.total)}%"></span><span class="bar-wrong" style="width:${pct(p.wrong, p.total)}%"></span></span>
  <span class="caption">학습률: ${numHtml(shown.get(d.id) ?? p.right)} / ${p.total}${p.wrong ? ` · 틀림 ${p.wrong}` : ''}</span></span></button>`;
};

// last 학습률 shown per deck in this app run, so a change rolls from the old value
const shown = new Map();
let reRender = () => {};
const onDecksTab = () => parse(location.hash).path === '/decks';

export async function render(root) {
  reRender = () => onDecksTab() && render(root);
  const decks = await listDecks();
  if (!onDecksTab()) return;
  root.innerHTML = `<h1 class="title">덱</h1>
    <div class="section-title">내 덱</div>
    ${decks.length ? `<div class="deck-list">${decks.map(deckRow).join('')}</div>` : '<p class="empty">아직 덱이 없어요</p>'}
    <div class="section-title">기본 덱</div><div class="list" id="repo"><p class="row muted">불러오는 중</p></div>
    <button class="btn import-btn" data-act="import">CSV 가져오기</button>
    <input type="file" id="csv-file" accept=".csv,text/csv" hidden>`;
  const byId = new Map(decks.map((d) => [d.id, d]));
  root.querySelectorAll('.deck-card').forEach((el) => {
    const right = byId.get(el.dataset.deck).progress.right;
    rollTo(el.querySelector('.num'), right);
    shown.set(el.dataset.deck, right);
  });
  loadRepo(root.querySelector('#repo'));
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'import') root.querySelector('#csv-file').click();
    else if (b.dataset.act === 'menu') deckMenu(byId.get(b.closest('[data-deck]').dataset.deck));
    else if (b.dataset.act === 'repo') repoImport(b.dataset.file, b.dataset.name);
  };
  root.onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { startImport(decodeCsv(await file.arrayBuffer()), baseName(file.name)); } catch { showToast('파일을 읽지 못했어요'); }
  };
}

const fetchRepoFile = async (f) => {
  const res = await fetch(`./decks/${encodeURIComponent(f)}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  return res.text();
};

async function repoImport(f, name) {
  try { await startImport(await fetchRepoFile(f), baseName(f), name, f); } catch { showToast('기본 덱을 받지 못했어요'); }
}

// Only linked files are downloaded (to compare hashes); a failed one just gets no update button.
async function loadRepo(box) {
  try {
    if (navigator.onLine === false) throw new Error('offline');
    const res = await fetch('./decks/index.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const files = await res.json();
    const rows = await Promise.all(files.map(async (f) => {
      const linked = await findDeckByRepoFile(f);
      const name = linked?.name ?? baseName(f);
      let state = ['추가', true];
      if (linked) {
        try { state = linked.hash !== await sha256Hex(await fetchRepoFile(f)) ? ['업데이트', true] : ['최신', false]; } catch { state = ['', false]; }
      }
      return `<div class="row row-head"><span class="row-name">${esc(name)}</span>${state[1]
        ? `<button class="btn small" data-act="repo" data-file="${esc(f)}" data-name="${esc(name)}">${state[0]}</button>`
        : `<span class="caption">${state[0]}</span>`}</div>`;
    }));
    box.innerHTML = rows.join('') || '<p class="row muted">기본 덱이 없어요</p>';
  } catch { box.innerHTML = '<p class="row muted">기본 덱 목록은 인터넷 연결 시 표시</p>'; }
}

async function startImport(text, fileName, name = fileName, repoFile = null) {
  let parsed, hash;
  try { parsed = parseCsv(text); hash = await sha256Hex(text); } catch { return showToast('파일을 읽지 못했어요'); }
  if (parsed.fatal) return showToast(parsed.fatal);
  let seq = 0;
  const sheet = openSheet(`<h2 id="sheet-title">가져오기</h2>
    <div class="field"><label for="deck-name">덱 이름</label><input id="deck-name" maxlength="${DECK_NAME_MAX}" value="${esc(name)}" autocomplete="off">
    <p class="field-error" id="name-error" role="alert"></p></div>
    <p id="summary" aria-live="polite"></p><ul class="removed" id="removed"></ul><p class="caption" id="more"></p>
    ${parsed.errors.length ? `<details class="skipped"><summary>건너뛴 행 ${parsed.errors.length}개</summary>${
      parsed.errors.map((x) => `<div>${x.row}행: ${esc(x.reason)}</div>`).join('')}</details>` : ''}
    <div class="btns"><button class="btn primary" id="ok" data-act="ok">가져오기</button><button class="btn" data-act="cancel">취소</button></div>`, {
    onClick: async (e, close) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'cancel') close(false);
      if (a !== 'ok') return;
      try {
        await importDeck({ name: input.value, cards: parsed.cards, hash, repoFile });
        close(true);
        reRender();
      } catch (err) { err$.textContent = err.message; }
    },
  });
  const input = sheet.el.querySelector('#deck-name'), err$ = sheet.el.querySelector('#name-error');
  const ok = sheet.el.querySelector('#ok'), summary = sheet.el.querySelector('#summary'), removed = sheet.el.querySelector('#removed'), more = sheet.el.querySelector('#more');
  const refresh = async () => {
    const mine = ++seq;
    err$.textContent = '';
    let p;
    try { p = await previewImport(input.value, parsed.cards); } catch { showToast('미리보기를 만들지 못했어요'); return; }
    if (mine !== seq) return;
    summary.textContent = p.target
      ? `기존 덱에 합칩니다 · 추가 ${p.add} · 변경 ${p.update} · 삭제 ${p.remove} (진행 기록 포함)`
      : `새 덱 · 카드 ${parsed.cards.length}개`;
    removed.innerHTML = p.removed.map((c) => `<li><span>${esc(c.front)}</span>${c.status === 'wrong' ? '<span class="badge">틀림</span>' : ''}${c.starred ? `<span class="star-on">${icon('star', { filled: true })}</span>` : ''}</li>`).join('');
    more.textContent = p.remove > REMOVED_PREVIEW_MAX ? `외 ${p.remove - REMOVED_PREVIEW_MAX}개` : '';
    ok.textContent = p.target ? '합치기' : '가져오기';
    ok.className = `btn ${p.remove ? 'danger' : 'primary'}`;
    ok.disabled = !input.value.trim();
  };
  input.addEventListener('input', refresh);
  refresh();
}

function deckMenu(deck) {
  openSheet(`<h2 id="sheet-title">${esc(deck.name)}</h2><div class="btns">
    <button class="btn primary" data-act="open">이 덱으로 학습</button><button class="btn" data-act="rename">이름 바꾸기</button><button class="btn" data-act="reset">처음부터 다시</button>
    <button class="btn" data-act="delete">삭제</button><button class="btn" data-act="cancel">취소</button></div>`, {
    onClick: (e, close) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (!a) return;
      close(false);
      if (a === 'open') setSetting('currentDeck', deck.id).then(() => route('/study'), () => showToast('처리하지 못했어요'));
      if (a === 'rename') renameSheet(deck);
      if (a === 'reset') confirmReset(deck).then((ok) => ok && reRender());
      if (a === 'delete') danger(deck, '덱 삭제', '삭제', deleteDeck, '덱과 카드, 모든 진행 기록이 지워집니다');
    },
  });
}

async function danger(deck, title, confirmLabel, fn, body) {
  if (!await confirmSheet({ title: `${title}: ${deck.name}`, body, confirmLabel, danger: true })) return;
  try { await fn(deck.id); } catch { showToast('처리하지 못했어요'); }
  reRender();
}

function renameSheet(deck) {
  const sheet = openSheet(`<h2 id="sheet-title">이름 바꾸기</h2>
    <div class="field"><label for="new-name">덱 이름</label><input id="new-name" maxlength="${DECK_NAME_MAX}" value="${esc(deck.name)}" autocomplete="off">
    <p class="field-error" role="alert"></p></div>
    <div class="btns"><button class="btn primary" data-act="ok">저장</button><button class="btn" data-act="cancel">취소</button></div>`, {
    onClick: async (e, close) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'cancel') close(false);
      if (a !== 'ok') return;
      try { await renameDeck(deck.id, sheet.el.querySelector('input').value); close(true); reRender(); }
      catch (err) { sheet.el.querySelector('.field-error').textContent = err.message; }
    },
  });
}
