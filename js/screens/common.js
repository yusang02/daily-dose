import { DAILY_N } from '../config.js';
import { esc } from '../html.js';
import { icon } from './icons.js';
import { getSettings, listDecks, getCards, getOrCreateDose, getSession, startListSession, resetDeck } from '../store.js';
import { isFinished, quizDone } from '../dose.js';

export function stepperHtml(raw) {
  const { min, max } = DAILY_N;
  const value = Number(raw);
  return `<div class="stepper" role="group" aria-label="하루 목표량">
    <button type="button" data-step="-1" aria-label="줄이기"${value <= min ? ' disabled' : ''}>${icon('minus')}</button>
    <output aria-live="polite" data-value="${value}">${value}개</output>
    <button type="button" data-step="1" aria-label="늘리기"${value >= max ? ' disabled' : ''}>${icon('plus')}</button>
  </div>`;
}

export function bindStepper(root, onChange) {
  const out = root.querySelector('.stepper output');
  const [dec, inc] = root.querySelectorAll('.stepper button');
  root.querySelector('.stepper').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b || b.disabled) return;
    const v = Math.min(DAILY_N.max, Math.max(DAILY_N.min, Number(out.dataset.value) + Number(b.dataset.step) * DAILY_N.step));
    out.dataset.value = v; out.textContent = `${v}개`;
    dec.disabled = v <= DAILY_N.min; inc.disabled = v >= DAILY_N.max;
    onChange(v);
  });
}

// Generic bottom sheet. html must contain <h2 id="sheet-title">. Resolves via close(result).
export function openSheet(html, { dismissable = true, onClick, onClose = () => {} } = {}) {
  const opener = document.activeElement;
  const el = document.createElement('div');
  el.className = 'sheet-root';
  el.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">${html}</div>`;
  const app = document.getElementById('app');
  const title = el.querySelector('#sheet-title');
  title.tabIndex = -1;
  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    app.inert = false;
    el.classList.remove('open');
    setTimeout(() => el.remove(), parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-close')) * 1000);
    opener?.isConnected && opener.focus?.();
    onClose(result);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(false); };
  el.addEventListener('click', (e) => {
    if (e.target.classList.contains('scrim')) { if (dismissable) close(false); return; }
    onClick?.(e, close);
  });
  document.addEventListener('keydown', onKey);
  document.body.append(el);
  app.inert = true;
  requestAnimationFrame(() => el.classList.add('open'));
  title.focus({ preventScroll: true });
  return { el, close };
}

export function confirmSheet({ title, body, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    openSheet(`<h2 id="sheet-title">${esc(title)}</h2><p>${esc(body)}</p>
      <div class="btns"><button class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(confirmLabel)}</button>
      <button class="btn" data-act="cancel">취소</button></div>`, {
      dismissable: !danger,
      onClick: (e, close) => { const a = e.target.closest('[data-act]')?.dataset.act; if (a) close(a === 'ok'); },
      onClose: resolve,
    });
  });
}

// "처음부터 다시" for a deck (decks menu and the finished-deck panel). Resolves true when the user confirmed.
export async function confirmReset(deck) {
  if (!await confirmSheet({ title: `처음부터 다시: ${deck.name}`, body: '모든 진행 기록이 지워집니다', confirmLabel: '다시 시작', danger: true })) return false;
  try { await resetDeck(deck.id); } catch { showToast('처리하지 못했어요'); }
  return true;
}

// Persistent until dismissed (design-system 6.9). One at a time.
export function showToast(text, { label = '닫기', onAction } = {}) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(text)}</span><button class="btn text">${esc(label)}</button>`;
  t.querySelector('button').onclick = () => { t.remove(); onAction?.(); };
  document.body.append(t);
}

const LABEL = { study: '학습', quiz: '퀴즈' };
const LIST_ROWS = [['wrong', '틀린 카드'], ['starred', '별표한 카드']];

// Position shown as "이어하기 3/8": study = card being viewed, quiz = cards answered.
function resume(mode, s) {
  if (!s || isFinished(s)) return null;
  const n = s.cardIds.length;
  if (mode === 'study') return s.studyIndex > 0 ? `${s.studyIndex + 1}/${n}` : null;
  return s.quiz?.index > 0 ? `${s.quiz.index}/${n}` : null;
}

// Quiz home: centered "?" badge panel.
function quizPanel(dose, label) {
  const n = (dose.quiz?.order ?? dose.cardIds).length, done = Math.min(dose.quiz?.index ?? 0, n);
  const sub = done === 0 ? `${n}문제` : done < n ? `${n - done}문제 남았어요` : '다 풀었어요';
  return `<section class="panel home-panel"><span class="home-badge">${icon('ask')}</span>
    <h2 class="title">오늘의 퀴즈</h2><p class="muted">${sub}</p>
    <a class="btn home-cta" href="#/quiz/run/dose">${label}</a></section>`;
}

// Study home: a peek at the card you are on, as the top of a small stack, with a progress bar.
function studyPanel(dose, label, cards) {
  const n = dose.cardIds.length, i = dose.studyDone ? n : dose.studyIndex;
  const c = !dose.studyDone && cards.find((x) => x.id === dose.cardIds[i]);
  const peek = c ? `<span class="caption">${i === 0 ? '첫 카드' : '이어서 볼 카드'}</span><span class="peek-word">${esc(c.front)}</span>${c.pron ? `<span class="muted">${esc(c.pron)}</span>` : ''}`
    : '<span class="caption">오늘 카드</span><span class="peek-word">다 봤어요</span>';
  return `<section class="panel study-panel"><div class="row-head"><h2 class="title">오늘의 학습</h2><span class="muted">${i} / ${n}</span></div>
    <a class="peek" href="#/study/run/dose" aria-label="${esc(label)}">${peek}</a>
    <span class="bar" aria-hidden="true"><span class="bar-right" style="width:${n ? (i / n) * 100 : 0}%"></span></span>
    <a class="btn primary" href="#/study/run/dose">${label}</a></section>`;
}

// The wrong / starred lists as two tiles under the panel.
const TILE = { wrong: ['틀린 카드', 'gradeX'], starred: ['별표 카드', 'star'] };
function tiles(mode, counts, lists) {
  return LIST_ROWS.map(([kind], i) => {
    const [name, ic] = TILE[kind], n = counts[kind], r = resume(mode, lists[i]);
    const unit = mode === 'quiz' ? '문제' : '개';
    const inner = `<span class="tile-icon ${kind}">${icon(ic, { filled: kind === 'starred' })}</span><span class="tile-name">${name} ${mode === 'quiz' ? '퀴즈' : '복습'}</span>
      <span class="muted">${r ? `이어하기 ${r}` : n ? `${n}${unit}` : '카드 없음'}</span>`;
    return n > 0 || r ? `<a class="tile" data-kind="${kind}" href="#/${mode}/run/${kind}">${inner}</a>` : `<div class="tile" aria-disabled="true">${inner}</div>`;
  }).join('');
}

// Same first screen for study and quiz: Dose, then the wrong / starred lists.
export async function sessionHome(root, { mode }) {
  root.onclick = null;
  const [settings, decks] = await Promise.all([getSettings(), listDecks()]);
  const deck = decks.find((d) => d.id === settings.currentDeck) ?? decks[0];
  if (!deck) { root.innerHTML = '<p class="empty">덱 탭에서 덱을 추가하세요</p><a class="btn primary" href="#/decks">덱 탭으로</a>'; return; }
  const [cards, dose] = await Promise.all([getCards(deck.id), getOrCreateDose(deck.id)]);
  const lists = await Promise.all(LIST_ROWS.map(([kind]) => getSession(deck.id, kind))); // read only: snapshots are taken when a row is pressed
  const counts = { wrong: cards.filter((c) => c.status === 'wrong').length, starred: cards.filter((c) => c.starred).length };

  let doseHtml;
  if (!dose) {
    doseHtml = `<section class="panel"><h2 class="title">덱 완료</h2><p class="muted">모든 카드를 맞혔어요</p>
      <button class="btn primary" data-act="reset">처음부터 다시</button></section>`;
  } else {
    const done = quizDone(dose);
    const r = resume(mode, dose);
    const label = mode === 'study' ? (r ? '학습 이어하기' : dose.studyDone ? '학습 다시 보기' : '학습 시작')
      : done ? '결과 보기' : r ? '퀴즈 이어하기' : '퀴즈 시작';
    doseHtml = mode === 'quiz' ? quizPanel(dose, label) : studyPanel(dose, label, cards);
  }
  const rows = LIST_ROWS.map(([kind, name], i) => {
    const n = counts[kind], r = resume(mode, lists[i]);
    const text = `<span class="row-name">${name}</span>${r ? `<span class="muted">이어하기 ${r}</span>` : ''}<span class="muted">${n}개</span>${icon('chevronRight')}`;
    return n > 0 || r ? `<a class="row link" data-kind="${kind}" href="#/${mode}/run/${kind}">${text}</a>` : `<div class="row link" aria-disabled="true">${text}</div>`;
  }).join('');
  root.innerHTML = `<h1 class="sr-only">${LABEL[mode]}</h1>${doseHtml}${mode === 'quiz' ? `<div class="tiles">${tiles(mode, counts, lists)}</div>` : `<div class="list">${rows}</div>`}`;
  root.onclick = async (e) => {
    const link = e.target.closest('a[data-kind]');
    if (link) { // pressing a list row takes the snapshot now (spec 5.4)
      e.preventDefault();
      let started;
      try { started = await startListSession(deck.id, link.dataset.kind); } catch { showToast('처리하지 못했어요'); return; }
      if (!started) { sessionHome(root, { mode }); return; } // list emptied meanwhile: redraw shows the row as empty
      location.hash = link.getAttribute('href');
      return;
    }
    if (e.target.closest('[data-act="reset"]') && await confirmReset(deck)) sessionHome(root, { mode });
  };
}

// Session + its deck's cards for a run screen; null when there is nothing to run (caller shows the home list).
export async function loadRun(kind) {
  const [settings, decks] = await Promise.all([getSettings(), listDecks()]);
  const deck = decks.find((d) => d.id === settings.currentDeck) ?? decks[0];
  if (!deck) return null;
  const s = kind === 'dose' ? await getOrCreateDose(deck.id) : (await getSession(deck.id, kind)) ?? await startListSession(deck.id, kind);
  if (!s) return null;
  return { deck, settings, s, cards: new Map((await getCards(deck.id)).map((c) => [c.id, c])) };
}
