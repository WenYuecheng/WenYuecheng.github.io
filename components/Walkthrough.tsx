'use client';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, GitBranch, Pause, Play, RotateCcw } from 'lucide-react';
import { useMotionEnabled } from './motion/MotionProvider';

export function Walkthrough({
  stages,
  locale,
  slug,
  explanations,
}: {
  stages: string[];
  locale: 'en' | 'zh';
  slug: string;
  explanations: string[];
}) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [playing, setPlaying] = useState(false);
  const motion = useMotionEnabled();
  const zh = locale === 'zh';

  const go = (next: number, manual = true) => {
    if (manual) setPlaying(false);
    const bounded = (next + stages.length) % stages.length;
    setDir(bounded >= step ? 1 : -1);
    setStep(bounded);
  };

  useEffect(() => {
    if (!playing || stages.length <= 1) return;
    const timer = window.setTimeout(() => {
      if (step < stages.length - 1) {
        setDir(1);
        setStep(s => s + 1);
      } else {
        setPlaying(false);
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [playing, step, stages.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(step + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(step - 1);
    } else if (event.key === ' ') {
      if (event.target === event.currentTarget) {
        event.preventDefault();
        setPlaying(p => !p);
      }
    }
  };

  const progress = ((step + 1) / Math.max(1, stages.length)) * 100;

  return (
    <div
      className={`walkthrough ${slug} ${playing ? 'is-playing' : ''}`}
      onKeyDown={onKeyDown}
      onMouseEnter={() => {
        /* Keep manual inspection comfortable without abrupt jumps */
      }}
    >
      <div className="walkthrough-top">
        <span>
          <GitBranch size={16} /> {zh ? '流程漫游' : 'Explore the flow'}
        </span>
        <span>
          {step + 1} / {stages.length}
        </span>
      </div>

      {/* Dynamic SVG node-and-edge trajectory diagram */}
      {stages.length > 1 && (
        <svg
          className="walkthrough-diagram"
          viewBox={`0 0 ${Math.max(320, stages.length * 110)} 46`}
          aria-hidden="true"
        >
          {stages.map((_, i) => {
            const totalW = Math.max(320, stages.length * 110);
            const pad = 34;
            const span = totalW - pad * 2;
            const cx = pad + (i / Math.max(1, stages.length - 1)) * span;
            const nextCx =
              i < stages.length - 1
                ? pad + ((i + 1) / Math.max(1, stages.length - 1)) * span
                : null;
            return (
              <g key={i}>
                {nextCx !== null && (
                  <line
                    x1={cx + 10}
                    y1={23}
                    x2={nextCx - 10}
                    y2={23}
                    className={`wt-edge ${i < step ? 'is-complete' : i === step ? 'is-active' : ''}`}
                  />
                )}
                <circle
                  cx={cx}
                  cy={23}
                  r={i === step ? 8.5 : 6}
                  className={`wt-node ${i === step ? 'is-current' : i < step ? 'is-complete' : ''}`}
                />
              </g>
            );
          })}
        </svg>
      )}

      <div className="walkthrough-track" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="flow-stages">
        {stages.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => go(i)}
            aria-pressed={step === i}
            className={i === step ? 'selected' : i < step ? 'complete' : ''}
          >
            {i === step && (
              <m.i
                layoutId={`walkthrough-pill-${slug}`}
                className="flow-stage-pill"
                transition={motion ? { type: 'spring', stiffness: 420, damping: 32 } : { duration: 0 }}
                aria-hidden="true"
              />
            )}
            <span>{i < step ? <Check size={12} /> : i + 1}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="flow-description" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={step}
            initial={motion ? { opacity: 0, x: dir * 16 } : false}
            animate={{ opacity: 1, x: 0 }}
            exit={motion ? { opacity: 0, x: -dir * 16 } : undefined}
            transition={{ duration: motion ? 0.22 : 0, ease: [0.22, 1, 0.36, 1] }}
          >
            <strong>{stages[step]}</strong>
            <p>{explanations[step]}</p>
          </m.div>
        </AnimatePresence>
      </div>

      <div className="walkthrough-controls">
        <button
          type="button"
          className="walkthrough-ctrl-btn"
          disabled={step === 0 && !playing}
          onClick={() => go(Math.max(0, step - 1))}
          aria-label={zh ? '上一步' : 'Previous step'}
        >
          <ArrowLeft size={14} />
          <span>{zh ? '回看上一步' : 'Previous'}</span>
        </button>

        <button
          type="button"
          className="walkthrough-ctrl-btn is-play"
          aria-pressed={playing}
          onClick={() => {
            if (!playing && step === stages.length - 1) {
              setStep(0);
              setDir(1);
            }
            setPlaying(p => !p);
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          <span>{playing ? (zh ? '暂停播放' : 'Pause') : zh ? '逐步播放' : 'Play steps'}</span>
        </button>

        <button type="button" className="text-link" onClick={() => go(step + 1)}>
          {step === stages.length - 1
            ? zh
              ? '再走一遍'
              : 'Start again'
            : zh
              ? '下一步'
              : 'Next step'}
          {step === stages.length - 1 ? <RotateCcw size={15} /> : <ArrowRight size={15} />}
        </button>
      </div>
    </div>
  );
}
