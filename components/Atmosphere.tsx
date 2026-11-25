'use client';
import {useEffect, useRef} from 'react';

type P = {x: number; y: number; z: number; vx: number; vy: number; r: number; spin: number; phase: number; hue: number};

/**
 * One canvas replaces 18 animated DOM petals: sakura by day, soft fireflies by night.
 * Particles drift on their own and part gently around the pointer.
 */
export function Atmosphere() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const html = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let w = 0, h = 0, frame = 0, last = 0, parts: P[] = [], dark = html.classList.contains('dark');
    const pointer = {x: -999, y: -999};
    const enabled = () => !reduced.matches && html.dataset.motion !== 'off' && !document.hidden;
    const count = () => (innerWidth < 700 ? 12 : 26);
    let seed = 4231;
    const rnd = () => {seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646;};
    const make = (initial: boolean): P => ({
      x: rnd() * w, y: initial ? rnd() * h : -20 - rnd() * 80, z: .45 + rnd() * .75,
      vx: 6 + rnd() * 14, vy: 14 + rnd() * 22, r: 4 + rnd() * 6, spin: (rnd() - .5) * 1.6, phase: rnd() * 6.28, hue: rnd(),
    });
    const resize = () => {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth; h = innerHeight; canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      parts = Array.from({length: count()}, () => make(true));
    };
    const petal = (p: P, t: number) => {
      const tumble = Math.cos(t * p.spin + p.phase);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t * p.spin * .6 + p.phase); ctx.scale(1, .45 + .55 * Math.abs(tumble));
      const s = p.r * p.z;
      const g = ctx.createLinearGradient(-s, -s, s, s);
      g.addColorStop(0, `rgba(255,${210 + p.hue * 20 | 0},${225 + p.hue * 15 | 0},.85)`); g.addColorStop(1, 'rgba(233,150,185,.7)');
      ctx.fillStyle = g; ctx.globalAlpha = .35 + .35 * p.z;
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 1.1, -s * .6, s * .9, s * .8, 0, s); ctx.bezierCurveTo(-s * .9, s * .8, -s * 1.1, -s * .6, 0, -s); ctx.fill();
      ctx.restore();
    };
    const firefly = (p: P, t: number) => {
      const pulse = .35 + .65 * (.5 + .5 * Math.sin(t * 1.3 + p.phase));
      const s = (2.4 + p.r * .35) * p.z;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 6);
      g.addColorStop(0, `rgba(255,236,160,${.85 * pulse})`); g.addColorStop(.4, `rgba(255,205,120,${.25 * pulse})`); g.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, s * 6, 0, 6.283); ctx.fill();
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!enabled()) {if (last) {ctx.clearRect(0, 0, w, h); last = 0;} return;}
      const dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now;
      const t = now / 1000;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        if (dark) {
          p.x += Math.sin(t * .4 + p.phase) * 10 * dt; p.y -= (6 + p.z * 8) * dt;
        } else {
          p.x += (p.vx + Math.sin(t * .8 + p.phase) * 14) * dt * p.z; p.y += p.vy * dt * p.z;
        }
        const dx = p.x - pointer.x, dy = p.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 120 * 120 && d2 > 1) {const d = Math.sqrt(d2), f = (1 - d / 120) * 70 * dt; p.x += dx / d * f; p.y += dy / d * f;}
        if (p.y > h + 24 || p.x > w + 30 || p.y < -30 || p.x < -40) Object.assign(p, make(false), dark ? {y: h + 20, x: rnd() * w} : {});
        dark ? firefly(p, t) : petal(p, t);
      }
    };
    const move = (e: PointerEvent) => {pointer.x = e.clientX; pointer.y = e.clientY;};
    const theme = new MutationObserver(() => {
      const now = html.classList.contains('dark');
      if (now !== dark) {dark = now; parts = Array.from({length: count()}, () => make(true));}
    });
    theme.observe(html, {attributes: true, attributeFilter: ['class']});
    resize(); frame = requestAnimationFrame(draw);
    addEventListener('resize', resize); addEventListener('pointermove', move, {passive: true});
    return () => {cancelAnimationFrame(frame); theme.disconnect(); removeEventListener('resize', resize); removeEventListener('pointermove', move);};
  }, []);
  return <div className="atmosphere" aria-hidden="true"><canvas ref={ref} className="ambient-canvas"/></div>;
}
