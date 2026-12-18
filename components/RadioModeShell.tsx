'use client';

import { useEffect, useRef } from 'react';
import { Radio } from 'lucide-react';
import type { WorshipSession } from '@/lib/worship-data';
import { useGlobalPlayer } from './GlobalPlayerProvider';

interface RadioModeShellProps {
  initialSessions: WorshipSession[];
}

export default function RadioModeShell({ initialSessions }: RadioModeShellProps) {
  const { primeSessionCache, startRadio } = useGlobalPlayer();
  const triggeredRef = useRef(false);

  useEffect(() => {
    primeSessionCache(initialSessions);
  }, [initialSessions, primeSessionCache]);

  useEffect(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    startRadio();
  }, [startRadio]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F0D0C] text-white p-6 text-center">
      <div className="relative flex items-center justify-center mb-6">
        <span className="absolute w-28 h-28 rounded-full border border-[#E85D24]/40 animate-ping" />
        <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-[#FF7A45] to-[#C2410C] flex items-center justify-center shadow-[0_18px_50px_-8px_rgba(232,93,36,0.7)]">
          <Radio className="w-9 h-9 text-white" />
        </div>
      </div>

      <span className="font-condensed text-[11px] uppercase tracking-[0.2em] text-[#FF8A5B] font-bold">
        Rádio REC Music
      </span>
      <h1 className="font-display text-[28px] sm:text-[34px] uppercase tracking-wide mt-1">
        Sintonizando um louvor...
      </h1>

      <div className="mt-5 h-9 flex items-end gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <span
            key={idx}
            className="w-1.5 h-8 rounded-full bg-[#FF8A5B] animate-rec-radio-wave"
            style={{ animationDelay: `${idx * 0.09}s` }}
          />
        ))}
      </div>
    </div>
  );
}
