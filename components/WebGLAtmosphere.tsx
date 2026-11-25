'use client';
import {useEffect, useState, type ComponentType} from 'react';
import type {GodRaysProps, MeshGradientProps} from '@paper-design/shaders-react';
import {useMotionEnabled} from './motion/MotionProvider';

type ShaderBundle = {
  GodRays: ComponentType<GodRaysProps>;
  MeshGradient: ComponentType<MeshGradientProps>;
};

const DAY_RAYS = ['#fff2cb', '#f7d2df', '#e5dbf9', '#fde2c4'];
const NIGHT_MESH = ['#211a36', '#45315f', '#6b497c', '#263659'];

/**
 * Optical WebGL shader layer via @paper-design/shaders-react.
 * Uses GodRays in day mode and MeshGradient in night mode; skips itself cleanly on
 * mobile viewports, saveData, reduced motion, motion-off, or when WebGL is unavailable.
 */
export function WebGLAtmosphere() {
  const motion = useMotionEnabled();
  const [shaders, setShaders] = useState<ShaderBundle | null>(null);
  const [dark, setDark] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [openingActive, setOpeningActive] = useState(false);
  const [eligible, setEligible] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const conn = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection;
    const isOpening = () => html.dataset.opening === 'pending' || html.dataset.opening === 'playing';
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
      setDark(html.classList.contains('dark'));
      setOpeningActive(isOpening());
      setHidden(document.hidden);
      setEligible(innerWidth >= 680 && !conn?.saveData && checkWebGL());
    };
    update();
    const mo = new MutationObserver(() => {
      setDark(html.classList.contains('dark'));
      setOpeningActive(isOpening());
    });
    mo.observe(html, {attributes: true, attributeFilter: ['class', 'data-opening']});
    const vis = () => setHidden(document.hidden);
    const res = () => setEligible(innerWidth >= 680 && !conn?.saveData && checkWebGL());
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('resize', res);
    return () => {
      mo.disconnect();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', res);
    };
  }, []);

  useEffect(() => {
    if (!eligible || !motion || openingActive || shaders) return;
    let cancelled = false;
    void import('@paper-design/shaders-react')
      .then(mod => {
        if (!cancelled) setShaders({GodRays: mod.GodRays, MeshGradient: mod.MeshGradient});
      })
      .catch(() => {});
    return () => {cancelled = true;};
  }, [eligible, motion, openingActive, shaders]);

  if (!eligible || !motion || openingActive || !shaders) return null;
  const speed = hidden ? 0 : dark ? 0.16 : 0.22;
  const {GodRays, MeshGradient} = shaders;

  return (
    <div className="webgl-atmosphere" aria-hidden="true">
      {dark ? (
        <MeshGradient
          colors={NIGHT_MESH}
          distortion={0.62}
          swirl={0.42}
          grainMixer={0.04}
          grainOverlay={0}
          speed={speed}
          minPixelRatio={1}
          maxPixelCount={640 * 360}
          style={{width: '100%', height: '100%', position: 'absolute', inset: 0}}
        />
      ) : (
        <GodRays
          colors={DAY_RAYS}
          colorBack="#00000000"
          colorBloom="#ffe9c8"
          offsetX={0.28}
          offsetY={-0.42}
          density={0.28}
          spotty={0.26}
          midIntensity={0.35}
          midSize={0.22}
          intensity={0.55}
          bloom={0.32}
          speed={speed}
          minPixelRatio={1}
          maxPixelCount={640 * 360}
          style={{width: '100%', height: '100%', position: 'absolute', inset: 0}}
        />
      )}
    </div>
  );
}
