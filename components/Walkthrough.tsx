'use client';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Pause, Play, RotateCcw } from 'lucide-react';

function FlowTrace({ wave, progress }: { wave: boolean; progress: number }) {
  const path = wave
    ? 'M1 18 H32 Q36 18 40 12 T48 18 T56 18 Q62 -12 69 18 T82 18 Q87 4 92 18 T102 18 Q106 13 110 18 H151'
    : 'M1 18 H35 C53 18 48 5 66 5 H91 C110 5 101 18 122 18 H151';
  return (
    <svg className="flow-trace" viewBox="0 0 152 36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {!wave && <path opacity=".38" d="M35 18 C53 18 48 31 66 31 H91 C110 31 101 18 122 18" />}
      <path d={path} opacity=".24" />
      <path d={path} pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} />
    </svg>
  );
}

export function Walkthrough({
  stages, locale, slug, explanations,
}: {
  stages: string[];
  locale: 'en' | 'zh';
  slug: string;
  explanations: string[];
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const zh = locale === 'zh';
  const count = stages.length;
  const last = step === count - 1;
  const number = (n: number) => String(n).padStart(2, '0');

  useEffect(() => {
    const element = panel.current;
    if (!element || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      element.toggleAttribute('data-in-view', entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [count]);

  useEffect(() => {
    if (!playing) return;
    const delay = Math.max(5500, (explanations[step]?.length ?? 0) * (zh ? 170 : 58));
    const timer = window.setTimeout(() => {
      if (last) setPlaying(false);
      else setStep(n => n + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, step, last, zh, explanations]);

  if (!count) return null;
  const go = (index: number) => {
    setPlaying(false);
    setStep(index);
  };
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
      : ['ArrowRight', 'ArrowDown'].includes(event.key) ? (step + 1) % count
      : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? (step + count - 1) % count : -1;
    if (index < 0) return;
    event.preventDefault();
    go(index);
    event.currentTarget.querySelectorAll('button')[index]?.focus();
  };

  return (
    <div ref={panel} className={`walkthrough ${slug}`}>
      <div className="flow-stages" role="group" aria-label={zh ? '选择流程步骤' : 'Choose a step'} onKeyDown={navigate}>
        {stages.map((label, i) => (
          <button key={i} type="button" aria-pressed={step === i} aria-controls="flow-detail"
            className={i === step ? 'selected' : i < step ? 'complete' : ''} onClick={() => go(i)}>
            <span className="flow-index" aria-hidden="true">{i < step ? <Check size={15} /> : number(i + 1)}</span>
            <span className="flow-label">{label}</span>
          </button>
        ))}
      </div>
      <div className="flow-page">
        <div className="walkthrough-top">
          <span>{zh ? '步骤' : 'Step'} {number(step + 1)} / {number(count)}</span>
          <FlowTrace wave={slug === 'solaceai'} progress={(step + 1) / count} />
        </div>
        <div id="flow-detail" className="flow-description" aria-live="polite" aria-atomic="true">
          <div key={step}>
            <h3>{stages[step]}</h3>
            <p>{explanations[step]}</p>
          </div>
        </div>
        {count > 1 && (
          <div className="walkthrough-controls">
            <button type="button" disabled={!step} onClick={() => go(step - 1)} aria-label={zh ? '上一步' : 'Previous step'}>
              <ArrowLeft size={17} /><span>{zh ? '上一步' : 'Previous'}</span>
            </button>
            <button type="button" className="flow-play" aria-pressed={playing}
              onClick={() => {
                if (!playing && last) setStep(0);
                setPlaying(!playing);
              }}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              <span>{playing ? (zh ? '暂停' : 'Pause') : zh ? '逐步播放' : 'Play steps'}</span>
            </button>
            <button type="button" onClick={() => go(last ? 0 : step + 1)}
              aria-label={last ? (zh ? '回到开头' : 'Start again') : zh ? '下一步' : 'Next step'}>
              <span>{last ? (zh ? '回到开头' : 'Restart') : zh ? '下一步' : 'Next'}</span>
              {last ? <RotateCcw size={17} /> : <ArrowRight size={17} />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
