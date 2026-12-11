import { restoreAll } from '../store.js';
import { validateBackup } from '../backup.js';
import { confirmSheet, showToast } from './common.js';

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

// Placeholder until Task 12 fills in the settings.
export async function render(root) {
  root.innerHTML = '<h1 class="title">설정</h1>';
}
