import { DAILY_N } from '../config.js';
import { esc } from '../html.js';
import { getSettings, setSetting, exportAll, restoreAll } from '../store.js';
import { validateBackup, backupFileName, DAY } from '../backup.js';
import { applyTheme, getVersion } from '../app.js';
import { bindStepper, stepperHtml, confirmSheet, showToast } from './common.js';
import { fire } from '../router.js';

// Shared by the first-run screen and the settings screen.
export function restoreFromFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      try {
        const file = input.files[0];
        if (!file) return resolve();
        let data;
        try { data = JSON.parse(await file.text()); } catch { showToast('JSON 파일을 읽을 수 없습니다'); return resolve(); }
        const v = validateBackup(data);
        if (!v.ok) { showToast(v.error); return resolve(); }
        document.querySelector('.toast')?.remove(); // a stale error toast would sit above the sheet
        const ok = await confirmSheet({
          title: '백업으로 복원', body: `덱 ${v.counts.decks}개, 카드 ${v.counts.cards}장으로 전부 교체합니다`, confirmLabel: '복원', danger: true,
        });
        if (!ok) return resolve();
        await restoreAll(data);
        location.reload();
      } catch { showToast('복원하지 못했어요'); }
      resolve();
    };
    input.click();
  });
}

const SEG = {
  quizDirection: ['퀴즈 방향', [['front', '단어 → 뜻'], ['back', '뜻 → 단어']]],
  ttsAuto: ['발음 자동 재생', [[false, '끔'], [true, '켬']]],
  theme: ['화면 모드', [['system', '시스템'], ['light', '라이트'], ['dark', '다크']]],
};
const segHtml = (key, cur) => `<div class="row"><div class="row-name">${SEG[key][0]}</div>
  <div class="seg" role="group" aria-label="${SEG[key][0]}" data-key="${key}">${SEG[key][1].map(([v, l]) =>
    `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div></div>`;

function backupAge(at) {
  if (at === null) return '아직 없음';
  const days = Math.floor((Date.now() - at) / DAY);
  return days < 1 ? '오늘' : `${days}일 전`;
}

// Built ahead of the tap: iOS only allows navigator.share right after a user gesture, so nothing may be awaited before it.
let backupFile = null;
const buildBackup = async () => new File([JSON.stringify(await exportAll())], backupFileName(new Date()), { type: 'application/json' });
// Never rejects: a failed prebuild only means the file is built at tap time instead.
const prepareBackup = () => buildBackup().then((f) => { backupFile = f; }, () => { backupFile = null; });

async function exportBackup() {
  const file = backupFile ?? await buildBackup();
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  await setSetting('lastBackupAt', Date.now());
}

export async function render(root) {
  backupFile = null;
  const [s, persisted, version] = await Promise.all([getSettings(), navigator.storage?.persisted?.() ?? false, getVersion(), prepareBackup()]);
  root.innerHTML = `<h1 class="title">설정</h1>
    <div class="list">
      <div class="row"><div class="row-name">하루 목표량</div>${stepperHtml(s.dailyN ?? DAILY_N.initial)}<div class="caption">다음 Dose부터 적용</div></div>
      ${segHtml('quizDirection', s.quizDirection)}${segHtml('ttsAuto', s.ttsAuto)}${segHtml('theme', s.theme)}
    </div>
    <div class="section-title">백업</div>
    <div class="list">
      <div class="row"><button class="btn primary" id="export">백업 내보내기</button></div>
      <div class="row"><button class="btn" id="restore">백업 복원하기</button></div>
      <div class="row row-head"><span>마지막 백업</span><span class="caption" id="last">${backupAge(s.lastBackupAt)}</span></div>
      <div class="row row-head"><span>저장 보호</span><span class="caption">${persisted ? '켜짐' : '꺼짐'}</span></div>
      ${persisted ? '' : '<div class="row caption">iPhone이 저장 공간이 부족할 때 데이터를 지울 수 있어요. 백업을 자주 해 주세요.</div>'}
    </div>
    <div class="section-title">정보</div>
    <div class="list"><div class="row row-head"><span>앱 버전</span><span class="caption">${esc(version)}</span></div></div>`;
  bindStepper(root, async (v) => { await setSetting('dailyN', v); await prepareBackup(); });
  root.onclick = async (e) => {
    const b = e.target.closest('.seg button');
    if (b) {
      const key = b.parentNode.dataset.key;
      const v = { true: true, false: false }[b.dataset.v] ?? b.dataset.v;
      await setSetting(key, v);
      b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (key === 'theme') applyTheme(v);
      await prepareBackup();
    } else if (e.target.closest('#restore')) restoreFromFile();
    else if (e.target.closest('#export')) {
      try { await exportBackup(); fire(); } catch { showToast('내보내지 못했어요'); }
    }
  };
}
