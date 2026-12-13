'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { m } from 'framer-motion';
import { Toaster } from 'sonner';
import {
  ArrowUpRight,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Menu,
  Moon,
  Music2,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import { content, music, routeFor, type Locale } from '../data/site';
import {
  MOTION_TIER_LABELS,
  MOTION_TIERS,
  PREF_KEYS,
  readStorage,
  SEASON_LABELS,
  SEASONS,
  writeStorage,
  type SeasonPref,
} from '../lib/environment';
import { Atmosphere } from './Atmosphere';
import { AccountNav } from './AccountPages';
import { OpeningScene, REPLAY_OPENING_EVENT } from './OpeningScene';
import { RouteScenery } from './RouteScenery';
import { ClickEffect } from './ClickEffect';
import { VerifiedGitHubLink } from './VerifiedGitHubLink';
import { Companion } from './Companion';
import { useIdentity } from './PrivateContent';
import { useAuth } from './Auth';
import { FeedbackDialog } from './FeedbackDialog';
import { CommandPalette, PALETTE_EVENT } from './CommandPalette';
import { SmoothScroll } from './SmoothScroll';
import { WebGLAtmosphere } from './WebGLAtmosphere';
import { CursorRibbon } from './CursorRibbon';
import { BackToTop } from './BackToTop';
import { EnvironmentProvider, useEnvironment } from './EnvironmentProvider';
import { PointerFx, RevealFx, ScrollFx, TickerFx } from './motion/Effects';
import { say } from '../lib/fx';
import { sfxWindChime } from '../lib/sound';

const audioAnalyserMap = new WeakMap<
  HTMLAudioElement,
  { ctx: AudioContext; analyser: AnalyserNode; bins: Uint8Array<ArrayBuffer> }
>();

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <EnvironmentProvider>
      <ShellInner>{children}</ShellInner>
    </EnvironmentProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const { name, home } = useIdentity();
  const auth = useAuth();
  const pathname = usePathname();
  const locale: Locale = pathname.startsWith('/zh') ? 'zh' : 'en';
  const zh = locale === 'zh';
  const t = content[locale];

  const {
    dark,
    season,
    seasonPref,
    motionTier,
    motionEnabled,
    sfx,
    companionMode,
    applyTheme,
    setSeasonPref,
    setMotionTier,
    toggleMotion,
    setSfx,
    setCompanionMode,
  } = useEnvironment();

  const [menu, setMenu] = useState(false);
  const [envOpen, setEnvOpen] = useState(false);
  const envWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    setMenu(false);
    setEnvOpen(false);
  }, [locale, pathname]);

  useEffect(() => {
    if (!menu && !envOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        setEnvOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (
        envOpen &&
        envWrapRef.current &&
        e.target instanceof Node &&
        !envWrapRef.current.contains(e.target)
      ) {
        setEnvOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [menu, envOpen]);

  useEffect(() => {
    const onAction = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === 'theme') {
        applyTheme(!dark);
      } else if (action === 'motion') {
        const nextTier = toggleMotion();
        say(
          zh
            ? nextTier === 'static'
              ? '背景动效已关闭（静态模式）'
              : `动效已开启（${MOTION_TIER_LABELS[nextTier].zh}模式）`
            : nextTier === 'static'
              ? 'Background motion off'
              : `Motion on (${MOTION_TIER_LABELS[nextTier].en})`,
        );
      } else if (action === 'music') {
        document.querySelector<HTMLButtonElement>('.music-toggle')?.click();
      } else if (action === 'replay') {
        window.dispatchEvent(new Event(REPLAY_OPENING_EVENT));
      } else if (action === 'sfx') {
        const next = !sfx;
        setSfx(next);
        say(
          zh
            ? next
              ? '环境微音效已开启'
              : '环境微音效已关闭'
            : next
              ? 'Ambient sound effects on'
              : 'Ambient sound effects off',
        );
      } else if (action?.startsWith('season:')) {
        const sp = action.split(':')[1] as SeasonPref;
        setSeasonPref(sp);
        sfxWindChime();
      } else if (action?.startsWith('tier:')) {
        const tr = action.split(':')[1] as typeof motionTier;
        setMotionTier(tr);
      } else if (action === 'companion-show') {
        setCompanionMode('active');
      }
    };
    window.addEventListener('eugene-action', onAction);
    return () => window.removeEventListener('eugene-action', onAction);
  }, [
    applyTheme,
    dark,
    toggleMotion,
    zh,
    sfx,
    setSfx,
    setSeasonPref,
    setMotionTier,
    setCompanionMode,
    motionTier,
  ]);

  const links = [
    { key: 'home' as const, path: '/' },
    { key: 'projects' as const, path: '/projects/' },
    { key: 'reading' as const, path: '/reading/' },
    { key: 'updates' as const, path: '/updates/' },
    { key: 'wall' as const, path: '/guestbook/' },
    { key: 'contact' as const, path: '/contact/' },
  ];
  const normalized = pathname.replace(/^\/zh(?=\/|$)/, '') || '/';
  const seasonMeta = SEASON_LABELS[season];

  return (
    <>
      <OpeningScene />
      <SmoothScroll />
      <PointerFx />
      <RevealFx />
      <TickerFx />
      <ClickEffect />
      <div className="site-experience">
        <RouteScenery dark={dark} />
        <WebGLAtmosphere />
        <CursorRibbon />
        <a className="skip-link" href="#main">
          {t.skip}
        </a>
        <div className="ambient-paper" aria-hidden="true" />
        <Atmosphere />
        <ScrollFx />
        <header className="site-header">
          <div className="nav-inner">
            <Link href={routeFor(locale)} className="wordmark">
              <span className="wordmark-orbit">✦</span>
              <span>
                {name}
                <span className="wordmark-dot">.</span>
              </span>
              <small>{t.tagline}</small>
            </Link>
            <nav
              className={`main-nav ${menu ? 'is-open' : ''}`}
              aria-label={zh ? '主导航' : 'Main navigation'}
            >
              {links.map(({ key, path }) => {
                const isActive = path === '/' ? normalized === '/' : normalized.startsWith(path);
                return (
                  <Link
                    key={key}
                    href={routeFor(locale, path)}
                    onClick={() => setMenu(false)}
                    className={isActive ? 'active' : ''}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {t.nav[key]}
                    {isActive && (
                      <m.span
                        layoutId="nav-pill"
                        className="nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="nav-tools">
              <AccountNav locale={locale} />

              {/* Four-Seasons & 3-Tier Motion Studio Popover */}
              <div ref={envWrapRef} className="env-studio-wrap">
                <button
                  type="button"
                  className="season-pill-trigger"
                  aria-expanded={envOpen}
                  aria-label={zh ? '四季环境与性能设置' : 'Season & motion settings'}
                  title={
                    zh
                      ? `当前季节：${seasonMeta.poeticZh} · ${MOTION_TIER_LABELS[motionTier].zh}模式`
                      : `${seasonMeta.poeticEn} · ${MOTION_TIER_LABELS[motionTier].en}`
                  }
                  onClick={() => setEnvOpen(v => !v)}
                >
                  <span aria-hidden="true">{seasonMeta.symbol}</span>
                  <span className="season-pill-text">{zh ? seasonMeta.zh : seasonMeta.en}</span>
                  <SlidersHorizontal size={12} aria-hidden="true" />
                </button>

                {envOpen && (
                  <div
                    className="env-studio-popover paper-sheet"
                    role="dialog"
                    aria-label={zh ? '四季与动态效果面板' : 'Season and motion controls'}
                  >
                    <div className="env-section">
                      <span className="env-section-title">
                        {zh ? '四季流转（默认随日期）' : 'Four Seasons'}
                      </span>
                      <div className="env-chip-row">
                        <button
                          type="button"
                          aria-pressed={seasonPref === 'auto'}
                          className={seasonPref === 'auto' ? 'is-active' : ''}
                          onClick={() => {
                            setSeasonPref('auto');
                            sfxWindChime();
                          }}
                        >
                          {zh ? '自动' : 'Auto'}
                        </button>
                        {SEASONS.map(s => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={seasonPref === s}
                            className={seasonPref === s ? 'is-active' : ''}
                            onClick={() => {
                              setSeasonPref(s);
                              sfxWindChime();
                            }}
                          >
                            {SEASON_LABELS[s].symbol} {zh ? SEASON_LABELS[s].zh : SEASON_LABELS[s].en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="env-section">
                      <span className="env-section-title">
                        {zh ? '动态效果档位' : 'Motion Tier'}
                      </span>
                      <div className="env-tier-list">
                        {MOTION_TIERS.map(tr => (
                          <button
                            key={tr}
                            type="button"
                            aria-pressed={motionTier === tr}
                            className={motionTier === tr ? 'is-active' : ''}
                            onClick={() => setMotionTier(tr)}
                          >
                            <strong>
                              {zh ? MOTION_TIER_LABELS[tr].zh : MOTION_TIER_LABELS[tr].en}
                            </strong>
                            <small>
                              {zh ? MOTION_TIER_LABELS[tr].descZh : MOTION_TIER_LABELS[tr].descEn}
                            </small>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="env-section env-toggle-row">
                      <button
                        type="button"
                        className="env-inline-toggle"
                        aria-pressed={sfx}
                        onClick={() => setSfx(!sfx)}
                      >
                        {sfx ? <Bell size={13} /> : <BellOff size={13} />}
                        <span>
                          {zh
                            ? `环境音效：${sfx ? '开启' : '关闭'}`
                            : `Ambient SFX: ${sfx ? 'On' : 'Off'}`}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="env-inline-toggle"
                        onClick={() =>
                          setCompanionMode(companionMode === 'hidden' ? 'active' : 'hidden')
                        }
                      >
                        <Sparkles size={13} />
                        <span>
                          {companionMode === 'hidden'
                            ? zh
                              ? '显示桌宠'
                              : 'Show pet'
                            : zh
                              ? '隐藏桌宠'
                              : 'Hide pet'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="icon-button palette-trigger"
                title={zh ? '搜索与快捷操作 (Ctrl/⌘ K)' : 'Quick index (Ctrl/⌘ K)'}
                aria-label={zh ? '打开快速索引' : 'Open quick index'}
                onClick={() => window.dispatchEvent(new Event(PALETTE_EVENT))}
              >
                <Search size={16} />
              </button>

              <Link
                className="language-control"
                href={routeFor(locale === 'en' ? 'zh' : 'en', pathname)}
                hrefLang={locale === 'en' ? 'zh-CN' : 'en'}
              >
                {t.controls.language}
              </Link>
              <span className="tool-divider" />
              <button
                className="icon-button"
                title={t.controls.motion}
                aria-label={t.controls.motion}
                aria-pressed={motionEnabled}
                onClick={() => {
                  toggleMotion();
                }}
              >
                <Sparkles size={17} />
              </button>
              <button
                className="icon-button"
                aria-label={t.controls.theme}
                title={t.controls.theme}
                onClick={event => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  applyTheme(!dark, {
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                  });
                }}
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                className="icon-button mobile-menu"
                aria-label={menu ? t.controls.close : t.controls.menu}
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </header>

        {children}

        <footer className="site-footer">
          <div className="footer-star">✦</div>
          <p>{t.footer}</p>
          <div className="footer-links">
            <Link href={routeFor(locale, '/projects/')}>{t.nav.projects}</Link>
            <Link href={routeFor(locale, '/contact/')}>{t.nav.contact}</Link>
            <Link href={routeFor(locale, '/reading/')}>{t.nav.reading}</Link>
            <Link href={routeFor(locale, '/updates/')}>{t.nav.updates}</Link>
            <Link href={routeFor(locale, '/guestbook/')}>{zh ? '留言墙' : 'Message wall'}</Link>
            {home && (
              <VerifiedGitHubLink locale={locale}>
                GitHub <ArrowUpRight size={12} />
              </VerifiedGitHubLink>
            )}
            <Link href={routeFor(locale, '/privacy/')}>{zh ? '隐私协议' : 'Privacy'}</Link>
            <Link href={routeFor(locale, '/copyright/')}>{zh ? '版权说明' : 'Copyright'}</Link>
          </div>
          <small>
            © {new Date().getFullYear()} {name}
          </small>
        </footer>

        <BackgroundMusic locale={locale} />
        <BackToTop locale={locale} />
        <Companion locale={locale} />
        <FeedbackDialog key={auth.user?.id || 'anonymous'} locale={locale} />
        <CommandPalette locale={locale} />
        <Toaster
          position="bottom-center"
          theme={dark ? 'dark' : 'light'}
          className="stationery-toaster"
          closeButton={false}
          offset={92}
        />
      </div>
    </>
  );
}

/**
 * Expandable Vinyl Record Turntable Player.
 * Exported directly as BackgroundMusic so isolated audio-retry fixtures continue to work unchanged.
 */
export function BackgroundMusic({ locale }: { locale: Locale }) {
  const t = content[locale].controls;
  const zh = locale === 'zh';
  const track = music.tracks[0];
  const audio = useRef<HTMLAudioElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const userPaused = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [hint, setHint] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [progress, setProgress] = useState({ time: 0, duration: 0 });
  const [volume, setVolume] = useState(music.volume);
  const [spectrum, setSpectrum] = useState<number[]>(() => Array(12).fill(0.18));
  const [sfxOn, setSfxOn] = useState(false);

  useEffect(() => {
    setSfxOn(readStorage(PREF_KEYS.sfx) === 'on');
    const syncSfx = () => {
      setSfxOn(document.documentElement.dataset.sfx === 'on');
    };
    const mo = new MutationObserver(syncSfx);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sfx'] });
    return () => mo.disconnect();
  }, []);

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    writeStorage(PREF_KEYS.sfx, next ? 'on' : 'off');
    document.documentElement.dataset.sfx = next ? 'on' : 'off';
    if (next) sfxWindChime();
  };

  const requestPlayback = useCallback(async (reload = false) => {
    const element = audio.current;
    if (
      !element ||
      ['pending', 'playing', 'short', 'replaying'].includes(
        document.documentElement.dataset.opening || '',
      )
    ) {
      return;
    }
    userPaused.current = false;
    element.dataset.userPaused = '0';
    if (reload || element.error) element.load();
    try {
      await element.play();
      setBlocked(false);
    } catch (error) {
      if (userPaused.current) return;
      const errName = error instanceof DOMException ? error.name : '';
      if (errName === 'NotAllowedError') setBlocked(true);
      else if (errName !== 'AbortError') setFailed(true);
    }
  }, []);

  useEffect(() => {
    audio.current = document.getElementById('site-audio') as HTMLAudioElement | null;
    if (audio.current) audio.current.volume = music.volume;
    const a = audio.current;
    if (!a) return;
    const sync = () => {
      setPlaying(!a.paused);
      setBlocked(a.dataset.blocked === '1');
      setFailed(!!a.error);
      setProgress({ time: a.currentTime || 0, duration: a.duration || 0 });
    };
    const onPlay = () => {
      setPlaying(true);
      setFailed(false);
      setBlocked(false);
    };
    const onPause = () => setPlaying(false);
    const onError = () => {
      setFailed(true);
      setPlaying(false);
    };
    const onTime = () => setProgress({ time: a.currentTime || 0, duration: a.duration || 0 });
    sync();
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('error', onError);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('loadedmetadata', onTime);
    const observer = new MutationObserver(() => setBlocked(a.dataset.blocked === '1'));
    observer.observe(a, { attributes: true, attributeFilter: ['data-blocked'] });
    return () => {
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('error', onError);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('loadedmetadata', onTime);
      observer.disconnect();
    };
  }, [track, requestPlayback]);

  useEffect(() => {
    if (!blocked || !track || failed) return;
    const onInteraction = (event: Event) => {
      if (userPaused.current) return;
      if (event.target instanceof Element && event.target.closest('.music-widget')) return;
      if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey))
        return;
      void requestPlayback();
    };
    document.addEventListener('click', onInteraction);
    document.addEventListener('keydown', onInteraction);
    return () => {
      document.removeEventListener('click', onInteraction);
      document.removeEventListener('keydown', onInteraction);
    };
  }, [blocked, failed, track, requestPlayback]);

  const toggle = () => {
    if (!track) {
      setHint(!hint);
      return;
    }
    if (playing) {
      userPaused.current = true;
      if (audio.current) audio.current.dataset.userPaused = '1';
      audio.current?.pause();
    } else {
      void requestPlayback(failed);
    }
  };

  useEffect(() => {
    const widget = widgetRef.current;
    const a = audio.current;
    const root = document.documentElement;
    if (!widget || !playing || !a) {
      widget?.style.setProperty('--audio-level', '0');
      root.style.setProperty('--audio-level', '0');
      return;
    }
    const reduced =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      root.dataset.motion === 'off';
    if (reduced) {
      widget.style.setProperty('--audio-level', '0');
      root.style.setProperty('--audio-level', '0');
      return;
    }

    let node = audioAnalyserMap.get(a);
    if (!node && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext();
        if (ctx.state === 'running') {
          const source = ctx.createMediaElementSource(a);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.78;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          node = {
            ctx,
            analyser,
            bins: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
          };
          audioAnalyserMap.set(a, node);
        } else {
          void ctx.close().catch(() => {});
        }
      } catch {
        /* Safe harmonic fallback below. */
      }
    }

    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 44 || document.hidden) return;
      last = now;
      let energy = 0;
      const bars: number[] = [];
      if (node && node.ctx.state === 'running') {
        node.analyser.getByteFrequencyData(node.bins);
        for (let i = 0; i < 12; i++) {
          const v = (node.bins[i] || 0) / 255;
          bars.push(Math.max(0.14, v));
          energy += v;
        }
        energy /= 12;
      } else {
        const sec = now / 1000;
        for (let i = 0; i < 12; i++) {
          const v = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(sec * (2.6 + i * 0.35) + i * 0.9));
          bars.push(v);
          energy += v;
        }
        energy /= 12;
      }
      const lvl = energy.toFixed(3);
      widget.style.setProperty('--audio-level', lvl);
      root.style.setProperty('--audio-level', lvl);
      if (deckOpen) setSpectrum(bars);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      widget.style.setProperty('--audio-level', '0');
      root.style.setProperty('--audio-level', '0');
    };
  }, [playing, deckOpen]);

  return (
    <div
      ref={widgetRef}
      className={`music-widget vinyl-turntable-widget ${playing ? 'is-playing' : ''} ${deckOpen ? 'is-deck-open' : ''}`}
    >
      <button
        className="music-toggle"
        aria-label={track ? (playing ? t.pause : t.play) : t.noMusic}
        onClick={toggle}
        aria-pressed={playing}
      >
        <span className="mini-record">
          {track ? (
            playing ? (
              <Pause size={15} />
            ) : (
              <Play size={15} />
            )
          ) : (
            <Music2 size={16} />
          )}
        </span>
        <span className="music-copy">
          <strong>{failed ? t.audioError : track?.title || t.music}</strong>
          <small>
            {failed ? t.audioError : track ? (blocked ? t.blocked : track.artist) : t.noMusic}
          </small>
        </span>
        {playing ? (
          <span className="audio-bars">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Waves size={17} className="music-wave" />
        )}
      </button>

      {track && !failed && (
        <button
          type="button"
          className="music-deck-toggle"
          aria-expanded={deckOpen}
          aria-label={zh ? '音乐控制面板' : 'Music controls'}
          onClick={() => setDeckOpen(v => !v)}
        >
          {deckOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      )}

      {deckOpen && track && !failed && (
        <div
          className="music-deck vinyl-cabinet glass"
          role="region"
          aria-label={zh ? '黑胶唱片机控制面板' : 'Vinyl turntable controls'}
        >
          {/* Visual Vinyl Platter & Pivoting Brass Tonearm */}
          <div className="vinyl-platter-stage" aria-hidden="true">
            <div className={`vinyl-disc ${playing ? 'is-spinning' : ''}`}>
              <span className="vinyl-grooves" />
              <span className="vinyl-center-label">✦</span>
            </div>
            <div className={`vinyl-tonearm ${playing ? 'is-engaged' : ''}`}>
              <span className="tonearm-pivot" />
              <span className="tonearm-rod" />
              <span className="tonearm-headshell" />
            </div>
            <div className={`music-spectrum ${playing ? 'is-active' : ''}`}>
              {spectrum.map((v, i) => (
                <span
                  key={i}
                  style={{ transform: `scaleY(${(playing ? v : 0.16).toFixed(2)})` }}
                />
              ))}
            </div>
          </div>

          <label className="music-deck-row">
            <span className="music-deck-meta">
              <span>{track.title}</span>
              <span>
                {formatTime(progress.time)} / {formatTime(progress.duration)}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={progress.duration || 100}
              step={0.5}
              value={Math.min(progress.time, progress.duration || 100)}
              aria-label={zh ? '播放进度' : 'Playback progress'}
              onChange={e => {
                const next = Number(e.target.value);
                if (audio.current && Number.isFinite(next)) audio.current.currentTime = next;
                setProgress(p => ({ ...p, time: next }));
              }}
            />
          </label>

          <label className="music-deck-row">
            <span className="music-deck-meta">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Volume2 size={12} />
                {zh ? '音量' : 'Volume'}
              </span>
              <span>{Math.round(volume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-label={zh ? '音量调节' : 'Volume'}
              onChange={e => {
                const next = Number(e.target.value);
                setVolume(next);
                if (audio.current) audio.current.volume = next;
              }}
            />
          </label>

          {/* Independent Environmental Foley Audio Toggle (default off) */}
          <button
            type="button"
            className={`vinyl-sfx-toggle ${sfxOn ? 'is-on' : ''}`}
            aria-pressed={sfxOn}
            onClick={toggleSfx}
          >
            {sfxOn ? <Bell size={13} /> : <BellOff size={13} />}
            <span>
              {zh
                ? `翻书/拆信/风铃环境音：${sfxOn ? '已开启' : '已关闭'}`
                : `Page & chime SFX: ${sfxOn ? 'On' : 'Off'}`}
            </span>
          </button>
        </div>
      )}

      {hint && !track && (
        <p className="music-hint" role="status">
          {t.noMusicHint}
        </p>
      )}
    </div>
  );
}

export function CopyEmail({ locale, email }: { locale: Locale; email: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'failed'>('idle');
  const t = content[locale].contact;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <button
      className="copy-button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(email);
          setState('ok');
          say(t.copied);
        } catch {
          setState('failed');
        }
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setState('idle'), 3000);
      }}
    >
      {state === 'ok' ? <Check size={15} /> : null}
      <span role="status">
        {state === 'ok' ? t.copied : state === 'failed' ? t.copyFail : t.copy}
      </span>
    </button>
  );
}
