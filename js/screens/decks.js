import { DECK_NAME_MAX } from '../config.js';
import { decodeCsv, parseCsv } from '../csv.js';
import { esc } from '../html.js';
import { deleteDeck, findDeckByRepoFile, importDeck, listDecks, previewImport, renameDeck, resetDeck } from '../store.js';
import { confirmSheet, openSheet, showToast } from './common.js';
import { icon } from './icons.js';

export async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const baseName = (f) => f.replace(/\.csv$/i, '');
const sentence = (p) => `${p.total}장 · 맞힘 ${p.right} · 틀림 ${p.wrong}`;
const pct = (n, total) => (total ? (n / total) * 100 : 0);

const deckRow = (d) => `<div class="row" data-deck="${esc(d.id)}">
  <div class="row-head"><span class="row-name">${esc(d.name)}</span>
    <button class="icon-btn" data-act="menu" aria-label="덱 메뉴" aria-haspopup="dialog">${icon('more')}</button></div>
  <div class="bar" role="img" aria-label="${sentence(d.progress)}"><span class="bar-right" style="width:${pct(d.progress.right, d.progress.total)}%"></span><span class="bar-wrong" style="width:${pct(d.progress.wrong, d.progress.total)}%"></span></div>
  <div class="caption">${sentence(d.progress)}</div></div>`;

let reRender = () => {};

export async function render(root) {
  reRender = () => render(root);
  const decks = await listDecks();
  root.innerHTML = `<h1 class="title">덱</h1>
    <div class="section-title">내 덱</div>
    ${decks.length ? `<div class="list">${decks.map(deckRow).join('')}</div>` : '<p class="empty">아직 덱이 없어요</p>'}
    <div class="section-title">기본 덱</div><div class="list" id="repo"><p class="row muted">불러오는 중</p></div>
    <button class="btn import-btn" data-act="import">CSV 가져오기</button>
    <input type="file" id="csv-file" accept=".csv,text/csv" hidden>`;
  const byId = new Map(decks.map((d) => [d.id, d]));
  const repo = new Map();
  loadRepo(root.querySelector('#repo'), repo);
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'import') root.querySelector('#csv-file').click();
    else if (b.dataset.act === 'menu') deckMenu(byId.get(b.closest('[data-deck]').dataset.deck));
    else if (b.dataset.act === 'repo') startImport(repo.get(b.dataset.file), baseName(b.dataset.file), b.dataset.name, b.dataset.file);
  };
  root.onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) startImport(decodeCsv(await file.arrayBuffer()), baseName(file.name));
  };
}

async function loadRepo(box, repo) {
  const msg = (t) => { box.innerHTML = `<p class="row muted">${t}</p>`; };
  try {
    if (navigator.onLine === false) throw new Error('offline');
    const files = await (await fetch('./decks/index.json', { cache: 'no-store' })).json();
    const rows = await Promise.all(files.map(async (f) => {
      const text = await (await fetch(`./decks/${encodeURIComponent(f)}`, { cache: 'no-store' })).text();
      repo.set(f, text);
      const linked = await findDeckByRepoFile(f);
      const name = linked?.name ?? baseName(f);
      const state = !linked ? ['추가', true] : linked.hash !== await sha256Hex(text) ? ['업데이트', true] : ['최신', false];
      return `<div class="row row-head"><span class="row-name">${esc(name)}</span>${state[1]
        ? `<button class="btn small" data-act="repo" data-file="${esc(f)}" data-name="${esc(name)}">${state[0]}</button>`
        : `<span class="caption">${state[0]}</span>`}</div>`;
    }));
    box.innerHTML = rows.join('') || '<p class="row muted">기본 덱이 없어요</p>';
  } catch { msg('기본 덱 목록은 인터넷 연결 시 표시'); }
}

async function startImport(text, fileName, name = fileName, repoFile = null) {
  const parsed = parseCsv(text);
  if (parsed.fatal) return showToast(parsed.fatal);
  const hash = await sha256Hex(text);
  let seq = 0;
  const sheet = openSheet(`<h2 id="sheet-title">가져오기</h2>
    <div class="field"><label for="deck-name">덱 이름</label><input id="deck-name" maxlength="${DECK_NAME_MAX}" value="${esc(name)}" autocomplete="off">
    <p class="field-error" id="name-error" role="alert"></p></div>
    <p id="summary" aria-live="polite"></p><ul class="removed" id="removed"></ul>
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
  const ok = sheet.el.querySelector('#ok'), summary = sheet.el.querySelector('#summary'), removed = sheet.el.querySelector('#removed');
  const refresh = async () => {
    const mine = ++seq;
    err$.textContent = '';
    const p = await previewImport(input.value, parsed.cards);
    if (mine !== seq) return;
    summary.textContent = p.target
      ? `기존 덱에 합칩니다 · 추가 ${p.add} · 변경 ${p.update} · 삭제 ${p.remove} (진행 기록 포함)`
      : `새 덱 · 카드 ${parsed.cards.length}장`;
    removed.innerHTML = p.removed.map((c) => `<li><span>${esc(c.front)}</span>${c.status === 'wrong' ? '<span class="badge">틀림</span>' : ''}${c.starred ? `<span class="star-on">${icon('star', { filled: true })}</span>` : ''}</li>`).join('');
    ok.textContent = p.target ? '합치기' : '가져오기';
    ok.className = `btn ${p.remove ? 'danger' : 'primary'}`;
    ok.disabled = !input.value.trim();
  };
  input.addEventListener('input', refresh);
  refresh();
}

function deckMenu(deck) {
  openSheet(`<h2 id="sheet-title">${esc(deck.name)}</h2><div class="btns">
    <button class="btn" data-act="rename">이름 바꾸기</button><button class="btn" data-act="reset">처음부터 다시</button>
    <button class="btn" data-act="delete">삭제</button><button class="btn" data-act="cancel">취소</button></div>`, {
    onClick: (e, close) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (!a) return;
      close(false);
      if (a === 'rename') renameSheet(deck);
      if (a === 'reset') danger(deck, '처음부터 다시', '다시 시작', resetDeck);
      if (a === 'delete') danger(deck, '덱 삭제', '삭제', deleteDeck);
    },
  });
}

async function danger(deck, title, confirmLabel, fn) {
  if (!await confirmSheet({ title: `${title}: ${deck.name}`, body: '모든 진행 기록이 지워집니다', confirmLabel, danger: true })) return;
  await fn(deck.id);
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
