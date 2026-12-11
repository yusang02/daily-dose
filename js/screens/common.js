import { DAILY_N } from '../config.js';
import { esc } from '../html.js';
import { icon } from './icons.js';
import { getSettings, listDecks } from '../store.js';

export function stepperHtml(value) {
  const { min, max } = DAILY_N;
  return `<div class="stepper" role="group" aria-label="하루 목표량">
    <button type="button" data-step="-1" aria-label="줄이기"${value <= min ? ' disabled' : ''}>${icon('minus')}</button>
    <output aria-live="polite" data-value="${value}">${value}장</output>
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
    out.dataset.value = v; out.textContent = `${v}장`;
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

// Persistent until dismissed (design-system 6.9). One at a time.
export function showToast(text, { label = '닫기', onAction } = {}) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(text)}</span><button class="btn text">${esc(label)}</button>`;
  t.querySelector('button').onclick = () => { t.remove(); onAction?.(); };
  document.body.append(t);
}

// Minimal stub: Task 9 replaces this with the Dose / wrong / starred lists.
export async function sessionHome(root, { mode }) {
  const [settings, decks] = await Promise.all([getSettings(), listDecks()]);
  const deck = decks.find((d) => d.id === settings.currentDeck);
  root.innerHTML = deck
    ? `<h1 class="title">${esc(deck.name)}</h1><p class="muted">${mode === 'study' ? '학습' : '퀴즈'} 화면은 준비 중이에요</p>`
    : '<p class="empty">덱 탭에서 덱을 추가하세요</p>';
}
