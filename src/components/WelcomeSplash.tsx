import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LotusEmblem } from './BrandMark';

export function WelcomeSplash() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-[#3B0764] via-[#4C1D95] to-[#701A75] text-[#FFFDF9] px-6 text-center"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center max-w-lg"
          >
            <LotusEmblem className="w-12 h-12 text-[#FCD34D] mb-4" />
            <p className="text-xs tracking-[0.28em] uppercase text-[#FCE7F3] mb-3">
              Welcome to
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#FFFDF9]">
              SAI SRI FANCY
            </h1>
            <div className="w-24 h-px bg-gradient-to-r from-transparent via-[#FCD34D] to-transparent my-4" />
            <p className="text-sm text-[#EDE9FE]">
              Stationery · Ladies&apos; Fancy · Wedding &amp; Vinayaka Chavithi Collections
            </p>
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="mt-7 px-4 py-2 text-xs font-medium text-[#FCD34D] border border-[#FCD34D]/35 rounded-lg hover:bg-white/10 transition-colors"
            >
              Enter Boutique
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
