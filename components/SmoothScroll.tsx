'use client';
import { useEffect } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;

export function getActiveLenis(): Lenis | null {
  return activeLenis;
}

export function smoothScrollTo(
  target: string | number | HTMLElement,
  options?: { offset?: number; immediate?: boolean; duration?: number },
) {
  const still =
    typeof window === 'undefined' ||
    document.documentElement.dataset.motion === 'off' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    options?.immediate;

  if (!still && activeLenis) {
    activeLenis.scrollTo(target, {
      offset: options?.offset ?? -86,
      duration: options?.duration ?? 1.05,
    });
    return;
  }

  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: still ? 'instant' : 'smooth' });
    return;
  }
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  el?.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: 'start' });
}

/**
 * Inertial scrolling coupled directly with GSAP ScrollTrigger.
 * Pauses itself for the opening, dialogs, command palette, reading drawer, and when motion is off.
 */
export function SmoothScroll() {
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lenis: Lenis | null = null;
    const html = document.documentElement;

    const blocked = () =>
      ['pending', 'playing', 'replaying'].includes(html.dataset.opening || '') ||
      html.dataset.palette === 'open' ||
      html.dataset.drawer === 'open' ||
      !!document.querySelector('dialog[open]') ||
      html.dataset.motion === 'off' ||
      reduced.matches;

    const tickerTick = (time: number) => {
      lenis?.raf(time * 1000);
    };

    const sync = () => {
      if (!fine.matches || reduced.matches || html.dataset.motion === 'off') {
        if (lenis) {
          gsap.ticker.remove(tickerTick);
          lenis.destroy();
          lenis = null;
          activeLenis = null;
        }
        return;
      }
      if (!lenis) {
        lenis = new Lenis({ lerp: 0.095, smoothWheel: true, anchors: false });
        // Keep <html> classList dedicated strictly to 'dark' without Lenis helper classes.
        (lenis as unknown as { updateClassName: () => void; cleanUpClassName: () => void }).updateClassName =
          () => {};
        (lenis as unknown as { cleanUpClassName: () => void }).cleanUpClassName();
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(tickerTick);
        gsap.ticker.lagSmoothing(0);
        activeLenis = lenis;
      }
      if (blocked()) lenis.stop();
      else lenis.start();
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(html, {
      attributes: true,
      attributeFilter: ['data-opening', 'data-motion', 'data-palette', 'data-drawer'],
    });
    const dialogs = new MutationObserver(sync);
    dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    reduced.addEventListener('change', sync);
    fine.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      dialogs.disconnect();
      reduced.removeEventListener('change', sync);
      fine.removeEventListener('change', sync);
      gsap.ticker.remove(tickerTick);
      lenis?.destroy();
      activeLenis = null;
    };
  }, []);
  return null;
}
