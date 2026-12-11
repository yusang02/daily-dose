import { TTS_LANG } from './config.js';

const synth = () => globalThis.speechSynthesis ?? null;
const lang = (v) => v.lang.replace('_', '-'); // iOS reports en_US in places
const isEn = (v) => lang(v).toLowerCase().startsWith('en');
let voice; // undefined = not chosen yet, null = no voice, language only

// True when an English voice exists. iOS fills getVoices() late, so wait up to 1s for voiceschanged.
export function ttsReady() {
  const s = synth();
  if (!s) return Promise.resolve(false);
  if (s.getVoices().length) return Promise.resolve(s.getVoices().some(isEn));
  return new Promise((resolve) => {
    const finish = () => { s.removeEventListener('voiceschanged', finish); clearTimeout(t); resolve(s.getVoices().some(isEn)); };
    const t = setTimeout(finish, 1000);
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
