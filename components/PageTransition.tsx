'use client';
/** Adapted from XinghuisamaBlogs PageTransition; progressive enhancement keeps static content visible without JS. */
import {m} from 'framer-motion';
import type {ReactNode} from 'react';
import {useMotionEnabled} from './motion/MotionProvider';

export default function PageTransition({children}: {children: ReactNode}) {
  const motion = useMotionEnabled();
  return (
    <m.div
      initial={false}
      animate={{opacity: 1, y: 0}}
      transition={motion ? {duration: 0.36, ease: [0.22, 1, 0.36, 1]} : {duration: 0}}
      className="page-transition"
    >
      {children}
    </m.div>
  );
}
