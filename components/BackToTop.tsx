'use client';
import {useEffect, useState} from 'react';
import {ArrowUp} from 'lucide-react';
import {useMotionEnabled} from './motion/MotionProvider';

const R = 17;
const CIRC = 2 * Math.PI * R;

/** Floating circular reading-progress button that returns to the top of the page. */
export function BackToTop({locale}: {locale: 'en' | 'zh'}) {
  const motion = useMotionEnabled();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      setVisible(scrollY > 420);
      setProgress(max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0);
    };
    const schedule = () => {if (!frame) frame = requestAnimationFrame(update);};
    update();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <button
      type="button"
      className={`back-to-top glass ${visible ? 'is-visible' : ''}`}
      aria-label={locale === 'zh' ? '回到顶部' : 'Back to top'}
      title={locale === 'zh' ? '回到顶部' : 'Back to top'}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({top: 0, behavior: motion ? 'smooth' : 'instant'})}
    >
      <svg className="back-to-top-ring" viewBox="0 0 42 42" width="42" height="42" aria-hidden="true">
        <circle className="ring-track" cx="21" cy="21" r={R} fill="none" strokeWidth="2" />
        <circle
          className="ring-progress"
          cx="21"
          cy="21"
          r={R}
          fill="none"
          strokeWidth="2.2"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - progress)}
          strokeLinecap="round"
        />
      </svg>
      <ArrowUp size={15} aria-hidden="true" />
    </button>
  );
}
