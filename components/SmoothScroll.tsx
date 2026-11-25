'use client';
import {useEffect} from 'react';
import Lenis from 'lenis';

/** Inertial scrolling. Pauses itself for the opening, dialogs, the command palette and when motion is off. */
export function SmoothScroll() {
  useEffect(() => {
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let lenis: Lenis | null = null, frame = 0;
    const html = document.documentElement;
    const blocked = () => ['pending', 'playing'].includes(html.dataset.opening || '') || html.dataset.palette === 'open'
      || !!document.querySelector('dialog[open]') || html.dataset.motion === 'off' || reduced.matches;
    const loop = (time: number) => {lenis?.raf(time); frame = requestAnimationFrame(loop);};
    const sync = () => {
      if (!fine.matches || reduced.matches || html.dataset.motion === 'off') {
        if (lenis) {lenis.destroy(); lenis = null; cancelAnimationFrame(frame);}
        return;
      }
      if (!lenis) {
        lenis = new Lenis({lerp: .09, smoothWheel: true, anchors: false});
        // Keep <html> classList dedicated to theme state ('dark') without Lenis helper classes.
        (lenis as unknown as {updateClassName: () => void; cleanUpClassName: () => void}).updateClassName = () => {};
        (lenis as unknown as {cleanUpClassName: () => void}).cleanUpClassName();
        frame = requestAnimationFrame(loop);
      }
      if (blocked()) lenis.stop(); else lenis.start();
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(html, {attributes: true, attributeFilter: ['data-opening', 'data-motion', 'data-palette']});
    const dialogs = new MutationObserver(sync);
    dialogs.observe(document.body, {subtree: true, attributes: true, attributeFilter: ['open']});
    reduced.addEventListener('change', sync); fine.addEventListener('change', sync);
    return () => {
      observer.disconnect(); dialogs.disconnect();
      reduced.removeEventListener('change', sync); fine.removeEventListener('change', sync);
      cancelAnimationFrame(frame); lenis?.destroy();
    };
  }, []);
  return null;
}
