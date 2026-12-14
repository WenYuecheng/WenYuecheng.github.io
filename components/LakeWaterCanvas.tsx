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
              // Perspective foreshortening: distant ripples near top, broader ripples near bottom
              float depth = mix(18.0, 5.5, uv.y);
              float wave1 = sin(uv.x * depth * 2.4 + uTime * 1.35 + sin(uv.y * 14.0 + uTime * 0.7));
              float wave2 = cos(uv.x * depth * 1.7 - uTime * 1.05 + uv.y * 22.0);
              float ripple = (wave1 * 0.55 + wave2 * 0.45);

              // Pointer wave ring
              float dist = distance(uv, vec2(clamp(uPointer.x, 0.1, 0.9), clamp(uPointer.y, 0.22, 0.78)));
              float ring = sin(dist * 38.0 - uTime * 3.2) * exp(-dist * 5.5);

              // Reflection column aligned with the sunrise/moonlight corridor
              float sunX = mix(0.44, 0.66, uNight);
              float offsetX = (uv.x - sunX) * mix(4.6, 5.4, uv.y);
              float corridor = exp(-offsetX * offsetX);
              float sparkle = smoothstep(0.32, 0.96, ripple * 0.5 + 0.5 + ring * 0.35) * corridor;

              // Soft vertical edge feather so water blends invisibly into the painted lake
              float edgeY = smoothstep(0.0, 0.28, uv.y) * (1.0 - smoothstep(0.68, 1.0, uv.y));
              float edgeX = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.22, 1.0, uv.x));
              float mask = edgeY * edgeX;

              vec3 col = mix(uWaterTint, uSunColor, clamp(sparkle * 1.25 + 0.25, 0.0, 1.0));
              float alpha = mask * (sparkle * mix(0.38, 0.48, uNight) + abs(ring) * 0.14);
              // Add caustics and a wider wake over the original reflection.
              float caustics = pow(max(0.0, 1.0 - abs(wave1 - wave2)), 3.2);
              float wake = sin(dist * 24.0 - uTime * 2.4) * exp(-dist * 3.8);
              alpha += mask * (caustics * corridor * 0.16 + abs(wake) * 0.08);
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
