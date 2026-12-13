import { music } from '../data/site';

// Start the site's music player before hydration, but wait for the intro to finish.
// Keep the fade separate from the visitor's volume setting.
const bootstrap = `(() => {
  const a = document.getElementById('site-audio');
  const root = document.documentElement;
  if (!a) return;
  const targetVolume = () => {
    const v = Number(a.dataset.targetVolume);
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : ${music.volume};
  };
  const busy = () => ['pending','playing','short','replaying'].includes(root.dataset.opening);
  const sync = () => {
    root.dataset.music = a.error ? 'failed' : !a.paused ? 'playing' :
      a.dataset.blocked === '1' ? 'blocked' : 'paused';
  };
  let frame = 0;
  let attempt = 0;
  const stopFade = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    a.volume = targetVolume();
  };
  const play = async (fade = false) => {
    if (a.dataset.userPaused === '1' || !root.dataset.opening || busy()) return;
    const id = ++attempt;
    stopFade();
    const target = targetVolume();
    const start = Math.min(target, 0.04);
    fade = fade && root.dataset.motion !== 'off' && target > start;
    if (fade) a.volume = start;
    a.preload = 'auto';
    try {
      await a.play();
    } catch (error) {
      if (id !== attempt) return;
      stopFade();
      if (error.name === 'NotAllowedError') a.dataset.blocked = '1';
      sync();
      return;
    }
    if (id !== attempt || a.paused) return;
    a.dataset.blocked = '0';
    sync();
    if (!fade) return;
    const t0 = performance.now();
    const tick = now => {
      if (a.paused || targetVolume() !== target) return stopFade();
      const p = Math.max(0, Math.min(1, (now - t0) / 180));
      a.volume = start + (target - start) * p * (2 - p);
      if (p < 1) frame = requestAnimationFrame(tick);
      else stopFade();
    };
    frame = requestAnimationFrame(tick);
  };
  a.addEventListener('play', sync);
  a.addEventListener('pause', () => {
    if (a.paused) { attempt++; stopFade(); }
    sync();
  });
  a.addEventListener('error', sync);
  const retry = event => {
    if (a.dataset.blocked === '1' && !(event.target instanceof Element &&
        event.target.closest('.music-widget'))) play();
  };
  document.addEventListener('click', retry);
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') retry(event);
  });
  let previous = root.dataset.opening;
  new MutationObserver(() => {
    const current = root.dataset.opening;
    if (!busy() && previous !== current) play(previous === 'playing' || previous === 'replaying');
    previous = current;
  }).observe(root, {attributes:true, attributeFilter:['data-opening']});
  a.volume = targetVolume();
  play();
})();`;

export function EarlyAudio() {
  const track = music.tracks[0];
  return track ? (
    <>
      <audio id="site-audio" src={track.src} loop preload="none" />
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  ) : null;
}
