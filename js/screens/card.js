import { SWIPE } from '../config.js';
import { esc } from '../html.js';
import { icon } from './icons.js';

const row = (label, body, cls = '') => `<div class="d-row${cls}"><dt>${label}</dt><dd>${body}</dd></div>`;

// One detail block for study and quiz: the example first and larger, then the secondary rows.
// Collocations stay in the data but are not shown (redesign-1). Empty string when every field is empty.
export function detailHtml(c) {
  const rows = [
    (c.example || c.example_ko) && row('예문', `${c.example ? `<p class="ex" lang="en">${esc(c.example)}</p>` : ''}${c.example_ko ? `<p class="muted">${esc(c.example_ko)}</p>` : ''}`, ' example'),
    c.forms?.length && row('변형', esc(c.forms.join(' · '))),
    c.nuance && row('뉘앙스', esc(c.nuance)),
    c.note && row('메모', esc(c.note)),
  ].filter(Boolean);
  return rows.length ? `<dl class="detail">${rows.join('')}</dl>` : '';
}

export const starHtml = (c) => `<button type="button" class="icon-btn star" data-act="star" aria-pressed="${!!c.starred}" aria-label="별표">${icon('star', { filled: !!c.starred })}</button>`;
export function setStar(btn, on) { btn.setAttribute('aria-pressed', on); btn.innerHTML = icon('star', { filled: on }); }

const wrongBadge = (c) => (c.status === 'wrong' ? '<span class="badge">틀림</span>' : '');
// "v. · n." or "v., n." becomes one badge per part of speech, under the word
const posHtml = (c) => (c.pos ? c.pos.split(/\s*[·,/|]\s*/).filter(Boolean).map((p) => `<span class="pos">${esc(p)}</span>`).join('') : '');
const subLine = (inner) => (inner ? `<div class="word-sub">${inner}</div>` : '');
const pronLine = (c, ttsOk) => `<div class="pron-line"><span class="pron muted">${esc(c.pron)}</span>
  <button type="button" class="icon-btn" data-act="speak" aria-label="발음 듣기"${ttsOk ? '' : ' disabled'}>${icon('speaker')}</button></div>`;

// face: 'study' | 'quiz-front' | 'quiz-revealed'; direction: 'front' (word first) | 'back' (meaning first)
export function cardHtml(c, { face, direction = 'front', ttsOk = false }) {
  const detail = detailHtml(c);
  if (face === 'study') {
    return `<article class="card" tabindex="-1"><div class="card-head"><div class="word-block"><h2 class="word">${esc(c.front)}</h2>${subLine(posHtml(c) + wrongBadge(c))}</div>${starHtml(c)}</div>
      ${pronLine(c, ttsOk)}<p class="meaning">${esc(c.back)}</p><hr>${detail}</article>`;
  }
  // quiz: only the prompt, centered; the answer appears under it; details sit below the first screen and are reached by scrolling
  const meaningFirst = direction === 'back';
  const top = `<div class="card-top">${wrongBadge(c)}${starHtml(c)}</div>`;
  if (face === 'quiz-front') {
    // meaning-first hides the word and its speaker so the answer cannot be heard
    return `<article class="card quiz" tabindex="-1">${top}<button type="button" class="qa" data-act="reveal">
      <span class="word">${esc(meaningFirst ? c.back : c.front)}</span><span class="sr-only">탭해서 ${meaningFirst ? '단어' : '뜻'} 보기</span></button></article>`;
  }
  const word = `<h2 class="word">${esc(c.front)}</h2>${subLine(posHtml(c))}${c.pron || ttsOk ? pronLine(c, ttsOk) : ''}`;
  const meaning = `<p class="word">${esc(c.back)}</p>`;
  const [q, a] = meaningFirst ? [meaning, word] : [word, meaning];
  const hint = detail ? `<span class="scroll-hint" aria-hidden="true">${icon('chevronDown')}</span>` : '';
  return `<article class="card quiz" tabindex="-1">${top}<div class="qa"><div class="qa-main"><div class="qa-part">${q}</div><div class="qa-part rv">${a}</div></div>${hint}</div>${detail}</article>`;
}

const ms = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) * 1000;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Fade/lift newly revealed pieces (opacity + transform only; reduced motion = fade only).
export function reveal(els) {
  const from = reduced() ? { opacity: 0 } : { opacity: 0, transform: 'translateY(0.5rem)' };
  for (const el of els) el.animate([from, { opacity: 1, transform: 'none' }], { duration: ms('--dur-flip'), easing: css('--ease-settle') });
}

// New card slides in from the side it will be swiped toward (dir 1 = next).
export function enterCard(card, dir) {
  const from = reduced() ? { opacity: 0 } : { opacity: 0, transform: `translateX(${dir * SWIPE.enter}%)` };
  card.animate([from, { opacity: 1, transform: 'none' }], { duration: ms('--dur-swipe-in'), easing: css('--ease-settle') });
}

const rubberband = (d, dim, k = SWIPE.rubber) => Math.sign(d) * (Math.abs(d) * dim * k) / (dim + k * Math.abs(d));

// Pointer drag on `stage` (moves its first child). Returns { go(dir) } so buttons share the animation.
// onNext/onPrev swap the card content (may be async); can(dir) says whether that direction exists.
export function bindSwipe(stage, { onPrev, onNext, can = () => true }) {
  let busy = false;
  const card = () => stage.firstElementChild;

  async function go(dir, from = 0) {
    if (busy || !can(dir)) return;
    busy = true;
    const el = card();
    const w = stage.clientWidth;
    const out = reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: `translateX(${from}px)` }, { transform: `translateX(${-dir * w * SWIPE.exit}px)` }];
    el.style.transform = '';
    await el.animate(out, { duration: ms('--dur-swipe-out'), easing: css('--ease-settle'), fill: 'forwards' }).finished;
    await (dir > 0 ? onNext : onPrev)();
    enterCard(card(), dir);
    busy = false;
  }

  let p = null; // { id, x0, y0, hist: [[t, x]], drag }
  const settleBack = (el, from) => {
    el.style.transform = '';
    el.animate(reduced() ? [{ opacity: 1 }] : [{ transform: `translateX(${from}px)` }, { transform: 'none' }],
      { duration: ms('--dur-swipe-out') + ms('--dur-swipe-in'), easing: css('--ease-spring') });
  };
  stage.addEventListener('pointerdown', (e) => {
    if (busy || p || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
    p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, hist: [[e.timeStamp, e.clientX]], drag: false };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    if (!p.drag) {
      if (Math.abs(dy) > SWIPE.slop && Math.abs(dy) >= Math.abs(dx)) { p = null; return; } // vertical: card scroll
      if (Math.abs(dx) <= SWIPE.slop) return;
      p.drag = true;
      stage.setPointerCapture(e.pointerId);
    }
    p.hist.push([e.timeStamp, e.clientX]);
    p.hist = p.hist.filter(([t]) => e.timeStamp - t <= SWIPE.window);
    const off = can(dx < 0 ? 1 : -1) ? dx : rubberband(dx, stage.clientWidth);
    if (!reduced()) card().style.transform = `translateX(${off}px)`;
  });
  const end = (e, cancelled) => {
    if (!p || e.pointerId !== p.id) return;
    const { drag, hist, x0 } = p;
    p = null;
    if (!drag) return;
    const eat = (c) => c.stopPropagation(); // a drag is not a tap
    stage.addEventListener('click', eat, true);
    setTimeout(() => stage.removeEventListener('click', eat, true));
    const dx = e.clientX - x0;
    const [t0, xa] = hist[0], [t1, xb] = hist[hist.length - 1];
    const v = t1 > t0 ? ((xb - xa) / (t1 - t0)) * 1000 : 0; // px/s
    const projected = dx + (v / 1000) * SWIPE.decel / (1 - SWIPE.decel);
    const dir = projected < 0 ? 1 : -1;
    if (!cancelled && Math.abs(projected) > stage.clientWidth * SWIPE.commit && can(dir)) go(dir, dx);
    else settleBack(card(), can(dx < 0 ? 1 : -1) ? dx : rubberband(dx, stage.clientWidth));
  };
  stage.addEventListener('pointerup', (e) => end(e, false));
  stage.addEventListener('pointercancel', (e) => end(e, true));
  return { go };
}
