import { sessionHome, loadRun, showToast } from './common.js';
import { cardHtml, enterCard, fitWords, reveal, setStar, gradeFx, numHtml, rollTo, scoreFx } from './card.js';
import { icon } from './icons.js';
import { speak, ttsReady } from '../tts.js';
import { route } from '../router.js';
import { quizDone, quizSummary, startQuiz } from '../dose.js';
import { pruneSession } from '../deck.js';
import { grade, nextDose, restartListQuiz, saveSession, startListSession, toggleStar } from '../store.js';

export async function render(root, params) {
  root.onclick = null;
  const kind = params?.kind;
  const run = kind && await loadRun(kind);
  if (!run) return sessionHome(root, { mode: 'quiz' });
  const { deck, settings, cards } = run;
  const direction = settings.quizDirection;
  const ttsOk = await ttsReady();
  const auto = () => settings.ttsAuto && ttsOk && speak(card.front);
  // a restored backup may name cards that no longer exist: drop them and save, so grade() sees the same order
  const gone = new Set(run.s.cardIds.filter((id) => !cards.has(id)));
  let s = gone.size ? pruneSession(run.s, gone) : run.s;
  if (!s) return sessionHome(root, { mode: 'quiz' });
  if (gone.size) await saveSession(s);
  const begin = async (base) => { s = startQuiz(base); await saveSession(s); };
  if (!s.quiz) await begin(s);

  let card, revealed = false, grading = false, mounted = false;
  const stage = () => root.querySelector('.stage');

  function draw(animate) {
    if (quizDone(s)) { result(); return; }
    const { order, index } = s.quiz;
    card = cards.get(order[index]);
    revealed = false;
    const front = cardHtml(card, { face: 'quiz-front', direction, ttsOk });
    // between cards only the card and the count change, so the grade buttons keep their animation
    if (mounted) { stage().innerHTML = front; rollTo(root.querySelector('.count .num'), index + 1); }
    else {
      mounted = true;
      root.innerHTML = `<div class="run"><div class="stage">${front}</div>
      <div class="pager"><span class="count" aria-live="polite">${numHtml(index + 1)} / ${order.length}</span></div>
      <div class="grade-bar"><button class="grade wrong" data-act="wrong" aria-label="틀렸다">${icon('gradeX')}</button><button class="grade right" data-act="right" aria-label="맞았다">${icon('gradeO')}</button></div></div>`;
    }
    fitWords(stage());
    if (animate) { enterCard(stage().firstElementChild, 1); stage().firstElementChild.focus({ preventScroll: true }); }
    if (direction === 'front') auto(); // meaning-first: stay silent until revealed
  }

  function result() {
    const { right, wrong } = quizSummary(s);
    const btns = kind === 'dose' ? ['retry', '재도전', 'next', '다음 Dose']
      : kind === 'wrong' ? ['again', '남은 틀린 카드 다시', 'close', '닫기'] : ['retry', '재도전', 'close', '닫기'];
    const total = right + wrong, all = total > 0 && wrong === 0;
    const pct = (n) => (total ? (n / total) * 100 : 0);
    mounted = false;
    root.innerHTML = `<div class="run"><div class="result"><div class="score">${all ? '<div class="burst" aria-hidden="true">' + '<i></i>'.repeat(8) + '</div>' : ''}
      <h2 class="title" tabindex="-1"><span class="mark right">${icon('gradeO')}</span><span class="sr-only">맞았다</span> ${numHtml(0)}<span class="gap"></span><span class="mark wrong">${icon('gradeX')}</span><span class="sr-only">틀렸다</span> ${numHtml(0)}</h2>
      <span class="bar" aria-hidden="true"><span class="bar-fill"><span class="bar-right" style="width:${pct(right)}%"></span><span class="bar-wrong" style="width:${pct(wrong)}%"></span></span></span>
      ${all ? '<p class="muted">모두 맞았어요</p>' : ''}</div>
      <p class="muted" role="status" id="msg"></p>
      <button class="btn primary" data-act="${btns[0]}">${btns[1]}</button><button class="btn" data-act="${btns[2]}">${btns[3]}</button></div></div>`;
    const [r, w] = root.querySelectorAll('.result .num');
    rollTo(r, right); rollTo(w, wrong);
    scoreFx(root.querySelector('.score'), all);
    root.querySelector('.title').focus({ preventScroll: true });
  }

  const actions = {
    async reveal(e) {
      if (revealed) return;
      revealed = true;
      stage().innerHTML = cardHtml(card, { face: 'quiz-revealed', direction, ttsOk });
      fitWords(stage());
      stage().firstElementChild.focus({ preventScroll: true });
      reveal(stage().querySelectorAll('.rv'), e?.detail ? { x: e.clientX, y: e.clientY } : null); // detail 0 = keyboard
      if (direction === 'back') auto();
    },
    speak() { speak(card.front); },
    async star(e) {
      try { card.starred = await toggleStar(card.id); setStar(e.target.closest('[data-act="star"]'), card.starred); } catch { showToast('별표를 바꾸지 못했어요'); }
    },
    async right(e) { await answer('right', e.target.closest('.grade')); },
    async wrong(e) { await answer('wrong', e.target.closest('.grade')); },
    async retry() { await (kind === 'dose' ? begin(s) : (async () => { s = await restartListQuiz(deck.id, kind); })()); draw(true); },
    async next() { await nextDose(deck.id); route('/quiz'); },
    async again() {
      const n = await startListSession(deck.id, 'wrong');
      if (!n) { root.querySelector('#msg').textContent = '틀린 카드가 없어요'; return; }
      await begin(n);
      draw(true);
    },
    close() { route('/quiz'); },
  };
  async function answer(result, btn) {
    if (grading) return; // one grade per card
    grading = true;
    gradeFx(btn, result);
    try {
      const r = await grade(deck.id, kind, card.id, result);
      s = r.session; cards.set(card.id, r.card);
    } catch { showToast('저장하지 못했어요'); }
    grading = false;
    draw(true);
  }

  root.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act) Promise.resolve(actions[act]?.(e)).catch(() => showToast('처리하지 못했어요'));
    else if (!revealed && e.target.closest('.card')) actions.reveal(e); // tap anywhere on the card
  };
  draw(false);
}
