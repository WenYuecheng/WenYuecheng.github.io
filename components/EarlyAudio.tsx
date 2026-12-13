import { music } from '../data/site';

const bootstrap = `(()=>{const a=document.getElementById('site-audio'),r=document.documentElement;if(!a)return;a.volume=${music.volume};const busy=()=>['pending','playing','short','replaying'].includes(r.dataset.opening||'');const sync=()=>{r.dataset.music=a.error?'failed':a.paused?(a.dataset.blocked==='1'?'blocked':'paused'):'playing'};const play=()=>{if(a.dataset.userPaused==='1'||!r.dataset.opening||busy())return;a.preload='auto';a.play().then(()=>{a.dataset.blocked='0';sync()}).catch(e=>{if(e.name==='NotAllowedError')a.dataset.blocked='1';sync()})};a.addEventListener('play',sync);a.addEventListener('pause',sync);a.addEventListener('error',sync);document.addEventListener('click',e=>{if(!(e.target instanceof Element))return;if(!e.target.closest('.music-widget')&&a.dataset.blocked==='1')play()});document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&a.dataset.blocked==='1'&&!(e.target instanceof Element&&e.target.closest('.music-widget')))play()});new MutationObserver(()=>{if(!busy())play()}).observe(r,{attributes:true,attributeFilter:['data-opening']});play()})();`;

export function EarlyAudio() {
  const track = music.tracks[0];
  return track ? (
    <>
      <audio id="site-audio" src={track.src} loop preload="none" />
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  ) : null;
}
