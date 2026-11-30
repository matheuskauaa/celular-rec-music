'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, User, Eye, EyeOff, ArrowRight, ArrowLeft, Shield } from 'lucide-react';

interface AdminLoginGateProps {
  onSuccess?: () => void;
}

export default function AdminLoginGate({ onSuccess }: AdminLoginGateProps) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Credenciais inválidas.');
        setLoading(false);
        return;
      }
      if (onSuccess) {
        onSuccess();
      }
      router.refresh();
    } catch {
      setError('Erro de conexão ao verificar acesso.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para REC Music</span>
          </Link>
          <span className="font-condensed text-[11px] uppercase tracking-[0.18em] text-[#6487FF] font-bold">
            ACESSO RESTRITO
          </span>
        </div>

        <div className="rounded-3xl bg-[#16161B] border border-white/10 p-6 sm:p-8 shadow-2xl flex flex-col gap-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white text-[#0B0B0E] flex items-center justify-center shrink-0 shadow-md">
              <Shield className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-display text-[26px] leading-none tracking-wide uppercase text-white">
                Painel Admin
              </h1>
              <p className="font-sans text-[12.5px] text-white/55 mt-1">
                CRM, Estatísticas e Estúdio de Louvores
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-username"
                className="font-sans text-[12px] font-medium text-white/70"
              >
                Usuário
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite o usuário administrador"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#0E0E12] border border-white/10 text-[13.5px] text-white placeholder:text-white/30 focus:outline-none focus:border-[#6487FF]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-password"
                className="font-sans text-[12px] font-medium text-white/70"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite a senha"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#0E0E12] border border-white/10 text-[13.5px] text-white placeholder:text-white/30 focus:outline-none focus:border-[#6487FF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-white/45 hover:text-white absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-[12.5px] text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 w-full h-12 rounded-full bg-white text-[#0B0B0E] font-sans text-[14px] font-bold flex items-center justify-center gap-2 hover:bg-white/95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Entrando...' : 'Entrar no Painel'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-center font-sans text-[11.5px] text-white/40 border-t border-white/[0.06] pt-4">
            Área exclusiva do administrador · Não há cadastro público
          </p>
        </div>
      </div>
    </div>
  );
}
