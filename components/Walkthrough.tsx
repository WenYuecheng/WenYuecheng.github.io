'use client';
import {useState, type KeyboardEvent} from 'react';
import {AnimatePresence, m} from 'framer-motion';
import {ArrowRight, Check, GitBranch, RotateCcw} from 'lucide-react';
import {useMotionEnabled} from './motion/MotionProvider';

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
  const motion = useMotionEnabled();

  const go = (next: number) => {
    const bounded = (next + stages.length) % stages.length;
    setDir(bounded >= step ? 1 : -1);
    setStep(bounded);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(step + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(step - 1);
    }
  };

  const progress = ((step + 1) / Math.max(1, stages.length)) * 100;

  return (
    <div className={`walkthrough ${slug}`} onKeyDown={onKeyDown}>
      <div className="walkthrough-top">
        <span><GitBranch size={16} /> {locale === 'zh' ? '流程漫游' : 'Explore the flow'}</span>
        <span>{step + 1} / {stages.length}</span>
      </div>
      <div className="walkthrough-track" aria-hidden="true">
        <span style={{width: `${progress}%`}} />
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
                transition={motion ? {type: 'spring', stiffness: 420, damping: 32} : {duration: 0}}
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
            initial={motion ? {opacity: 0, x: dir * 16} : false}
            animate={{opacity: 1, x: 0}}
            exit={motion ? {opacity: 0, x: -dir * 16} : undefined}
            transition={{duration: motion ? 0.22 : 0, ease: [0.22, 1, 0.36, 1]}}
          >
            <strong>{stages[step]}</strong>
            <p>{explanations[step]}</p>
          </m.div>
        </AnimatePresence>
      </div>
      <button type="button" className="text-link" onClick={() => go(step + 1)}>
        {step === stages.length - 1 ? (locale === 'zh' ? '再走一遍' : 'Start again') : (locale === 'zh' ? '下一步' : 'Next step')}
        {step === stages.length - 1 ? <RotateCcw size={15} /> : <ArrowRight size={15} />}
      </button>
    </div>
  );
}
