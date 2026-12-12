import { SWIPE } from '../config.js';
import { senses } from '../csv.js';
import { esc } from '../html.js';
import { icon } from './icons.js';

const row = (label, body, cls = '') => `<div class="d-row${cls}"><dt>${label}</dt><dd>${body}</dd></div>`;

// One detail block for study and quiz: the example first and larger, then the secondary rows.
// Collocations stay in the data but are not shown (redesign-1). Empty string when every field is empty.
export function detailHtml(c) {
  const rows = [
    (c.example || c.example_ko) && row('예문', `${c.example ? `<p class="ex" lang="en">${esc(c.example)}</p>` : ''}${c.example_ko ? `<p class="muted">${esc(c.example_ko)}</p>` : ''}`, ' example'),
    c.forms?.length && row('변형', esc(c.forms.join(', '))),
    c.nuance && row('뉘앙스', esc(c.nuance)),
    c.note && row('메모', esc(c.note)),
  ].filter(Boolean);
  return rows.length ? `<dl class="detail">${rows.join('')}</dl>` : '';
}

export const starHtml = (c) => `<button type="button" class="icon-btn star" data-act="star" aria-pressed="${!!c.starred}" aria-label="별표">${icon('star', { filled: !!c.starred })}</button>`;
export function setStar(btn, on) { btn.setAttribute('aria-pressed', on); btn.innerHTML = icon('star', { filled: on }); }

const wrongBadge = (c) => (c.status === 'wrong' ? '<span class="badge">틀림</span>' : '');
// one line per meaning, each led by its part of speech: "(n.) 경영진, 임원"
// CSV keeps English labels (n., v., ...); shown in Korean. Unknown labels pass through as written.
const POS_KO = { 'n.': '명사', 'v.': '동사', 'adj.': '형용사', 'adv.': '부사', 'phr. v.': '구동사', 'phr.': '구', 'prep.': '전치사',
  'conj.': '접속사', 'pron.': '대명사', 'int.': '감탄사', 'interj.': '감탄사', 'det.': '한정사', 'aux.': '조동사', idiom: '관용구' };
const posKo = (pos) => pos.split(', ').map((l) => POS_KO[l.toLowerCase()] ?? l).join(', ');
// one line per meaning: [number when several] [part of speech chip] meaning. The chip never wraps away from its meaning.
const sensesHtml = (c, cls) => {
  const list = senses(c);
  return `<span class="senses">${list.map((x, i) => `<span class="sense ${cls}">${list.length > 1 ? `<span class="sense-no">${i + 1}.</span>` : ''}${
    x.pos ? `<span class="sense-pos">${esc(posKo(x.pos))}</span>` : ''}<span class="sense-text">${esc(x.text)}</span></span>`).join('')}</span>`;
};
const subLine = (inner) => (inner ? `<div class="word-sub">${inner}</div>` : '');
const speakBtn = (ttsOk) => `<button type="button" class="icon-btn speak" data-act="speak" aria-label="발음 듣기"${ttsOk ? '' : ' disabled'}>${icon('speaker')}</button>`;
const pronLine = (c, ttsOk) => `<div class="pron-line"><span class="pron muted">${esc(c.pron)}</span>${speakBtn(ttsOk)}</div>`;

// face: 'study' | 'quiz-front' | 'quiz-revealed'; direction: 'front' (word first) | 'back' (meaning first)
export function cardHtml(c, { face, direction = 'front', ttsOk = false }) {
  const detail = detailHtml(c);
  if (face === 'study') {
    return `<article class="card" tabindex="-1"><div class="card-head"><div class="word-block"><h2 class="word">${esc(c.front)}</h2>${c.pron ? `<span class="pron muted">${esc(c.pron)}</span>` : ''}${subLine(wrongBadge(c))}</div>
      <div class="card-acts">${speakBtn(ttsOk)}${starHtml(c)}</div></div>
      ${sensesHtml(c, 'meaning')}<hr>${detail}</article>`;
  }
  // quiz: only the prompt, centered; the answer appears under it; details sit below the first screen and are reached by scrolling
  const meaningFirst = direction === 'back';
  const top = `<div class="card-top">${wrongBadge(c)}${starHtml(c)}</div>`;
  if (face === 'quiz-front') {
    // meaning-first hides the word and its speaker so the answer cannot be heard
    return `<article class="card quiz" tabindex="-1">${top}<button type="button" class="qa" data-act="reveal">
      ${meaningFirst ? sensesHtml(c, 'q-meaning') : `<span class="word">${esc(c.front)}</span>`}<span class="sr-only">탭해서 ${meaningFirst ? '단어' : '뜻'} 보기</span></button></article>`;
  }
  const word = `<h2 class="word">${esc(c.front)}</h2>${c.pron || ttsOk ? pronLine(c, ttsOk) : ''}`;
  const meaning = sensesHtml(c, 'q-meaning');
  const [q, a] = meaningFirst ? [meaning, word] : [word, meaning];
  const hint = detail ? `<span class="scroll-hint" aria-hidden="true">${icon('chevronDown')}</span>` : '';
  return `<article class="card quiz" tabindex="-1">${top}<div class="qa"><div class="qa-main"><div class="qa-part">${q}</div><div class="qa-part rv">${a}</div></div>${hint}</div>${detail}</article>`;
}

// A word that wraps onto a second line gets a slightly smaller size. Re-checked once the web font has loaded.
export function fitWords(scope) {
  const fit = () => scope.querySelectorAll('.word').forEach((el) => {
    el.classList.remove('long');
    if (el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5) el.classList.add('long');
  });
  fit();
  document.fonts?.ready.then(fit);
}

const ms = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) * 1000;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Newly revealed pieces grow from the tap point (`at` = {x, y} client coords), else lift from below.
// Reduced motion = fade only. Opacity + transform only.
export function reveal(els, at) {
  for (const el of els) {
    let from = { opacity: 0 };
    if (!reduced() && at) {
      const r = el.getBoundingClientRect();
      el.style.transformOrigin = `${at.x - r.left}px ${at.y - r.top}px`;
      from = { opacity: 0, transform: 'scale(.6)' };
    } else if (!reduced()) from = { opacity: 0, transform: 'translateY(0.5rem)' };
    el.animate([from, { opacity: 1, transform: 'none' }], { duration: ms('--dur-flip'), easing: css('--ease-settle') });
  }
}

// New card slides in from the side it will be swiped toward (dir 1 = next).
export function enterCard(card, dir) {
  const from = reduced() ? { opacity: 0 } : { opacity: 0, transform: `translateX(${dir * SWIPE.enter}%)` };
  return card.animate([from, { opacity: 1, transform: 'none' }], { duration: ms('--dur-swipe-in'), easing: css('--ease-settle') });
}

// Grading is saved right away; this is decoration only. Right: pop. Wrong: short shake. Reduced motion: the O / X blinks.
export function gradeFx(btn, result) {
  const opts = { duration: ms('--dur-grade'), easing: css('--ease-spring') };
  if (reduced()) btn.querySelector('.icon').animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }], { duration: ms('--dur-grade') });
  else if (result === 'right') btn.animate([{ transform: 'none' }, { transform: 'scale(1.06)', offset: 0.4 }, { transform: 'none' }], opts);
  else {
    btn.animate(['0', '-0.4rem', '0.4rem', '-0.25rem', '0.15rem', '0'].map((x) => ({ transform: `translateX(${x})` })), { ...opts, easing: 'ease-out' });
  }
}

// Rolling number: the visible digits are aria-hidden, screen readers get only the final value.
export const numHtml = (n) => `<span class="num" data-n="${n}"><span class="num-v" aria-hidden="true">${n}</span><span class="sr-only">${n}</span></span>`;
export function rollTo(el, to, from = Number(el.dataset.n)) {
  const v = el.querySelector('.num-v');
  el.dataset.n = to;
  el.querySelector('.sr-only').textContent = to;
  cancelAnimationFrame(el._raf);
  const delta = to - from, dur = ms('--dur-count');
  if (!delta || !dur) { v.textContent = to; return; }
  let shown = from;
  const t0 = performance.now();
  const frame = (now) => {
    const k = Math.min(1, (now - t0) / dur), eased = 1 - (1 - k) ** 3;
    const n = from + Math.sign(delta) * Math.ceil(Math.abs(delta) * eased); // first frame already moves one step
    if (n !== shown) {
      shown = n; v.textContent = n;
      v.animate([{ opacity: 0.3, transform: `translateY(${Math.sign(delta) * 40}%)` }, { opacity: 1, transform: 'none' }], { duration: ms('--dur-tick'), easing: css('--ease-settle') });
    }
    if (k < 1) el._raf = requestAnimationFrame(frame);
  };
  el._raf = requestAnimationFrame(frame);
}

// Quiz result: the bar fills while the counts roll; all right adds one pop and a burst of palette dots.
export function scoreFx(score, all) {
  if (reduced()) return;
  const count = ms('--dur-count'), burst = ms('--dur-burst');
  score.querySelector('.bar-fill').animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: count, easing: css('--ease-settle') });
  if (!all) return;
  const pop = { duration: burst, delay: count, easing: css('--ease-settle') };
  score.querySelector('.title').animate([{ transform: 'none' }, { transform: 'scale(1.08)', offset: 0.3 }, { transform: 'none' }], { ...pop, easing: css('--ease-spring') });
  score.querySelectorAll('.burst i').forEach((d, k) => {
    const turn = `rotate(${k / 8}turn)`;
    d.animate([{ opacity: 1, transform: `${turn} translateY(-1.5rem)` }, { opacity: 1, offset: 0.4 }, { opacity: 0, transform: `${turn} translateY(-6rem) scale(.5)` }], pop);
  });
}

const rubberband = (d, dim, k = SWIPE.rubber) => Math.sign(d) * (Math.abs(d) * dim * k) / (dim + k * Math.abs(d));

// Pointer drag on `stage` (moves its first child). Returns { go(dir) } so buttons share the animation.
// onNext/onPrev swap the card content (may be async); can(dir) says whether that direction exists.
// No input lock: a card in flight can be grabbed (it stops where it is) and buttons queue behind the current move.
export function bindSwipe(stage, { onPrev, onNext, can = () => true }) {
  const card = () => stage.firstElementChild;
  // Stop the card where it is on screen and return its x offset.
  const grab = () => {
    const el = card();
    const x = reduced() ? 0 : new DOMMatrix(getComputedStyle(el).transform).m41;
    // reduced motion: a touch during the short fade lands it, so a quick tap after "next" doesn't swallow the advance
    el.getAnimations().forEach((a) => (reduced() ? a.finish() : a.cancel()));
    el.style.transform = x ? `translateX(${x}px)` : '';
    return x;
  };
  let queue = Promise.resolve();

  async function move(dir) {
    if (!stage.isConnected || !can(dir)) return; // queued behind a move whose screen is gone
    const el = card();
    const from = grab();
    const w = stage.clientWidth;
    const out = reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: `translateX(${from}px)` }, { transform: `translateX(${-dir * w * SWIPE.exit}px)` }];
    el.style.transform = '';
    try { await el.animate(out, { duration: ms('--dur-swipe-out'), easing: css('--ease-settle'), fill: 'forwards' }).finished; } catch { return; } // grabbed mid-flight: stay on this card
    await (dir > 0 ? onNext : onPrev)();
    enterCard(card(), dir);
  }
  function go(dir) {
    card().getAnimations().forEach((a) => a.finish()); // land the move in flight, then run this one
    queue = queue.then(() => move(dir)).catch(() => {});
    return queue;
  }

  let p = null; // { id, x0, y0, hist: [[t, x]], drag }
  const settleBack = (el, from) => {
    el.style.transform = '';
    el.animate(reduced() ? [{ opacity: 1 }] : [{ transform: `translateX(${from}px)` }, { transform: 'none' }],
      { duration: ms('--dur-swipe-out') + ms('--dur-swipe-in'), easing: css('--ease-spring') });
  };
  stage.addEventListener('pointerdown', (e) => {
    if (p || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
    const x = card().getAnimations().length ? grab() : 0;
    p = { id: e.pointerId, x0: e.clientX - x, y0: e.clientY, hist: [[e.timeStamp, e.clientX]], drag: x !== 0 };
    if (p.drag) stage.setPointerCapture(e.pointerId);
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
    const { drag, x0 } = p;
    const hist = [...p.hist, [e.timeStamp, e.clientX]].filter(([t]) => e.timeStamp - t <= SWIPE.window); // a pause before release kills the fling
    p = null;
    if (!drag) return;
    const eat = (c) => c.stopPropagation(); // a drag is not a tap
    stage.addEventListener('click', eat, true);
    setTimeout(() => stage.removeEventListener('click', eat, true));
    const dx = e.clientX - x0;
    const [t0, xa] = hist[0], [t1, xb] = hist[hist.length - 1];
    const v = t1 > t0 ? ((xb - xa) / (t1 - t0)) * 1000 : 0; // px/s
    const projected = dx + (v / 1000) * SWIPE.decel / (1 - SWIPE.decel);
    const fling = Math.abs(v) > SWIPE.flick && Math.sign(v) === Math.sign(dx);
    const dir = (fling ? v : projected) < 0 ? 1 : -1;
    if (!cancelled && (fling || Math.abs(projected) > stage.clientWidth * SWIPE.commit) && can(dir)) go(dir);
    else settleBack(card(), can(dx < 0 ? 1 : -1) ? dx : rubberband(dx, stage.clientWidth));
  };
  stage.addEventListener('pointerup', (e) => end(e, false));
  stage.addEventListener('pointercancel', (e) => end(e, true));
  return { go };
}
