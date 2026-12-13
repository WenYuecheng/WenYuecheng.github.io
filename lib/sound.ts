'use client';
import { PREF_KEYS, readStorage } from './environment';

/**
 * Procedural Web Audio foley synthesizer (page turn, letter unseal, postmark stamp, wind chime, lamp switch).
 * Zero audio file downloads, independent from background <audio id="site-audio">,
 * muted by default ('off'), and active only after explicit user opt-in.
 */
let audioCtx: AudioContext | null = null;

function isSfxActive(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const html = document.documentElement;
  if (html.dataset.sfx !== 'on' && readStorage(PREF_KEYS.sfx) !== 'on') return false;
  if (html.dataset.motion === 'off') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

function getCtx(): AudioContext | null {
  if (!isSfxActive()) return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    channel[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.45));
  }
  return buffer;
}

/** Soft paper rustle when flipping a book page, opening reading drawer, or unfolding a postcard. */
export function sfxPageTurn() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.16);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1250, now);
  filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
  filter.Q.value = 1.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(now);
  src.stop(now + 0.17);
}

/** Warm wax-seal release & crisp envelope paper lift. */
export function sfxUnseal() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  // Subtle wax pop
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.07);
  const popGain = ctx.createGain();
  popGain.gain.setValueAtTime(0.05, now);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(popGain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
  // Follow-up paper slide
  setTimeout(() => sfxPageTurn(), 55);
}

/** Wooden ink-stamp thud when copying email or verifying an OTP code. */
export function sfxStamp() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, now);
  osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.11);
}

/** Delicate glass wind-chime harmonic for wishing tags, bookmarks, or season changes. */
export function sfxWindChime() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [1046.5, 1318.5, 1568.0];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.045);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
    gain.gain.linearRampToValueAtTime(0.026 / (idx + 1), now + idx * 0.045 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + idx * 0.045 + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + idx * 0.045);
    osc.stop(now + idx * 0.045 + 0.58);
  });
}

/** Crisp brass pull-chain click for the study desk lamp. */
export function sfxLampSwitch() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(920, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.03);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.03, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.035);
  osc.connect(filter).connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}
