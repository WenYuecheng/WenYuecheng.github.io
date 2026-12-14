'use client';
import { useEffect, useRef } from 'react';
import { subscribeRaf } from '../lib/raf-hub';
import type { MotionTier, Season } from '../lib/environment';

type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  phase: number;
  hue: number;
  kind: number;
  plane: 0 | 1 | 2; // 0 far motes, 1 mid seasonal motifs, 2 edge-framed soft bokeh
};

type Meteor = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
};

/**
 * Seasonal × Day/Night single-canvas atmosphere driven by the unified RAF hub:
 * - Spring: sakura petals by day; petals + fireflies + starlight by night
 * - Summer: green leaves & sun-motes by day; fireflies & shooting meteors by night
 * - Autumn: ginkgo & crimson maple leaves by day; lantern embers & leaves by night
 * - Winter: soft snowflakes & frost mist by day; snow & warm hearth bokeh by night
 */
export function Atmosphere() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const html = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let w = 0;
    let h = 0;
    let parts: Particle[] = [];
    let meteors: Meteor[] = [];
    let meteorCooldown = 4.5;

    let dark = html.classList.contains('dark');
    let season: Season = (html.dataset.season as Season) || 'spring';
    let tier: MotionTier = (html.dataset.motionTier as MotionTier) || 'immersive';
    const pointer = { x: -999, y: -999, vx: 0, vy: 0 };

    let seed = 4231;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const enabled = () =>
      !reduced.matches && html.dataset.motion !== 'off' && tier !== 'static' && !document.hidden;

    const makeParticle = (initial: boolean, plane: Particle['plane'] = 1, index = 0): Particle => {
      const kind = rnd() > 0.62 ? 1 : 0;
      const upward = dark && (season === 'summer' || (season === 'spring' && kind === 0));
      const p: Particle = {
        x: rnd() * Math.max(320, w),
        y: initial ? rnd() * Math.max(320, h) : upward ? h + 6 + rnd() * 20 : -6 - rnd() * 26,
        z: 0.45 + rnd() * 0.75,
        vx: season === 'winter' ? -4 + rnd() * 12 : 6 + rnd() * 15,
        vy: season === 'winter' ? 16 + rnd() * 20 : 14 + rnd() * 22,
        r: 4 + rnd() * 5.8,
        spin: (rnd() - 0.5) * 1.7,
        phase: rnd() * Math.PI * 2,
        hue: rnd(),
        kind,
        plane,
      };
      if (plane === 2) {
        p.x = Math.max(320, w) * ((index % 2 ? 0.83 : 0.03) + rnd() * 0.14);
        p.z = 1.45 + rnd() * 0.35;
        p.r = 12 + rnd() * 10;
      } else if (plane === 0) {
        p.z = 0.35 + rnd() * 0.25;
        p.r = 1.8 + rnd() * 1.8;
      }
      return p;
    };

    const rebuild = () => {
      const mobile = window.innerWidth < 768;
      // Preserve the full seasonal field. Depth effects never replace petals, leaves or snow.
      parts = Array.from({ length: mobile ? 14 : 30 }, () => makeParticle(true));
      for (let i = 0; i < (mobile ? 6 : 10); i++) parts.push(makeParticle(true, 0));
      for (let i = 0; i < (mobile ? 2 : 4); i++) parts.push(makeParticle(true, 2, i));
      meteors = [];
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      rebuild();
    };

    const drawSakura = (p: Particle, t: number, nightTint: boolean) => {
      const tumble = Math.cos(t * p.spin + p.phase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * p.spin * 0.6 + p.phase);
      ctx.scale(1, 0.45 + 0.55 * Math.abs(tumble));
      const s = p.r * p.z;
      const g = ctx.createLinearGradient(-s, -s, s, s);
      if (nightTint) {
        g.addColorStop(0, 'rgba(244, 198, 216, 0.72)');
        g.addColorStop(1, 'rgba(182, 132, 168, 0.52)');
      } else {
        g.addColorStop(0, `rgba(255, ${(212 + p.hue * 18) | 0}, ${(224 + p.hue * 16) | 0}, 0.86)`);
        g.addColorStop(1, 'rgba(233, 169, 184, 0.72)');
      }
      ctx.fillStyle = g;
      ctx.globalAlpha = (nightTint ? 0.28 : 0.38) + 0.34 * p.z;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 1.1, -s * 0.6, s * 0.9, s * 0.8, 0, s);
      ctx.bezierCurveTo(-s * 0.9, s * 0.8, -s * 1.1, -s * 0.6, 0, -s);
      ctx.fill();
      ctx.restore();
    };

    const drawSummerLeaf = (p: Particle, t: number) => {
      if (p.kind === 1) {
        // Warm golden sun-mote
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.6 + p.phase));
        const r = (2 + p.r * 0.32) * p.z;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.5);
        g.addColorStop(0, `rgba(255, 245, 200, ${0.62 * pulse})`);
        g.addColorStop(1, 'rgba(255, 235, 175, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 4.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const tumble = Math.cos(t * p.spin + p.phase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * p.spin * 0.5 + p.phase);
      ctx.scale(1, 0.5 + 0.5 * Math.abs(tumble));
      const s = p.r * p.z * 1.08;
      ctx.fillStyle = p.hue > 0.5 ? 'rgba(134, 188, 142, 0.68)' : 'rgba(164, 208, 152, 0.64)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.2);
      ctx.quadraticCurveTo(s * 0.95, 0, 0, s * 1.2);
      ctx.quadraticCurveTo(-s * 0.95, 0, 0, -s * 1.2);
      ctx.fill();
      ctx.restore();
    };

    const drawAutumnLeaf = (p: Particle, t: number, night: boolean) => {
      if (night && p.kind === 1) {
        drawFirefly(p, t, true);
        return;
      }
      const tumble = Math.cos(t * p.spin + p.phase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * p.spin * 0.55 + p.phase);
      ctx.scale(1, 0.48 + 0.52 * Math.abs(tumble));
      const s = p.r * p.z * 1.15;
      const isGinkgo = p.hue > 0.42;
      ctx.globalAlpha = (night ? 0.36 : 0.52) + 0.3 * p.z;
      if (isGinkgo) {
        // Golden ginkgo fan leaf (#E8B876)
        ctx.fillStyle = night ? '#d9a45f' : '#e8b876';
        ctx.beginPath();
        ctx.moveTo(0, s * 0.9);
        ctx.lineTo(-s * 1.05, -s * 0.45);
        ctx.arc(0, -s * 0.25, s * 1.08, Math.PI * 1.08, Math.PI * 1.92, false);
        ctx.closePath();
        ctx.fill();
      } else {
        // Warm crimson-amber maple leaf
        ctx.fillStyle = night ? '#c46a5a' : '#d8745c';
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.15);
        ctx.lineTo(s * 0.42, -s * 0.35);
        ctx.lineTo(s * 1.05, -s * 0.2);
        ctx.lineTo(s * 0.45, s * 0.35);
        ctx.lineTo(s * 0.65, s * 0.95);
        ctx.lineTo(0, s * 0.55);
        ctx.lineTo(-s * 0.65, s * 0.95);
        ctx.lineTo(-s * 0.45, s * 0.35);
        ctx.lineTo(-s * 1.05, -s * 0.2);
        ctx.lineTo(-s * 0.42, -s * 0.35);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    const drawSnow = (p: Particle, t: number, night: boolean) => {
      if (night && p.kind === 1 && p.hue > 0.55) {
        // Warm indoor hearthlight bokeh
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.9 + p.phase));
        const r = (4 + p.r * 0.7) * p.z;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.5);
        g.addColorStop(0, `rgba(232, 184, 118, ${0.32 * pulse})`);
        g.addColorStop(1, 'rgba(232, 184, 118, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const s = (1.8 + p.r * 0.42) * p.z;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 2.4);
      const alpha = (night ? 0.78 : 0.72) * (0.45 + 0.5 * p.z);
      g.addColorStop(0, `rgba(255, 252, 250, ${alpha})`);
      g.addColorStop(0.55, `rgba(226, 236, 252, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(226, 236, 252, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s * 2.4, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawFirefly = (p: Particle, t: number, amber = false) => {
      const audioBoost = Number(html.style.getPropertyValue('--audio-level') || '0') * 0.35;
      const pulse = Math.min(1, 0.35 + audioBoost + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.35 + p.phase)));
      const s = (2.3 + p.r * 0.34) * p.z;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 6);
      if (amber) {
        g.addColorStop(0, `rgba(245, 196, 128, ${0.86 * pulse})`);
        g.addColorStop(0.4, `rgba(232, 162, 94, ${0.26 * pulse})`);
        g.addColorStop(1, 'rgba(232, 162, 94, 0)');
      } else {
        g.addColorStop(0, `rgba(255, 238, 168, ${0.88 * pulse})`);
        g.addColorStop(0.4, `rgba(232, 184, 118, ${0.26 * pulse})`);
        g.addColorStop(1, 'rgba(232, 184, 118, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s * 6, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawEdgeBokeh = (p: Particle, t: number) => {
      const pulse = 0.55 + 0.45 * Math.sin(t * 0.8 + p.phase);
      const rad = p.r * p.z * 1.45;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      const color =
        season === 'spring'
          ? '244, 192, 206'
          : season === 'summer'
            ? dark
              ? '255, 224, 148'
              : '176, 226, 198'
            : season === 'autumn'
              ? '236, 184, 114'
              : dark
                ? '232, 184, 118'
                : '214, 230, 252';
      g.addColorStop(0, `rgba(${color}, ${(0.16 * pulse).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(${color}, ${(0.06 * pulse).toFixed(3)})`);
      g.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawCrystalSnow = (p: Particle, t: number, night: boolean) => {
      const s = p.r * p.z * 0.95;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * p.spin * 0.35 + p.phase);
      ctx.strokeStyle = night ? 'rgba(236, 244, 255, 0.78)' : 'rgba(240, 248, 255, 0.82)';
      ctx.lineWidth = Math.max(0.85, s * 0.16);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.lineTo(s, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    const unsubscribe = subscribeRaf('atmosphere', (now, dt) => {
      if (!enabled()) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      const t = now / 1000;
      const audioLevel = Number(html.style.getPropertyValue('--audio-level') || '0');
      const speedMul = 1 + audioLevel * 0.28;
      pointer.vx *= Math.pow(0.08, dt);
      pointer.vy *= Math.pow(0.08, dt);
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const upward =
          dark && (season === 'summer' || (season === 'spring' && p.kind === 0));
        if (upward) {
          p.x += Math.sin(t * 0.45 + p.phase) * 11 * dt;
          p.y -= (6 + p.z * 8.5) * dt * speedMul;
        } else if (season === 'winter') {
          p.x += (p.vx * 0.4 + Math.sin(t * 0.65 + p.phase) * 10) * dt * p.z;
          p.y += p.vy * 0.78 * dt * p.z;
        } else {
          p.x += (p.vx + Math.sin(t * 0.8 + p.phase) * 14) * dt * p.z * speedMul;
          p.y += p.vy * dt * p.z * speedMul;
        }

        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 145 * 145 && d2 > 1) {
          const d = Math.sqrt(d2);
          const influence = 1 - d / 145;
          const push = influence * 68 * dt;
          // Radial scatter + subtle cursor slipstream wake
          p.x += ((dx / d) * push) + pointer.vx * influence * 0.14 * dt;
          p.y += ((dy / d) * push) + pointer.vy * influence * 0.14 * dt;
        }

        if (p.y > h + 32 || p.x > w + 40 || p.y < -40 || p.x < -48) {
          Object.assign(p, makeParticle(false, p.plane, i));
        }

        if (p.plane === 2) {
          drawEdgeBokeh(p, t);
          continue;
        }
        if (p.plane === 0) {
          const dotAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.4 + p.phase));
          ctx.fillStyle = dark
            ? `rgba(255, 244, 218, ${dotAlpha.toFixed(3)})`
            : `rgba(255, 250, 240, ${(dotAlpha * 1.1).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * p.z, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (season === 'spring') {
          if (dark) {
            if (p.kind === 0) drawFirefly(p, t);
            else drawSakura(p, t, true);
          } else {
            drawSakura(p, t, false);
          }
        } else if (season === 'summer') {
          if (dark) drawFirefly(p, t);
          else drawSummerLeaf(p, t);
        } else if (season === 'autumn') {
          drawAutumnLeaf(p, t, dark);
        } else {
          drawSnow(p, t, dark);
          if (p.kind === 0 && p.hue > 0.55) drawCrystalSnow(p, t, dark);
        }
      }

      // Night shooting meteors (sparse poetic cadence)
      if (dark) {
        meteorCooldown -= dt;
        if (meteorCooldown <= 0 && meteors.length < 2) {
          meteorCooldown = season === 'summer' ? 3.8 + rnd() * 4.5 : 7.5 + rnd() * 7;
          meteors.push({
            x: w * (0.2 + rnd() * 0.65),
            y: h * (0.04 + rnd() * 0.24),
            vx: -240 - rnd() * 140,
            vy: 110 + rnd() * 80,
            life: 0,
            maxLife: 0.65 + rnd() * 0.35,
          });
        }
        meteors = meteors.filter(m => m.life < m.maxLife);
        for (const m of meteors) {
          m.life += dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          const prog = m.life / m.maxLife;
          const alpha = Math.sin(prog * Math.PI) * 0.72;
          const tailX = m.x - m.vx * 0.16;
          const tailY = m.y - m.vy * 0.16;
          const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
          g.addColorStop(0, `rgba(255, 248, 230, ${alpha})`);
          g.addColorStop(0.4, `rgba(233, 169, 184, ${alpha * 0.45})`);
          g.addColorStop(1, 'rgba(255, 248, 230, 0)');
          ctx.save();
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
          ctx.fillStyle = `rgba(255, 252, 240, ${alpha})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    });

    let lastPtrTime = performance.now();
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dtMs = Math.max(8, now - lastPtrTime);
      if (pointer.x > -500) {
        const vx = ((e.clientX - pointer.x) / dtMs) * 1000;
        const vy = ((e.clientY - pointer.y) / dtMs) * 1000;
        pointer.vx = Math.max(-600, Math.min(600, pointer.vx * 0.4 + vx * 0.6));
        pointer.vy = Math.max(-600, Math.min(600, pointer.vy * 0.4 + vy * 0.6));
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      lastPtrTime = now;
    };

    const observer = new MutationObserver(() => {
      const nextDark = html.classList.contains('dark');
      const nextSeason = ((html.dataset.season as Season) || 'spring');
      const nextTier = ((html.dataset.motionTier as MotionTier) || 'immersive');
      if (nextDark !== dark || nextSeason !== season || nextTier !== tier) {
        dark = nextDark;
        season = nextSeason;
        tier = nextTier;
        if (!enabled()) ctx.clearRect(0, 0, w, h);
        else rebuild();
      }
    });
    observer.observe(html, {
      attributes: true,
      attributeFilter: ['class', 'data-season', 'data-motion-tier', 'data-motion'],
    });

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      unsubscribe();
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div className="atmosphere" aria-hidden="true">
      <canvas ref={ref} className="ambient-canvas" />
    </div>
  );
}
