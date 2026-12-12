import { DECK_NAME_MAX, REMOVED_PREVIEW_MAX } from '../config.js';
import { decodeCsv, parseCsv } from '../csv.js';
import { esc } from '../html.js';
import { deleteDeck, findDeckByRepoFile, getSettings, importDeck, listDecks, previewImport, renameDeck, setSetting } from '../store.js';
import { confirmReset, confirmSheet, openSheet, showToast } from './common.js';
import { icon } from './icons.js';
import { numHtml, rollTo } from './card.js';
import { parse } from '../router.js';

export async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const baseName = (f) => f.replace(/\.csv$/i, '');
const sentence = (p) => `${p.total}개, 맞힘 ${p.right}, 틀림 ${p.wrong}`;
const oxHtml = (p) => `<span class="stat"><span class="mark right">${icon('gradeO')}</span>${p.right}</span><span class="stat"><span class="mark wrong">${icon('gradeX')}</span>${p.wrong}</span>`;
const menuBtn = (d) => `<button class="icon-btn" data-act="menu" aria-label="${esc(d.name)} 메뉴" aria-haspopup="dialog">${icon('more')}</button>`;

// Current (last used) deck: progress ring, 맞힘 arc then 틀림 arc. pathLength 100 so dash lengths are percents.
const arc = (cls) => `<circle class="${cls}" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="0 100" />`;
const heroHtml = (d) => `<section class="panel deck-hero" data-deck="${esc(d.id)}">
  <div class="hero-top">${menuBtn(d)}</div>
  <div class="ring" role="img" aria-label="${esc(d.name)}: ${sentence(d.progress)}">
    <svg viewBox="0 0 100 100" aria-hidden="true">${arc('ring-track')}${arc('ring-right')}${arc('ring-wrong')}</svg>
    <span class="ring-center" aria-hidden="true">${numHtml(shown.get(d.id) ?? d.progress.right)}<span class="ring-total">/ ${d.progress.total}</span></span>
  </div>
  <h2 class="title">${esc(d.name)}</h2><div class="stats caption" aria-hidden="true">${oxHtml(d.progress)}</div></section>`;

const deckRow = (d) => `<div class="row row-head" data-deck="${esc(d.id)}">
  <button class="deck-pick" data-act="pick"><span class="row-name">${esc(d.name)}</span><span class="stats caption"><span>${d.progress.total}개</span>${oxHtml(d.progress)}</span></button>
  ${menuBtn(d)}</div>`;

// last 맞힘 count shown per deck in this app run, so a change rolls from the old value
const shown = new Map();
let reRender = () => {};
const onDecksTab = () => parse(location.hash).path === '/decks';

export async function render(root) {
  reRender = () => onDecksTab() && render(root);
  const decks = await listDecks();
  if (!onDecksTab()) return;
  const settings = await getSettings();
  if (!onDecksTab()) return;
  const cur = decks.find((d) => d.id === settings.currentDeck) ?? decks[0];
  const others = decks.filter((d) => d !== cur);
  root.innerHTML = `<div><h1 class="title">덱</h1>
    ${cur ? heroHtml(cur) : '<p class="empty">아직 덱이 없어요</p>'}
    ${others.length ? `<button class="more-btn" data-act="more" aria-expanded="false" aria-controls="all-decks">다른 덱 ${others.length}개${icon('chevronDown')}</button>
      <div class="list inset" id="all-decks" hidden>${others.map(deckRow).join('')}</div>` : ''}
    <div class="section-title">기본 덱</div><div class="list inset" id="repo"><p class="row muted">불러오는 중</p></div></div>
    <div class="import-wrap"><button class="import-btn" data-act="import">${icon('plus')}CSV 가져오기</button></div>
    <input type="file" id="csv-file" accept=".csv,text/csv" hidden>`;
  const byId = new Map(decks.map((d) => [d.id, d]));
  const hero = root.querySelector('.deck-hero');
  if (hero) {
    const { right, wrong, total } = cur.progress, pc = (n) => (total ? (n / total) * 100 : 0);
    rollTo(hero.querySelector('.num'), right);
    shown.set(cur.id, right);
    requestAnimationFrame(() => requestAnimationFrame(() => { // two frames so the 0-length start is painted and the arcs transition
      hero.querySelector('.ring-track').setAttribute('stroke-dasharray', '100 0');
      const r = hero.querySelector('.ring-right'), w = hero.querySelector('.ring-wrong');
      r.setAttribute('stroke-dasharray', `${pc(right)} 100`);
      r.classList.toggle('empty', !right); w.classList.toggle('empty', !wrong); // a round cap would draw a dot for 0
      w.setAttribute('stroke-dasharray', `${pc(wrong)} 100`);
      w.setAttribute('stroke-dashoffset', -pc(right));
    }));
  }
  loadRepo(root.querySelector('#repo'));
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'import') root.querySelector('#csv-file').click();
    else if (b.dataset.act === 'more') {
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', open);
      root.querySelector('#all-decks').hidden = !open;
    }
    else if (b.dataset.act === 'pick') setSetting('currentDeck', b.closest('[data-deck]').dataset.deck).then(reRender, () => showToast('처리하지 못했어요'));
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
    <button class="btn" data-act="rename">이름 바꾸기</button><button class="btn" data-act="reset">처음부터 다시</button>
    <button class="btn" data-act="delete">삭제</button><button class="btn" data-act="cancel">취소</button></div>`, {
    onClick: (e, close) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (!a) return;
      close(false);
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
