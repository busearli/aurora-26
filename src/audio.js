// Tarayıcıda üretilen ses: telif dışı yılbaşı şarkıları (Jingle Bells 1857, We Wish You a Merry Christmas, Deck the Halls; halk ezgileri) ve efektler. Kahkaha ve halay: Pixabay lisanslı kayıtlar.
import hohoUrl from './assets/hohoho.mp3';
import halayUrl from './assets/halay.mp3';
let ctx = null;
let master = null;
let muted = false;
let loopTimer = null;
let playing = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ctx.destination);
    setTimeout(loadHoho, 0);
    setTimeout(loadHalay, 0);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, B3: 246.94, C3: 130.81, G3: 196.0, F3: 174.61, D3: 146.83, A3: 220.0, E3: 164.81 };
// [nota, vuruş]
const JINGLE = [
  ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C4', 1.5], ['D4', 0.5], ['E4', 4],
  ['F4', 1], ['F4', 1], ['F4', 1.5], ['F4', 0.5], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 0.5], ['E4', 0.5],
  ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
];
const WISH = [
  ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['A4', 1],
  ['A4', 1], ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['G4', 1],
  ['G4', 1], ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1],
  ['G4', 0.5], ['G4', 0.5], ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 2], ['G4', 1],
];
const DECK = [
  ['G4', 1.5], ['F4', 0.5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
  ['D4', 0.5], ['E4', 0.5], ['F4', 0.5], ['D4', 0.5], ['E4', 1.5], ['D4', 0.5], ['C4', 1], ['B3', 1], ['C4', 2],
  ['G4', 1.5], ['F4', 0.5], ['E4', 1], ['D4', 1], ['C4', 1], ['D4', 1], ['E4', 1], ['C4', 1],
  ['D4', 0.5], ['E4', 0.5], ['F4', 0.5], ['D4', 0.5], ['E4', 1.5], ['D4', 0.5], ['C4', 1], ['B3', 1], ['C4', 2],
];
// her bölümde başka şarkı çalar
const SONGS = [
  { mel: WISH, bass: ['C3', 'F3', 'D3', 'G3', 'E3', 'A3', 'F3', 'G3'], beat: 0.32, bar: 3 },
  { mel: JINGLE, bass: ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'], beat: 0.3, bar: 4 },
  { mel: DECK, bass: ['C3', 'G3', 'C3', 'G3', 'C3', 'G3', 'C3', 'G3'], beat: 0.3, bar: 4 },
];
let songIdx = -1;
let MELODY = JINGLE, BASS = SONGS[1].bass, BEAT = 0.3, BAR = 4;

function tone(freq, t, dur, type = 'triangle', vol = 0.5) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function bell(t) {
  // zil sesi: kısa yüksek gürültü
  const len = 0.06;
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 6000;
  const g = ctx.createGain();
  g.gain.value = 0.25;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

function scheduleLoop() {
  if (!playing || !ctx) return;
  // tarayıcı ilk tıklamaya kadar sesi kilitler: notalar yığılmasın, kilit açılınca başlasın
  if (ctx.state !== 'running') { ctx.resume?.(); loopTimer = setTimeout(scheduleLoop, 300); return; }
  let t = ctx.currentTime + 0.05;
  const start = t;
  for (const [n, b] of MELODY) {
    tone(N[n], t, b * BEAT * 0.95, 'square', 0.18);
    tone(N[n] * 2, t, b * BEAT * 0.6, 'triangle', 0.12);
    t += b * BEAT;
  }
  const total = t - start;
  const bars = Math.floor(total / (BAR * BEAT));
  for (let i = 0; i < bars; i++) {
    const bt = start + i * BAR * BEAT;
    tone(N[BASS[i % BASS.length]], bt, BEAT * 1.6, 'triangle', 0.35);
    tone(N[BASS[i % BASS.length]], bt + 2 * BEAT, BEAT * 0.9, 'triangle', 0.3);
    for (let k = 0; k < BAR * 2; k++) bell(bt + k * BEAT * 0.5);
  }
  loopTimer = setTimeout(scheduleLoop, (total - 0.1) * 1000);
}

export function startMusic() {
  if (!ensure() || playing) return;
  playing = true;
  songIdx = (songIdx + 1) % SONGS.length;
  ({ mel: MELODY, bass: BASS, beat: BEAT, bar: BAR } = SONGS[songIdx]);
  scheduleLoop();
}

export function stopMusic() {
  playing = false;
  halayOn = false;
  clearTimeout(loopTimer);
  clearTimeout(halayTimer);
  if (halaySrc) {
    try { halaySrc.stop(); } catch (e) { /* zaten durdu */ }
    halaySrc = null;
  }
}

// Halay: davul-zurna, bu oyun için yazılmış özgün ezgi (hicaz dizisi, 2/4)
let halayOn = false;
let halayTimer = null;
const Z = { A4: 440, Bb4: 466.16, Cs5: 554.37, D5: 587.33, E5: 659.25, F5: 698.46 };
const HALAY = [
  ['E5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['Cs5', 1], ['D5', 1], ['E5', 2],
  ['D5', 1], ['Cs5', 1], ['Bb4', 1], ['Cs5', 1], ['A4', 4],
  ['A4', 1], ['Cs5', 1], ['D5', 1], ['E5', 1], ['F5', 1], ['E5', 1], ['D5', 2],
  ['Cs5', 1], ['D5', 1], ['Cs5', 1], ['Bb4', 1], ['A4', 4],
];
const E8 = 0.2; // sekizlik süre
function zurna(freq, t, dur) {
  const o = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.value = freq;
  lfo.frequency.value = 6;
  lg.gain.value = freq * 0.012;
  lfo.connect(lg).connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.32, t + 0.02);
  g.gain.setValueAtTime(0.32, t + dur * 0.85);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(f).connect(g).connect(master);
  o.start(t); lfo.start(t);
  o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
}
function davul(t, big) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(big ? 95 : 160, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
  g.gain.setValueAtTime(big ? 1.1 : 0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.25);
  if (!big) bell(t);
}
function halayLoop() {
  if (!halayOn || !ctx) return;
  let t = ctx.currentTime + 0.05;
  const start = t;
  for (const [n, b] of HALAY) { zurna(Z[n], t, b * E8 * 0.95); t += b * E8; }
  const total = t - start;
  // düm . tek . düm düm tek .
  const PAT = [2, 0, 1, 0, 2, 2, 1, 0];
  for (let i = 0; i * E8 < total - 0.01; i++) {
    const p = PAT[i % 8];
    if (p) davul(start + i * E8, p === 2);
  }
  halayTimer = setTimeout(halayLoop, (total - 0.1) * 1000);
}
// Yüklenen telifsiz halay kaydı (Pixabay); yüklenemezse yukarıdaki özgün ezgi çalar
let halayBuf = null;
let halayLoading = null;
let halaySrc = null;
function loadHalay() {
  if (halayBuf || halayLoading || !ctx) return halayLoading;
  halayLoading = fetch(halayUrl)
    .then((r) => r.arrayBuffer())
    .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
    .then((buf) => { halayBuf = buf; })
    .catch(() => {});
  return halayLoading;
}
export function startHalay() {
  if (!ensure()) return;
  playing = false;
  clearTimeout(loopTimer);
  if (halayOn) return;
  halayOn = true;
  if (halayBuf) {
    halaySrc = ctx.createBufferSource();
    halaySrc.buffer = halayBuf;
    const g = ctx.createGain();
    g.gain.value = 1.3;
    halaySrc.connect(g).connect(master);
    halaySrc.start();
  } else halayLoop();
}

export function bonk() {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(520, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.35);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.45);
  tone(1200, t + 0.12, 0.25, 'triangle', 0.2);
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.35;
}
export const isMuted = () => muted;

// Noel Baba kahkahası: Pixabay'den telifsiz kayıt (ilk "ho ho ho" kısmı)
let hohoBuf = null;
let hohoLoading = null;
function loadHoho() {
  if (hohoBuf || hohoLoading || !ctx) return hohoLoading;
  hohoLoading = fetch(hohoUrl)
    .then((r) => r.arrayBuffer())
    .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
    .then((buf) => { hohoBuf = buf; })
    .catch(() => {});
  return hohoLoading;
}
function playHoho() {
  const src = ctx.createBufferSource();
  src.buffer = hohoBuf;
  const g = ctx.createGain();
  g.gain.value = 1.6;
  src.connect(g).connect(master);
  src.start();
}
export function hoho() {
  if (!ensure()) return;
  if (hohoBuf) playHoho();
  else loadHoho()?.then(() => hohoBuf && playHoho());
}

// ilk tıklama ya da tuşta ses kilidi açılır (tarayıcı kuralı)
if (typeof window !== 'undefined') {
  const unlock = () => { if (ctx && ctx.state !== 'running') ctx.resume(); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}
