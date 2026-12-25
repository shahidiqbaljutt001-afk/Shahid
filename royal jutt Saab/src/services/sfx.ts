let sfxCtx: AudioContext | null = null;
let sfxMuted = false;

export function isSfxMuted(): boolean {
  return sfxMuted;
}

export function setSfxMuted(muted: boolean) {
  sfxMuted = muted;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || sfxMuted) return null;
  if (!sfxCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) sfxCtx = new Ctx();
  }
  if (sfxCtx && sfxCtx.state === 'suspended') {
    sfxCtx.resume().catch(() => {});
  }
  return sfxCtx;
}

export function playToneSfx(freq: number, duration = 0.12, type: OscillatorType = 'triangle', gainPeak = 0.12) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playDiceSfx() {
  playToneSfx(320, 0.06, 'square', 0.06);
  setTimeout(() => playToneSfx(480, 0.07, 'square', 0.06), 60);
  setTimeout(() => playToneSfx(640, 0.1, 'triangle', 0.09), 130);
}

export function playMoveSfx() {
  playToneSfx(520, 0.09, 'sine', 0.1);
}

export function playGiftSfx() {
  playToneSfx(523.25, 0.12, 'triangle', 0.11);
  setTimeout(() => playToneSfx(659.25, 0.12, 'triangle', 0.11), 90);
  setTimeout(() => playToneSfx(783.99, 0.18, 'triangle', 0.12), 180);
  setTimeout(() => playToneSfx(1046.5, 0.25, 'sine', 0.12), 270);
}

export function playWinSfx() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    setTimeout(() => playToneSfx(f, 0.2, 'triangle', 0.13), idx * 95);
  });
}

export function playWheelTickSfx() {
  playToneSfx(740, 0.035, 'triangle', 0.05);
}

export function playLoseSfx() {
  playToneSfx(320, 0.16, 'sine', 0.08);
  setTimeout(() => playToneSfx(240, 0.22, 'sine', 0.08), 140);
}

export function playSlotReelTickSfx() {
  playToneSfx(620, 0.03, 'square', 0.035);
}

export function playSlotStopSfx(colIndex = 0) {
  playToneSfx(260 + colIndex * 65, 0.075, 'triangle', 0.09);
}

export function playJackpotSfx() {
  [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, idx) => {
    setTimeout(() => playToneSfx(f, 0.28, 'triangle', 0.15), idx * 80);
  });
}

export function playCardDealSfx() {
  playToneSfx(880, 0.045, 'triangle', 0.06);
  setTimeout(() => playToneSfx(1120, 0.04, 'sine', 0.05), 35);
}

export function playChipStackSfx() {
  playToneSfx(1420, 0.04, 'sine', 0.07);
  setTimeout(() => playToneSfx(1760, 0.045, 'sine', 0.06), 30);
}

export function playCueStrikeSfx(power = 0.7) {
  const peak = Math.max(0.05, Math.min(0.18, power * 0.16));
  playToneSfx(210 + power * 90, 0.08, 'triangle', peak);
  setTimeout(() => playToneSfx(680, 0.04, 'sine', peak * 0.55), 18);
}

export function playPocketBallSfx() {
  playToneSfx(170, 0.11, 'sine', 0.13);
  setTimeout(() => playToneSfx(120, 0.14, 'triangle', 0.1), 50);
}

export function playCarromStrikeSfx(power = 0.7) {
  const peak = Math.max(0.05, Math.min(0.18, power * 0.16));
  playToneSfx(420, 0.065, 'square', peak * 0.55);
  setTimeout(() => playToneSfx(290, 0.08, 'triangle', peak), 15);
}

export function playChessMoveSfx(isCapture = false) {
  if (isCapture) {
    playToneSfx(280, 0.07, 'square', 0.08);
    setTimeout(() => playToneSfx(410, 0.09, 'triangle', 0.1), 35);
  } else {
    playToneSfx(340, 0.065, 'triangle', 0.09);
  }
}

export function playDominoTapSfx() {
  playToneSfx(940, 0.045, 'square', 0.055);
  setTimeout(() => playToneSfx(640, 0.055, 'triangle', 0.075), 25);
}

export function playLadderClimbSfx() {
  [440, 554, 659, 880].forEach((f, i) => setTimeout(() => playToneSfx(f, 0.09, 'triangle', 0.09), i * 55));
}

export function playSnakeSlideSfx() {
  [660, 520, 390, 260].forEach((f, i) => setTimeout(() => playToneSfx(f, 0.09, 'sawtooth', 0.05), i * 55));
}

export function playCrashTickSfx(mult: number) {
  const freq = Math.min(1300, 340 + mult * 38);
  playToneSfx(freq, 0.04, 'sine', 0.04);
}

export function playCrashBoomSfx() {
  playToneSfx(135, 0.25, 'sawtooth', 0.14);
  setTimeout(() => playToneSfx(88, 0.3, 'triangle', 0.14), 70);
}

export function playRouletteSweepSfx(step = 0) {
  playToneSfx(620 + (step % 8) * 55, 0.035, 'triangle', 0.055);
}
