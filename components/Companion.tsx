'use client';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { usePathname } from 'next/navigation';
import { EyeOff, PanelRightClose, RotateCcw, Sparkles } from 'lucide-react';
import { companionQuotes } from '../data/companion-quotes';
import { advanceCompanion, clampCompanion, type CompanionCursor, type Point } from '../lib/companion';
import type { Locale } from '../data/site';
import { useEnvironment } from './EnvironmentProvider';
import { useMotionEnabled } from './motion/MotionProvider';
import { sfxWindChime } from '../lib/sound';
import type { Season } from '../lib/environment';

type BurstItem = {
  id: number;
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  delay: number;
  glyph: string;
  tone: 'season' | 'gold' | 'accent';
};

type CompanionBurst = {
  id: number;
  items: BurstItem[];
};

const SEASON_GLYPH: Record<Season, string> = {
  spring: '❀',
  summer: '✧',
  autumn: '❦',
  winter: '❅',
};

type Gesture = {
  id: number;
  start: Point;
  origin: Point;
  width: number;
  height: number;
  moved: boolean;
};

export type CompanionPose = 'default' | 'blink' | 'wave' | 'sleep' | 'read' | 'write' | 'music';

const POSE_SOURCES: Record<CompanionPose, string> = {
  default: '/images/companion/pink-front-pen.webp',
  blink: '/images/companion/pink-blink.webp',
  wave: '/images/companion/pink-wave.webp',
  sleep: '/images/companion/pink-sleep.webp',
  read: '/images/companion/pink-read.webp',
  write: '/images/companion/pink-write.webp',
  music: '/images/companion/pink-music.webp',
};

export function Companion({ locale }: { locale: Locale }) {
  const root = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const bounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pathname = usePathname();
  const motion = useMotionEnabled();
  const { dark, season, companionMode, setCompanionMode } = useEnvironment();

  const [position, setPosition] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  const [bouncing, setBouncing] = useState(false);
  const [bursts, setBursts] = useState<CompanionBurst[]>([]);
  const burstSeq = useRef(0);
  const lastClickAt = useRef(0);
  const clickStreak = useRef(0);
  const burstTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const [cursor, setCursor] = useState<CompanionCursor | null>(null);
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [bubblePosition, setBubblePosition] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);

  // Contextual pose & auto-avoidance states (hydrated after initial render so cold mount keeps pink-front-pen.webp)
  const [poseReady, setPoseReady] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [waving, setWaving] = useState(false);
  const [writingFocus, setWritingFocus] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [quietNightIdle, setQuietNightIdle] = useState(false);
  const [autoYield, setAutoYield] = useState(false);
  const [failedSprites, setFailedSprites] = useState<Record<string, boolean>>({});

  const helpId = useId();
  const zh = locale === 'zh';
  const text = cursor ? companionQuotes[cursor.index][locale][cursor.part] : '';
  const pending = cursor !== null && cursor.part + 1 < companionQuotes[cursor.index][locale].length;

  useEffect(
    () => () => {
      if (bounceTimer.current) clearTimeout(bounceTimer.current);
      if (waveTimer.current) clearTimeout(waveTimer.current);
      for (const id of burstTimers.current) clearTimeout(id);
      burstTimers.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (!motion) {
      setBursts([]);
    }
  }, [motion]);

  // Activate contextual pose switching slightly after initial mount so cold first paint always uses pink-front-pen.webp
  useEffect(() => {
    const t = setTimeout(() => setPoseReady(true), 1400);
    return () => clearTimeout(t);
  }, []);

  // Periodic natural eye-blink when idle in daytime
  useEffect(() => {
    if (!poseReady || !motion) {
      setBlinking(false);
      return;
    }
    let blinkTimeout: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      if (document.hidden) return;
      setBlinking(true);
      blinkTimeout = setTimeout(() => setBlinking(false), 240);
    }, 5400);
    return () => {
      clearInterval(interval);
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [poseReady, motion]);

  // Observe background music interaction & input/textarea writing focus
  useEffect(() => {
    const html = document.documentElement;
    let userEngagedMusic = false;
    const syncMusic = () => {
      const deckOpen = Boolean(document.querySelector('.vinyl-turntable-widget.is-deck-open'));
      setMusicPlaying(html.dataset.music === 'playing' && (userEngagedMusic || deckOpen));
    };
    syncMusic();
    const mo = new MutationObserver(syncMusic);
    mo.observe(html, { attributes: true, attributeFilter: ['data-music'] });
    const onMusicClick = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('.music-widget')) {
        userEngagedMusic = true;
        requestAnimationFrame(syncMusic);
      }
    };
    document.addEventListener('click', onMusicClick, true);

    const onFocusIn = (e: FocusEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.matches('textarea, input[type="text"], input[type="email"], input[type="search"]')
      ) {
        setWritingFocus(true);
      }
    };
    const onFocusOut = () => {
      requestAnimationFrame(() => {
        const active = document.activeElement;
        setWritingFocus(
          Boolean(
            active instanceof HTMLElement &&
              active.matches('textarea, input[type="text"], input[type="email"], input[type="search"]'),
          ),
        );
      });
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      mo.disconnect();
      document.removeEventListener('click', onMusicClick, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // Quiet night resting state after calm idle period at night
  useEffect(() => {
    if (!dark || open || dragging || writingFocus) {
      setQuietNightIdle(false);
      return;
    }
    const timer = setTimeout(() => setQuietNightIdle(true), 4200);
    return () => clearTimeout(timer);
  }, [dark, open, dragging, writingFocus, pathname]);

  // Automatic collision avoidance against focused inputs, forms, and bottom action controls
  useEffect(() => {
    if (position !== null || companionMode !== 'active') {
      setAutoYield(false);
      return;
    }
    if (writingFocus) {
      setAutoYield(true);
      return;
    }
    let frame = 0;
    const checkOverlap = () => {
      frame = 0;
      const el = root.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.width === 0) return;
      const targets = document.querySelectorAll<HTMLElement>(
        '.form-bottom .button, .journal-pagination, .wall-pagination, .auth-submit, .reading-drawer',
      );
      let hit = false;
      for (const node of targets) {
        const r = node.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const overlaps =
          r.right > box.left + 8 &&
          r.left < box.right - 8 &&
          r.bottom > box.top + 8 &&
          r.top < box.bottom - 8;
        if (overlaps) {
          hit = true;
          break;
        }
      }
      setAutoYield(hit);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(checkOverlap);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [position, companionMode, writingFocus, pathname]);

  const cleanRoute = pathname.replace(/^\/zh(?=\/|$)/, '') || '/';

  const activePose: CompanionPose = useMemo(() => {
    if (!poseReady) return 'default';
    if (waving) return 'wave';
    if (writingFocus || cleanRoute === '/updates/' || cleanRoute === '/guestbook/') {
      if (writingFocus || cleanRoute === '/updates/') return 'write';
    }
    if (cleanRoute === '/reading/') return 'read';
    if (musicPlaying && !quietNightIdle) return 'music';
    if (dark && quietNightIdle && !open) return 'sleep';
    if (blinking) return 'blink';
    return 'default';
  }, [poseReady, waving, writingFocus, cleanRoute, musicPlaying, quietNightIdle, dark, open, blinking]);

  const showPoseOverlay = activePose !== 'default' && !failedSprites[activePose];

  useEffect(() => {
    if (activePose === 'default' || failedSprites[activePose]) return;
    const probe = new Image();
    probe.onerror = () => {
      setFailedSprites(prev => ({ ...prev, [activePose]: true }));
    };
    probe.src = POSE_SOURCES[activePose];
  }, [activePose, failedSprites]);

  useEffect(() => {
    const resize = () => {
      const view = { width: window.innerWidth, height: window.innerHeight };
      setViewport(view);
      const rect = root.current?.getBoundingClientRect();
      if (rect) setPosition(old => (old ? clampCompanion(old, rect, view) : null));
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    if (!cursor) return;
    setOpen(true);
    const timer = setTimeout(
      () => setOpen(false),
      Math.max(9000, Math.min(24000, text.length * 85)),
    );
    return () => clearTimeout(timer);
  }, [cursor, text]);

  useLayoutEffect(() => {
    const rect = root.current?.getBoundingClientRect();
    const speech = bubble.current;
    if (!open || !rect || !speech) return;
    const above = Math.max(60, rect.top - 24);
    const below = Math.max(60, window.innerHeight - rect.bottom - 24);
    const onTop = above >= speech.scrollHeight + 12 || above >= below;
    const maxHeight = Math.max(60, onTop ? above : below);
    const height = Math.min(speech.scrollHeight, maxHeight);
    setBubblePosition({
      left: Math.max(
        12,
        Math.min(
          rect.x + rect.width / 2 - speech.offsetWidth / 2,
          window.innerWidth - speech.offsetWidth - 12,
        ),
      ),
      top: onTop
        ? Math.max(12, rect.top - height - 12)
        : Math.min(window.innerHeight - height - 12, rect.bottom + 12),
      maxHeight,
    });
  }, [open, text, position, viewport]);

  function down(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    if (companionMode === 'docked') setCompanionMode('active');
    const rect = root.current!.getBoundingClientRect();
    suppressClick.current = false;
    gesture.current = {
      id: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: { x: rect.x, y: rect.y },
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.start.x;
    const dy = event.clientY - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < 7) return;
    g.moved = true;
    setDragging(true);
    setPosition(
      clampCompanion(
        { x: g.origin.x + dx, y: g.origin.y + dy },
        g,
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    suppressClick.current = g.moved || cancelled;
    gesture.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function speak(event: MouseEvent<HTMLButtonElement>) {
    // Pointer cancellation may produce no click. Never suppress keyboard activation.
    if (suppressClick.current && event.detail > 0) {
      suppressClick.current = false;
      return;
    }
    if (companionMode === 'docked') setCompanionMode('active');
    setQuietNightIdle(false);
    if (motion) {
      sfxWindChime();
      setBouncing(false);
      requestAnimationFrame(() => setBouncing(true));
      if (bounceTimer.current) clearTimeout(bounceTimer.current);
      bounceTimer.current = setTimeout(() => setBouncing(false), 450);
      if (poseReady) {
        setWaving(true);
        if (waveTimer.current) clearTimeout(waveTimer.current);
        waveTimer.current = setTimeout(() => setWaving(false), 1400);
      }

      const now = performance.now();
      clickStreak.current = now - lastClickAt.current < 3200 ? clickStreak.current + 1 : 1;
      lastClickAt.current = now;
      const musicActive = document.documentElement.dataset.music === 'playing';
      const accentGlyph =
        clickStreak.current >= 2 ? '♡' : musicActive ? '♪' : '✦';
      const primaryGlyph = SEASON_GLYPH[season];
      const bid = ++burstSeq.current;
      const items: BurstItem[] = Array.from({ length: 10 }, (_, idx) => {
        const angle = (Math.PI * 2 * idx) / 10 + ((bid * 0.41 + idx * 0.27) % 0.38) - 0.19;
        const dist = 42 + ((idx * 13 + bid * 7) % 28);
        const tone: BurstItem['tone'] =
          idx % 4 === 0 ? 'accent' : idx % 2 === 0 ? 'season' : 'gold';
        const glyph =
          tone === 'accent' ? accentGlyph : tone === 'season' ? primaryGlyph : '✦';
        return {
          id: idx,
          dx: Math.round(Math.cos(angle) * dist),
          dy: Math.round(Math.sin(angle) * dist - 12),
          rot: Math.round(((idx % 2 === 0 ? 1 : -1) * (24 + ((idx * 17) % 40)))),
          scale: tone === 'season' ? 1.05 : 0.9,
          delay: (idx % 3) * 28,
          glyph,
          tone,
        };
      });
      setBursts(prev => [...prev.slice(-1), { id: bid, items }]);
      const timerId = setTimeout(() => {
        burstTimers.current.delete(timerId);
        setBursts(prev => prev.filter(b => b.id !== bid));
      }, 920);
      burstTimers.current.add(timerId);
    }
    setCursor(current => advanceCompanion(current));
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setPosition(null);
      setCompanionMode('active');
      return;
    }
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const step = delta[event.key];
    if (!step) return;
    event.preventDefault();
    const rect = root.current!.getBoundingClientRect();
    const distance = event.shiftKey ? 32 : 12;
    setPosition(
      clampCompanion(
        { x: rect.x + step.x * distance, y: rect.y + step.y * distance },
        rect,
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }

  if (companionMode === 'hidden') {
    return (
      <button
        type="button"
        className="companion-restore-tab glass"
        aria-label={zh ? '唤回桌宠小伙伴' : 'Show little companion'}
        title={zh ? '唤回桌宠小伙伴' : 'Show little companion'}
        onClick={() => {
          setPosition(null);
          setCompanionMode('active');
        }}
      >
        <Sparkles size={14} />
        <span>{zh ? '唤回桌宠' : 'Companion'}</span>
      </button>
    );
  }

  return (
    <div
      ref={root}
      data-pose={activePose}
      className={`little-companion ${dragging ? 'is-dragging' : ''} ${companionMode === 'docked' ? 'is-docked' : ''} ${autoYield && !open ? 'is-auto-yielding' : ''}`}
      style={
        position
          ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' }
          : undefined
      }
    >
      {open && (
        <div
          ref={bubble}
          className="companion-speech"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          style={bubblePosition ? bubblePosition : { visibility: 'hidden' }}
        >
          <p className="companion-speech-text">{text}</p>
          {pending && (
            <small>{zh ? '再点一下，听下一句' : 'Tap again for the next line'}</small>
          )}
        </div>
      )}

      {/* Celebratory seasonal particle burst & dual halo rings on companion click */}
      {motion && bursts.length > 0 && (
        <div className="companion-burst-layer" aria-hidden="true">
          {bursts.map(burst => (
            <div className="companion-burst" key={burst.id}>
              <span className="companion-burst-ring is-outer" />
              <span className="companion-burst-ring is-inner" />
              {burst.items.map(item => (
                <span
                  key={item.id}
                  className={`companion-burst-particle is-${item.tone}`}
                  style={
                    {
                      '--burst-x': `${item.dx}px`,
                      '--burst-y': `${item.dy}px`,
                      '--burst-rot': `${item.rot}deg`,
                      '--burst-scale': String(item.scale),
                      animationDelay: `${item.delay}ms`,
                    } as CSSProperties
                  }
                >
                  {item.glyph}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Ambient non-intrusive mood glyphs (music notes / sleepy zZz) */}
      <div className="companion-ambient-glyphs" aria-hidden="true">
        {activePose === 'music' && motion && <span className="glyph-note">♪</span>}
        {activePose === 'sleep' && motion && <span className="glyph-zzz">zZz</span>}
      </div>

      {/* Hover quick dock / reset / hide mini controls */}
      <div className="companion-quick-tools">
        {position !== null && (
          <button
            type="button"
            className="companion-tool-btn"
            aria-label={zh ? '复位桌宠位置' : 'Reset companion position'}
            title={zh ? '复位位置' : 'Reset position'}
            onClick={() => {
              setPosition(null);
              setCompanionMode('active');
            }}
          >
            <RotateCcw size={12} />
          </button>
        )}
        <button
          type="button"
          className="companion-tool-btn"
          aria-label={
            companionMode === 'docked'
              ? zh
                ? '展开桌宠'
                : 'Undock companion'
              : zh
                ? '贴边收起桌宠'
                : 'Dock companion to edge'
          }
          title={companionMode === 'docked' ? (zh ? '展开' : 'Undock') : zh ? '贴边收起' : 'Dock'}
          onClick={() => {
            setPosition(null);
            setCompanionMode(companionMode === 'docked' ? 'active' : 'docked');
          }}
        >
          <PanelRightClose size={12} />
        </button>
        <button
          type="button"
          className="companion-tool-btn"
          aria-label={zh ? '隐藏桌宠' : 'Hide companion'}
          title={zh ? '隐藏桌宠' : 'Hide'}
          onClick={() => {
            setOpen(false);
            setCompanionMode('hidden');
          }}
        >
          <EyeOff size={12} />
        </button>
      </div>

      <button
        type="button"
        className={`companion-button ${bouncing && motion ? 'is-bouncing' : ''}`}
        aria-label={zh ? '和小伙伴聊一句' : 'Chat with the little companion'}
        aria-describedby={helpId}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={event => finish(event)}
        onPointerCancel={event => finish(event, true)}
        onLostPointerCapture={event => finish(event, true)}
        onClick={speak}
        onKeyDown={keyboard}
      >
        <img
          src={POSE_SOURCES.default}
          alt=""
          width="640"
          height="640"
          draggable={false}
          className={showPoseOverlay ? 'is-pose-covered' : undefined}
        />
        {showPoseOverlay && (
          <span
            className="companion-pose-overlay"
            aria-hidden="true"
            style={{ backgroundImage: `url(${POSE_SOURCES[activePose]})` }}
          />
        )}
      </button>

      <span id={helpId} className="companion-help">
        {zh
          ? '点击说话，拖动移动。键盘方向键移动，Home 复位，Esc 收起气泡。'
          : 'Click to chat, drag to move. Arrow keys move, Home resets, Escape dismisses the bubble.'}
      </span>
    </div>
  );
}
