'use client';

/**
 * Single coordinated requestAnimationFrame scheduler across the entire site.
 * Eliminates duplicate RAF loops across Atmosphere, CursorRibbon, ClickEffect, and Audio spectrum,
 * and pauses immediately when the tab is hidden or motion is disabled.
 */
export type RafSubscriber = (now: number, dt: number) => void;

type Entry = {
  cb: RafSubscriber;
  minInterval: number;
  lastCall: number;
};

const subscribers = new Map<string, Entry>();
let frameId = 0;
let lastFrameTime = 0;
let fpsEstimate = 60;
let listenersBound = false;

function isOpeningBusy(): boolean {
  const state = document.documentElement.dataset.opening || '';
  return state === 'pending' || state === 'playing' || state === 'replaying';
}

function canAnimate(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (document.hidden) return false;
  if (isOpeningBusy()) return false;
  if (document.documentElement.dataset.motion === 'off') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

function tick(now: number) {
  frameId = 0;
  if (!subscribers.size || !canAnimate()) {
    lastFrameTime = 0;
    return;
  }
  const rawDt = lastFrameTime ? (now - lastFrameTime) / 1000 : 1 / 60;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  if (lastFrameTime > 0 && rawDt > 0) {
    const inst = Math.min(120, 1 / rawDt);
    fpsEstimate = fpsEstimate * 0.9 + inst * 0.1;
  }
  lastFrameTime = now;

  for (const entry of subscribers.values()) {
    if (entry.minInterval > 0 && now - entry.lastCall < entry.minInterval) continue;
    entry.lastCall = now;
    try {
      entry.cb(now, dt);
    } catch {
      /* Isolate individual canvas subscriber errors. */
    }
  }

  if (subscribers.size && canAnimate()) {
    frameId = window.requestAnimationFrame(tick);
  }
}

function ensureRunning() {
  if (typeof window === 'undefined') return;
  if (!listenersBound) {
    listenersBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (frameId) {
          window.cancelAnimationFrame(frameId);
          frameId = 0;
        }
        lastFrameTime = 0;
      } else if (subscribers.size && !frameId && canAnimate()) {
        frameId = window.requestAnimationFrame(tick);
      }
    });
    const mo = new MutationObserver(() => {
      if (isOpeningBusy()) {
        if (frameId) {
          window.cancelAnimationFrame(frameId);
          frameId = 0;
        }
        lastFrameTime = 0;
      } else if (subscribers.size && !frameId && canAnimate()) {
        frameId = window.requestAnimationFrame(tick);
      }
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-opening', 'data-motion'],
    });
  }
  if (!frameId && subscribers.size && canAnimate()) {
    frameId = window.requestAnimationFrame(tick);
  }
}

export function subscribeRaf(id: string, cb: RafSubscriber, minIntervalMs = 0): () => void {
  subscribers.set(id, { cb, minInterval: minIntervalMs, lastCall: 0 });
  ensureRunning();
  return () => {
    subscribers.delete(id);
    if (!subscribers.size && frameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(frameId);
      frameId = 0;
      lastFrameTime = 0;
    }
  };
}

export function nudgeRaf() {
  ensureRunning();
}

export function getEstimatedFps(): number {
  return Math.round(fpsEstimate);
}
