'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { m } from 'framer-motion';
import type { ReactNode } from 'react';
import { useMotionEnabled } from './motion/MotionProvider';

/**
 * Progressive-enhancement route transition:
 * - Initial SSR hydration uses initial={false} so static HTML never flashes or hides without JS.
 * - Client-side route navigations animate smoothly with an editorial paper-float reveal.
 */
let hasHydratedOnce = false;

export default function PageTransition({ children }: { children: ReactNode }) {
  const motion = useMotionEnabled();
  const pathname = usePathname();
  const isClientNav = useRef(hasHydratedOnce);

  useEffect(() => {
    hasHydratedOnce = true;
  }, []);

  return (
    <m.div
      key={pathname}
      initial={isClientNav.current && motion ? { opacity: 0.01, y: 12 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        motion ? { duration: 0.42, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }
      }
      className="page-transition"
    >
      {children}
    </m.div>
  );
}
