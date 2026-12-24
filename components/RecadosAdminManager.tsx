'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Download,
  Github,
  Image as ImageIcon,
  Mic2,
  Music,
  Palette,
  Plus,
  RefreshCw,
  Trash2,
  Copy,
  Eye,
  Smartphone,
  Laptop,
  Move,
  RotateCcw,
  CalendarDays,
} from 'lucide-react';
import {
  WorshipSession,
  toIsoDateString,
} from '@/lib/worship-data';
import {
  ChurchRecado,
  DEFAULT_CALENDAR_WEEKDAY_SIZE,
  DEFAULT_RECADO_CROP,
  RECADO_EVENT_PRESETS,
  RECADO_PALETTE_PRESETS,
  RecadoImageCrop,
  RecadoPlaylistKind,
  RecadoTitleTracking,
  formatRecadoGlassLabel,
  formatRecadoShortWeekday,
  getRecadoCropImgStyle,
  getRecadoPalette,
  getRecadoWeekdayLabel,
  normalizeCalendarWeekdaySize,
  normalizeRecadoCrop,
} from '@/lib/recados-types';
import {
  ChurchBannerVisual,
  ChurchCalendarCard,
  GlassWeekdayText,
} from './ChurchNoticeBanner';
import { CHURCH_LOGO_URL } from './WorshipUIHelpers';

const DRAFT_RECADOS_KEY = 'rec-music-recados-draft-v1';

interface RecadosDraftPayload {
  updatedAt: string;
  pendingCount: number;
  recados: ChurchRecado[];
}

function getNextWeekdayIso(targetDay: number): string {
  const d = new Date();
  const diff = (targetDay - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + (diff === 0 ? 7 : diff));
  return toIsoDateString(d);
}

function getOffsetIso(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return toIsoDateString(d);
}

function DraggableCropEditor({
  label,
  hint,
  imageUrl,
  bgColor,
  crop,
  aspectClass,
  overlayContent,
  onChange,
}: {
  label: string;
  hint: string;
  imageUrl: string;
  bgColor: string;
  crop: RecadoImageCrop;
  aspectClass: string;
  overlayContent?: React.ReactNode;
  onChange: (next: RecadoImageCrop) => void;
}) {
  const safeCrop = normalizeRecadoCrop(crop);
  const src = imageUrl.trim() || CHURCH_LOGO_URL;
  const imgStyle = getRecadoCropImgStyle(safeCrop);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = e.currentTarget;
    container.setPointerCapture(e.pointerId);
    setDragging(true);
    const rect = container.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initialPosX = safeCrop.posX;
    const initialPosY = safeCrop.posY;
    const sensitivity = Math.max(0.6, 1.35 / safeCrop.zoom);

    const handleMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / Math.max(1, rect.width)) * 100 * sensitivity;
      const dyPct = ((ev.clientY - startY) / Math.max(1, rect.height)) * 100 * sensitivity;
      onChange({
        ...safeCrop,
        posX: Number(Math.max(0, Math.min(100, initialPosX - dxPct)).toFixed(1)),
        posY: Number(Math.max(0, Math.min(100, initialPosY - dyPct)).toFixed(1)),
      });
    };

    const handleUp = () => {
      setDragging(false);
      container.removeEventListener('pointermove', handleMove);
      container.removeEventListener('pointerup', handleUp);
      container.removeEventListener('pointercancel', handleUp);
    };

    container.addEventListener('pointermove', handleMove);
    container.addEventListener('pointerup', handleUp);
    container.addEventListener('pointercancel', handleUp);
  };

  return (
    <div className="rounded-xl bg-[#0E0E12] border border-white/10 p-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold text-white flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-[#E85D24]" />
            <span>{label}</span>
          </p>
          <p className="text-[11px] text-white/45 mt-0.5">{hint}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_RECADO_CROP })}
          title="Centralizar"
          className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white/70 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Resetar</span>
        </button>
      </div>

      <div
        onPointerDown={handlePointerDown}
        style={{ backgroundColor: bgColor, containerType: 'inline-size' }}
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden border ${
          dragging ? 'border-[#E85D24] cursor-grabbing' : 'border-white/15 cursor-grab'
        } touch-none select-none`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          draggable={false}
          referrerPolicy="no-referrer"
          style={imgStyle}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
        {overlayContent}
        <div className="absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-semibold text-white/90 tabular-nums pointer-events-none">
          {Math.round(safeCrop.zoom * 100)}%
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="flex flex-col gap-1 text-[10.5px] text-white/60">
          <span className="flex justify-between">
            <span>Zoom</span>
            <span className="text-white tabular-nums">{Math.round(safeCrop.zoom * 100)}%</span>
          </span>
          <input
            type="range"
            min={1}
            max={2.5}
            step={0.05}
            value={safeCrop.zoom}
            onChange={(e) =>
              onChange({ ...safeCrop, zoom: Number(e.target.value) })
            }
            className="accent-[#E85D24]"
          />
        </label>

        <label className="flex flex-col gap-1 text-[10.5px] text-white/60">
          <span className="flex justify-between">
            <span>Posição X</span>
            <span className="text-white tabular-nums">{Math.round(safeCrop.posX)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={safeCrop.posX}
            onChange={(e) =>
              onChange({ ...safeCrop, posX: Number(e.target.value) })
            }
            className="accent-[#E85D24]"
          />
        </label>

        <label className="flex flex-col gap-1 text-[10.5px] text-white/60">
          <span className="flex justify-between">
            <span>Posição Y</span>
            <span className="text-white tabular-nums">{Math.round(safeCrop.posY)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={safeCrop.posY}
            onChange={(e) =>
              onChange({ ...safeCrop, posY: Number(e.target.value) })
            }
            className="accent-[#E85D24]"
          />
        </label>
      </div>
    </div>
  );
}

function createDraftRecado(existing?: ChurchRecado): ChurchRecado {
  if (existing) {
    return {
      ...existing,
      playlistTarget: { ...existing.playlistTarget },
      bannerCrop: normalizeRecadoCrop(existing.bannerCrop),
      calendarCrop: normalizeRecadoCrop(existing.calendarCrop),
      calendarWeekdaySize: normalizeCalendarWeekdaySize(existing.calendarWeekdaySize),
    };
  }
  return {
    id: `rec-${Date.now()}`,
    prefixLabel: 'Culto de',
    title: 'Avivamento',
    serviceTypeMatch: 'Culto de Avivamento',
    preacher: 'Pr. Vinícius Diniz',
    dateIso: getOffsetIso(1),
    timeStr: '19:30',
    imageUrl: '',
    showBannerOnPlay: true,
    playlistTarget: { kind: 'culto', value: 'Culto de Avivamento' },
    palettePreset: 'avivamento',
    customBgColor: undefined,
    bannerCrop: { ...DEFAULT_RECADO_CROP },
    calendarCrop: { ...DEFAULT_RECADO_CROP },
    calendarWeekdaySize: DEFAULT_CALENDAR_WEEKDAY_SIZE,
    titleFontSizePx: 48,
    subtitleSizePx: 16,
    titleTracking: 'normal',
    notes: '',
    updatedAt: new Date().toISOString(),
  };
}

export default function RecadosAdminManager({
  catalogSessions,
}: {
  catalogSessions: WorshipSession[];
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [recados, setRecados] = useState<ChurchRecado[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<ChurchRecado>(() => createDraftRecado());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<
    'mobile' | 'desktop' | 'calendar'
  >('mobile');
  const [syncing, setSyncing] = useState(false);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [pendingChangesCount, setPendingChangesCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{
    kind: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [githubTarget, setGithubTarget] = useState<string>(
    'matheuskauaa/reporecmus · recados.json'
  );

  // Extract unique ministries and culto types from catalog for quick shortcut pills
  const preacherPresets = useMemo(() => {
    const names = new Set<string>();
    for (const s of catalogSessions) {
      if (s.ministry?.name?.trim()) names.add(s.ministry.name.trim());
    }
    return Array.from(names).slice(0, 8);
  }, [catalogSessions]);

  const cultoOptions = useMemo(() => {
    const labels = new Set<string>([
      'Culto de Avivamento',
      'Culto de Celebração',
      'Culto de Ensino',
      'Santa Ceia',
      'Círculo de Oração',
      'EBD',
      'Rec Conecta',
    ]);
    for (const s of catalogSessions) {
      if (s.badgeLabel?.trim()) labels.add(s.badgeLabel.trim());
    }
    return Array.from(labels);
  }, [catalogSessions]);

  const saveDraftLocally = (nextList: ChurchRecado[], nextCount: number) => {
    try {
      const payload: RecadosDraftPayload = {
        updatedAt: new Date().toISOString(),
        pendingCount: nextCount,
        recados: nextList,
      };
      localStorage.setItem(DRAFT_RECADOS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  };

  const clearLocalDraft = () => {
    try {
      localStorage.removeItem(DRAFT_RECADOS_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const loadFromServer = async (discardDraft = false) => {
    setLoading(true);
    try {
      const res = await fetch('/api/github/recados', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as {
          target?: { repo: string; branch: string; filePath: string } | null;
          data?: { recados?: ChurchRecado[] };
        };
        if (json.target) {
          setGithubTarget(
            `${json.target.repo} · ${json.target.filePath} (${json.target.branch})`
          );
        }
        if (Array.isArray(json.data?.recados)) {
          setRecados(json.data.recados);
        }
        if (discardDraft) {
          clearLocalDraft();
          setHasUnsyncedChanges(false);
          setPendingChangesCount(0);
          setStatusMsg({
            kind: 'success',
            text: 'Rascunho descartado. Agenda recarregada diretamente do GitHub.',
          });
        }
      }
    } catch {
      setStatusMsg({
        kind: 'error',
        text: 'Não foi possível carregar recados.json agora.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    fetch('/api/github/recados', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            target?: { repo: string; branch: string; filePath: string } | null;
            data?: { recados?: ChurchRecado[] };
          } | null
        ) => {
          if (!mounted) return;
          if (json?.target) {
            setGithubTarget(
              `${json.target.repo} · ${json.target.filePath} (${json.target.branch})`
            );
          }

          // Restore unsynced local draft if the admin was batching multiple edits
          try {
            const rawDraft = localStorage.getItem(DRAFT_RECADOS_KEY);
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft) as RecadosDraftPayload;
              if (parsed && Array.isArray(parsed.recados)) {
                const count = Math.max(1, Number(parsed.pendingCount) || 1);
                setRecados(parsed.recados);
                setHasUnsyncedChanges(true);
                setPendingChangesCount(count);
                setStatusMsg({
                  kind: 'warning',
                  text: `Rascunho local carregado com ${count} alteração(ões) pendente(s). Continue editando e clique em "Registrar no GitHub" para publicar tudo de uma vez.`,
                });
                return;
              }
            }
          } catch {
            // Ignore malformed local draft
          }

          if (Array.isArray(json?.data?.recados)) {
            setRecados(json.data.recados);
          }
        }
      )
      .catch(() => {
        if (mounted) {
          setStatusMsg({
            kind: 'error',
            text: 'Não foi possível carregar recados.json agora.',
          });
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const commitLocalListChange = (
    updater: (prev: ChurchRecado[]) => ChurchRecado[],
    message: string
  ) => {
    const nextList = updater(recados);
    const nextCount = pendingChangesCount + 1;
    setRecados(nextList);
    setHasUnsyncedChanges(true);
    setPendingChangesCount(nextCount);
    saveDraftLocally(nextList, nextCount);
    setStatusMsg({
      kind: 'success',
      text: `${message} (${nextCount} alteração(ões) no rascunho — clique em "Registrar no GitHub" quando quiser publicar tudo).`,
    });
  };

  const handleSaveDraftToList = () => {
    if (!draft.title.trim() || !draft.dateIso) {
      setStatusMsg({
        kind: 'error',
        text: 'Preencha o título e a data do evento.',
      });
      return;
    }
    const clean: ChurchRecado = {
      ...draft,
      id: editingId || draft.id || `rec-${Date.now()}`,
      title: draft.title.trim(),
      prefixLabel: draft.prefixLabel.trim(),
      serviceTypeMatch:
        draft.serviceTypeMatch.trim() ||
        `${draft.prefixLabel.trim()} ${draft.title.trim()}`.trim(),
      preacher: draft.preacher.trim(),
      calendarWeekdaySize: normalizeCalendarWeekdaySize(draft.calendarWeekdaySize),
      updatedAt: new Date().toISOString(),
    };

    const isEdit = Boolean(editingId && recados.some((r) => r.id === clean.id));
    commitLocalListChange(
      (prev) => {
        const idx = prev.findIndex((r) => r.id === clean.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = clean;
          return copy;
        }
        return [clean, ...prev];
      },
      isEdit ? 'Edição salva no rascunho!' : 'Recado adicionado ao rascunho!'
    );
    setEditingId(null);
    setDraft(createDraftRecado());
  };

  const handleDeleteRecado = (id: string) => {
    commitLocalListChange(
      (prev) => prev.filter((r) => r.id !== id),
      'Remoção salva no rascunho!'
    );
    if (editingId === id) {
      setEditingId(null);
      setDraft(createDraftRecado());
    }
  };

  const handleToggleBanner = (id: string) => {
    commitLocalListChange(
      (prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, showBannerOnPlay: !r.showBannerOnPlay } : r
        ),
      'Exibição do banner atualizada no rascunho!'
    );
  };

  const handlePublishToGithub = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/github/recados', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recados,
          commitMessage: `Atualiza recados.json (${recados.length} recados)`,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        needsToken?: boolean;
        error?: string;
        data?: { recados?: ChurchRecado[] };
      };
      if (res.ok && json.ok) {
        clearLocalDraft();
        if (Array.isArray(json.data?.recados)) {
          setRecados(json.data.recados);
        }
        setHasUnsyncedChanges(false);
        setPendingChangesCount(0);
        setStatusMsg({
          kind: 'success',
          text: 'recados.json registrado com sucesso no GitHub! Todas as alterações já estão no ar.',
        });
      } else if (json.needsToken) {
        setStatusMsg({
          kind: 'warning',
          text:
            json.error ||
            'Salvo localmente no rascunho. Configure GITHUB_TOKEN para enviar direto ao GitHub ou baixe o arquivo.',
        });
      } else {
        setStatusMsg({
          kind: 'error',
          text: json.error || 'Erro ao registrar recados.json no GitHub.',
        });
      }
    } catch {
      setStatusMsg({
        kind: 'error',
        text: 'Falha de conexão ao sincronizar recados.json.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      recados,
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'recados.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImageUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="flex flex-col gap-6">
      {/* Top sync action bar */}
      <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-sans text-[17px] font-bold text-white flex items-center gap-2">
            <Bell className="w-4.5 h-4.5 text-[#E85D24]" />
            <span>Recados & Calendário da Igreja</span>
          </h2>
          <p className="font-sans text-[12px] text-white/50 truncate mt-0.5">
            Destino: {githubTarget}
            {hasUnsyncedChanges
              ? ` · ${pendingChangesCount} alteração(ões) no rascunho`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsyncedChanges ? (
            <button
              type="button"
              onClick={() => void loadFromServer(true)}
              disabled={loading}
              className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-red-500/18 border border-white/10 hover:border-red-500/35 text-white/75 hover:text-red-200 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Descartar rascunho</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loadFromServer(false)}
              disabled={loading}
              className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white/80 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Recarregar</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadJson}
            className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white/80 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar recados.json</span>
          </button>

          <button
            type="button"
            onClick={() => void handlePublishToGithub()}
            disabled={syncing}
            className={`h-9 px-4 rounded-xl text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              hasUnsyncedChanges
                ? 'bg-[#E85D24] hover:bg-[#F16B34] text-white shadow-lg'
                : 'bg-white text-[#111115] hover:opacity-95'
            }`}
          >
            <Github className="w-4 h-4" />
            <span>
              {syncing
                ? 'Publicando...'
                : pendingChangesCount > 0
                  ? `Registrar no GitHub (${pendingChangesCount})`
                  : 'Registrar no GitHub'}
            </span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-[12.5px] font-medium border ${
            statusMsg.kind === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
              : statusMsg.kind === 'warning'
                ? 'bg-amber-500/12 border-amber-500/30 text-amber-200'
                : 'bg-red-500/12 border-red-500/30 text-red-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Main split layout: Wizard left, Live Preview right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 flex flex-col gap-4">
          {/* Step pills */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 1 as const, label: '1. Evento & Data' },
              { id: 2 as const, label: '2. Visual & Capa' },
              { id: 3 as const, label: '3. Playlist & Banner' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id)}
                className={`h-10 rounded-xl text-[12px] font-bold transition-colors cursor-pointer border ${
                  step === item.id
                    ? 'bg-white text-[#111115] border-white'
                    : 'bg-[#16161B] text-white/60 border-white/10 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] p-5 flex flex-col gap-5">
            {step === 1 && (
              <>
                <div>
                  <span className="font-condensed text-[11px] uppercase tracking-widest text-white/50 font-bold block mb-2">
                    Atalhos rápidos de culto
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {RECADO_EVENT_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            prefixLabel: preset.prefixLabel,
                            title: preset.title,
                            serviceTypeMatch: preset.serviceTypeMatch,
                            palettePreset: preset.palettePreset,
                            timeStr: preset.defaultTime,
                            playlistTarget: { ...preset.playlistTarget },
                          }))
                        }
                        className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-[#E85D24]/25 border border-white/10 text-[11.5px] font-semibold text-white/85 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-white/50">
                      Prefixo (acima)
                    </label>
                    <input
                      type="text"
                      value={draft.prefixLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          prefixLabel: e.target.value,
                        }))
                      }
                      placeholder="Culto de / Culto da"
                      className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                    />
                    <div className="flex flex-wrap gap-1">
                      {['Culto de', 'Culto da', 'Noite de', 'Encontro'].map(
                        (p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, prefixLabel: p }))
                            }
                            className="px-2 py-0.5 rounded bg-white/[0.06] text-[10px] text-white/70 hover:text-white cursor-pointer"
                          >
                            {p}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-2 flex flex-col gap-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-white/50">
                      Título Principal
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="Ex.: Avivamento"
                      className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[14px] font-bold focus:outline-none focus:border-[#E85D24]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Data & Horário</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={draft.dateIso}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, dateIso: e.target.value }))
                      }
                      className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                    />
                    <input
                      type="time"
                      value={draft.timeStr}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, timeStr: e.target.value }))
                      }
                      className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      { label: 'Hoje 19:30', date: getOffsetIso(0), time: '19:30' },
                      { label: 'Amanhã 19:30', date: getOffsetIso(1), time: '19:30' },
                      { label: 'Domingo 09:00', date: getNextWeekdayIso(0), time: '09:00' },
                      { label: 'Domingo 19:00', date: getNextWeekdayIso(0), time: '19:00' },
                      { label: 'Quarta 19:30', date: getNextWeekdayIso(3), time: '19:30' },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            dateIso: s.date,
                            timeStr: s.time,
                          }))
                        }
                        className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-white/80 cursor-pointer"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1.5">
                    <Mic2 className="w-3.5 h-3.5" />
                    <span>Quem vai ministrar a palavra</span>
                  </label>
                  <input
                    type="text"
                    value={draft.preacher}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, preacher: e.target.value }))
                    }
                    placeholder="Ex.: Pr. Vinícius Diniz"
                    className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                  />
                  {preacherPresets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {preacherPresets.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, preacher: name }))
                          }
                          className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] text-white/75 cursor-pointer"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Imagem do Banner & Calendário (URL ou Arquivo)</span>
                  </label>
                  <input
                    type="url"
                    value={draft.imageUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, imageUrl: e.target.value }))
                    }
                    placeholder="https://... (mesma imagem do banner e do calendário)"
                    className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                  />
                  <label className="h-9 px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-[12px] font-medium text-white/85 inline-flex items-center gap-2 cursor-pointer self-start">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Carregar foto do computador</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5" />
                    <span>Paleta de Cores (Banner & Destaque na Home)</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {RECADO_PALETTE_PRESETS.map((p) => {
                      const active =
                        !draft.customBgColor && draft.palettePreset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              palettePreset: p.id,
                              customBgColor: undefined,
                            }))
                          }
                          className={`h-11 px-3 rounded-xl border flex items-center gap-2 text-[12px] font-semibold cursor-pointer transition-all ${
                            active
                              ? 'border-white text-white ring-2 ring-white/25'
                              : 'border-white/10 text-white/75 hover:border-white/30'
                          }`}
                          style={{ background: p.cssGradient }}
                        >
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span className="truncate">{p.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom bottom color picker below banner photo */}
                  <div className="mt-1 rounded-xl bg-[#0E0E12] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-white">
                        Cor personalizada abaixo do banner
                      </p>
                      <p className="text-[11px] text-white/45">
                        Escolha qualquer cor para combinar com a arte do culto.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="relative w-9 h-9 rounded-xl overflow-hidden border border-white/25 cursor-pointer shrink-0">
                        <input
                          type="color"
                          value={
                            draft.customBgColor ||
                            getRecadoPalette(draft.palettePreset).secondary
                          }
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              customBgColor: e.target.value.toUpperCase(),
                            }))
                          }
                          aria-label="Escolher cor personalizada do banner"
                          className="w-12 h-12 -m-1.5 cursor-pointer"
                        />
                      </label>
                      <input
                        type="text"
                        value={
                          draft.customBgColor ||
                          getRecadoPalette(draft.palettePreset).secondary
                        }
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          if (/^#[0-9a-fA-F]{0,6}$/.test(v)) {
                            setDraft((prev) => ({
                              ...prev,
                              customBgColor:
                                v.length === 7 ? v.toUpperCase() : prev.customBgColor,
                            }));
                          }
                        }}
                        className="w-24 h-9 px-2.5 rounded-lg bg-[#16161B] border border-white/15 text-white text-[12px] font-mono uppercase focus:outline-none focus:border-[#E85D24]"
                      />
                      {draft.customBgColor && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              customBgColor: undefined,
                            }))
                          }
                          className="h-9 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-white/75 cursor-pointer"
                        >
                          Usar paleta
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Interactive Drag & Zoom Framing Editors */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <DraggableCropEditor
                    label="Enquadrar Banner Principal"
                    hint="Arraste a imagem e ajuste o zoom"
                    imageUrl={draft.imageUrl}
                    bgColor={
                      draft.customBgColor ||
                      getRecadoPalette(draft.palettePreset).secondary
                    }
                    crop={normalizeRecadoCrop(draft.bannerCrop)}
                    aspectClass="aspect-[9/16] max-w-[200px] mx-auto"
                    overlayContent={
                      <>
                        <div className="absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/65 via-black/25 to-transparent pointer-events-none" />
                        <div className="absolute inset-x-2 bottom-2.5 text-center pointer-events-none">
                          <span className="text-[10px] text-white/80 font-semibold block">
                            {draft.prefixLabel}
                          </span>
                          <span className="font-display text-[18px] uppercase text-white leading-none">
                            {draft.title}
                          </span>
                        </div>
                      </>
                    }
                    onChange={(next) =>
                      setDraft((prev) => ({ ...prev, bannerCrop: next }))
                    }
                  />

                  <DraggableCropEditor
                    label="Enquadrar Card do Calendário"
                    hint="Arraste para posicionar no menu da igreja"
                    imageUrl={draft.imageUrl}
                    bgColor={
                      draft.customBgColor ||
                      getRecadoPalette(draft.palettePreset).secondary
                    }
                    crop={normalizeRecadoCrop(draft.calendarCrop)}
                    aspectClass="aspect-[16/10.5]"
                    overlayContent={
                      <>
                        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/50 to-transparent pointer-events-none" />
                        <div className="absolute top-2.5 left-2.5 max-w-[78%] px-2.5 py-1 rounded-full bg-white/[0.16] backdrop-blur-md border border-white/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)] pointer-events-none">
                          <span className="text-[10px] font-semibold text-white truncate block">
                            {formatRecadoGlassLabel(draft)}
                          </span>
                        </div>
                        <GlassWeekdayText
                          text={getRecadoWeekdayLabel(draft)}
                          sizePct={normalizeCalendarWeekdaySize(draft.calendarWeekdaySize)}
                        />
                      </>
                    }
                    onChange={(next) =>
                      setDraft((prev) => ({ ...prev, calendarCrop: next }))
                    }
                  />
                </div>

                {/* Weekday Glass Text Size Control for Agenda */}
                <div className="rounded-xl bg-[#0E0E12] border border-white/10 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[12px] font-bold text-white">
                        Tamanho do dia da semana na agenda
                      </p>
                      <p className="text-[11px] text-white/45">
                        Ajuste o tamanho da letra glass (&ldquo;{getRecadoWeekdayLabel(draft)}&rdquo;) no card do calendário.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.08] text-white text-[12px] font-bold tabular-nums shrink-0">
                      {normalizeCalendarWeekdaySize(draft.calendarWeekdaySize)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={60}
                      max={150}
                      step={5}
                      value={normalizeCalendarWeekdaySize(draft.calendarWeekdaySize)}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          calendarWeekdaySize: Number(e.target.value),
                        }))
                      }
                      className="flex-1 accent-[#E85D24]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          calendarWeekdaySize: DEFAULT_CALENDAR_WEEKDAY_SIZE,
                        }))
                      }
                      className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white/70 text-[10.5px] font-semibold cursor-pointer shrink-0"
                    >
                      Padrão
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex justify-between">
                      <span>Tamanho do Título</span>
                      <span className="tabular-nums text-white">
                        {draft.titleFontSizePx}px
                      </span>
                    </label>
                    <input
                      type="range"
                      min={28}
                      max={68}
                      value={draft.titleFontSizePx}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          titleFontSizePx: Number(e.target.value),
                        }))
                      }
                      className="accent-[#E85D24]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex justify-between">
                      <span>Tamanho do Subtítulo</span>
                      <span className="tabular-nums text-white">
                        {draft.subtitleSizePx}px
                      </span>
                    </label>
                    <input
                      type="range"
                      min={12}
                      max={24}
                      value={draft.subtitleSizePx}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          subtitleSizePx: Number(e.target.value),
                        }))
                      }
                      className="accent-[#E85D24]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50">
                    Espaçamento das Letras
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'tight', label: 'Justo' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'wide', label: 'Amplo' },
                        { id: 'wider', label: 'Extra' },
                      ] as { id: RecadoTitleTracking; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            titleTracking: opt.id,
                          }))
                        }
                        className={`h-9 rounded-xl text-[12px] font-semibold border cursor-pointer ${
                          draft.titleTracking === opt.id
                            ? 'bg-white text-[#111115] border-white'
                            : 'bg-[#0E0E12] text-white/70 border-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0E0E12] border border-white/10 p-4">
                  <div>
                    <p className="text-[13.5px] font-bold text-white">
                      Mostrar banner antes da 1ª música do dia
                    </p>
                    <p className="text-[12px] text-white/50 mt-0.5">
                      Se desligado, aparece apenas no Calendário da Igreja.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        showBannerOnPlay: !prev.showBannerOnPlay,
                      }))
                    }
                    className={`w-12 h-7 rounded-full transition-colors cursor-pointer relative shrink-0 ${
                      draft.showBannerOnPlay ? 'bg-[#E85D24]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-all ${
                        draft.showBannerOnPlay ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5" />
                    <span>Botão de Playlist no banner abre qual playlist?</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'culto', label: 'Tipo de Culto' },
                        { id: 'style', label: 'Estilo' },
                        { id: 'recent', label: 'Novidades' },
                        { id: 'all', label: 'Tudo' },
                      ] as { id: RecadoPlaylistKind; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            playlistTarget: {
                              kind: opt.id,
                              value:
                                opt.id === 'culto'
                                  ? cultoOptions[0] || ''
                                  : opt.id === 'style'
                                    ? 'classic'
                                    : '',
                            },
                          }))
                        }
                        className={`h-9 rounded-xl text-[12px] font-semibold border cursor-pointer ${
                          draft.playlistTarget.kind === opt.id
                            ? 'bg-white text-[#111115] border-white'
                            : 'bg-[#0E0E12] text-white/70 border-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {draft.playlistTarget.kind === 'culto' && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {cultoOptions.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              serviceTypeMatch: c,
                              playlistTarget: { kind: 'culto', value: c },
                            }))
                          }
                          className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                            draft.playlistTarget.value === c
                              ? 'bg-[#E85D24] text-white border-[#E85D24]'
                              : 'bg-white/[0.05] text-white/75 border-white/10'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  )}

                  {draft.playlistTarget.kind === 'style' && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {[
                        { id: 'classic', label: 'Clássicos' },
                        { id: 'contemporary', label: 'Contemporâneos' },
                        { id: 'harpa', label: 'Harpa Cristã' },
                        { id: 'animated', label: 'Animados' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              playlistTarget: { kind: 'style', value: s.id },
                            }))
                          }
                          className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                            draft.playlistTarget.value === s.id
                              ? 'bg-[#E85D24] text-white border-[#E85D24]'
                              : 'bg-white/[0.05] text-white/75 border-white/10'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-white/50">
                    Culto para destacar pulsando na Home
                  </label>
                  <input
                    type="text"
                    value={draft.serviceTypeMatch}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        serviceTypeMatch: e.target.value,
                      }))
                    }
                    placeholder="Ex.: Culto de Avivamento"
                    className="h-10 px-3 rounded-xl bg-[#0E0E12] border border-white/10 text-white text-[13px] focus:outline-none focus:border-[#E85D24]"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
                disabled={step === 1}
                className="h-10 px-4 rounded-xl bg-white/[0.06] text-white/80 text-[12.5px] font-semibold disabled:opacity-35 cursor-pointer"
              >
                Voltar
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => ((s + 1) as 1 | 2 | 3))}
                  className="h-10 px-5 rounded-xl bg-white text-[#111115] text-[12.5px] font-bold cursor-pointer"
                >
                  Próxima etapa
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveDraftToList}
                  className="h-10 px-5 rounded-xl bg-[#E85D24] hover:bg-[#F16B34] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editingId ? 'Salvar edição' : 'Adicionar à agenda'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Registered recados list */}
          <div className="rounded-2xl bg-[#16161B] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="font-sans text-[13.5px] font-bold text-white">
                Agenda cadastrada ({recados.length})
              </h3>
            </div>

            {recados.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-white/50">
                Nenhum recado cadastrado ainda. Crie o primeiro acima e clique em &ldquo;Registrar no GitHub&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recados.map((item) => {
                  const palette = getRecadoPalette(item.palettePreset);
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 flex items-center gap-3 hover:bg-white/[0.03]"
                    >
                      <div
                        className="w-11 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10"
                        style={{ backgroundColor: palette.secondary }}
                      >
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-bold text-white truncate">
                          {item.prefixLabel ? `${item.prefixLabel} ` : ''}
                          {item.title}
                        </p>
                        <p className="text-[11.5px] text-white/55 truncate tabular-nums">
                          {formatRecadoShortWeekday(item, nowMs)}
                          {item.preacher ? ` · ${item.preacher}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleBanner(item.id)}
                        title={
                          item.showBannerOnPlay
                            ? 'Banner ativo nas músicas'
                            : 'Somente no calendário'
                        }
                        className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                          item.showBannerOnPlay
                            ? 'bg-[#E85D24]/20 text-[#FF9E6B] border border-[#E85D24]/40'
                            : 'bg-white/[0.06] text-white/45 border border-white/10'
                        }`}
                      >
                        {item.showBannerOnPlay ? 'Banner ON' : 'Só agenda'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDraft(createDraftRecado(item));
                          setEditingId(item.id);
                          setStep(1);
                        }}
                        aria-label="Editar"
                        className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white/80 flex items-center justify-center cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const clone = {
                            ...createDraftRecado(item),
                            id: `rec-${Date.now()}`,
                            dateIso: getOffsetIso(7),
                          };
                          setDraft(clone);
                          setEditingId(null);
                          setStep(1);
                        }}
                        aria-label="Duplicar"
                        className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white/80 flex items-center justify-center cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteRecado(item.id)}
                        aria-label="Excluir"
                        className="w-8 h-8 rounded-lg bg-red-500/12 hover:bg-red-500/22 text-red-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Live Banner Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-6 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                previewDevice === 'mobile'
                  ? 'bg-white text-[#111115]'
                  : 'bg-white/[0.06] text-white/65'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Celular</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                previewDevice === 'desktop'
                  ? 'bg-white text-[#111115]'
                  : 'bg-white/[0.06] text-white/65'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Notebook</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('calendar')}
              className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                previewDevice === 'calendar'
                  ? 'bg-white text-[#111115]'
                  : 'bg-white/[0.06] text-white/65'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Calendário</span>
            </button>
          </div>

          {previewDevice === 'calendar' ? (
            <div className="w-full max-w-[380px] rounded-[30px] p-4 bg-[#0A0807] border border-white/15 shadow-2xl flex flex-col gap-3">
              <span className="font-display text-[18px] uppercase text-white/90 tracking-wide px-1">
                Semana da Igreja
              </span>
              <ChurchCalendarCard recado={draft} compactPreview />
            </div>
          ) : (
            <div
              className={`border border-white/15 rounded-[30px] p-1.5 bg-[#0A0807] shadow-2xl transition-all aspect-[9/16] ${
                previewDevice === 'mobile'
                  ? 'w-[300px]'
                  : 'h-[min(600px,78vh)] w-auto max-w-full'
              }`}
            >
              <ChurchBannerVisual
                recado={draft}
                nowMs={nowMs}
                canClose
                isUnlimited
                compactPreview
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
