'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { Disc3 } from 'lucide-react';

const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';

interface WorshipLoadingScreenProps {
  label?: string;
}

export default function WorshipLoadingScreen({
  label = 'Abrindo louvor...',
}: WorshipLoadingScreenProps) {
  const [logoError, setLogoError] = useState(false);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#FAF7F5] dark:bg-[#0F0D0C] text-[#1A1817] dark:text-[#F5F1ED] select-none px-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="flex flex-col items-center gap-5"
      >
        {/* Logo da REC com anel orbital minimalista */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          {/* Anel externo girando suavemente */}
          <motion.div
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{
              repeat: Infinity,
              duration: 1.6,
              ease: 'linear',
            }}
            className="absolute inset-0 rounded-full border-2 border-[#DDD5CF]/60 dark:border-white/10 border-t-[#C2410C] dark:border-t-[#E85D24]"
          />

          {/* Pulso sutil interno */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.08, 1], opacity: [0.35, 0.7, 0.35] }}
            transition={{
              repeat: Infinity,
              duration: 1.8,
              ease: 'easeInOut',
            }}
            className="absolute inset-2 rounded-full bg-[#C2410C]/10 dark:bg-[#E85D24]/15"
          />

          {/* Círculo central com a logo oficial REC */}
          <div className="relative w-16 h-16 rounded-full bg-white ring-1 ring-[#DDD5CF]/80 dark:ring-white/20 p-1 flex items-center justify-center shadow-md overflow-hidden">
            {logoError ? (
              <div className="w-full h-full rounded-full bg-[#C2410C]/10 flex items-center justify-center">
                <Disc3 className="w-7 h-7 text-[#C2410C]" />
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={CHURCH_LOGO_URL}
                alt="REC Music"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover rounded-full"
              />
            )}
          </div>
        </div>

        {/* Assinatura minimalista + barras sutis de áudio */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="font-display text-[20px] leading-none tracking-wider uppercase">
            <span className="text-[#C2410C] dark:text-[#E85D24]">REC</span>{' '}
            <span>Music</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-end gap-0.5 h-3" aria-hidden="true">
              {[0, 1, 2].map((bar) => (
                <motion.span
                  key={bar}
                  animate={{
                    height: ['35%', '100%', '45%'],
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.85,
                    delay: bar * 0.16,
                    ease: 'easeInOut',
                  }}
                  className="w-[2.5px] rounded-full bg-[#C2410C] dark:bg-[#E85D24]"
                />
              ))}
            </div>
            <span className="font-sans text-[12px] font-medium text-[#4d4541] dark:text-[#A69D95] tracking-tight">
              {label}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
