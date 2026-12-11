import { DAILY_N } from '../config.js';
import { setSetting } from '../store.js';
import { bindStepper, stepperHtml } from './common.js';
import { restoreFromFile } from './settings.js';

export async function render(root, { done }) {
  let n = DAILY_N.initial;
  root.innerHTML = `<div class="first-run"><h1 class="title">하루에 몇 개씩 외울까요?</h1>${stepperHtml(n)}
    <button class="btn primary" id="start">시작하기</button>
    <button class="btn text" id="restore">백업 파일로 복원하기</button></div>`;
  bindStepper(root, (v) => { n = v; });
  root.querySelector('#start').onclick = async () => { await setSetting('dailyN', n); done(); };
  root.querySelector('#restore').onclick = () => restoreFromFile();
}
