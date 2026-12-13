'use client';
import { useEffect, useRef } from 'react';
import { subscribeRaf } from '../lib/raf-hub';
import { useEnvironment } from './EnvironmentProvider';

/**
 * Localized Three.js WebGL shader canvas rendering lake water ripples, sun/moon shimmer,
 * and gentle pointer wave disturbance over the exterior lake horizon.
 * Lazy-loaded strictly in 'immersive' mode; unmounts cleanly in static mode
 * and pauses rendering when the tab enters the background.
 */
export function LakeWaterCanvas({ pointerX = 0, pointerY = 0 }: { pointerX?: number; pointerY?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });
  const { dark, season, motionTier } = useEnvironment();

  pointerRef.current = {
    x: 0.5 + pointerX * 0.35,
    y: 0.5 - pointerY * 0.35,
  };

  useEffect(() => {
    if (motionTier !== 'immersive' || dark === null) return;
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let startedThree = false;
    let cleanupThree: (() => void) | null = null;
    const html = document.documentElement;
    const isOpeningBusy = () =>
      ['pending', 'playing', 'replaying'].includes(html.dataset.opening || '');

    const mountThree = () => {
      if (disposed || startedThree || isOpeningBusy()) return;
      startedThree = true;
      void import('three')
      .then(THREE => {
        if (disposed || !host) return;

        let renderer: import('three').WebGLRenderer;
        try {
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('webgl2', { alpha: true, powerPreference: 'low-power' });
          if (!context) return;
          renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
        } catch {
          return;
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        const rect = host.getBoundingClientRect();
        renderer.setSize(Math.max(160, rect.width), Math.max(60, rect.height), false);
        renderer.domElement.className = 'lake-three-canvas';
        host.replaceChildren(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        const isNight = Boolean(dark);
        const sunColor = isNight
          ? new THREE.Color('#dbe8ff')
          : season === 'autumn'
            ? new THREE.Color('#ffd38a')
            : season === 'winter'
              ? new THREE.Color('#fff2e2')
              : new THREE.Color('#ffe2c6');

        const waterTint = isNight
          ? new THREE.Color('#171d38')
          : season === 'summer'
            ? new THREE.Color('#7db7c8')
            : new THREE.Color('#e9a9b8');

        const uniforms = {
          uTime: { value: 0 },
          uPointer: { value: new THREE.Vector2(0.5, 0.5) },
          uSunColor: { value: sunColor },
          uWaterTint: { value: waterTint },
          uNight: { value: isNight ? 1.0 : 0.0 },
        };

        const material = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            precision mediump float;
            varying vec2 vUv;
            uniform float uTime;
            uniform vec2 uPointer;
            uniform vec3 uSunColor;
            uniform vec3 uWaterTint;
            uniform float uNight;

            void main() {
              vec2 uv = vUv;
              // Perspective foreshortening: distant tight wavelets near top, broader ripples near foreground
              float depth = mix(5.2, 22.0, uv.y);
              float wave1 = sin(uv.x * depth * 2.5 + uTime * 1.45 + sin(uv.y * 15.0 + uTime * 0.78));
              float wave2 = cos(uv.x * depth * 1.85 - uTime * 1.15 + uv.y * 24.0);
              float wave3 = sin((uv.x * 1.4 + uv.y * 0.9) * depth * 1.6 + uTime * 1.85);
              float ripple = wave1 * 0.45 + wave2 * 0.35 + wave3 * 0.2;
              float caustics = pow(max(0.0, 1.0 - abs(wave1 - wave2)), 3.2);

              // Pointer concentric water ripples & wake sheen
              float dist = distance(uv, vec2(clamp(uPointer.x, 0.08, 0.92), clamp(uPointer.y, 0.22, 0.78)));
              float ring1 = sin(dist * 42.0 - uTime * 3.6) * exp(-dist * 5.2);
              float ring2 = sin(dist * 24.0 - uTime * 2.4) * exp(-dist * 3.8) * 0.45;
              float ring = ring1 + ring2;

              // Sun/Moon reflection corridor with golden/silver caustic glints
              float sunX = mix(0.44, 0.66, uNight);
              float offsetX = (uv.x - sunX) * mix(4.2, 5.0, uv.y);
              float corridor = exp(-offsetX * offsetX);
              float glint = smoothstep(0.58, 0.98, ripple * 0.5 + 0.5 + caustics * 0.42 + ring * 0.38) * corridor;
              float spec = pow(glint, 1.65) * 1.15;

              // Soft edge feathering so lake water melts invisibly into the painted skyline & banks
              float edgeY = smoothstep(0.0, 0.26, uv.y) * (1.0 - smoothstep(0.66, 1.0, uv.y));
              float edgeX = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.22, 1.0, uv.x));
              float mask = edgeY * edgeX;

              vec3 col = mix(uWaterTint, uSunColor, clamp(glint * 1.15 + spec * 0.5 + 0.22, 0.0, 1.0));
              float alpha = mask * (glint * mix(0.42, 0.52, uNight) + caustics * corridor * 0.16 + abs(ring) * 0.18);
              gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.64));
            }
          `,
        });

        const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
        scene.add(quad);

        const start = performance.now();
        const target = new THREE.Vector2();
        const unsubscribe = subscribeRaf('lake-water', now => {
          uniforms.uTime.value = (now - start) * 0.001;
          uniforms.uPointer.value.lerp(target.set(pointerRef.current.x, pointerRef.current.y), 0.06);
          renderer.render(scene, camera);
        });

        const onResize = () => {
          if (disposed || !host) return;
          const r = host.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            renderer.setSize(r.width, r.height, false);
          }
        };
        window.addEventListener('resize', onResize);

        cleanupThree = () => {
          window.removeEventListener('resize', onResize);
          unsubscribe();
          quad.geometry.dispose();
          material.dispose();
          renderer.dispose();
          host.replaceChildren();
        };
      })
      .catch(() => {});
    };

    mountThree();
    const openingObserver = new MutationObserver(() => {
      if (!isOpeningBusy()) mountThree();
    });
    openingObserver.observe(html, { attributes: true, attributeFilter: ['data-opening'] });

    return () => {
      disposed = true;
      openingObserver.disconnect();
      cleanupThree?.();
    };
  }, [dark, season, motionTier]);

  if (motionTier !== 'immersive') {
    return <div className="lake-water-fallback" aria-hidden="true" />;
  }

  return <div ref={hostRef} className="lake-water-layer" aria-hidden="true" />;
}
