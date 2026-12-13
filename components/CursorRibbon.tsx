'use client';
import { useEffect, useRef } from 'react';
import { subscribeRaf } from '../lib/raf-hub';

type TrailPoint = { x: number; y: number; life: number };

/**
 * Calligraphic stardust cursor ribbon for fine-pointer desktops.
 * Subscribes to the unified RAF hub ONLY while active trail points exist (zero idle cost).
 */
export function CursorRibbon() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const html = document.documentElement;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const enabled = () =>
      fine.matches &&
      !reduced.matches &&
      html.dataset.motion !== 'off' &&
      html.dataset.motionTier !== 'static' &&
      !document.hidden;

    let points: TrailPoint[] = [];
    let glints: { x: number; y: number; life: number; size: number }[] = [];
    let w = 0;
    let h = 0;
    let unsub: (() => void) | null = null;

    const stopLoop = () => {
      if (unsub) {
        unsub();
        unsub = null;
      }
    };

    const clear = () => {
      stopLoop();
      points = [];
      glints = [];
      ctx.clearRect(0, 0, w, h);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = (_now: number, dt: number) => {
      if (!enabled()) {
        clear();
        return;
      }
      ctx.clearRect(0, 0, w, h);
      points.forEach(p => {
        p.life -= dt * 2.6;
      });
      glints.forEach(g => {
        g.life -= dt * 2.4;
        g.y += dt * 10;
      });
      points = points.filter(p => p.life > 0);
      glints = glints.filter(g => g.life > 0);
      if (points.length < 2 && glints.length === 0) {
        // Do not draw a line from an old resting point when the pointer returns.
        points = [];
        stopLoop();
        return;
      }

      const dark = html.classList.contains('dark');
      const rgb = dark ? '233,169,184' : '192,126,154';
      const gold = dark ? '232,184,118' : '212,162,102';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const next = points[i + 1] ?? b;
        const midX = (b.x + next.x) * 0.5;
        const midY = (b.y + next.y) * 0.5;
        const t = i / points.length;
        const alpha = Math.max(0, b.life) * t * 0.34;
        ctx.beginPath();
        ctx.moveTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
        ctx.quadraticCurveTo(b.x, b.y, midX, midY);
        ctx.strokeStyle = `rgba(${i % 3 === 0 ? gold : rgb}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.7 + t * 2.0;
        ctx.stroke();
      }
      for (const gl of glints) {
        const s = gl.size * gl.life;
        ctx.fillStyle = `rgba(${gold}, ${(gl.life * 0.62).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(gl.x, gl.y - s);
        ctx.quadraticCurveTo(gl.x, gl.y, gl.x + s, gl.y);
        ctx.quadraticCurveTo(gl.x, gl.y, gl.x, gl.y + s);
        ctx.quadraticCurveTo(gl.x, gl.y, gl.x - s, gl.y);
        ctx.quadraticCurveTo(gl.x, gl.y, gl.x, gl.y - s);
        ctx.fill();
      }
      ctx.restore();
    };

    const move = (e: PointerEvent) => {
      if (!enabled() || e.pointerType !== 'mouse') return;
      const lastPt = points[points.length - 1];
      const stepDist = lastPt ? Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) : 99;
      if (stepDist < 3) return;
      points.push({ x: e.clientX, y: e.clientY, life: 1 });
      if (stepDist > 26 && glints.length < 6) {
        glints.push({ x: e.clientX, y: e.clientY, life: 1, size: 3.4 });
      }
      while (points.length > 14) points.shift();
      if (!unsub) unsub = subscribeRaf('cursor-ribbon', draw);
    };

    const sync = () => {
      if (!enabled()) clear();
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    reduced.addEventListener('change', sync);
    fine.addEventListener('change', sync);
    const mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ['data-motion', 'data-motion-tier'] });
    return () => {
      clear();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      reduced.removeEventListener('change', sync);
      fine.removeEventListener('change', sync);
      mo.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="cursor-ribbon" aria-hidden="true" />;
}
