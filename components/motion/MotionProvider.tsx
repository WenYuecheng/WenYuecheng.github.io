'use client';
import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';
import {LazyMotion, MotionConfig} from 'framer-motion';

/** Loads the full feature set lazily so the first paint stays light. */
const loadFeatures = () => import('framer-motion').then(mod => mod.domMax);

const MotionEnabled = createContext(true);
/** False when the visitor switched background motion off or prefers reduced motion. */
export const useMotionEnabled = () => useContext(MotionEnabled);

export function MotionProvider({children}: {children: ReactNode}) {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setEnabled(!reduced.matches && document.documentElement.dataset.motion !== 'off');
    sync();
    reduced.addEventListener('change', sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {attributes: true, attributeFilter: ['data-motion']});
    return () => {reduced.removeEventListener('change', sync); observer.disconnect();};
  }, []);
  return <MotionEnabled.Provider value={enabled}>
    <LazyMotion features={loadFeatures}><MotionConfig reducedMotion="user">{children}</MotionConfig></LazyMotion>
  </MotionEnabled.Provider>;
}
