'use client';
import { useEffect, useState, type ComponentType } from 'react';
import type { GodRaysProps, MeshGradientProps } from '@paper-design/shaders-react';
import type { Season } from '../lib/environment';
import { useEnvironment } from './EnvironmentProvider';

type ShaderBundle = {
  GodRays: ComponentType<GodRaysProps>;
  MeshGradient: ComponentType<MeshGradientProps>;
};

const DAY_SEASON_RAYS: Record<Season, { rays: string[]; bloom: string }> = {
  spring: { rays: ['#fff8ef', '#f6cfd9', '#e9a9b8', '#fde5cb'], bloom: '#ffe9d2' },
  summer: { rays: ['#fffdf4', '#d8f1e5', '#cde6f7', '#faeac6'], bloom: '#eff9ec' },
  autumn: { rays: ['#fff3d9', '#f4cfa4', '#e8b876', '#eab09e'], bloom: '#ffe1b5' },
  winter: { rays: ['#ffffff', '#e6eef9', '#efe7f4', '#fdf4e7'], bloom: '#f2f6ff' },
};

const NIGHT_SEASON_MESH: Record<Season, string[]> = {
  spring: ['#171d38', '#3c2e4f', '#62465f', '#283358'],
  summer: ['#131b36', '#213558', '#42476d', '#1c2a4d'],
  autumn: ['#1b1c34', '#4a334a', '#62465f', '#3d2f42'],
  winter: ['#141a33', '#272f52', '#4c415e', '#1c2544'],
};

/**
 * Optical WebGL shader layer via @paper-design/shaders-react.
 * Active ONLY in 'immersive' motion tier; automatically paused/unmounted in 'lite' and 'static' modes.
 */
export function WebGLAtmosphere() {
  const { dark, season, motionTier } = useEnvironment();
  const [shaders, setShaders] = useState<ShaderBundle | null>(null);
  const [hidden, setHidden] = useState(false);
  const [openingActive, setOpeningActive] = useState(false);
  const [eligible, setEligible] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const isOpening = () =>
      ['pending', 'playing', 'replaying'].includes(html.dataset.opening || '');
    const checkWebGL = () => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return false;
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '';
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(String(renderer))) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    };
    const update = () => {
      setOpeningActive(isOpening());
      setHidden(document.hidden);
      setEligible(window.innerWidth >= 768 && !conn?.saveData && checkWebGL());
    };
    update();
    const mo = new MutationObserver(() => {
      setOpeningActive(isOpening());
    });
    mo.observe(html, { attributes: true, attributeFilter: ['data-opening'] });
    const vis = () => setHidden(document.hidden);
    const res = () => setEligible(window.innerWidth >= 768 && !conn?.saveData && checkWebGL());
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('resize', res);
    return () => {
      mo.disconnect();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', res);
    };
  }, []);

  const active = eligible && motionTier === 'immersive' && !openingActive;

  useEffect(() => {
    if (!active || shaders) return;
    let cancelled = false;
    void import('@paper-design/shaders-react')
      .then(mod => {
        if (!cancelled) setShaders({ GodRays: mod.GodRays, MeshGradient: mod.MeshGradient });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, shaders]);

  if (!active || !shaders || dark === null) return null;
  const speed = hidden ? 0 : dark ? 0.15 : 0.2;
  const { GodRays, MeshGradient } = shaders;
  const dayConfig = DAY_SEASON_RAYS[season];

  return (
    <div className="webgl-atmosphere" aria-hidden="true">
      {dark ? (
        <MeshGradient
          colors={NIGHT_SEASON_MESH[season]}
          distortion={0.58}
          swirl={0.38}
          grainMixer={0.04}
          grainOverlay={0}
          speed={speed}
          minPixelRatio={1}
          maxPixelCount={640 * 360}
          style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }}
        />
      ) : (
        <GodRays
          colors={dayConfig.rays}
          colorBack="#00000000"
          colorBloom={dayConfig.bloom}
          offsetX={0.28}
          offsetY={-0.42}
          density={0.26}
          spotty={0.24}
          midIntensity={0.34}
          midSize={0.22}
          intensity={0.52}
          bloom={0.3}
          speed={speed}
          minPixelRatio={1}
          maxPixelCount={640 * 360}
          style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }}
        />
      )}
    </div>
  );
}
