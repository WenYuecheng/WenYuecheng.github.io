'use client';
import {useEffect, useRef} from 'react';

type TrailPoint = {x: number; y: number; life: number};

/**
 * Calligraphic stardust cursor ribbon for fine-pointer desktops.
 * Independent from .click-effects; automatically stops drawing when idle or motion is off.
 */
export function CursorRibbon() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const html = document.documentElement;
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const enabled = () => fine.matches && !reduced.matches && html.dataset.motion !== 'off' && !document.hidden;

    let points: TrailPoint[] = [];
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = 0;

    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      points = [];
      ctx.clearRect(0, 0, w, h);
    };

    const resize = () => {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth;
      h = innerHeight;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const draw = (now: number) => {
      frame = 0;
      if (!enabled()) {clear(); return;}
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      ctx.clearRect(0, 0, w, h);

      points.forEach(p => {p.life -= dt * 2.2;});
      points = points.filter(p => p.life > 0);
      if (points.length < 2) {
        if (points.length) frame = requestAnimationFrame(draw);
        else last = 0;
        return;
      }

      const dark = html.classList.contains('dark');
      const rgb = dark ? '220,192,248' : '202,138,162';
      const gold = dark ? '255,224,168' : '218,168,120';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const t = i / points.length;
        const alpha = Math.max(0, b.life) * t * 0.36;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(${i % 3 === 0 ? gold : rgb}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.8 + t * 2.4;
        ctx.stroke();
      }
      const head = points[points.length - 1];
      if (head && head.life > 0.25) {
        const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 9);
        g.addColorStop(0, `rgba(${gold}, ${(head.life * 0.42).toFixed(3)})`);
        g.addColorStop(1, `rgba(${gold}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      frame = requestAnimationFrame(draw);
    };

    const move = (e: PointerEvent) => {
      if (!enabled() || e.pointerType !== 'mouse') return;
      const lastPt = points[points.length - 1];
      if (lastPt && Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) < 3) return;
      points.push({x: e.clientX, y: e.clientY, life: 1});
      if (points.length > 18) points.shift();
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const sync = () => {if (!enabled()) clear();};
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, {passive: true});
    reduced.addEventListener('change', sync);
    fine.addEventListener('change', sync);
    const mo = new MutationObserver(sync);
    mo.observe(html, {attributes: true, attributeFilter: ['data-motion']});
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
