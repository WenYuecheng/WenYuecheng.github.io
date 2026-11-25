'use client';
import {toast} from 'sonner';

const motionOn = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off';

/** A restrained pastel petal-and-gold burst. Loaded on demand; silent when motion is off. */
export async function celebrate(origin: {x: number; y: number} = {x: .5, y: .62}) {
  if (!motionOn()) return;
  const {default: confetti} = await import('canvas-confetti');
  const dark = document.documentElement.classList.contains('dark');
  confetti({
    particleCount: 38, spread: 70, startVelocity: 22, gravity: .8, ticks: 160, scalar: .85, origin, disableForReducedMotion: true,
    colors: dark ? ['#f1cde4', '#c9b6ff', '#ffe0a8', '#9fc4ff'] : ['#f6c3d4', '#e9a0bb', '#ffd9a6', '#d6c6f0'],
    shapes: ['circle'],
  });
}

export const say = (message: string) => {toast(message, {duration: 2600});};
