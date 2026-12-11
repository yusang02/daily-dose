// Hash routes: #/study, #/study/run/:kind, #/quiz, #/quiz/run/:kind, #/decks, #/settings
const KINDS = ['dose', 'wrong', 'starred'];
let handler = () => {};

export function parse(hash) {
  const [tab, run, kind] = hash.replace(/^#\/?/, '').split('/');
  if (tab === 'settings') return { path: '/settings', params: {} };
  if (['study', 'quiz'].includes(tab) && run === 'run' && KINDS.includes(kind)) return { path: `/${tab}/run/${kind}`, params: { kind } };
  if (['study', 'quiz', 'decks'].includes(tab)) return { path: `/${tab}`, params: {} };
  return { path: '/study', params: {} };
}
export const route = (path) => { location.hash = `#${path}`; };
export function onRoute(h) {
  handler = h;
  addEventListener('hashchange', fire);
  fire();
}
export function fire() { const { path, params } = parse(location.hash); return handler(path, params); }
