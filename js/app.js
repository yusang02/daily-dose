import { getSettings, setSetting, listDecks } from './store.js';
import { needsBackupReminder } from './backup.js';
import { onRoute, fire, route } from './router.js';
import { SW_REPLY_MS, NAV_DEEP } from './config.js';
import { esc } from './html.js';
import { icon } from './screens/icons.js';
import { showToast } from './screens/common.js';

const SCREENS = {
  study: () => import('./screens/study.js'), quiz: () => import('./screens/quiz.js'),
  decks: () => import('./screens/decks.js'), settings: () => import('./screens/settings.js'),
};
const TABS = [['study', '학습', 'study'], ['quiz', '퀴즈', 'quiz'], ['decks', '덱', 'decks']];
const $ = (id) => document.getElementById(id);
const view = $('view');
let current = '/study';
let lastTab = 'study';
let seq = 0;
let prevDepth = null;
let lastVt = null;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function applyTheme(theme) {
  const r = document.documentElement;
  if (theme === 'system' || !theme) delete r.dataset.theme; else r.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', getComputedStyle(r).getPropertyValue('--bg').trim());
}

// Asks the controlling service worker for its VERSION; '-' when there is none or it is silent.
export function getVersion() {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return Promise.resolve('-');
  return new Promise((resolve) => {
    const done = (v) => { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', onMsg); resolve(v); };
    const onMsg = (e) => { if (e.data?.version) done(e.data.version); };
    const t = setTimeout(() => done('-'), SW_REPLY_MS);
    navigator.serviceWorker.addEventListener('message', onMsg);
    sw.postMessage('version');
  });
}

async function refreshHeader({ back } = {}) {
  const left = $('hdr-left');
  // back is known up front: draw it before the DB read so the old deck select never shows
  if (back) left.innerHTML = `<a class="back-btn" href="#${esc(back.path)}">${icon('chevronLeft')}${esc(back.label)}</a>`;
  const [settings, decks] = await Promise.all([getSettings(), listDecks()]);
  const showSelect = !back && /^\/(study|quiz)$/.test(current) && decks.length > 0;
  if (showSelect) {
    const cur = settings.currentDeck ?? decks[0].id;
    left.innerHTML = `<label class="deck-select"><select aria-label="덱 선택">${
      decks.map((d) => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select>${icon('chevronDown')}</label>`;
  } else if (!back) left.innerHTML = '';
  const remind = needsBackupReminder(settings.lastBackupAt, decks.length > 0, Date.now());
  const btn = $('settings-btn');
  btn.setAttribute('aria-label', remind ? '설정, 백업 필요' : '설정');
  btn.innerHTML = icon('settings') + (remind ? '<span class="dot"></span>' : '');
}

function renderTabs() {
  $('tabbar').innerHTML = TABS.map(([k, label, ic]) =>
    `<a href="#/${k}"${current.split('/')[1] === k || (current === '/settings' && lastTab === k) ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`).join('');
}

async function show(path, params) {
  const mine = ++seq;
  current = path;
  const tab = path.split('/')[1];
  if (tab !== 'settings') lastTab = tab;
  renderTabs();
  const backTo = tab === 'settings' ? lastTab : path.includes('/run/') ? tab : null;
  const back = backTo ? { label: TABS.find((t) => t[0] === backTo)[1], path: `/${backTo}` } : undefined;
  await refreshHeader({ back });
  const { render } = await SCREENS[tab]();
  if (mine !== seq) return; // a newer route took over
  const depth = NAV_DEEP.test(path) ? 1 : 0;
  const dir = prevDepth === null ? null : reduceMotion.matches || depth === prevDepth ? 'fade' : depth > prevDepth ? 'push' : 'back';
  prevDepth = depth;
  const swap = async () => { if (mine !== seq) return; view.scrollTop = 0; await render(view, params); };
  if (!dir) return swap();
  if (document.startViewTransition) {
    const root = document.documentElement;
    root.dataset.nav = dir;
    const vt = lastVt = document.startViewTransition(swap);
    vt.ready.catch(() => {}); // rejects when a newer transition skips this one
    vt.finished.catch(() => {}).finally(() => { if (lastVt === vt) delete root.dataset.nav; });
    return vt.updateCallbackDone.catch((e) => { if (e.name !== 'AbortError') throw e; }); // a skipped transition is the stale-route guard at work
  }
  await swap(); // fallback: the page is already shown, the animation only decorates it
  if (mine !== seq) return;
  delete view.dataset.nav; void view.offsetWidth; view.dataset.nav = dir;
}
view.addEventListener('animationend', (e) => { if (e.target === view) delete view.dataset.nav; });

async function registerSw() {
  if (!navigator.serviceWorker) return;
  const reg = await navigator.serviceWorker.register('./sw.js');
  const offer = (w) => showToast('새 버전이 있어요', { label: '업데이트', onAction: () => w.postMessage('skipWaiting') });
  const watch = (w) => w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  if (reg.installing) watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
  // The first claim of an uncontrolled page is not an update; every later change reloads once.
  let had = !!navigator.serviceWorker.controller, reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } had = true; });
  const check = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('online', check);
}

async function boot() {
  registerSw().catch(() => {});
  const settings = await getSettings();
  applyTheme(settings.theme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => applyTheme((await getSettings()).theme));
  navigator.storage?.persist?.();
  $('settings-btn').onclick = () => route('/settings');
  $('hdr-left').onchange = async (e) => {
    if (e.target.tagName !== 'SELECT') return;
    await setSetting('currentDeck', e.target.value);
    fire();
  };
  if (settings.dailyN === null) {
    document.body.classList.add('onboarding');
    const { render } = await import('./screens/onboarding.js');
    let started = false; // a double tap on 시작하기 must not register the router twice
    await render(view, { done: () => { if (started) return; started = true; document.body.classList.remove('onboarding'); location.hash = '#/decks'; onRoute(show); } });
    return;
  }
  onRoute(show);
}
boot();
