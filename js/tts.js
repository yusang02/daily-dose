import { TTS_LANG, TTS_WAIT_MS } from './config.js';

const synth = () => globalThis.speechSynthesis ?? null;
const lang = (v) => v.lang.replace('_', '-'); // iOS reports en_US in places
const isEn = (v) => lang(v).toLowerCase().startsWith('en');
let voice; // undefined = not chosen yet, null = no voice, language only

// True when an English voice exists. iOS fills getVoices() late, so wait up to TTS_WAIT_MS for voiceschanged.
let ready; // one probe per page load, so a voiceless engine costs the wait only once
export const ttsReady = () => (ready ??= probe());

function probe() {
  const s = synth();
  if (!s) return Promise.resolve(false);
  if (s.getVoices().length) return Promise.resolve(s.getVoices().some(isEn));
  return new Promise((resolve) => {
    const finish = () => { s.removeEventListener('voiceschanged', finish); clearTimeout(t); resolve(s.getVoices().some(isEn)); };
    const t = setTimeout(finish, TTS_WAIT_MS);
    s.addEventListener('voiceschanged', finish);
  });
}

export function speak(text) {
  const s = synth();
  if (!s || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const voices = s.getVoices();
    if (voice === undefined && voices.length) voice = voices.find((v) => lang(v) === TTS_LANG && v.localService) ?? voices.find(isEn) ?? null;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = TTS_LANG;
    if (voice) u.voice = voice;
    s.speak(u);
  } catch { /* speech is optional: never break the card */ }
}
