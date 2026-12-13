'use client';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { site, type Locale } from '../data/site';
import { smoothScrollTo } from './SmoothScroll';
import { sfxUnseal } from '../lib/sound';

gsap.registerPlugin(ScrollTrigger);

const smoothStep = (from: number, to: number, p: number) => {
  const t = Math.max(0, Math.min(1, (p - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function EnvelopeInvitation({ locale }: { locale: Locale }) {
  const [opening, setOpening] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  function open() {
    if (opening) return;
    const still =
      document.documentElement.dataset.motion === 'off' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const enter = () => {
      if (still) {
        document.getElementById('profile')?.scrollIntoView({ behavior: 'instant', block: 'start' });
      } else {
        // Drive the exact same GSAP ScrollTrigger scroll timeline used by natural scrolling
        smoothScrollTo('#profile', { offset: -96, duration: 0.95 });
      }
    };

    if (still) {
      enter();
      return;
    }

    sfxUnseal();
    setOpening(true);
    timers.current = [
      setTimeout(enter, 220),
      setTimeout(() => {
        setOpening(false);
        timers.current = [];
      }, 1300),
    ];
  }

  const label = locale === 'zh' ? '拆开信封' : 'Open the letter';
  return (
    <button
      type="button"
      className={`envelope-invitation${opening ? ' is-opening' : ''}`}
      onClick={open}
      disabled={opening}
      aria-label={label}
      aria-controls="profile"
    >
      <span className="envelope-spark" aria-hidden="true">
        ✧
      </span>
      <span className="envelope-invitation-letters" aria-hidden="true">
        {Array.from(label).map((letter, index) => (
          <span key={index} style={{ animationDelay: `${index * 0.09}s` }}>
            {letter === ' ' ? '\u00a0' : letter}
          </span>
        ))}
      </span>
      <span className="envelope-spark" aria-hidden="true">
        ✦
      </span>
    </button>
  );
}

/**
 * Shared reversible GSAP ScrollTrigger camera & letter-unsealing timeline:
 * Sunrise window -> Wax seal loosens -> Envelope flap opens & garden-illustrated letter draws upward
 * -> Camera pushes into the painted garden vignette -> Personal Intro (#profile).
 */
export function EnvelopeTransition() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    const hero = element?.closest<HTMLElement>('.hero');
    if (!element || !hero) return;

    const applyProgress = (rawProgress: number) => {
      const p = Math.max(0, Math.min(1, rawProgress));
      const sealRelease = smoothStep(0, 0.34, p);
      const sheetExtract = smoothStep(0.16, 0.76, p);
      const gardenZoom = smoothStep(0.45, 1.0, p);

      element.style.setProperty('--letter-open', p.toFixed(4));
      element.style.setProperty('--seal-release', sealRelease.toFixed(4));
      element.style.setProperty('--sheet-extract', sheetExtract.toFixed(4));
      element.style.setProperty('--garden-zoom', gardenZoom.toFixed(4));
      hero.style.setProperty('--envelope-progress', p.toFixed(4));
    };

    const computeFromBounds = () => {
      const bounds = hero.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, -bounds.top / Math.max(240, bounds.height * 0.58)));
      applyProgress(p);
    };

    computeFromBounds();

    const trigger = ScrollTrigger.create({
      trigger: hero,
      start: 'top top',
      end: () => `+=${Math.max(240, hero.offsetHeight * 0.58)}`,
      scrub: true,
      onUpdate: self => applyProgress(self.progress),
    });

    // Immediate native listener ensures instant programmatic scrollTo in tests updates within 1 frame
    let frame = 0;
    const onNativeScroll = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          computeFromBounds();
        });
      }
    };
    window.addEventListener('scroll', onNativeScroll, { passive: true });
    window.addEventListener('resize', onNativeScroll);

    return () => {
      trigger.kill();
      window.removeEventListener('scroll', onNativeScroll);
      window.removeEventListener('resize', onNativeScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className="hero-envelope" aria-hidden="true">
      <div className="envelope-letter">
        <div
          className="envelope-garden-vignette"
          style={{ backgroundImage: `url(${site.art.home})` }}
        />
        <div className="envelope-letter-lines">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="envelope-front" />
      <div className="envelope-flap" />
      <span className="envelope-seal">W</span>
      <span className="envelope-stitch" />
    </div>
  );
}
