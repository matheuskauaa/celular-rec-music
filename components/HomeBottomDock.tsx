'use client';

import Link from 'next/link';
import { Home, Search, Radio, User } from 'lucide-react';

interface HomeBottomDockProps {
  active: 'louvores' | 'busca' | 'radio' | 'conta';
}

export default function HomeBottomDock({ active }: HomeBottomDockProps) {
  const tabs = [
    { id: 'louvores' as const, href: '/', label: 'Principal', Icon: Home },
    { id: 'busca' as const, href: '/busca', label: 'Busca', Icon: Search },
    { id: 'radio' as const, href: '/radio', label: 'Rádio', Icon: Radio },
    { id: 'conta' as const, href: '/conta', label: 'Conta', Icon: User },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none pb-safe w-[92vw] max-w-[430px]">
      <nav
        aria-label="Navegação principal"
        className="pointer-events-auto grid grid-cols-4 items-center gap-1 p-1.5 rounded-full bg-[#ECE7E1]/75 dark:bg-[#1E1A18]/78 backdrop-blur-2xl border border-white/55 dark:border-white/12 shadow-[0_14px_34px_-10px_rgba(26,24,23,0.28)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.85)]"
      >
        {tabs.map(({ id, href, label, Icon }) => {
          const isActive = active === id;
          return (
            <Link
              key={id}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={`h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-sans font-semibold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-white/90 dark:bg-white/14 text-[#C2410C] dark:text-[#FF7A45] shadow-xs'
                  : 'text-[#1F1C19]/80 dark:text-white/75 hover:text-[#1F1C19] dark:hover:text-white'
              }`}
            >
              <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={2.15} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

