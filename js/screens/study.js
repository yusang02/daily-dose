import { sessionHome, loadRun, showToast } from './common.js';
import { cardHtml, bindSwipe, setStar } from './card.js';
import { icon } from './icons.js';
import { speak, ttsReady } from '../tts.js';
import { refreshHeader } from '../app.js';
import { saveSession, toggleStar } from '../store.js';

export async function render(root, params) {
  root.onclick = null;
  const run = params?.kind && await loadRun(params.kind);
  if (!run) return sessionHome(root, { mode: 'study' });
  const { cards, settings } = run;
  const ttsOk = await ttsReady();
  let s = { ...run.s, cardIds: run.s.cardIds.filter((id) => cards.has(id)) };
  const stageCard = () => root.querySelector('.stage .card');
  const last = () => s.cardIds.length - 1;
  await refreshHeader({ back: { label: '학습', path: '/study' } });

  const save = (patch) => { s = { ...s, ...patch }; saveSession(s).catch(() => showToast('진행을 저장하지 못했어요')); };
  const cardNow = () => cards.get(s.cardIds[s.studyIndex]);
  const draw = () => {
    if (s.studyDone) {
      root.innerHTML = `<div class="run done"><h2 class="title" tabindex="-1">학습을 마쳤어요</h2><p class="muted">${s.cardIds.length}장을 모두 봤어요</p>
        <a class="btn primary" href="#/quiz/run/${params.kind}">퀴즈 풀기 ${icon('chevronRight')}</a>
        <button class="btn" data-act="again">처음부터 다시 보기</button></div>`;
      root.querySelector('.title').focus({ preventScroll: true });
      return;
    }
    const i = s.studyIndex;
    root.innerHTML = `<div class="run"><div class="stage">${cardHtml(cardNow(), { face: 'study', ttsOk })}</div>
      <div class="pager"><button class="icon-btn" data-act="prev" aria-label="이전 카드"${i === 0 ? ' disabled' : ''}>${icon('chevronLeft')}</button>
      <span class="count" aria-live="polite">${i + 1} / ${s.cardIds.length}</span>
      <button class="icon-btn" data-act="next" aria-label="다음 카드">${icon('chevronRight')}</button></div></div>`;
    if (settings.ttsAuto && ttsOk) speak(cardNow().front);
    swipe = bindSwipe(root.querySelector('.stage'), {
      can: (dir) => dir > 0 || s.studyIndex > 0,
      onNext: () => step(1), onPrev: () => step(-1),
    });
  };
  let swipe;
  const step = (d) => {
    const i = s.studyIndex + d;
    if (i > last()) { save({ studyDone: true }); draw(); return; }
    save({ studyIndex: i });
    root.querySelector('.stage').innerHTML = cardHtml(cardNow(), { face: 'study', ttsOk });
    stageCard().focus({ preventScroll: true });
    root.querySelector('.count').textContent = `${i + 1} / ${s.cardIds.length}`;
    root.querySelector('[data-act="prev"]').disabled = i === 0;
    if (settings.ttsAuto && ttsOk) speak(cardNow().front);
  };

  root.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'prev' || act === 'next') swipe.go(act === 'next' ? 1 : -1);
    else if (act === 'speak') speak(cardNow().front);
    else if (act === 'again') { save({ studyIndex: 0, studyDone: false }); draw(); stageCard().focus({ preventScroll: true }); }
    else if (act === 'star') {
      const c = cardNow(), btn = e.target.closest('[data-act="star"]');
      try { c.starred = await toggleStar(c.id); setStar(btn, c.starred); } catch { showToast('별표를 바꾸지 못했어요'); }
    }
  };
  s.studyIndex = Math.min(s.studyIndex, last());
  draw();
}
