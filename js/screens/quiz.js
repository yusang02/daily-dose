import { sessionHome, loadRun, showToast } from './common.js';
import { cardHtml, enterCard, reveal, setStar } from './card.js';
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

  let card, revealed = false, open = false;
  const stage = () => root.querySelector('.stage');

  function draw(animate) {
    if (quizDone(s)) { result(); return; }
    const { order, index } = s.quiz;
    card = cards.get(order[index]);
    revealed = open = false;
    root.innerHTML = `<div class="run"><div class="stage">${cardHtml(card, { face: 'quiz-front', direction, ttsOk })}</div>
      <div class="pager"><span class="count" aria-live="polite">${index + 1} / ${order.length}</span></div>
      <div class="grade-bar"><button class="grade wrong" data-act="wrong">틀렸다</button><button class="grade right" data-act="right">맞았다</button></div></div>`;
    if (animate) { enterCard(stage().firstElementChild, 1); stage().firstElementChild.focus({ preventScroll: true }); }
    if (direction === 'front') auto(); // meaning-first: stay silent until revealed
  }

  function result() {
    const { right, wrong } = quizSummary(s);
    const btns = kind === 'dose' ? ['retry', '재도전', 'next', '다음 Dose']
      : kind === 'wrong' ? ['again', '남은 틀린 카드 다시', 'close', '닫기'] : ['retry', '재도전', 'close', '닫기'];
    root.innerHTML = `<div class="run"><div class="result"><h2 class="title" tabindex="-1">맞았다 ${right} · 틀렸다 ${wrong}</h2>
      <p class="muted" role="status" id="msg"></p>
      <button class="btn primary" data-act="${btns[0]}">${btns[1]}</button><button class="btn" data-act="${btns[2]}">${btns[3]}</button></div></div>`;
    root.querySelector('.title').focus({ preventScroll: true });
  }

  const actions = {
    async reveal() {
      if (revealed) return;
      revealed = true;
      stage().innerHTML = cardHtml(card, { face: 'quiz-revealed', direction, ttsOk });
      stage().firstElementChild.focus({ preventScroll: true });
      reveal(stage().querySelectorAll('.rv'));
      if (direction === 'back') auto();
    },
    more(e) {
      const btn = e.target.closest('[data-act="more"]'), body = root.querySelector('.more-body');
      open = !open;
      btn.setAttribute('aria-expanded', open);
      btn.firstChild.nodeValue = open ? '접기 ' : '더 보기 ';
      body.hidden = !open;
      if (open) reveal([body]);
    },
    speak() { speak(card.front); },
    async star(e) {
      try { card.starred = await toggleStar(card.id); setStar(e.target.closest('[data-act="star"]'), card.starred); } catch { showToast('별표를 바꾸지 못했어요'); }
    },
    async right() { await answer('right'); },
    async wrong() { await answer('wrong'); },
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
  async function answer(result) {
    root.querySelectorAll('.grade').forEach((b) => { b.disabled = true; });
    try {
      const r = await grade(deck.id, kind, card.id, result);
      s = r.session; cards.set(card.id, r.card);
    } catch { showToast('저장하지 못했어요'); }
    draw(true);
  }

  root.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act) Promise.resolve(actions[act]?.(e)).catch(() => showToast('처리하지 못했어요'));
    else if (!revealed && e.target.closest('.card')) actions.reveal(); // tap anywhere on the card
  };
  draw(false);
}
