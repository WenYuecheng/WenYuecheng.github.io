'use client';
/** Ripple primitive adapted from XinghuisamaBlogs (CC BY-NC 4.0); enhanced with layered watercolor rings & petal sparks. */
import {useEffect, useRef} from 'react';

type Spark = {angle: number; speed: number; size: number; tilt: number};
type Ripple = {x: number; y: number; start: number; sparks: Spark[]};

export function ClickEffect() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let ripples: Ripple[] = [];
    let frame = 0;
    let width = 0;
    let height = 0;
    const enabled = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      ripples = [];
      context.clearRect(0, 0, width, height);
    };
    const resize = () => {
      width = innerWidth;
      height = innerHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const draw = (now: number) => {
      frame = 0;
      context.clearRect(0, 0, width, height);
      if (!enabled()) {
        ripples = [];
        return;
      }
      ripples = ripples.filter(r => now - r.start < 850);
      const dark = document.documentElement.classList.contains('dark');
      const color = dark ? '169,190,255' : '184,121,158';
      const accent = dark ? '255,224,168' : '212,166,127';
      for (const ripple of ripples) {
        const progress = Math.max(0, (now - ripple.start) / 850);
        const eased = 1 - Math.pow(1 - progress, 3);
        const radius = eased * 64;
        const alpha = (1 - progress) * 0.68;
        context.save();
        context.shadowBlur = 12;
        context.shadowColor = `rgba(${color},.42)`;
        context.beginPath();
        context.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
        context.strokeStyle = `rgba(${color},${alpha})`;
        context.lineWidth = 1.6;
        context.stroke();
        if (progress > 0.08) {
          const innerR = (1 - Math.pow(1 - Math.min(1, progress * 1.15), 3)) * 40;
          context.beginPath();
          context.arc(ripple.x, ripple.y, innerR, 0, Math.PI * 2);
          context.strokeStyle = `rgba(${accent},${alpha * 0.55})`;
          context.lineWidth = 1;
          context.stroke();
        }
        context.beginPath();
        context.arc(ripple.x, ripple.y, radius * 0.46, 0, Math.PI * 2);
        context.fillStyle = `rgba(${color},${alpha * 0.12})`;
        context.fill();
        context.shadowBlur = 0;
        for (const spark of ripple.sparks) {
          const dist = eased * spark.speed;
          const sx = ripple.x + Math.cos(spark.angle) * dist;
          const sy = ripple.y + Math.sin(spark.angle) * dist + progress * 8;
          context.save();
          context.translate(sx, sy);
          context.rotate(spark.tilt + progress * 1.4);
          context.fillStyle = `rgba(${accent},${alpha * 0.85})`;
          context.beginPath();
          context.ellipse(0, 0, spark.size, spark.size * 0.55, 0, 0, Math.PI * 2);
          context.fill();
          context.restore();
        }
        context.restore();
      }
      if (ripples.length) frame = requestAnimationFrame(draw);
    };
    const click = (event: PointerEvent) => {
      if (!enabled() || event.button !== 0 || !event.isPrimary) return;
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
      const base = Math.random() * Math.PI * 2;
      const sparks: Spark[] = Array.from({length: 5}, (_, i) => ({
        angle: base + (i * Math.PI * 2) / 5 + (Math.random() - 0.5) * 0.35,
        speed: 26 + Math.random() * 24,
        size: 2.1 + Math.random() * 1.6,
        tilt: Math.random() * Math.PI,
      }));
      ripples.push({x: event.clientX, y: event.clientY, start: performance.now(), sparks});
      if (ripples.length > 12) ripples.shift();
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const preference = () => {if (!enabled()) clear();};
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', click, {passive: true});
    reduced.addEventListener('change', preference);
    const observer = new MutationObserver(preference);
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ['data-motion']});
    return () => {
      clear();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', click);
      reduced.removeEventListener('change', preference);
      observer.disconnect();
    };
  }, []);
  return <canvas className="click-effects" ref={canvasRef} aria-hidden="true" />;
}
