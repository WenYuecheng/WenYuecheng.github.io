import config from '../public/opening/scene.json';
import { parseOpeningScene } from '../lib/opening';

export const openingPoster = parseOpeningScene(config)?.image;

// These rules and the bootstrap execute in <head>, before any page content paints.
export const openingGateStyles = `
#opening-bootstrap{display:none}
html[data-opening=pending]{overflow:hidden}
html[data-opening=pending] .site-experience{visibility:hidden!important}
html[data-opening=pending] #opening-bootstrap{position:fixed;inset:0;z-index:210;display:grid;place-items:center;overflow:hidden;background:#000;color:#cbe8ff;font-family:system-ui,sans-serif}
html #opening-bootstrap .opening-bootstrap-halo{position:absolute;width:min(70vw,640px);aspect-ratio:1;border-radius:50%;background:radial-gradient(ellipse,#15365366,transparent 65%);animation:opening-bootstrap-breathe 3s ease-in-out infinite alternate!important;pointer-events:none}
.opening-bootstrap-copy{position:relative;text-align:center;padding:24px}
.opening-bootstrap-copy strong{display:block;font-family:Georgia,serif;font-size:clamp(26px,5vw,46px);font-weight:400;letter-spacing:.025em}
.opening-bootstrap-copy p{margin:16px 0 24px;font-size:12px;letter-spacing:.08em;color:#9fb5c9}
html #opening-bootstrap .opening-bootstrap-line{width:140px;height:1px;margin:auto;background:linear-gradient(90deg,transparent,#9ddcff,transparent);animation:opening-bootstrap-breathe 1.6s ease-in-out infinite alternate!important}
#opening-bootstrap-skip{position:absolute;right:24px;top:24px;border:1px solid #d8ebff66;border-radius:30px;background:#07101e;color:#eaf4ff;padding:10px 18px;font:13px system-ui,sans-serif;cursor:pointer}
#opening-bootstrap-skip:focus-visible{outline:3px solid #9ddcff;outline-offset:4px}
.opening-bootstrap-zh{display:none}
html[lang=zh-CN] .opening-bootstrap-en{display:none}
html[lang=zh-CN] .opening-bootstrap-zh{display:inline}
#opening-short-veil{display:none;pointer-events:none}
html[data-opening=short]:not([data-motion=off]) #opening-short-veil{display:block;position:fixed;inset:0;z-index:195;background:radial-gradient(ellipse at 65% 28%,rgba(255,248,239,.92),rgba(233,169,184,.36) 52%,rgba(255,248,239,.88));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);animation:opening-short-reveal .72s cubic-bezier(.22,1,.36,1) forwards}
html.dark[data-opening=short]:not([data-motion=off]) #opening-short-veil{background:radial-gradient(ellipse at 65% 28%,rgba(23,29,56,.92),rgba(98,70,95,.45) 55%,rgba(23,29,56,.9))}
@keyframes opening-bootstrap-breathe{from{opacity:.35;transform:scale(.96)}to{opacity:1;transform:scale(1.04)}}
@keyframes opening-short-reveal{0%{opacity:.95;transform:scale(1.02)}100%{opacity:0;transform:scale(1)}}
`;

export const openingBootstrap = `(()=>{
const root=document.documentElement;
const cleanPath=location.pathname.replace(/\\/+$/,'')||'/';
const isHome=cleanPath==='/'||cleanPath==='/zh'||location.search.includes('intro=preview');
root.lang=location.pathname.startsWith('/zh')?'zh-CN':'en';root.dataset.motion='on';
const month=new Date().getMonth()+1;
let season=month>=3&&month<=5?'spring':month>=6&&month<=8?'summer':month>=9&&month<=11?'autumn':'winter';
try{
root.classList.toggle('dark',localStorage.getItem('yuecheng-theme')==='dark');
const savedMotion=localStorage.getItem('yuecheng-motion');
const savedTier=localStorage.getItem('yuecheng-motion-tier');
const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const off=reduced||savedMotion==='off'||savedTier==='static';
root.dataset.motion=off?'off':'on';
root.dataset.motionTier=off?'static':(savedTier==='lite'||savedTier==='immersive'?savedTier:(innerWidth<768?'lite':'immersive'));
const sp=localStorage.getItem('yuecheng-season');
if(sp==='spring'||sp==='summer'||sp==='autumn'||sp==='winter')season=sp;
root.dataset.sfx=localStorage.getItem('yuecheng-sfx')==='on'?'on':'off';
}catch{}
root.dataset.season=season;
if(!${Boolean(parseOpeningScene(config))})return;
if(isHome){
root.dataset.opening='pending';
const release=()=>{if(root.dataset.opening!=='pending')return;root.dataset.opening='skipped';document.dispatchEvent(new Event('opening:skip'))};
const click=e=>{if(e.target instanceof Element&&e.target.closest('#opening-bootstrap-skip'))release()};
const key=e=>{if(e.key==='Escape')release()};
document.addEventListener('click',click);window.addEventListener('keydown',key);
}else{
root.dataset.opening='short';
}
})();`;

export function OpeningGate() {
  return (
    <>
      <div id="opening-bootstrap" role="status" aria-live="polite">
        <div className="opening-bootstrap-halo" aria-hidden="true" />
        <div className="opening-bootstrap-copy">
          <strong>Eugene</strong>
          <p>
            <span className="opening-bootstrap-en">Follow the light into my world.</span>
            <span className="opening-bootstrap-zh">循着微光，走进我的世界。</span>
          </p>
          <div className="opening-bootstrap-line" aria-hidden="true" />
        </div>
        <button type="button" id="opening-bootstrap-skip">
          <span className="opening-bootstrap-en">Skip intro</span>
          <span className="opening-bootstrap-zh">跳过动画</span>
        </button>
      </div>
      <div id="opening-short-veil" aria-hidden="true" />
    </>
  );
}
