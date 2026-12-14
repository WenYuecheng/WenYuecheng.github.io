'use client';
/**
 * Progressive-enhancement controllers. They never change the DOM structure: they only toggle
 * data attributes / CSS variables on existing elements, so server HTML stays fully visible
 * without JavaScript and every existing selector keeps working.
 */
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';

const motionOn = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off';
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

const SPOT = '.reading-card,.project-card,.photo-print-card,.postage-stamp-card,.interest-card,.update-card,.pinned-note,.feature-card,.contact-cards>.glass,.guestbook-invitation';
const TILT = '.project-card,.photo-print-card';
const MAGNET = '.portrait-socials a,.portrait-socials button,.hero-actions .button,.home-invitation .button';
const REVEAL = '.reading-card,.update-card,.project-card,.interest-card,.pinned-note,.feature-card,.journal-section-heading,.contact-cards>*,.education-card,.home-invitation,.walkthrough,.detail-section';

/** Pointer-driven spotlight, 3D tilt and magnetic pull via event delegation (no React renders). */
export function PointerFx() {
  useEffect(() => {
    if (!finePointer()) return;
    let frame = 0, pending: PointerEvent | null = null;
    const apply = () => {
      frame = 0;
      const event = pending; pending = null;
      if (!event || !motionOn()) return;
      const target = event.target instanceof Element ? event.target : null;
      const spot = target?.closest<HTMLElement>(SPOT);
      if (spot) {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty('--mx', `${event.clientX - r.left}px`);
        spot.style.setProperty('--my', `${event.clientY - r.top}px`);
        spot.dataset.spot = 'on';
        const tilt = spot.matches(TILT) ? spot : null;
        if (tilt) {
          const px = (event.clientX - r.left) / r.width - .5, py = (event.clientY - r.top) / r.height - .5;
          tilt.style.setProperty('--tilt-x', `${(-py * 3.2).toFixed(2)}deg`);
          tilt.style.setProperty('--tilt-y', `${(px * 3.8).toFixed(2)}deg`);
        }
      }
      const magnet = target?.closest<HTMLElement>(MAGNET);
      if (magnet) {
        const r = magnet.getBoundingClientRect();
        const dx = (event.clientX - (r.left + r.width / 2)) / r.width, dy = (event.clientY - (r.top + r.height / 2)) / r.height;
        magnet.style.setProperty('--mgx', `${(dx * 7).toFixed(1)}px`);
        magnet.style.setProperty('--mgy', `${(dy * 6).toFixed(1)}px`);
      }
    };
    const move = (event: PointerEvent) => {pending = event; if (!frame) frame = requestAnimationFrame(apply);};
    const leave = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const spot = target?.closest<HTMLElement>(SPOT);
      if (spot && !spot.contains(event.relatedTarget as Node | null)) {
        delete spot.dataset.spot; spot.style.removeProperty('--tilt-x'); spot.style.removeProperty('--tilt-y');
      }
      const magnet = target?.closest<HTMLElement>(MAGNET);
      if (magnet && !magnet.contains(event.relatedTarget as Node | null)) {magnet.style.removeProperty('--mgx'); magnet.style.removeProperty('--mgy');}
    };
    document.addEventListener('pointermove', move, {passive: true});
    document.addEventListener('pointerout', leave, {passive: true});
    return () => {document.removeEventListener('pointermove', move); document.removeEventListener('pointerout', leave); cancelAnimationFrame(frame);};
  }, []);
  return null;
}

/** Soft scroll-in for cards. Only below-the-fold elements are hidden, and only once JS has run. */
export function RevealFx() {
  const pathname = usePathname();
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        io.unobserve(el);
        requestAnimationFrame(() => {el.dataset.rv = 'in';});
      }
    }, {rootMargin: '0px 0px -8% 0px', threshold: .08});
    const scan = () => {
      const on = motionOn();
      document.querySelectorAll<HTMLElement>(REVEAL).forEach(el => {
        if (seen.has(el)) return;
        seen.add(el);
        if (!on) return;
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight * .96) return; // already on screen: never flash
        const siblings = el.parentElement ? [...el.parentElement.children] : [];
        el.style.setProperty('--rv-delay', `${Math.min(5, Math.max(0, siblings.indexOf(el))) * 70}ms`);
        el.dataset.rv = 'wait';
        io.observe(el);
      });
    };
    scan();
    const root = document.querySelector('.site-experience') ?? document.body;
    let timer = 0;
    const mo = new MutationObserver(() => {clearTimeout(timer); timer = window.setTimeout(scan, 60);});
    mo.observe(root, {childList: true, subtree: true});
    return () => {clearTimeout(timer); mo.disconnect(); io.disconnect();
      document.querySelectorAll<HTMLElement>('[data-rv=wait]').forEach(el => {el.dataset.rv = 'in';});};
  }, [pathname]);
  return null;
}

/** Scroll position as CSS variables (hero parallax) plus a slim progress bar. */
export function ScrollFx() {
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('.scroll-progress-bar');
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      bar?.style.setProperty('--scroll-progress', String(max > 0 ? Math.min(1, scrollY / max) : 0));
      document.documentElement.style.setProperty('--hero-p', String(Math.max(0, Math.min(1, scrollY / Math.max(1, innerHeight)))));
    };
    const schedule = () => {if (!frame) frame = requestAnimationFrame(update);};
    update();
    addEventListener('scroll', schedule, {passive: true}); addEventListener('resize', schedule);
    return () => {removeEventListener('scroll', schedule); removeEventListener('resize', schedule); cancelAnimationFrame(frame);};
  }, []);
  return <div className="scroll-progress-bar" aria-hidden="true"/>;
}

/** Counts academic figures up once they enter the viewport; the final text is already in the HTML. */
export function TickerFx() {
  const pathname = usePathname();
  useEffect(() => {
    const done = new WeakSet<Element>();
    const run = (el: HTMLElement) => {
      const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.nodeValue || ''));
      const match = node?.nodeValue?.match(/\d+(?:\.\d+)?/);
      if (!node || !match) return;
      const final = node.nodeValue!, target = Number(match[0]), decimals = (match[0].split('.')[1] || '').length;
      const start = performance.now(), duration = 1100;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - p, 3);
        node.nodeValue = p >= 1 ? final : final.replace(match[0], (target * eased).toFixed(decimals));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting || done.has(entry.target)) return;
      done.add(entry.target); io.unobserve(entry.target);
      if (motionOn()) run(entry.target as HTMLElement);
    }), {threshold: .6});
    const scan = () => document.querySelectorAll<HTMLElement>('.academic-metrics strong').forEach(el => {if (!done.has(el)) io.observe(el);});
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.querySelector('.site-experience') ?? document.body, {childList: true, subtree: true});
    return () => {mo.disconnect(); io.disconnect();};
  }, [pathname]);
  return null;
}
