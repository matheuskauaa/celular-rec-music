'use client';

import { useState, useMemo } from 'react';
import {
  ArrowUpRight,
  Eye,
  Users,
  Heart,
  Clock,
  Music,
  Search,
  Pencil,
  RotateCcw,
  Trash2,
  Check,
  X,
  RefreshCw,
  CheckCircle2,
  UserCheck,
  Repeat,
  AlertCircle,
} from 'lucide-react';
import { WorshipSession, formatTime } from '@/lib/worship-data';
import { formatListeningDuration } from '@/lib/listening-store';
import type { CrmUserRecord } from '@/app/api/admin/crm/route';
import type { WorshipViewStat } from '@/lib/analytics-store';

export interface CrmDashboardPayload {
  supabaseConfigured: boolean;
  supabaseError: string | null;
  viewsBySlug: Record<string, WorshipViewStat>;
  totals: {
    totalViews: number;
    totalUsers: number;
    totalUserListenSeconds: number;
    totalFavorites: number;
  };
  users: CrmUserRecord[];
}

interface AdminCrmOverviewProps {
  mode: 'overview' | 'users';
  crmData: CrmDashboardPayload | null;
  crmLoading: boolean;
  catalogSessions: WorshipSession[];
  onRefreshCrm: () => void;
  onJumpToUsers: () => void;
  onJumpToCatalog: () => void;
  onEditSession: (session: WorshipSession) => void;
}

const DONUT_COLORS = ['#F59E6C', '#6487FF', '#FACC15', '#F472B6', '#34D399'];

export default function AdminCrmOverview({
  mode,
  crmData,
  crmLoading,
  catalogSessions,
  onRefreshCrm,
  onJumpToUsers,
  onJumpToCatalog,
  onEditSession,
}: AdminCrmOverviewProps) {
  const [hoveredBarSlug, setHoveredBarSlug] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const viewsMap = useMemo(
    () => crmData?.viewsBySlug || {},
    [crmData?.viewsBySlug]
  );

  const sessionsWithViews = useMemo(() => {
    return catalogSessions
      .map((s) => ({
        session: s,
        title: s.titleParts.join(' + '),
        views: viewsMap[s.slug]?.viewCount || 0,
        lastViewedAt: viewsMap[s.slug]?.lastViewedAt || '',
      }))
      .sort((a, b) => b.views - a.views);
  }, [catalogSessions, viewsMap]);

  const topChartBars = useMemo(
    () => sessionsWithViews.slice(0, 8),
    [sessionsWithViews]
  );
  const maxBarViews = useMemo(
    () => Math.max(1, ...topChartBars.map((b) => b.views)),
    [topChartBars]
  );

  // Category / Style breakdown weighted by views (or session count if 0 views yet)
  const styleDonutData = useMemo(() => {
    const map = new Map<string, number>();
    const hasAnyViews = sessionsWithViews.some((s) => s.views > 0);
    for (const item of sessionsWithViews) {
      const style = item.session.styleCategory?.name || 'Outros';
      const weight = hasAnyViews ? Math.max(0, item.views) : 1;
      map.set(style, (map.get(style) || 0) + weight);
    }
    const entries = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    const total = Math.max(
      1,
      entries.reduce((acc, e) => acc + e.value, 0)
    );
    const circ = 2 * Math.PI * 36;
    return entries.reduce<
      Array<{
        name: string;
        value: number;
        pct: number;
        color: string;
        segLen: number;
        offset: number;
      }>
    >((acc, e, i) => {
      const pct = Math.round((e.value / total) * 100);
      const segLen = (pct / 100) * circ;
      const prev = acc[acc.length - 1];
      const offset = prev ? prev.offset + prev.segLen : 0;
      acc.push({
        ...e,
        pct,
        color: DONUT_COLORS[i % DONUT_COLORS.length],
        segLen,
        offset,
      });
      return acc;
    }, []);
  }, [sessionsWithViews]);

  const totalViews = crmData?.totals.totalViews || 0;
  const totalUsers = crmData?.totals.totalUsers || 0;
  const totalListenSec = crmData?.totals.totalUserListenSeconds || 0;
  const totalFavorites = crmData?.totals.totalFavorites || 0;
  const totalTracks = useMemo(
    () => catalogSessions.reduce((sum, s) => sum + (s.tracks?.length || 0), 0),
    [catalogSessions]
  );
  const activeListeners = useMemo(
    () =>
      (crmData?.users || []).filter(
        (u) => u.listenedWorships.length > 0 || u.totalListenSeconds > 0
      ).length,
    [crmData?.users]
  );

  const filteredUsers = useMemo(() => {
    const list = crmData?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.listenedWorships.some((w) => w.title.toLowerCase().includes(q))
    );
  }, [crmData?.users, userSearch]);

  const activeSelectedUser = useMemo(() => {
    if (filteredUsers.length === 0) return null;
    return (
      filteredUsers.find((u) => u.id === selectedUserId) || filteredUsers[0]
    );
  }, [filteredUsers, selectedUserId]);

  const handleRenameUser = async (userId: string) => {
    if (!editingName.trim()) return;
    setBusyUserId(userId);
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/crm', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, fullName: editingName.trim() }),
      });
      if (res.ok) {
        setEditingUserId(null);
        setActionMsg('Nome do perfil atualizado no Supabase.');
        onRefreshCrm();
      } else {
        const d = (await res.json()) as { error?: string };
        setActionMsg(d.error || 'Erro ao atualizar perfil.');
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const handleResetUserStats = async (userId: string) => {
    setBusyUserId(userId);
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/crm', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, resetStats: true }),
      });
      if (res.ok) {
        setActionMsg('Estatísticas do usuário zeradas.');
        onRefreshCrm();
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setBusyUserId(userId);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/admin/crm?userId=${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSelectedUserId(null);
        setActionMsg('Perfil removido da base CRM.');
        onRefreshCrm();
      }
    } finally {
      setBusyUserId(null);
    }
  };

  if (mode === 'overview') {
    const circumference = 2 * Math.PI * 36;

    return (
      <div className="flex flex-col gap-5">
        {/* Linha 1 Bento: 4 KPIs (5 cols) + Gráfico de Barras Verticais (7 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Esquerda: 2x2 KPIs */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            {/* Card Principal Branco de Destaque (como no layout anexado) */}
            <div className="rounded-2xl bg-white text-[#111115] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <span className="font-sans text-[12.5px] font-semibold text-[#52525B]">
                  Visualizações Totais
                </span>
                <button
                  type="button"
                  onClick={onRefreshCrm}
                  aria-label="Atualizar visualizações"
                  className="w-8 h-8 rounded-full bg-[#3164F4] text-white flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-sans text-[28px] sm:text-[32px] font-extrabold tracking-tight tabular-nums leading-none">
                  {totalViews.toLocaleString('pt-BR')}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] font-sans text-[10.5px] font-bold tabular-nums">
                  {catalogSessions.length} louvores
                </span>
              </div>

              <span className="font-sans text-[11px] text-[#71717A]">
                Contagem exclusiva do administrador
              </span>
            </div>

            {/* Card 2 Escuro: Dispositivos & Ouvintes */}
            <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <span className="font-sans text-[12.5px] font-medium text-white/70">
                  Dispositivos / IP
                </span>
                <button
                  type="button"
                  onClick={onJumpToUsers}
                  aria-label="Gerenciar dispositivos"
                  className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-sans text-[28px] sm:text-[32px] font-extrabold tracking-tight tabular-nums leading-none text-white">
                  {totalUsers}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#6487FF]/15 text-[#8CA6FF] font-sans text-[10.5px] font-bold">
                  Supabase
                </span>
              </div>

              <span className="font-sans text-[11px] text-white/45">
                Celulares e TVs salvos
              </span>
            </div>

            {/* Card 3 Escuro: Louvores & Faixas */}
            <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <span className="font-sans text-[12.5px] font-medium text-white/70">
                  Faixas no Acervo
                </span>
                <button
                  type="button"
                  onClick={onJumpToCatalog}
                  aria-label="Abrir estúdio de louvores"
                  className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-sans text-[28px] sm:text-[32px] font-extrabold tracking-tight tabular-nums leading-none text-white">
                  {totalTracks}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#E85D24]/20 text-[#FF8A5B] font-sans text-[10.5px] font-bold tabular-nums">
                  {catalogSessions.length} sessões
                </span>
              </div>

              <span className="font-sans text-[11px] text-white/45">
                Publicados em louvores.json
              </span>
            </div>

            {/* Card 4 Escuro: Tempo Ouvido pelos Usuários */}
            <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <span className="font-sans text-[12.5px] font-medium text-white/70">
                  Tempo Reproduzido
                </span>
                <button
                  type="button"
                  onClick={onJumpToUsers}
                  aria-label="Ver tempo por usuário"
                  className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-sans text-[26px] sm:text-[30px] font-extrabold tracking-tight tabular-nums leading-none text-white">
                  {formatListeningDuration(totalListenSec)}
                </span>
              </div>

              <span className="font-sans text-[11px] text-white/45">
                Soma acumulada das contas
              </span>
            </div>
          </div>

          {/* Direita: Gráfico de Barras Verticais Azuis (Visualizações por Louvor) */}
          <div className="lg:col-span-7 rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-sans text-[16px] font-bold text-white flex items-center gap-2">
                  <span>Visualizações por Louvor</span>
                  <span className="font-sans text-[11.5px] font-normal text-white/45">
                    Top {topChartBars.length} do catálogo
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={onRefreshCrm}
                aria-label="Atualizar gráfico"
                className="w-9 h-9 rounded-full bg-white text-[#111115] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 ${crmLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>

            {topChartBars.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-[13px] text-white/45">
                Adicione louvores no estúdio para visualizar o gráfico.
              </div>
            ) : (
              <div className="pt-4">
                <div className="h-48 flex items-end justify-between gap-2 sm:gap-3 border-b border-dashed border-white/10 pb-2 px-1">
                  {topChartBars.map((item) => {
                    const heightPct =
                      item.views > 0
                        ? Math.max(14, Math.round((item.views / maxBarViews) * 100))
                        : 10;
                    const isHovered = hoveredBarSlug === item.session.slug;
                    return (
                      <div
                        key={`bar-${item.session.slug}`}
                        onMouseEnter={() => setHoveredBarSlug(item.session.slug)}
                        onMouseLeave={() => setHoveredBarSlug(null)}
                        className="relative flex-1 h-full flex flex-col items-center justify-end group"
                      >
                        {isHovered && (
                          <div className="absolute -top-8 z-20 px-2.5 py-1 rounded-lg bg-[#09090B] border border-white/15 text-white font-sans text-[11px] font-bold whitespace-nowrap shadow-xl tabular-nums">
                            {item.views} {item.views === 1 ? 'view' : 'views'}
                          </div>
                        )}
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[44px] rounded-t-xl transition-all duration-300 ${
                            isHovered
                              ? 'bg-[#7F9CFF] shadow-[0_0_24px_rgba(100,135,255,0.45)]'
                              : 'bg-[#6487FF]'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 pt-2.5">
                  {topChartBars.map((item) => (
                    <div
                      key={`lbl-${item.session.slug}`}
                      className="text-center font-sans text-[10px] text-white/50 truncate px-0.5"
                      title={item.title}
                    >
                      {item.session.titleParts[0] || item.session.slug}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Linha 2 Bento: 2 Cards Grandes Resumo (6 cols) + Gráfico Donut Estilos (6 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5 relative">
            <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col justify-between gap-5">
              <div className="w-9 h-9 rounded-full bg-white/[0.08] flex items-center justify-center text-white/80">
                <CheckCircle2 className="w-4 h-4" />
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-sans text-[34px] font-extrabold text-white tabular-nums leading-none">
                    {totalFavorites}
                  </span>
                  <span className="font-sans text-[14px] text-white/60">
                    favoritos
                  </span>
                </div>
                <p className="font-sans text-[11.5px] text-white/50 mt-2">
                  {sessionsWithViews[0]
                    ? `Destaque atual: ${sessionsWithViews[0].title}`
                    : 'Salvos pelos membros'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col justify-between gap-5">
              <div className="w-9 h-9 rounded-full bg-white/[0.08] flex items-center justify-center text-white/80">
                <UserCheck className="w-4 h-4" />
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-sans text-[34px] font-extrabold text-white tabular-nums leading-none">
                    {activeListeners}
                  </span>
                  <span className="font-sans text-[14px] text-white/60">
                    ouvintes ativos
                  </span>
                </div>
                <p className="font-sans text-[11.5px] text-white/50 mt-2">
                  <span className="text-[#FF8A5B]">{totalUsers}</span> contas sincronizadas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onJumpToUsers}
              aria-label="Abrir CRM de Contas"
              className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-[#111115] items-center justify-center shadow-xl hover:scale-105 transition-transform cursor-pointer z-10"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card Donut: Estilos por Acesso / Acervo */}
          <div className="lg:col-span-6 rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-sans text-[16px] font-bold text-white">
                  Louvores por Estilo
                </h2>
                <span className="font-sans text-[11.5px] text-white/45">
                  Proporção do catálogo
                </span>
              </div>
              <button
                type="button"
                onClick={onJumpToCatalog}
                aria-label="Gerenciar louvores"
                className="w-9 h-9 rounded-full bg-white text-[#111115] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 py-1">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle
                    cx="50"
                    cy="50"
                    r="36"
                    fill="transparent"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="14"
                  />
                  {styleDonutData.map((seg) => (
                    <circle
                      key={`seg-${seg.name}`}
                      cx="50"
                      cy="50"
                      r="36"
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="14"
                      strokeDasharray={`${seg.segLen} ${circumference}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-sans text-[16px] font-extrabold text-white tabular-nums">
                    {catalogSessions.length}
                  </span>
                  <span className="font-sans text-[9px] uppercase tracking-wider text-white/50">
                    sessões
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full flex flex-col gap-2">
                {styleDonutData.map((seg) => (
                  <div
                    key={`leg-${seg.name}`}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-sans text-white/80 truncate">
                        {seg.name}
                      </span>
                    </div>
                    <span className="font-sans font-bold text-white/90 tabular-nums shrink-0">
                      {seg.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Ranking Completo de Visualizações por Louvor (Apenas Admin) */}
        <section className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-sans text-[16px] font-bold text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#6487FF]" />
                <span>Visualizações Privadas por Louvor</span>
              </h2>
              <p className="font-sans text-[12px] text-white/50">
                Estes números não são exibidos ao público — exclusivos do painel administrativo
              </p>
            </div>
            <button
              type="button"
              onClick={onJumpToCatalog}
              className="h-9 px-3.5 rounded-full bg-white text-[#111115] font-sans text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Music className="w-3.5 h-3.5" />
              <span>Ir para Estúdio de Louvores</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-condensed uppercase tracking-wider text-white/45">
                  <th className="py-2.5 pr-3">Louvor</th>
                  <th className="py-2.5 px-3">Ministração</th>
                  <th className="py-2.5 px-3">Estilo</th>
                  <th className="py-2.5 px-3 text-right">Duração</th>
                  <th className="py-2.5 px-3 text-right">Visualizações</th>
                  <th className="py-2.5 pl-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-[13px]">
                {sessionsWithViews.map(({ session, title, views }) => (
                  <tr
                    key={`vw-${session.slug}`}
                    className="hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 pr-3 font-semibold text-white max-w-[260px] truncate">
                      {title}
                    </td>
                    <td className="py-3 px-3 text-white/70 whitespace-nowrap">
                      {session.ministry?.name}
                    </td>
                    <td className="py-3 px-3 text-white/60 whitespace-nowrap">
                      {session.styleCategory?.name}
                    </td>
                    <td className="py-3 px-3 text-right text-white/60 tabular-nums whitespace-nowrap">
                      {formatTime(session.defaultDurationSec)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-[#8CA6FF] tabular-nums whitespace-nowrap">
                      {views.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditSession(session)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-white text-[11.5px] font-medium cursor-pointer"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  /* MODO CRM: CONTAS, PERFIS E HISTÓRICO DE LOUVORES OUVIDOS */
  return (
    <div className="flex flex-col gap-5">
      {!crmData?.supabaseConfigured && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-4 flex items-start gap-3 text-[13px] text-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <strong>Supabase CRM aguardando configuração no servidor:</strong>{' '}
            Adicione <code>NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> e{' '}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> e execute{' '}
            <code>supabase/schema.sql</code> para visualizar e gerenciar os dispositivos/IPs dos ouvintes aqui.
          </div>
        </div>
      )}

      {crmData?.supabaseError && (
        <div className="rounded-2xl bg-red-500/10 border border-red-400/30 p-4 text-[13px] text-red-200">
          Erro ao consultar perfis no Supabase: {crmData.supabaseError}
        </div>
      )}

      {actionMsg && (
        <div className="rounded-xl bg-[#6487FF]/15 border border-[#6487FF]/35 px-4 py-2.5 text-[12.5px] text-white flex items-center justify-between">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            className="text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra de busca + atualizar */}
      <div className="rounded-2xl bg-[#16161B] border border-white/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Buscar dispositivo por nome, IP, tipo ou louvor ouvido..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#0E0E12] border border-white/10 text-[13px] text-white placeholder:text-white/35 focus:outline-none focus:border-[#6487FF]"
          />
        </div>
        <button
          type="button"
          onClick={onRefreshCrm}
          className="h-10 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-white text-[12px] font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${crmLoading ? 'animate-spin' : ''}`} />
          <span>Atualizar CRM</span>
        </button>
      </div>

      {/* Split Master-Detail: Lista de Dispositivos à Esquerda + Ficha Completa à Direita */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 rounded-2xl bg-[#16161B] border border-white/[0.07] overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
            <span className="font-sans text-[13px] font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#6487FF]" />
              <span>Dispositivos Salvos ({filteredUsers.length})</span>
            </span>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-white/45">
              Nenhum dispositivo registrado ainda. Assim que os ouvintes acessarem ou ouvirem um louvor, aparecerão aqui por aparelho e IP.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] max-h-[540px] overflow-y-auto">
              {filteredUsers.map((u) => {
                const isSelected = activeSelectedUser?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-[#6487FF]/20 border border-white/10 flex items-center justify-center shrink-0">
                        {u.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={u.avatarUrl}
                            alt={u.fullName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-sans text-[12px] font-bold text-[#8CA6FF]">
                            {u.fullName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-sans text-[13.5px] font-semibold text-white truncate">
                          {u.fullName}
                        </div>
                        <div className="font-sans text-[11.5px] text-white/50 truncate">
                          {u.email}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-sans text-[12px] font-bold text-[#8CA6FF] tabular-nums">
                        {formatListeningDuration(u.totalListenSeconds)}
                      </div>
                      <div className="font-sans text-[10.5px] text-white/45 tabular-nums">
                        {u.totalPlays} plays
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Ficha Detalhada do Ouvinte */}
        <div className="lg:col-span-7 rounded-2xl bg-[#16161B] border border-white/[0.07] p-5 flex flex-col gap-5">
          {!activeSelectedUser ? (
            <div className="py-16 text-center text-[13px] text-white/45">
              Selecione uma conta à esquerda para gerenciar o perfil e ver os louvores ouvidos.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-full overflow-hidden bg-[#6487FF]/20 border border-white/15 flex items-center justify-center shrink-0">
                    {activeSelectedUser.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeSelectedUser.avatarUrl}
                        alt={activeSelectedUser.fullName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-sans text-[16px] font-bold text-[#8CA6FF]">
                        {activeSelectedUser.fullName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    {editingUserId === activeSelectedUser.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="h-8 px-2.5 rounded-lg bg-[#0E0E12] border border-[#6487FF] text-[13px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRenameUser(activeSelectedUser.id)}
                          disabled={busyUserId === activeSelectedUser.id}
                          className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUserId(null)}
                          className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="font-sans text-[18px] font-bold text-white truncate">
                        {activeSelectedUser.fullName}
                      </h3>
                    )}
                    <p className="font-sans text-[12px] text-white/55 truncate">
                      {activeSelectedUser.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(activeSelectedUser.id);
                      setEditingName(activeSelectedUser.fullName);
                    }}
                    className="h-8 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Editar nome</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetUserStats(activeSelectedUser.id)}
                    disabled={busyUserId === activeSelectedUser.id}
                    className="h-8 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Zerar stats</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteUser(activeSelectedUser.id)}
                    disabled={busyUserId === activeSelectedUser.id}
                    className="h-8 px-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remover</span>
                  </button>
                </div>
              </div>

              {/* 3 Métricas do Usuário */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] p-3">
                  <span className="font-sans text-[11px] text-white/45 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#6487FF]" />
                    Tempo ouvindo
                  </span>
                  <span className="font-sans text-[20px] font-extrabold text-white tabular-nums mt-1 block">
                    {formatListeningDuration(activeSelectedUser.totalListenSeconds)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] p-3">
                  <span className="font-sans text-[11px] text-white/45 flex items-center gap-1">
                    <Repeat className="w-3 h-3 text-[#F59E6C]" />
                    Louvores ouvidos
                  </span>
                  <span className="font-sans text-[20px] font-extrabold text-white tabular-nums mt-1 block">
                    {activeSelectedUser.totalPlays}
                  </span>
                </div>
                <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] p-3">
                  <span className="font-sans text-[11px] text-white/45 flex items-center gap-1">
                    <Heart className="w-3 h-3 text-[#F472B6]" />
                    Favoritos
                  </span>
                  <span className="font-sans text-[20px] font-extrabold text-white tabular-nums mt-1 block">
                    {activeSelectedUser.favorites.length}
                  </span>
                </div>
              </div>

              {/* Louvores Ouvidos pelo Usuário */}
              <div className="flex flex-col gap-2">
                <h4 className="font-sans text-[13px] font-bold text-white">
                  Louvores Ouvidos &amp; Progresso ({activeSelectedUser.listenedWorships.length})
                </h4>
                {activeSelectedUser.listenedWorships.length === 0 ? (
                  <p className="text-[12px] text-white/45">
                    Este usuário ainda não reproduziu nenhum louvor logado.
                  </p>
                ) : (
                  <div className="rounded-xl bg-[#0E0E12] border border-white/[0.06] divide-y divide-white/[0.05] max-h-56 overflow-y-auto">
                    {activeSelectedUser.listenedWorships.map((w) => (
                      <div
                        key={`uw-${w.slug}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {w.title}
                          </div>
                          <div className="text-white/45 truncate">
                            {w.singer} ·{' '}
                            {(() => {
                              const pos = Math.max(0, w.positionSec);
                              const dur = Math.max(1, w.durationSec);
                              const isDone =
                                dur > 10 ? pos >= dur - 10 : pos >= dur * 0.85;
                              return isDone
                                ? '100% ouvido'
                                : `Parou em ${formatTime(pos)} (${Math.round(
                                    (pos / dur) * 100
                                  )}%)`;
                            })()}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-bold text-[#8CA6FF]">
                            {w.playCount}x ouvido
                          </div>
                          <div className="text-[11px] text-white/45">
                            {formatListeningDuration(w.listenSeconds)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Favoritos do Usuário */}
              <div className="flex flex-col gap-2">
                <h4 className="font-sans text-[13px] font-bold text-white">
                  Favoritos ({activeSelectedUser.favorites.length})
                </h4>
                {activeSelectedUser.favorites.length === 0 ? (
                  <p className="text-[12px] text-white/45">Nenhum louvor favoritado.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeSelectedUser.favorites.map((f) => (
                      <div
                        key={`uf-${f.slug}`}
                        className="px-3 py-2 rounded-xl bg-[#0E0E12] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {f.title}
                          </div>
                          <div className="text-white/45 truncate">{f.singer}</div>
                        </div>
                        <Heart className="w-3.5 h-3.5 text-[#F472B6] fill-[#F472B6] shrink-0" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
