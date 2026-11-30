import Link from 'next/link';
import { Home, Music2 } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-surface text-on-surface px-4 text-center">
      <div className="max-w-md w-full rounded-3xl bg-white border border-outline/60 p-8 shadow-sm flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-secondary/10 text-secondary flex items-center justify-center">
          <Music2 className="w-6 h-6" />
        </div>
        <h1 className="font-display text-[28px] tracking-wide uppercase">
          Louvor não encontrado
        </h1>
        <p className="font-sans text-[14px] text-on-surface-variant leading-relaxed">
          A página que você procurou não está disponível ou foi atualizada no catálogo.
        </p>
        <Link
          href="/"
          className="h-11 px-6 rounded-full bg-secondary text-white font-condensed text-[13px] uppercase tracking-wider font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity"
        >
          <Home className="w-4 h-4" />
          <span>Voltar para a Home</span>
        </Link>
      </div>
    </main>
  );
}
