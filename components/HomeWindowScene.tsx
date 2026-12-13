'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, LampDesk, Mail, Sparkles } from 'lucide-react';
import { routeFor, site, type Locale } from '../data/site';
import { SEASON_LABELS } from '../lib/environment';
import { useEnvironment } from './EnvironmentProvider';
import { LakeWaterCanvas } from './LakeWaterCanvas';
import { EnvelopeInvitation, EnvelopeTransition } from './EnvelopeTransition';
import { sfxLampSwitch, sfxPageTurn, sfxUnseal, sfxWindChime } from '../lib/sound';

const FOX_WHISPERS = {
  zh: [
    '窗外的湖风很轻，慢慢读完这封信吧。',
    '点一点右边的黄铜台灯，可以切换白昼与星夜哦。',
    '书桌上的笔记本通往藏书室，火漆信封里藏着近况。',
    '四季流转，总有一盏灯为你亮着。',
  ],
  en: [
    'The lake breeze is gentle today—take your time with this letter.',
    'Tap the brass desk lamp on the right to switch between dawn and starlight.',
    'The stacked books open the Cloud Library; the letters lead to the Post Office.',
    'Through all four seasons, a warm lamp stays lit here.',
  ],
} as const;

export function HomeWindowScene({
  locale,
  title,
  authorName,
}: {
  locale: Locale;
  title: string;
  authorName: string;
}) {
  const zh = locale === 'zh';
  const router = useRouter();
  const heroRef = useRef<HTMLElement>(null);
  const { dark, season, motionTier, motionEnabled, applyTheme } = useEnvironment();

  const [cam, setCam] = useState({ x: 0, y: 0 });
  const [foxLineIndex, setFoxLineIndex] = useState<number | null>(null);
  const [foxWiggling, setFoxWiggling] = useState(false);
  const foxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (foxTimer.current) clearTimeout(foxTimer.current);
    };
  }, []);

  // Pointer & touch depth parallax across the 7 scene layers
  useEffect(() => {
    if (!motionEnabled) {
      setCam({ x: 0, y: 0 });
      return;
    }
    let frame = 0;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const step = () => {
      frame = 0;
      current.x += (target.x - current.x) * 0.085;
      current.y += (target.y - current.y) * 0.085;
      setCam({ x: Number(current.x.toFixed(4)), y: Number(current.y.toFixed(4)) });
      if (Math.abs(target.x - current.x) > 0.002 || Math.abs(target.y - current.y) > 0.002) {
        frame = window.requestAnimationFrame(step);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = Math.max(-1, Math.min(1, (e.clientX / w - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (e.clientY / h - 0.5) * 2));
      const amp = motionTier === 'lite' ? 0.45 : 1;
      target.x = nx * amp;
      target.y = ny * amp;
      if (!frame) frame = window.requestAnimationFrame(step);
    };

    const onScroll = () => {
      if (window.innerWidth >= 768) return;
      // Touch devices: gentle subtle camera shift tied to top scroll
      const p = Math.max(0, Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 0.7)));
      target.y = -p * 0.35;
      if (!frame) frame = window.requestAnimationFrame(step);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, [motionEnabled, motionTier]);

  const interactFox = () => {
    sfxWindChime();
    setFoxWiggling(false);
    requestAnimationFrame(() => setFoxWiggling(true));
    setFoxLineIndex(prev => (prev === null ? 0 : (prev + 1) % FOX_WHISPERS[locale].length));
    if (foxTimer.current) clearTimeout(foxTimer.current);
    foxTimer.current = setTimeout(() => {
      setFoxLineIndex(null);
      setFoxWiggling(false);
    }, 5200);
  };

  const seasonMeta = SEASON_LABELS[season];

  return (
    <section
      ref={heroRef}
      className={`hero window-cinema-hero season-${season}`}
      style={
        {
          '--cam-x': String(cam.x),
          '--cam-y': String(cam.y),
        } as CSSProperties
      }
    >
      {/* LAYER 1 & 2: Sky, Drifting Clouds, Distant Mountains & Town Lights */}
      <div className="hero-art window-layer-far" aria-hidden="true">
        {/* Retained high-priority base paintings for instant SSR paint & E2E decode checks */}
        <img
          className="day-art"
          src={site.art.day}
          alt=""
          fetchPriority="high"
          width="1536"
          height="1024"
        />
        <img className="night-art" src={site.art.night} alt="" width="1536" height="1024" />
        {/* Clean unobstructed exterior plates layered seamlessly so camera parallax never tears */}
        {dark === false && (
          <img
            className="exterior-clean-day"
            src="/images/layers/home/exterior-day.webp"
            alt=""
            decoding="async"
            onError={e => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
        {dark === true && (
          <img
            className="exterior-clean-night"
            src="/images/layers/home/exterior-night.webp"
            alt=""
            decoding="async"
            onError={e => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
        <div className="sky-drifting-clouds" />
        <div className="night-city-twinkle" />
      </div>

      {/* LAYER 3: Localized Lake Surface Ripples & Sun/Moon Reflections */}
      <div className="window-layer-lake" aria-hidden="true">
        <LakeWaterCanvas pointerX={cam.x} pointerY={cam.y} />
      </div>

      {/* LAYER 4: Seasonal Overhanging Exterior Branch (Spring / Summer / Autumn / Winter) */}
      <div className="window-layer-branch" aria-hidden="true">
        <div
          key={season}
          className={`seasonal-branch-img branch-${season}`}
          data-branch-src={`/images/layers/home/branch-${season}.webp`}
          style={{ backgroundImage: `url('/images/layers/home/branch-${season}.webp')` }}
        />
      </div>

      {/* LAYER 5: Architectural Timber Window Frame, Fluttering Curtain & Winter Frost */}
      <div className="window-layer-casement" aria-hidden="true">
        <div className="casement-wood-mullion" />
        <div className="casement-sheer-curtain" />
        <div className="casement-sunbeam-cast" />
        {season === 'winter' && <div className="casement-winter-frost" />}
      </div>

      {/* Atmospheric Vignette Shade for Crisp Poem Contrast */}
      <div className="hero-shade" aria-hidden="true" />

      {/* LAYER 6: Foreground Study Desk & 4 Interactive Props */}
      <div
        className="window-layer-desk"
        role="region"
        aria-label={zh ? '书房窗前互动物件' : 'Interactive study desk objects'}
      >
        <div className="study-desk-plank" aria-hidden="true" />
        <div className="desk-lamp-warm-cone" aria-hidden="true" />

        {/* Prop 1: Window-sill White Fox with Glasses */}
        <div className="desk-prop-wrap prop-fox-wrap">
          {foxLineIndex !== null && (
            <div className="window-fox-whisper" role="status" aria-live="polite">
              <span>{FOX_WHISPERS[locale][foxLineIndex]}</span>
            </div>
          )}
          <button
            type="button"
            className={`desk-prop-btn prop-window-fox ${foxWiggling ? 'is-wiggling' : ''}`}
            aria-label={zh ? '轻点窗边白狐互动' : 'Pet the white fox by the window'}
            onClick={interactFox}
          >
            <span className="prop-fox-art" aria-hidden="true" />
            <span className="desk-prop-tag">
              <Sparkles size={11} />
              {zh ? '窗边白狐' : 'White fox'}
            </span>
          </button>
        </div>

        {/* Prop 2: Wax-Sealed Letters -> Time Post Office (/updates/) */}
        <button
          type="button"
          className="desk-prop-btn prop-desk-letters"
          aria-label={zh ? '打开书桌信件 · 前往时光邮局（动态页）' : 'Open desk letters · Go to Updates'}
          onClick={() => {
            sfxUnseal();
            router.push(routeFor(locale, '/updates/'));
          }}
        >
          <span className="prop-letters-art" aria-hidden="true" />
          <span className="desk-prop-tag">
            <Mail size={11} />
            {zh ? '来信 · 动态' : 'Letters · Updates'}
          </span>
        </button>

        {/* Prop 3: Hardcover Books -> Cloud Library (/reading/) */}
        <button
          type="button"
          className="desk-prop-btn prop-desk-books"
          aria-label={zh ? '翻阅书桌藏书 · 前往云端藏书室（阅读页）' : 'Open desk books · Go to Reading'}
          onClick={() => {
            sfxPageTurn();
            router.push(routeFor(locale, '/reading/'));
          }}
        >
          <svg
            className="prop-books-svg"
            viewBox="0 0 110 74"
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 52 L98 46 L104 58 L18 65 Z" fill="#7D5342" stroke="#472D23" strokeWidth="1.4" />
            <path d="M16 54 L99 48 L101 55 L18 61 Z" fill="#FFF8EF" />
            <path d="M18 38 L94 33 L100 45 L22 50 Z" fill="#62465F" stroke="#3B273A" strokeWidth="1.4" />
            <path d="M21 40 L95 35 L97 42 L23 47 Z" fill="#F8EFE2" />
            <path d="M44 43 L44 59 L49 55 L54 59 L54 42" fill="#E9A9B8" />
          </svg>
          <span className="desk-prop-tag">
            <BookOpen size={11} />
            {zh ? '书卷 · 阅读室' : 'Books · Library'}
          </span>
        </button>

        {/* Prop 4: Brass Desk Lamp -> Day / Night Toggle */}
        <button
          type="button"
          className={`desk-prop-btn prop-desk-lamp ${dark ? 'is-lit' : ''}`}
          aria-label={zh ? '轻触书桌台灯切换昼夜' : 'Toggle day and night with the desk lamp'}
          onClick={e => {
            sfxLampSwitch();
            const r = e.currentTarget.getBoundingClientRect();
            applyTheme(!dark, { x: r.left + r.width * 0.45, y: r.top + r.height * 0.35 });
          }}
        >
          <svg
            className="prop-lamp-svg"
            viewBox="0 0 96 128"
            fill="none"
            aria-hidden="true"
          >
            {/* Brass base & stem */}
            <ellipse cx="62" cy="118" rx="22" ry="6" fill="#9E7440" stroke="#5A3E1E" strokeWidth="1.4" />
            <path d="M62 114 C68 86, 74 52, 54 32" stroke="#C89B5E" strokeWidth="4" strokeLinecap="round" />
            {/* Warm glowing bulb */}
            <circle cx="38" cy="48" r="10" className="lamp-bulb-core" fill="#FFE7A8" />
            {/* Brass dome shade */}
            <path
              d="M14 48 C18 24, 52 20, 62 44 Z"
              fill="url(#brassGrad)"
              stroke="#5E4120"
              strokeWidth="1.4"
            />
            {/* Pull chain */}
            <line x1="48" y1="47" x2="48" y2="66" stroke="#E8B876" strokeWidth="1.3" strokeDasharray="2 2" />
            <circle cx="48" cy="68" r="2.4" fill="#E8B876" />
            <defs>
              <linearGradient id="brassGrad" x1="14" y1="24" x2="62" y2="48" gradientUnits="userSpaceOnUse">
                <stop stopColor="#F2CA85" />
                <stop offset="0.55" stopColor="#B98746" />
                <stop offset="1" stopColor="#755126" />
              </linearGradient>
            </defs>
          </svg>
          <span className="desk-prop-tag">
            <LampDesk size={11} />
            {dark
              ? zh
                ? `暖灯 · ${seasonMeta.zh}夜`
                : `Lamp · ${seasonMeta.en} night`
              : zh
                ? `台灯 · ${seasonMeta.zh}昼`
                : `Lamp · ${seasonMeta.en} day`}
          </span>
        </button>
      </div>

      {/* LAYER 7: Foreground Handwritten Poem, Drawn Signature & Envelope Unsealing */}
      <div className="hero-content">
        <h1 className="hero-letter-quote">
          {title.split('\n').map((v, i) => (
            <span key={i}>{v}</span>
          ))}
        </h1>
        <div className="hero-signature">
          <span className="hero-signature-text">{authorName}</span>
          <i>✦</i>
          <svg
            className="hero-signature-flourish ink-draw"
            viewBox="0 0 120 14"
            width="108"
            height="12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 9 C 34 2, 78 13, 116 5"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.72"
            />
          </svg>
        </div>
      </div>

      <EnvelopeTransition />
      <EnvelopeInvitation locale={locale} />
    </section>
  );
}
