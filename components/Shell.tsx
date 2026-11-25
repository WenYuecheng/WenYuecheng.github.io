'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react';
import {m} from 'framer-motion';
import {Toaster} from 'sonner';
import {ArrowUpRight, Check, ChevronDown, ChevronUp, Menu, Moon, Music2, Pause, Play, Search, Sparkles, Sun, Volume2, Waves, X} from 'lucide-react';
import {content, music, routeFor, type Locale} from '../data/site';
import {Atmosphere} from './Atmosphere';
import {AccountNav} from './AccountPages';
import {OpeningScene} from './OpeningScene';
import {RouteScenery} from './RouteScenery';
import {ClickEffect} from './ClickEffect';
import {VerifiedGitHubLink} from './VerifiedGitHubLink';
import {Companion} from './Companion';
import {useIdentity} from './PrivateContent';
import {useAuth} from './Auth';
import {FeedbackDialog} from './FeedbackDialog';
import {CommandPalette, PALETTE_EVENT} from './CommandPalette';
import {SmoothScroll} from './SmoothScroll';
import {WebGLAtmosphere} from './WebGLAtmosphere';
import {CursorRibbon} from './CursorRibbon';
import {BackToTop} from './BackToTop';
import {PointerFx, RevealFx, ScrollFx, TickerFx} from './motion/Effects';
import {say} from '../lib/fx';

const audioAnalyserMap = new WeakMap<HTMLAudioElement, {ctx: AudioContext; analyser: AnalyserNode; bins: Uint8Array<ArrayBuffer>}>();

function readPreference(key: string) {
  try {return localStorage.getItem(key);} catch {return null;}
}
function savePreference(key: string, value: string) {
  try {localStorage.setItem(key, value);} catch {/* Private browsing still gets a functioning page. */}
}
function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function Shell({children}: {children: ReactNode}) {
  const {name, home} = useIdentity();
  const auth = useAuth();
  const pathname = usePathname();
  const locale: Locale = pathname.startsWith('/zh') ? 'zh' : 'en';
  const t = content[locale];
  const [dark, setDark] = useState<boolean | null>(null);
  const [motion, setMotion] = useState(true);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    setDark(readPreference('yuecheng-theme') === 'dark');
    setMotion(readPreference('yuecheng-motion') !== 'off');
  }, []);
  useEffect(() => {if (dark !== null) document.documentElement.classList.toggle('dark', dark);}, [dark]);
  useEffect(() => {document.documentElement.dataset.motion = motion ? 'on' : 'off';}, [motion]);
  useEffect(() => {document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'; setMenu(false);}, [locale, pathname]);
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => {if (e.key === 'Escape') setMenu(false);};
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [menu]);

  const darkRef = useRef(dark);
  const motionRef = useRef(motion);
  darkRef.current = dark;
  motionRef.current = motion;

  const applyTheme = useCallback((next: boolean, origin?: {x: number; y: number}) => {
    savePreference('yuecheng-theme', next ? 'dark' : 'light');
    const root = document.documentElement;
    const commit = () => {
      root.classList.toggle('dark', next);
      setDark(next);
    };
    const animated = motionRef.current
      && !matchMedia('(prefers-reduced-motion: reduce)').matches
      && typeof (document as Document & {startViewTransition?: unknown}).startViewTransition === 'function';
    if (!animated) {
      commit();
      return;
    }
    root.style.setProperty('--vt-x', `${origin?.x ?? innerWidth - 60}px`);
    root.style.setProperty('--vt-y', `${origin?.y ?? 40}px`);
    try {
      const vt = (document as Document & {
        startViewTransition: (cb: () => void) => {
          ready?: Promise<unknown>;
          finished?: Promise<unknown>;
          updateCallbackDone?: Promise<unknown>;
        };
      }).startViewTransition(commit);
      vt?.updateCallbackDone?.catch(() => {});
      vt?.ready?.catch(() => {});
      vt?.finished?.catch(() => {});
    } catch {
      commit();
    }
  }, []);

  useEffect(() => {
    const onAction = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === 'theme') {
        applyTheme(!darkRef.current);
      } else if (action === 'motion') {
        const next = !motionRef.current;
        savePreference('yuecheng-motion', next ? 'on' : 'off');
        setMotion(next);
        say(locale === 'zh' ? (next ? '背景动效已开启' : '背景动效已关闭') : (next ? 'Background motion on' : 'Background motion off'));
      } else if (action === 'music') {
        document.querySelector<HTMLButtonElement>('.music-toggle')?.click();
      } else if (action === 'replay') {
        location.reload();
      }
    };
    window.addEventListener('eugene-action', onAction);
    return () => window.removeEventListener('eugene-action', onAction);
  }, [applyTheme, locale]);

  const links = [
    {key: 'home' as const, path: '/'},
    {key: 'projects' as const, path: '/projects/'},
    {key: 'reading' as const, path: '/reading/'},
    {key: 'updates' as const, path: '/updates/'},
    {key: 'wall' as const, path: '/guestbook/'},
    {key: 'contact' as const, path: '/contact/'},
  ];
  const normalized = pathname.replace(/^\/zh(?=\/|$)/, '') || '/';

  return <>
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
      <a className="skip-link" href="#main">{t.skip}</a>
      <div className="ambient-paper" aria-hidden="true" />
      <Atmosphere />
      <ScrollFx />
      <header className="site-header">
        <div className="nav-inner">
          <Link href={routeFor(locale)} className="wordmark">
            <span className="wordmark-orbit">✦</span>
            <span>{name}<span className="wordmark-dot">.</span></span>
            <small>{t.tagline}</small>
          </Link>
          <nav className={`main-nav ${menu ? 'is-open' : ''}`} aria-label={locale === 'zh' ? '主导航' : 'Main navigation'}>
            {links.map(({key, path}) => {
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
                      transition={{type: 'spring', stiffness: 420, damping: 34}}
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="nav-tools">
            <AccountNav locale={locale} />
            <button
              type="button"
              className="icon-button palette-trigger"
              title={locale === 'zh' ? '搜索与快捷操作 (Ctrl/⌘ K)' : 'Quick index (Ctrl/⌘ K)'}
              aria-label={locale === 'zh' ? '打开快速索引' : 'Open quick index'}
              onClick={() => window.dispatchEvent(new Event(PALETTE_EVENT))}
            >
              <Search size={16} />
            </button>
            <Link className="language-control" href={routeFor(locale === 'en' ? 'zh' : 'en', pathname)} hrefLang={locale === 'en' ? 'zh-CN' : 'en'}>
              {t.controls.language}
            </Link>
            <span className="tool-divider" />
            <button
              className="icon-button"
              title={t.controls.motion}
              aria-label={t.controls.motion}
              aria-pressed={motion}
              onClick={() => {savePreference('yuecheng-motion', motion ? 'off' : 'on'); setMotion(!motion);}}
            >
              <Sparkles size={17} />
            </button>
            <button
              className="icon-button"
              aria-label={t.controls.theme}
              title={t.controls.theme}
              onClick={event => {
                const rect = event.currentTarget.getBoundingClientRect();
                applyTheme(!dark, {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2});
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
          <Link href={routeFor(locale, '/guestbook/')}>{locale === 'zh' ? '留言墙' : 'Message wall'}</Link>
          {home && <VerifiedGitHubLink locale={locale}>GitHub <ArrowUpRight size={12} /></VerifiedGitHubLink>}
          <Link href={routeFor(locale, '/privacy/')}>{locale === 'zh' ? '隐私协议' : 'Privacy'}</Link>
          <Link href={routeFor(locale, '/copyright/')}>{locale === 'zh' ? '版权说明' : 'Copyright'}</Link>
        </div>
        <small>© {new Date().getFullYear()} {name}</small>
      </footer>
      <BackgroundMusic locale={locale} />
      <BackToTop locale={locale} />
      <Companion locale={locale} />
      <FeedbackDialog key={auth.user?.id || 'anonymous'} locale={locale} />
      <CommandPalette locale={locale} />
      <Toaster position="bottom-center" theme={dark ? 'dark' : 'light'} className="stationery-toaster" closeButton={false} offset={92} />
    </div>
  </>;
}

export function BackgroundMusic({locale}: {locale: Locale}) {
  const t = content[locale].controls;
  const track = music.tracks[0];
  const audio = useRef<HTMLAudioElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [hint, setHint] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [progress, setProgress] = useState({time: 0, duration: 0});
  const [volume, setVolume] = useState(music.volume);
  const [spectrum, setSpectrum] = useState<number[]>(() => Array(12).fill(0.18));

  const requestPlayback = useCallback(async (reload = false) => {
    const element = audio.current;
    if (!element || ['pending', 'playing'].includes(document.documentElement.dataset.opening || '')) return;
    userPaused.current = false;
    element.dataset.userPaused = '0';
    if (reload || element.error) element.load();
    try {
      await element.play();
      setBlocked(false);
    } catch (error) {
      if (userPaused.current) return;
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError') setBlocked(true);
      else if (name !== 'AbortError') setFailed(true);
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
      setProgress({time: a.currentTime || 0, duration: a.duration || 0});
    };
    const onPlay = () => {setPlaying(true); setFailed(false); setBlocked(false);};
    const onPause = () => setPlaying(false);
    const onError = () => {setFailed(true); setPlaying(false);};
    const onTime = () => setProgress({time: a.currentTime || 0, duration: a.duration || 0});
    sync();
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('error', onError);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('loadedmetadata', onTime);
    const observer = new MutationObserver(() => setBlocked(a.dataset.blocked === '1'));
    observer.observe(a, {attributes: true, attributeFilter: ['data-blocked']});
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
      if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey)) return;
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
    if (!track) {setHint(!hint); return;}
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
    if (!widget || !playing || !a) {
      widget?.style.setProperty('--audio-level', '0');
      return;
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
    if (reduced) {widget.style.setProperty('--audio-level', '0'); return;}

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
          node = {ctx, analyser, bins: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))};
          audioAnalyserMap.set(a, node);
        } else {
          void ctx.close().catch(() => {});
        }
      } catch { /* Safe harmonic fallback below. */ }
    }

    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 42 || document.hidden) return;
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
        const t = now / 1000;
        for (let i = 0; i < 12; i++) {
          const v = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(t * (2.6 + i * 0.35) + i * 0.9));
          bars.push(v);
          energy += v;
        }
        energy /= 12;
      }
      widget.style.setProperty('--audio-level', energy.toFixed(3));
      if (deckOpen) setSpectrum(bars);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      widget.style.setProperty('--audio-level', '0');
    };
  }, [playing, deckOpen]);

  return (
    <div ref={widgetRef} className={`music-widget ${playing ? 'is-playing' : ''}`}>
      <button className="music-toggle" aria-label={track ? (playing ? t.pause : t.play) : t.noMusic} onClick={toggle} aria-pressed={playing}>
        <span className="mini-record">{track ? (playing ? <Pause size={15} /> : <Play size={15} />) : <Music2 size={16} />}</span>
        <span className="music-copy">
          <strong>{failed ? t.audioError : track?.title || t.music}</strong>
          <small>{failed ? t.audioError : track ? (blocked ? t.blocked : track.artist) : t.noMusic}</small>
        </span>
        {playing ? <span className="audio-bars"><i /><i /><i /></span> : <Waves size={17} className="music-wave" />}
      </button>
      {track && !failed && (
        <button
          type="button"
          className="music-deck-toggle"
          aria-expanded={deckOpen}
          aria-label={locale === 'zh' ? '音乐控制面板' : 'Music controls'}
          onClick={() => setDeckOpen(v => !v)}
        >
          {deckOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      )}
      {deckOpen && track && !failed && (
        <div className="music-deck glass" role="region" aria-label={locale === 'zh' ? '播放器控制' : 'Player controls'}>
          <div className={`music-spectrum ${playing ? 'is-active' : ''}`} aria-hidden="true">
            {spectrum.map((v, i) => <span key={i} style={{transform: `scaleY(${(playing ? v : 0.16).toFixed(2)})`}} />)}
          </div>
          <label className="music-deck-row">
            <span className="music-deck-meta">
              <span>{track.title}</span>
              <span>{formatTime(progress.time)} / {formatTime(progress.duration)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={progress.duration || 100}
              step={0.5}
              value={Math.min(progress.time, progress.duration || 100)}
              aria-label={locale === 'zh' ? '播放进度' : 'Playback progress'}
              onChange={e => {
                const next = Number(e.target.value);
                if (audio.current && Number.isFinite(next)) audio.current.currentTime = next;
                setProgress(p => ({...p, time: next}));
              }}
            />
          </label>
          <label className="music-deck-row">
            <span className="music-deck-meta">
              <span style={{display: 'inline-flex', alignItems: 'center', gap: 5}}><Volume2 size={12} />{locale === 'zh' ? '音量' : 'Volume'}</span>
              <span>{Math.round(volume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-label={locale === 'zh' ? '音量调节' : 'Volume'}
              onChange={e => {
                const next = Number(e.target.value);
                setVolume(next);
                if (audio.current) audio.current.volume = next;
              }}
            />
          </label>
        </div>
      )}
      {hint && !track && <p className="music-hint" role="status">{t.noMusicHint}</p>}
    </div>
  );
}

export function CopyEmail({locale, email}: {locale: Locale; email: string}) {
  const [state, setState] = useState<'idle' | 'ok' | 'failed'>('idle');
  const t = content[locale].contact;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {if (timer.current) clearTimeout(timer.current);}, []);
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
      <span role="status">{state === 'ok' ? t.copied : state === 'failed' ? t.copyFail : t.copy}</span>
    </button>
  );
}
