'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { usePathname } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import {
  OPENING_DURATION,
  parseOpeningScene,
  projectOpeningPoint,
  type OpeningScene as Scene,
} from '../lib/opening';
import { useIdentity } from './PrivateContent';
import { OpeningMist } from './OpeningMist';

export const REPLAY_OPENING_EVENT = 'opening:replay';

let cachedOpeningConfig: Scene | null = null;
let cachedOpeningArtSize: { width: number; height: number } | null = null;

export function OpeningScene() {
  const { name } = useIdentity();
  const pathname = usePathname();
  const [scene, setScene] = useState<Scene | null>(null);
  const [ready, setReady] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [artSize, setArtSize] = useState({ width: 1536, height: 1024 });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [soundBlocked, setSoundBlocked] = useState(false);
  const finishRef = useRef<(immediate?: boolean) => void>(() => {});
  const initialPath = useRef(pathname);
  const [videoPhase, setVideoPhase] = useState<'loading' | 'awaiting' | 'buffering' | 'error' | 'playing'>('loading');
  const requestVideo = useRef<(sound: boolean) => void>(() => {});
  const videoRef = useRef<HTMLVideoElement>(null);
  const replayContext = useRef<{ scrollY: number } | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);

  const startReplay = useCallback(() => {
    const html = document.documentElement;
    if (['pending', 'playing', 'replaying'].includes(html.dataset.opening || '')) return;
    const audio = document.getElementById('site-audio') as HTMLAudioElement | null;
    audio?.pause();
    replayContext.current = { scrollY: window.scrollY };
    html.dataset.opening = 'replaying';
    setHandoff(false);
    setSoundBlocked(false);
    // For a cached replay, mount and start the video within the actual user gesture.
    flushSync(() => setReplayNonce(n => n + 1));
  }, []);

  useEffect(() => {
    window.addEventListener(REPLAY_OPENING_EVENT, startReplay);
    return () => window.removeEventListener(REPLAY_OPENING_EVENT, startReplay);
  }, [startReplay]);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const isReplaying = replayNonce > 0 && html.dataset.opening === 'replaying';

    if (!isReplaying) {
      if (html.dataset.opening === 'skipped') {
        html.dataset.opening = 'complete';
        return;
      }
      // Direct inner-page entry: 600-800ms short transition (releases immediately if scene.json is disabled or motion is off)
      if (html.dataset.opening === 'short') {
        let shortDone = false;
        let shortTimer: ReturnType<typeof setTimeout> | undefined;
        const controller = new AbortController();
        const completeShort = () => {
          if (shortDone) return;
          shortDone = true;
          controller.abort();
          clearTimeout(shortTimer);
          if (html.dataset.opening === 'short') html.dataset.opening = 'complete';
        };
        const still =
          html.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (still) {
          completeShort();
          return;
        }
        shortTimer = setTimeout(completeShort, 680);
        void fetch('/opening/scene.json', { signal: controller.signal, cache: 'no-store' })
          .then(res => (res.ok ? res.json() : null))
          .then(raw => {
            if (shortDone) return;
            const cfg = parseOpeningScene(raw);
            if (!cfg) {
              completeShort();
              return;
            }
            cachedOpeningConfig = cfg;
            const img = new Image();
            img.onload = () => {
              cachedOpeningArtSize = { width: img.naturalWidth, height: img.naturalHeight };
            };
            img.src = cfg.image;
          })
          .catch(() => completeShort());
        const onEsc = (e: KeyboardEvent) => {
          if (e.key === 'Escape') completeShort();
        };
        window.addEventListener('keydown', onEsc);
        return () => {
          completeShort();
          window.removeEventListener('keydown', onEsc);
        };
      }
      if (html.dataset.opening === 'complete') return;
      html.dataset.opening = 'pending';
    }

    const expectedState = isReplaying ? 'replaying' : 'pending';
    const mayPlay = () => !cancelled && html.dataset.opening === expectedState;

    let cancelled = false;
    let ending: ReturnType<typeof setTimeout> | undefined;
    let bloomTimer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    let unlock: (() => void) | undefined;

    const finalize = () => {
      // A finished effect also cleans up when a new replay starts. Leave the new replay intact.
      if (cancelled) return;
      cancelled = true;
      controller.abort();
      clearTimeout(ending);
      clearTimeout(bloomTimer);
      unlock?.();
      unlock = undefined;
      document.documentElement.dataset.opening = 'complete';
      setHandoff(false);
      setSoundBlocked(false);
      setScene(null);
      setReady(false);

      const ctx = replayContext.current;
      if (ctx) {
        replayContext.current = null;
        requestAnimationFrame(() => {
          window.scrollTo({ top: ctx.scrollY, behavior: 'instant' });
        });
      }
    };

    const finish = (immediate = true) => {
      if (cancelled) return;
      const still =
        document.documentElement.dataset.motion === 'off' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (immediate || still) {
        finalize();
        return;
      }
      // Smooth light-bloom & camera push-in handoff into the study window
      setHandoff(true);
      unlock?.();
      unlock = undefined;
      clearTimeout(bloomTimer);
      bloomTimer = setTimeout(finalize, 460);
    };

    finishRef.current = finish;

    const activateScene = (config: Scene, dims: { width: number; height: number }) => {
      if (cancelled || !mayPlay()) return;
      const overflow = document.body.style.overflow;
      const content = document.querySelector<HTMLElement>('.site-experience');
      const previousInert = content?.inert;
      const focused = document.activeElement;
      document.body.style.overflow = 'hidden';
      if (content) content.inert = true;
      unlock = () => {
        document.body.style.overflow = overflow;
        if (content) content.inert = previousInert ?? false;
        if (focused instanceof HTMLElement && document.contains(focused)) {
          focused.focus({ preventScroll: true });
        }
      };
      setArtSize(dims);
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      setScene(config);
      setReady(true);
      if (!config.video) ending = setTimeout(() => finish(false), OPENING_DURATION);
    };

    const load = async () => {
      if (isReplaying && cachedOpeningConfig && cachedOpeningArtSize) {
        activateScene(cachedOpeningConfig, cachedOpeningArtSize);
        return;
      }
      try {
        const response = await fetch('/opening/scene.json', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) {
          finish(true);
          return;
        }
        const config = parseOpeningScene(await response.json());
        if (!config) {
          finish(true);
          return;
        }
        const openFrame = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error('Opening image unavailable'));
          image.fetchPriority = 'high';
          image.src = config.image;
        });
        const dims = { width: openFrame.naturalWidth, height: openFrame.naturalHeight };
        cachedOpeningConfig = config;
        cachedOpeningArtSize = dims;
        activateScene(config, dims);
      } catch {
        finish(true);
      }
    };

    void load();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(true);
    };
    const onSkip = () => finish(true);
    document.addEventListener('opening:skip', onSkip);
    window.addEventListener('keydown', onKey);
    return () => {
      finalize();
      document.removeEventListener('opening:skip', onSkip);
      window.removeEventListener('keydown', onKey);
    };
  }, [replayNonce]);

  useEffect(() => {
    if (pathname !== initialPath.current && !replayContext.current) {
      finishRef.current(true);
    }
    initialPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const leave = () => finishRef.current(true);
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);

  useLayoutEffect(() => {
    if (!scene) return;
    const html = document.documentElement;
    const isReplaying = html.dataset.opening === 'replaying';
    if (!scene.video) {
      if (!isReplaying) html.dataset.opening = 'playing';
    } else {
      const layer = document.querySelector<HTMLElement>('.opening-scene');
      if (layer) layer.inert = false;
    }
    const update = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [scene]);

  useEffect(() => {
    if (scene && !scene.video) {
      document.querySelector<HTMLButtonElement>('.opening-skip')?.focus({ preventScroll: true });
    }
  }, [scene]);

  useLayoutEffect(() => {
    const video = videoRef.current;
    const root = video?.closest<HTMLElement>('.opening-scene');
    if (!scene?.video || !video || !root) return;
    if (video.getAttribute('src') !== scene.video) video.src = scene.video;
    const audio = document.getElementById('site-audio') as HTMLAudioElement | null;
    audio?.pause();
    const html = document.documentElement;
    const isReplaying = html.dataset.opening === 'replaying';
    const touchBrowser = /iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent);
    let disposed = false;
    let started = false;
    let attempt = 0;
    let pending = false;
    let gestureBlocked = false;
    let resumeAfterHidden = false;
    let mediaFailed = false;

    const timedAnimations = () =>
      root
        .getAnimations({ subtree: true })
        .filter(a => Number(a.effect?.getTiming().duration) === OPENING_DURATION);
    const align = (paused: boolean) => {
      for (const animation of timedAnimations()) {
        animation.currentTime = video.currentTime * 1000;
        if (paused) animation.pause();
        else animation.play();
      }
    };
    const soundState = () => {
      if (disposed) return;
      const audible = !video.paused && !video.muted;
      html.dataset.openingSound = audible ? 'playing' : 'blocked';
      setSoundBlocked(!video.paused && video.muted);
    };
    const phase = (value: typeof videoPhase) => {
      if (!disposed) setVideoPhase(value);
    };
    const playing = () => {
      if (disposed) return;
      pending = false;
      gestureBlocked = false;
      mediaFailed = false;
      root.dataset.media = 'video';
      root.inert = false;
      if (!isReplaying) html.dataset.opening = 'playing';
      phase('playing');
      soundState();
      align(false);
      if (!started) {
        started = true;
        root.querySelector<HTMLButtonElement>('.opening-skip')?.focus({ preventScroll: true });
      }
    };
    const failed = () => {
      if (disposed) return;
      mediaFailed = true;
      pending = false;
      align(true);
      phase('error');
      soundState();
    };
    const play = (withSound: boolean, reload = false) => {
      if (disposed) return;
      const current = ++attempt;
      gestureBlocked = false;
      if (
        mediaFailed ||
        video.error ||
        (reload && video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE)
      ) {
        if (!reload) {
          failed();
          return;
        }
        mediaFailed = false;
        video.load();
        phase('loading');
      }
      video.hidden = false;
      video.muted = !withSound;
      pending = true;
      void video
        .play()
        .then(() => {
          if (disposed || current !== attempt) return;
          pending = false;
          if (!video.paused && video.readyState >= 2) playing();
          else soundState();
        })
        .catch(error => {
          if (disposed || current !== attempt) return;
          pending = false;
          if (withSound && error?.name === 'NotAllowedError') {
            play(false);
            return;
          }
          align(true);
          soundState();
          if (
            mediaFailed ||
            video.error ||
            ['NotSupportedError', 'NetworkError'].includes(error?.name)
          ) {
            failed();
            return;
          }
          gestureBlocked = error?.name !== 'AbortError';
          phase(gestureBlocked ? 'awaiting' : 'loading');
        });
    };
    requestVideo.current = sound => play(sound, true);
    const unlock = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === 'Escape') return;
      if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return;
      if (event.type === 'pointerup' && (event as PointerEvent).pointerType === 'mouse') return;
      if (
        event.target instanceof Element &&
        event.target.closest('.opening-skip,.opening-play-button')
      ) {
        return;
      }
      if (video.paused || video.muted) {
        play(true, mediaFailed || Boolean(video.error));
      }
    };
    const bridge = () => {
      if (!disposed && video.paused) play(false);
    };
    const canPlay = () => {
      if (!disposed && !mediaFailed && !video.error && video.paused && !pending && !gestureBlocked) {
        play(false);
      }
    };
    const waiting = () => {
      if (disposed || mediaFailed) return;
      align(true);
      phase(started ? 'buffering' : 'loading');
    };
    const paused = () => {
      if (disposed || mediaFailed || video.ended) return;
      align(true);
      phase(document.hidden ? 'buffering' : 'awaiting');
      soundState();
    };
    const ended = () => {
      if (!disposed) finishRef.current(false);
    };
    const adjust = () => {
      if (disposed) return;
      for (const animation of timedAnimations()) {
        if (Math.abs(Number(animation.currentTime) - video.currentTime * 1000) > 180) {
          animation.currentTime = video.currentTime * 1000;
        }
      }
    };
    const visibility = () => {
      if (document.hidden) {
        resumeAfterHidden = !video.paused;
        if (resumeAfterHidden) video.pause();
      } else if (resumeAfterHidden) {
        resumeAfterHidden = false;
        play(!video.muted);
      }
    };
    for (const [event, handler] of [
      ['playing', playing],
      ['waiting', waiting],
      ['pause', paused],
      ['canplay', canPlay],
      ['timeupdate', adjust],
      ['ended', ended],
      ['error', failed],
      ['volumechange', soundState],
    ] as const) {
      video.addEventListener(event, handler);
    }
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('pointerup', unlock);
    document.addEventListener('click', unlock);
    document.addEventListener('touchend', unlock, { passive: true });
    document.addEventListener('keydown', unlock);
    document.addEventListener('WeixinJSBridgeReady', bridge);
    document.addEventListener('visibilitychange', visibility);
    video.setAttribute('webkit-playsinline', 'true');
    const tryUnmuted = !touchBrowser || isReplaying;
    video.defaultMuted = !tryUnmuted;
    video.muted = !tryUnmuted;
    video.volume = 0.65;
    try {
      video.currentTime = 0;
    } catch {
      /* Newly loaded video already starts at zero. */
    }
    root.inert = false;
    root.dataset.media = 'loading';
    if (!isReplaying) html.dataset.opening = 'playing';
    phase('loading');
    align(true);
    play(tryUnmuted);
    return () => {
      disposed = true;
      attempt++;
      requestVideo.current = () => {};
      for (const [event, handler] of [
        ['playing', playing],
        ['waiting', waiting],
        ['pause', paused],
        ['canplay', canPlay],
        ['timeupdate', adjust],
        ['ended', ended],
        ['error', failed],
        ['volumechange', soundState],
      ] as const) {
        video.removeEventListener(event, handler);
      }
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('pointerup', unlock);
      document.removeEventListener('click', unlock);
      document.removeEventListener('touchend', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('WeixinJSBridgeReady', bridge);
      document.removeEventListener('visibilitychange', visibility);
      video.autoplay = false;
      video.pause();
      video.removeAttribute('src');
      video.load();
      delete html.dataset.openingSound;
    };
  }, [scene]);

  if (!scene) return null;
  const zh = pathname.startsWith('/zh');
  const mobile = viewport.width <= 600;
  const crop = mobile ? { focusX: 50, focusY: 50 } : scene;
  const sun = projectOpeningPoint(
    { x: scene.sunX, y: scene.sunY },
    crop,
    artSize,
    viewport,
    mobile ? 'contain' : 'cover',
  );

  return (
    <div
      data-playback={scene.video ? videoPhase : undefined}
      data-handoff={handoff ? 'bloom' : undefined}
      className={`opening-scene ${ready ? 'opening-playing' : ''} ${handoff ? 'is-handing-off' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={zh ? '晨光水雾开屏动画' : 'Sunrise through mist opening'}
      style={
        {
          '--opening-duration': `${OPENING_DURATION}ms`,
          '--opening-focus-x': `${scene.focusX}%`,
          '--opening-focus-y': `${scene.focusY}%`,
          '--opening-sun-x': `${sun.x}px`,
          '--opening-sun-y': `${sun.y}px`,
        } as CSSProperties
      }
    >
      <div className="opening-landscape" aria-hidden="true">
        <img className="opening-ambient" src={scene.image} alt="" />
        <img className="opening-art" src={scene.image} alt="" />
        {scene.video && (
          <video
            ref={videoRef}
            className="opening-video"
            src={scene.video}
            poster={scene.image}
            playsInline
            preload="auto"
            disablePictureInPicture
            controlsList="nodownload nofullscreen noremoteplayback"
          />
        )}
      </div>
      <div className="opening-sunlight" aria-hidden="true" />
      <div className="opening-sun-rays" aria-hidden="true" />
      <div className="opening-fog-fallback" aria-hidden="true" />
      <OpeningMist />
      <div className="opening-night" aria-hidden="true" />
      <div className="opening-bloom-flare" aria-hidden="true" />
      <div className="opening-sun-dust" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 23 + 9) % 100}%`,
              top: `${(i * 31 + 17) % 100}%`,
              animationDelay: `${i * 0.17}s`,
            }}
          />
        ))}
      </div>
      <div className="opening-title-block">
        <div className="opening-site-title">{name}</div>
        <p className="opening-welcome">
          {zh ? '雾散之后，光会进来。' : 'Where the mist clears, light finds a way.'}
        </p>
      </div>
      {scene.video && videoPhase === 'playing' && soundBlocked && !handoff && (
        <p className="opening-audio-hint" role="status" aria-live="polite">
          {zh ? '✦ 轻触任意处聆听晨光原声' : '✦ Tap anywhere for morning soundtrack'}
        </p>
      )}
      {scene.video && videoPhase !== 'playing' && !handoff && (
        <div className="opening-play-prompt">
          <strong>Eugene</strong>
          <p role="status">
            {videoPhase === 'error'
              ? zh
                ? '视频暂时没加载好，再试一下吧。'
                : 'The video could not load. Give it another try.'
              : videoPhase === 'buffering'
                ? zh
                  ? '视频正在缓冲，稍等一下…'
                  : 'Buffering the video…'
                : zh
                  ? '正在准备开屏视频，点一下也可以开始。'
                  : 'Preparing the opening video. You can tap to start.'}
          </p>
          <button
            type="button"
            className="opening-play-button"
            onClick={() => requestVideo.current(true)}
          >
            {videoPhase === 'error'
              ? zh
                ? '重新加载视频'
                : 'Retry video'
              : zh
                ? '点击播放开屏'
                : 'Play opening video'}
            <ArrowRight size={18} />
          </button>
        </div>
      )}
      <button className="opening-skip" onClick={() => finishRef.current(true)}>
        {zh ? '跳过动画' : 'Skip intro'}
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
