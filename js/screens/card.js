import { SWIPE } from '../config.js';
import { esc } from '../html.js';
import { icon } from './icons.js';

const row = (label, body) => `<div class="d-row"><dt>${label}</dt><dd>${body}</dd></div>`;

// One detail block for study and quiz; empty string when every field is empty (no divider either).
export function detailHtml(c) {
  const rows = [
    c.forms?.length && row('변형', esc(c.forms.join(' · '))),
    c.collocations?.length && row('짝꿍', c.collocations.map((x) => `<div>${esc(x)}</div>`).join('')),
    (c.example || c.example_ko) && row('예문', `${c.example ? `<div>${esc(c.example)}</div>` : ''}${c.example_ko ? `<div class="muted">${esc(c.example_ko)}</div>` : ''}`),
    c.nuance && row('뉘앙스', esc(c.nuance)),
    c.note && row('메모', esc(c.note)),
  ].filter(Boolean);
  return rows.length ? `<dl class="detail">${rows.join('')}</dl>` : '';
}

export const starHtml = (c) => `<button type="button" class="icon-btn star" data-act="star" aria-pressed="${!!c.starred}" aria-label="별표">${icon('star', { filled: !!c.starred })}</button>`;
export function setStar(btn, on) { btn.setAttribute('aria-pressed', on); btn.innerHTML = icon('star', { filled: on }); }

const wordHead = (c, { word = c.front, stars = true } = {}) => `<div class="card-head">
  <div class="word-line"><h2 class="word">${esc(word)}</h2>${c.pos ? `<span class="pos">${esc(c.pos)}</span>` : ''}${c.status === 'wrong' ? '<span class="badge">틀림</span>' : ''}</div>
  ${stars ? starHtml(c) : ''}</div>`;
const pronLine = (c, ttsOk) => `<div class="pron-line"><span class="pron muted">${esc(c.pron)}</span>
  <button type="button" class="icon-btn" data-act="speak" aria-label="발음 듣기"${ttsOk ? '' : ' disabled'}>${icon('speaker')}</button></div>`;

// face: 'study' | 'quiz-front' | 'quiz-revealed'; direction: 'front' (word first) | 'back' (meaning first)
export function cardHtml(c, { face, direction = 'front', ttsOk = false }) {
  const detail = detailHtml(c);
  if (face === 'study') {
    return `<article class="card" tabindex="-1">${wordHead(c)}${pronLine(c, ttsOk)}<p class="meaning">${esc(c.back)}</p>${detail ? `<hr>${detail}` : ''}</article>`;
  }
  const meaningFirst = direction === 'back';
  if (face === 'quiz-front') {
    // meaning-first hides the word and its speaker so the answer cannot be heard
    const head = meaningFirst ? wordHead(c, { word: c.back }) : wordHead(c) + pronLine(c, ttsOk);
    return `<article class="card" tabindex="-1">${head}<button type="button" class="reveal" data-act="reveal" aria-label="${meaningFirst ? '단어' : '뜻'} 보기">탭해서 ${meaningFirst ? '단어' : '뜻'} 보기</button></article>`;
  }
  const more = detail ? `<button type="button" class="btn text more" data-act="more" aria-expanded="false">더 보기 ${icon('chevronDown')}</button><div class="more-body" hidden>${detail}</div>` : '';
  const word = wordHead(c, { word: c.front }) + pronLine(c, ttsOk);
  const meaning = `<p class="meaning big">${esc(c.back)}</p>`;
  return `<article class="card" tabindex="-1">${meaningFirst ? `<div class="rv">${word}</div>${meaning}` : `${word}<div class="rv">${meaning}</div>`}${more ? `<div class="rv">${more}</div>` : ''}</article>`;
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
