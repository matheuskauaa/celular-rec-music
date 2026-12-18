import { WorshipSession, formatTime, formatBrandName } from './worship-data';
import { PRESENTATION_THEMES } from './presentation-themes';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface GenerateHtmlOptions {
  audioSrcOverride?: string;
  ministryImgOverride?: string;
  styleImgOverride?: string;
  videoThumbOverride?: string;
}

export function generateStandaloneWorshipHtml(
  session: WorshipSession,
  options: GenerateHtmlOptions = {}
): string {
  const audioSrc = options.audioSrcOverride || session.audioSrc;
  const ministryImg = options.ministryImgOverride || session.ministry.imageUrl;
  const styleImg = options.styleImgOverride || session.styleCategory.imageUrl;
  const videoThumb =
    options.videoThumbOverride || session.videoBroadcast.thumbnailUrl;

  const headerKicker = session.headerKicker || 'GRAVAÇÃO AO VIVO';
  const headerBrand = formatBrandName(session.headerBrand);
  const initialDark = session.defaultTheme === 'dark';
  const titleHtml = session.titleParts
    .map((part) => escapeHtml(part))
    .join(' <span class="text-secondary dark:text-[#E85D24]">+</span> ');
  const pageTitle = `${session.titleParts.join(' + ')} — ${headerBrand}`;
  const totalFormatted = formatTime(session.defaultDurationSec);
  const showVideo = session.videoBroadcast.enabled !== false;
  const dateSourceForBrowser =
    session.recordedIsoDate || session.recordedDate || '';
  const relativeStyle = session.relativeDateStyle || 'gravado';

  const tracksJson = JSON.stringify(
    session.tracks.map((t) => ({
      id: t.id,
      number: t.number,
      title: t.title,
      artist: t.artist,
      startSec: t.startSec,
      endSec: t.endSec,
      timeRangeLabel: t.timeRangeLabel,
      lyrics: t.lyrics,
    }))
  );

  const modalPayloadsJson = JSON.stringify({
    ministry: {
      kicker: session.ministry.kicker,
      title: session.ministry.name,
      body: session.ministry.bio || `${session.ministry.name} — ${session.ministry.role}`,
      actionLabel: 'Ouvir gravação',
      actionUrl: '',
    },
    style: {
      kicker: session.styleCategory.kicker,
      title: session.styleCategory.name,
      body:
        session.styleCategory.description ||
        `${session.styleCategory.name} — ${session.styleCategory.subtitle}`,
      actionLabel: 'Ouvir gravação',
      actionUrl: '',
    },
    video: {
      kicker: 'TRANSMISSÃO OFICIAL',
      title: session.videoBroadcast.title,
      body: session.videoBroadcast.notes || session.videoBroadcast.subtitle,
      actionLabel: session.videoBroadcast.videoUrl
        ? 'Abrir transmissão'
        : 'Ouvir gravação',
      actionUrl: session.videoBroadcast.videoUrl || '',
    },
    session: {
      kicker: 'FICHA DA GRAVAÇÃO',
      title: `${headerBrand} • Sessão ao Vivo`,
      body: `Gravação de ${totalFormatted} (${session.tracks.length} ${
        session.tracks.length === 1 ? 'faixa' : 'faixas'
      }) capturada em ${session.recordedDate}.`,
      actionLabel: 'Ouvir gravação',
      actionUrl: '',
    },
  });

  const tracksMarkup = session.tracks
    .map((track, idx) => {
      const isFirst = idx === 0;
      const lyricsHtml = track.lyrics.map((l) => escapeHtml(l)).join('<br/>');
      return `
      <article data-track-id="${escapeHtml(track.id)}" data-start="${track.startSec}" onclick="selectTrack(${idx})" class="track-row p-3 ${isFirst ? 'bg-surface-container-low/45 dark:bg-[#221D1A]' : ''} ${idx < session.tracks.length - 1 ? 'border-b border-outline/30 dark:border-[#2C2622]' : ''} hover:bg-surface-container-low/30 dark:hover:bg-[#1E1A17] transition-colors flex flex-col gap-1.5 cursor-pointer">
        <div class="flex items-start justify-between gap-2 min-h-[44px]">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="track-badge w-7 h-7 rounded-full ${isFirst ? 'bg-secondary/15 dark:bg-[#D94E18]/20 text-secondary dark:text-[#E85D24]' : 'bg-surface-container dark:bg-[#26211D] text-on-surface-variant dark:text-[#A69D95]'} flex items-center justify-center flex-shrink-0 font-label-md text-[11px] font-semibold">
              ${escapeHtml(track.number)}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <h3 class="font-title-sm text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">${escapeHtml(track.title)}</h3>
                <span class="track-status ${isFirst ? '' : 'hidden'} font-label-sm text-[10px] font-bold tracking-wider uppercase text-secondary dark:text-[#E85D24]">Pausado</span>
              </div>
              <p class="font-body-sm text-[11px] text-on-surface-variant dark:text-[#A69D95] truncate">${escapeHtml(track.artist)}</p>
            </div>
          </div>
          <span class="track-time font-label-sm text-[11px] ${isFirst ? 'font-bold text-secondary dark:text-[#E85D24]' : 'text-on-surface-variant dark:text-[#A69D95]'} tracking-wider flex-shrink-0 pt-1 tabular-nums">${escapeHtml(track.timeRangeLabel)}</span>
        </div>
        <div class="pl-9 flex flex-col gap-1.5">
          <button type="button" onclick="event.stopPropagation(); toggleLyrics('lyrics-${idx}', this)" class="inline-flex items-center gap-1 text-[11px] font-medium ${isFirst ? 'text-secondary dark:text-[#E85D24]' : 'text-on-surface-variant dark:text-[#A69D95]'} hover:text-secondary dark:hover:text-[#E85D24] transition-colors w-fit py-1">
            <span class="material-symbols-outlined text-[14px]">menu_book</span>
            <span class="lyrics-btn-text">Ver letra</span>
            <span class="material-symbols-outlined text-[14px] transition-transform duration-200 lyrics-chevron">keyboard_arrow_down</span>
          </button>
          <div id="lyrics-${idx}" onclick="event.stopPropagation()" class="hidden rounded-lg bg-surface-container-low dark:bg-[#141110] p-2.5 border border-outline/30 dark:border-[#2C2622] text-on-surface/90 dark:text-[#E6DFD8] text-[12px] leading-relaxed italic font-body-sm">
            ${lyricsHtml || 'Letra não informada.'}
          </div>
        </div>
      </article>`;
    })
    .join('\n');

  const fallbackPeaks = [
    0.48, 0.62, 0.71, 0.78, 0.64, 0.88, 0.72, 0.65, 0.9, 0.92,
    0.84, 0.95, 0.75, 0.83, 0.58, 0.8, 0.85, 0.94, 0.79, 0.86,
    0.9, 0.98, 0.92, 0.97, 1.0, 0.85, 0.71, 0.68, 0.76, 0.93,
  ];
  const peaksSource =
    session.waveformPeaks && session.waveformPeaks.length > 0
      ? session.waveformPeaks
      : fallbackPeaks;
  const waveformBarsMarkup = peaksSource
    .map((peak) => {
      const heightPx = Math.round(8 + peak * 22);
      return `<span class="waveform-bar flex-1 max-w-[4px] rounded-full bg-outline/80 dark:bg-[#3A332E]" style="height:${heightPx}px"></span>`;
    })
    .join('');

  const videoSectionMarkup = showVideo
    ? `
    <section class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <span class="font-label-md text-[14px] uppercase tracking-wider text-on-surface dark:text-[#F5F1ED] font-semibold">${escapeHtml(session.videoBroadcast.title)}</span>
        <span class="font-body-sm text-[11px] text-on-surface-variant dark:text-[#A69D95] truncate">${escapeHtml(session.videoBroadcast.subtitle)}</span>
      </div>
      <div role="button" tabindex="0" onclick="openInfoModal('video')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openInfoModal('video');}" class="relative w-full aspect-video rounded-2xl overflow-hidden shadow-sm border border-outline/50 dark:border-[#2C2622] group cursor-pointer">
        <img alt="${escapeHtml(session.videoBroadcast.title)}" class="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out" referrerpolicy="no-referrer" src="${escapeHtml(videoThumb)}" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/40"></div>
        <div class="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15">
          <div class="w-4 h-3 rounded-sm bg-[#FF0000] flex items-center justify-center">
            <span class="w-0 h-0 border-t-[3px] border-t-transparent border-b-[3px] border-b-transparent border-l-[5px] border-l-white ml-0.5"></span>
          </div>
          <span class="font-label-sm text-[10px] font-bold text-white tracking-widest uppercase">${escapeHtml(session.videoBroadcast.badge)}</span>
        </div>
        <div class="absolute inset-0 flex items-center justify-center">
          <div class="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center text-white shadow-lg group-hover:scale-110 active:scale-95 transition-all">
            <span class="material-symbols-outlined text-[30px] ml-0.5" style="font-variation-settings:'FILL' 1;">play_arrow</span>
          </div>
        </div>
        <div class="absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 text-white/95 min-w-0">
            <span class="material-symbols-outlined text-secondary dark:text-[#E85D24] text-[16px]">schedule</span>
            <span class="font-body-sm text-[12px] font-medium truncate">${escapeHtml(session.videoBroadcast.ctaText)}</span>
          </div>
          <span class="font-label-sm text-[11px] font-bold px-2 py-0.5 rounded bg-secondary dark:bg-[#D94E18] text-white uppercase tracking-wider shrink-0">${escapeHtml(session.videoBroadcast.timestampLabel)}</span>
        </div>
      </div>
    </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR"${initialDark ? ' class="dark"' : ''}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover" />
  <title>${escapeHtml(pageTitle)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:wght@500;600;700&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: "class",
      theme: {
        extend: {
          colors: {
            "on-surface": "#1A1817",
            "surface": "#FAF7F5",
            "surface-container-lowest": "#FFFFFF",
            "surface-container-low": "#F7F2EE",
            "surface-container": "#F2ECE7",
            "on-surface-variant": "#4d4541",
            "outline": "#DDD5CF",
            "secondary": "#C2410C",
            "on-secondary": "#FFFFFF",
            "secondary-fixed": "#ffdbd0"
          },
          fontFamily: {
            "label-sm": ["Barlow Condensed", "sans-serif"],
            "label-md": ["Barlow Condensed", "sans-serif"],
            "display-hero": ["Anton", "sans-serif"],
            "body-sm": ["DM Sans", "sans-serif"],
            "body-md": ["DM Sans", "sans-serif"],
            "title-sm": ["DM Sans", "sans-serif"]
          }
        }
      }
    };
  </script>
  <style>
    html, body { margin: 0; padding: 0; overscroll-behavior-y: none; }
    .pb-safe { padding-bottom: max(env(safe-area-inset-bottom, 0px), 12px); }
    .pt-safe { padding-top: env(safe-area-inset-top, 0px); }
    ::-webkit-scrollbar { display: none; }
  </style>
  <meta name="rec-worship-style" content="${escapeHtml(session.styleCategory.name)}" />
  <meta name="rec-worship-singer" content="${escapeHtml(session.ministry.name)}" />
  <meta name="rec-worship-date" content="${escapeHtml(dateSourceForBrowser)}" />
  <script type="application/json" id="rec-session-meta">${JSON.stringify({
    slug: session.slug,
    badgeLabel: session.badgeLabel,
    titleParts: session.titleParts,
    recordedDate: session.recordedDate,
    recordedIsoDate: dateSourceForBrowser,
    defaultDurationSec: session.defaultDurationSec,
    audioSrc,
    ministry: { ...session.ministry, imageUrl: ministryImg },
    styleCategory: { ...session.styleCategory, imageUrl: styleImg },
    trackCount: session.tracks.length,
    defaultTheme: session.defaultTheme || 'light',
  }).replace(/<\//g, '<\\/')}</script>
</head>
<body class="bg-surface dark:bg-[#0F0D0C] font-body-md text-on-surface dark:text-[#F5F1ED] flex flex-col min-h-screen antialiased selection:bg-secondary/15 selection:text-secondary transition-colors">
  <audio id="worship-audio" src="${escapeHtml(audioSrc)}" preload="auto" playsinline></audio>

  <header id="top-header" class="fixed top-0 inset-x-0 z-40 pt-safe bg-surface/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/40 dark:border-[#2A2420] transition-colors">
    <div class="h-14 px-4 flex items-center justify-between max-w-5xl mx-auto">
      <a href="/" aria-label="Voltar para a Home" class="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] transition-colors">
        <span class="material-symbols-outlined text-[24px]">chevron_left</span>
      </a>

      <div class="flex flex-col items-center text-center min-w-0 px-2">
        <span class="font-label-sm text-[11px] uppercase tracking-widest text-secondary dark:text-[#E85D24] font-bold leading-none truncate max-w-[180px]">${escapeHtml(headerKicker)}</span>
        <span class="font-title-sm text-[13px] text-on-surface/90 dark:text-[#F5F1ED]/90 font-semibold tracking-tight mt-0.5 truncate max-w-[180px]">${escapeHtml(headerBrand)}</span>
      </div>

      <div class="flex items-center gap-0.5 -mr-2">
        <button type="button" id="presentation-open-btn" aria-label="Modo Apresentação (TV)" title="Modo Apresentação (TV)" onclick="enterPresentationMode()" class="hidden md:flex w-11 h-11 rounded-full items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container-low dark:hover:bg-[#221D1A] transition-colors">
          <span class="material-symbols-outlined text-[20px]">tv</span>
        </button>
        <button type="button" id="theme-toggle-btn" aria-label="Alternar modo claro e escuro" onclick="toggleTheme()" class="w-11 h-11 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] transition-colors">
          <span id="theme-toggle-icon" class="material-symbols-outlined text-[20px]">${initialDark ? 'light_mode' : 'dark_mode'}</span>
        </button>
        <button type="button" aria-label="Compartilhar" onclick="shareCurrentTime()" class="w-11 h-11 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED] hover:bg-surface-container-low dark:hover:bg-[#221D1A] transition-colors">
          <span class="material-symbols-outlined text-[20px]">share</span>
        </button>
      </div>
    </div>
  </header>

  <main class="flex-1 w-full pt-[72px] pb-[168px] px-4 max-w-md lg:max-w-5xl mx-auto">
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      <div class="lg:col-span-7 flex flex-col gap-6">
        <section class="flex flex-col gap-3 pt-2">
          <div class="flex items-center gap-2 text-secondary dark:text-[#E85D24] font-label-sm text-[12px] tracking-widest uppercase font-bold">
            <span>${escapeHtml(session.badgeLabel)}</span>
          </div>
          <div class="flex flex-col">
            <h1 class="font-display-hero text-[30px] sm:text-[34px] leading-[34px] sm:leading-[38px] tracking-wide text-on-surface dark:text-[#F5F1ED] uppercase">
              ${titleHtml}
            </h1>
            <div class="flex flex-wrap items-center gap-1.5 mt-2 text-on-surface-variant dark:text-[#A69D95] font-body-sm text-[13px]">
              <span class="material-symbols-outlined text-[15px] text-secondary dark:text-[#E85D24]">calendar_today</span>
              <span>${escapeHtml(session.recordedDate)}</span>
              <span class="text-outline dark:text-[#3A332E]">•</span>
              <span id="relative-date-text" data-date="${escapeHtml(dateSourceForBrowser)}" data-style="${escapeHtml(relativeStyle)}" class="font-medium text-on-surface/80 dark:text-[#D9D1C9]">${escapeHtml(session.recordedRelative)}</span>
            </div>
          </div>
        </section>

        <section class="flex flex-col rounded-2xl bg-surface-container-lowest dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] shadow-[0_4px_20px_-8px_rgba(27,24,23,0.06)] dark:shadow-none overflow-hidden transition-colors">
          <div class="px-3.5 py-2.5 border-b border-outline/40 dark:border-[#2C2622] bg-surface-container-low/50 dark:bg-[#151210] flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-secondary dark:text-[#E85D24] text-[16px]">queue_music</span>
              <span class="font-label-md text-[13px] uppercase tracking-wider text-on-surface dark:text-[#F5F1ED] font-semibold">Ordem do Medley</span>
            </div>
            <span id="setlist-meta" class="font-label-sm text-secondary dark:text-[#E85D24] font-bold tracking-widest text-[11px] uppercase tabular-nums">${session.tracks.length} ${session.tracks.length === 1 ? 'Louvor' : 'Louvores'} • ${totalFormatted}</span>
          </div>
          ${tracksMarkup}
        </section>
      </div>

      <div class="lg:col-span-5 lg:pt-2 flex flex-col gap-6">
        <section class="grid grid-cols-2 gap-3 w-full">
          <div role="button" tabindex="0" onclick="openInfoModal('ministry')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openInfoModal('ministry');}" class="aspect-square relative rounded-2xl overflow-hidden bg-surface-container-low dark:bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm flex flex-col justify-end group cursor-pointer">
            <img alt="${escapeHtml(session.ministry.name)}" class="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" referrerpolicy="no-referrer" src="${escapeHtml(ministryImg)}" />
            <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"></div>
            <div class="relative z-10 p-3.5 flex flex-col">
              <span class="font-label-sm text-[10px] tracking-widest uppercase text-secondary-fixed dark:text-[#FF8A5B] font-bold">${escapeHtml(session.ministry.kicker)}</span>
              <h4 class="font-title-sm text-[15px] font-semibold text-white leading-tight mt-0.5 truncate">${escapeHtml(session.ministry.name)}</h4>
              <span class="font-body-sm text-[11px] text-white/80 tracking-wide mt-0.5 truncate">${escapeHtml(session.ministry.role)}</span>
            </div>
          </div>

          <div role="button" tabindex="0" onclick="openInfoModal('style')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openInfoModal('style');}" class="aspect-square relative rounded-2xl overflow-hidden bg-surface-container-low dark:bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm flex flex-col justify-end group cursor-pointer">
            <img alt="${escapeHtml(session.styleCategory.name)}" class="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" referrerpolicy="no-referrer" src="${escapeHtml(styleImg)}" />
            <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"></div>
            <div class="relative z-10 p-3.5 flex flex-col">
              <span class="font-label-sm text-[10px] tracking-widest uppercase text-secondary-fixed dark:text-[#FF8A5B] font-bold">${escapeHtml(session.styleCategory.kicker)}</span>
              <h4 class="font-title-sm text-[15px] font-semibold text-white leading-tight mt-0.5 truncate">${escapeHtml(session.styleCategory.name)}</h4>
              <span class="font-body-sm text-[11px] text-white/80 tracking-wide mt-0.5 truncate">${escapeHtml(session.styleCategory.subtitle)}</span>
            </div>
          </div>
        </section>

        ${videoSectionMarkup}
      </div>
    </div>
  </main>

  <aside class="fixed bottom-0 inset-x-0 z-50 bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-xl border-t border-outline/60 dark:border-[#2A2420] shadow-[0_-8px_30px_rgba(0,0,0,0.07)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.6)] pb-safe transition-colors">
    <div class="max-w-md lg:max-w-2xl mx-auto px-4 pt-2.5 pb-1.5 flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2.5">
        <div class="flex items-center gap-2 min-w-0">
          <span id="player-eq" class="material-symbols-outlined text-[18px] text-on-surface-variant dark:text-[#A69D95]">graphic_eq</span>
          <span id="player-track-title" class="font-title-sm text-[13px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">${escapeHtml(session.tracks[0]?.title || 'Louvor')}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${session.tracks.length > 1 ? `
          <div class="inline-flex items-center rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/50 dark:border-[#2C2622] px-1 py-0.5">
            <button type="button" onclick="prevTrack()" aria-label="Faixa anterior do medley" title="Faixa anterior do medley" class="w-5 h-5 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24]">
              <span class="material-symbols-outlined text-[14px]">chevron_left</span>
            </button>
            <span id="medley-track-counter" class="font-label-sm text-[10px] font-bold tracking-wider text-on-surface-variant dark:text-[#A69D95] px-1 tabular-nums">01/${String(session.tracks.length).padStart(2, '0')}</span>
            <button type="button" onclick="nextTrack()" aria-label="Próxima faixa do medley" title="Próxima faixa do medley" class="w-5 h-5 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24]">
              <span class="material-symbols-outlined text-[14px]">chevron_right</span>
            </button>
          </div>` : ''}
          <div class="flex items-center gap-1 font-label-sm text-[12px] tracking-wider tabular-nums shrink-0">
            <span id="player-time-current" class="text-secondary dark:text-[#E85D24] font-bold">00:00</span>
            <span class="text-outline dark:text-[#4A413B]">/</span>
            <span id="player-time-total" class="text-on-surface-variant dark:text-[#A69D95]">${totalFormatted}</span>
          </div>
        </div>
      </div>

      <div id="waveform-container" class="relative w-full h-8 flex items-center justify-between gap-[2px] px-0.5 cursor-pointer select-none touch-none">
        ${waveformBarsMarkup}
      </div>

      <div class="flex items-center justify-between pt-0.5 gap-2">
        <div class="flex items-center gap-0.5 min-w-[42px]">
          <button type="button" aria-label="Ver lista de reprodução aleatória" title="Lista de reprodução gerada" onclick="openQueueModal()" class="w-10 h-10 rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/50 dark:border-[#2C2622] flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] transition-colors">
            <span class="material-symbols-outlined text-[20px]">queue_music</span>
          </button>
        </div>

        <div class="flex items-center gap-2 sm:gap-2.5">
          <button type="button" id="btn-prev-worship" aria-label="Louvor anterior" onclick="navigateWorship(-1)" class="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/70 dark:border-[#2E2723] shadow-xs flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:border-secondary/60 dark:hover:border-[#E85D24]/60 hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container dark:hover:bg-[#26201C] active:scale-95 transition-all">
            <span class="material-symbols-outlined text-[21px]">skip_previous</span>
          </button>

          <button type="button" id="main-play-btn" onclick="togglePlayState()" class="h-10 sm:h-11 px-4 sm:px-6 rounded-full bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center gap-1.5 shadow-[0_4px_12px_-2px_rgba(194,65,12,0.3)] active:scale-95 transition-all">
            <span id="main-play-icon" class="material-symbols-outlined text-[22px]" style="font-variation-settings:'FILL' 1;">play_arrow</span>
            <span id="main-play-label" class="font-label-sm text-[12px] tracking-wider uppercase font-semibold text-white">Tocar</span>
          </button>

          <button type="button" id="btn-next-worship" aria-label="Próximo louvor" onclick="navigateWorship(1)" class="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/70 dark:border-[#2E2723] shadow-xs flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:border-secondary/60 dark:hover:border-[#E85D24]/60 hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container dark:hover:bg-[#26201C] active:scale-95 transition-all">
            <span class="material-symbols-outlined text-[21px]">skip_next</span>
          </button>
        </div>

        <div class="flex items-center justify-end">
          <button type="button" aria-label="Favoritar" onclick="toggleHeart(this)" class="h-10 px-3 rounded-full bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/35 dark:border-[#E85D24]/45 flex items-center justify-center gap-1.5 text-secondary dark:text-[#FF8A5B] transition-colors">
            <span class="material-symbols-outlined text-[18px]">favorite_border</span>
            <span class="font-label-sm text-[11px] uppercase tracking-wider font-bold">Favoritar</span>
          </button>
        </div>
      </div>

      <div class="w-full flex justify-center pt-0.5 sm:hidden">
        <div class="w-28 h-1 rounded-full bg-on-surface/15 dark:bg-white/15"></div>
      </div>
    </div>
  </aside>

  <!-- Toast de feedback -->
  <div id="player-toast" style="display:none" class="fixed bottom-[156px] left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-on-surface dark:bg-[#26201D] border border-transparent dark:border-[#3A332E] text-white font-body-sm text-[12px] font-medium shadow-lg whitespace-nowrap"></div>

  <!-- Modal Universal Funcional (Ministração, Estilo, Vídeo e Ficha) -->
  <div id="info-modal" style="display:none" onclick="closeInfoModal()" class="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm items-end sm:items-center justify-center p-0 sm:p-4">
    <div onclick="event.stopPropagation()" class="w-full sm:max-w-md bg-white dark:bg-[#191614] rounded-t-3xl sm:rounded-3xl border border-outline/60 dark:border-[#2C2622] p-5 pb-safe shadow-2xl">
      <div class="w-10 h-1 rounded-full bg-outline dark:bg-[#3A332E] mx-auto mb-4 sm:hidden"></div>
      <div class="flex items-start justify-between gap-3">
        <div>
          <span id="modal-kicker" class="font-label-sm text-[11px] uppercase tracking-widest text-secondary dark:text-[#E85D24] font-bold"></span>
          <h2 id="modal-title" class="font-title-sm text-[18px] font-bold text-on-surface dark:text-[#F5F1ED] mt-0.5"></h2>
        </div>
        <button type="button" aria-label="Fechar" onclick="closeInfoModal()" class="w-10 h-10 -mr-1 -mt-1 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-surface-container-low dark:hover:bg-[#221D1A]">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
      <p id="modal-body" class="mt-3 text-[14px] text-on-surface-variant dark:text-[#A69D95] leading-relaxed"></p>
      <div class="mt-5 flex items-center gap-2.5">
        <button type="button" id="modal-primary-btn" class="flex-1 h-11 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-label-sm text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-1.5"></button>
        <button type="button" onclick="shareCurrentTime(); closeInfoModal()" class="h-11 px-4 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface dark:text-[#F5F1ED] border border-outline/60 dark:border-[#2C2622] font-label-sm text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-1.5">
          <span>Copiar link</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Modal da Lista de Reprodução Aleatória -->
  <div id="queue-modal" style="display:none" onclick="closeQueueModal()" class="fixed inset-0 z-[110] bg-black/55 backdrop-blur-sm items-end sm:items-center justify-center p-0 sm:p-4">
    <div onclick="event.stopPropagation()" class="w-full sm:max-w-md bg-white dark:bg-[#191614] rounded-t-3xl sm:rounded-3xl border border-outline/60 dark:border-[#2C2622] p-5 pb-safe shadow-2xl">
      <div class="w-10 h-1 rounded-full bg-outline dark:bg-[#3A332E] mx-auto mb-4 sm:hidden"></div>
      <div class="flex items-start justify-between gap-3">
        <div>
          <span class="font-label-sm text-[11px] uppercase tracking-widest text-secondary dark:text-[#E85D24] font-bold">FILA GERADA NA HORA</span>
          <h2 id="queue-modal-title" class="font-title-sm text-[18px] font-bold text-on-surface dark:text-[#F5F1ED] mt-0.5">Lista de Reprodução Aleatória</h2>
        </div>
        <button type="button" aria-label="Fechar" onclick="closeQueueModal()" class="w-10 h-10 -mr-1 -mt-1 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-surface-container-low dark:hover:bg-[#221D1A]">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
      <p class="mt-2 text-[12.5px] text-on-surface-variant dark:text-[#A69D95] leading-relaxed">Use as setas para reordenar, remova itens ou clique para ouvir na hora.</p>
      <div id="queue-list-items" class="mt-3 max-h-[52vh] overflow-y-auto flex flex-col gap-1.5"></div>
      <div class="mt-4 flex items-center gap-2.5">
        <button type="button" onclick="reshuffleQueueOrder()" class="flex-1 h-11 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-label-sm text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-2">
          <span class="material-symbols-outlined text-[18px]">shuffle</span>
          <span>Embaralhar nova ordem</span>
        </button>
        <button type="button" onclick="closeQueueModal()" class="h-11 px-4 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface dark:text-[#F5F1ED] border border-outline/60 dark:border-[#2C2622] font-label-sm text-[12px] tracking-wider uppercase font-semibold">Fechar</button>
      </div>
    </div>
  </div>

  <!-- Modo Apresentação para TV e Computadores/Tablets -->
  <div id="presentation-overlay" style="display:none; background:#0B0908;" class="fixed inset-0 z-[100] text-[#F7F2ED] overflow-hidden select-none flex-col justify-between transition-colors duration-1000">
    <div id="pres-grain-layer" aria-hidden="true" class="absolute inset-0 pointer-events-none opacity-[0.06]" style="background-image:url(&quot;data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E&quot;); background-repeat:repeat;"></div>
    <div aria-hidden="true" class="absolute inset-0 pointer-events-none" style="background:radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.42) 100%);"></div>
    <canvas id="pres-canvas" aria-hidden="true" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>

    <div id="pres-controls" class="fixed top-5 right-5 z-30 flex items-center gap-2 transition-opacity duration-500">
      <button type="button" onclick="navigateWorship(-1)" aria-label="Louvor anterior" title="Louvor anterior" class="pres-ctrl-btn w-10 h-10 rounded-full border flex items-center justify-center">
        <span class="material-symbols-outlined text-[20px]">skip_previous</span>
      </button>
      <button type="button" id="pres-play-btn" onclick="togglePlayState()" class="h-10 px-4 rounded-full font-label-sm text-[12px] uppercase tracking-wider font-bold flex items-center gap-1.5">
        <span id="pres-play-icon" class="material-symbols-outlined text-[18px]" style="font-variation-settings:'FILL' 1;">play_arrow</span>
        <span id="pres-play-label">Tocar</span>
      </button>
      <button type="button" onclick="navigateWorship(1)" aria-label="Próximo louvor" title="Próximo louvor" class="pres-ctrl-btn w-10 h-10 rounded-full border flex items-center justify-center">
        <span class="material-symbols-outlined text-[20px]">skip_next</span>
      </button>
      <button type="button" onclick="openQueueModal()" aria-label="Lista aleatória" title="Lista aleatória" class="pres-ctrl-btn w-10 h-10 rounded-full border flex items-center justify-center">
        <span class="material-symbols-outlined text-[19px]">queue_music</span>
      </button>
      <button type="button" onclick="cyclePresTheme()" aria-label="Trocar fundo" title="Trocar paleta de cores" class="pres-ctrl-btn w-10 h-10 rounded-full border flex items-center justify-center">
        <span class="material-symbols-outlined text-[19px]">palette</span>
      </button>
      <button type="button" onclick="togglePresFullscreen()" aria-label="Tela cheia" class="pres-ctrl-btn w-10 h-10 rounded-full border flex items-center justify-center">
        <span class="material-symbols-outlined text-[20px]">fullscreen</span>
      </button>
      <button type="button" onclick="exitPresentationMode()" aria-label="Sair do modo apresentação" class="pres-ctrl-btn h-10 px-4 rounded-full border font-label-sm text-[12px] uppercase tracking-wider font-semibold flex items-center gap-1.5">
        <span class="material-symbols-outlined text-[18px]">close</span>
        <span>Sair</span>
      </button>
    </div>

    <div id="pres-stage" class="relative z-10 flex-1 h-full w-full max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-12 pt-5 sm:pt-6 pb-10 flex flex-col justify-between gap-4 overflow-hidden transition-transform duration-[2400ms] ease-in-out">
      <header id="pres-top-header" class="shrink-0 flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b pb-3.5">
        <div class="min-w-0 flex-1 flex flex-col gap-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <span id="pres-brand-kicker" class="font-label-sm text-[12px] sm:text-[13px] uppercase tracking-[0.2em] font-bold">${escapeHtml(headerBrand)} · ${escapeHtml(session.badgeLabel)}</span>
            <span class="pres-sep opacity-35">|</span>
            <span class="font-body-sm text-[12px] sm:text-[13px] flex items-center gap-1.5">
              <span id="pres-mic-icon" class="material-symbols-outlined text-[15px]">mic</span>
              <span id="pres-singing-muted">Cantando agora: <strong id="pres-singing-name" class="font-semibold">${escapeHtml(session.ministry.name)}</strong></span>
            </span>
          </div>
          <h1 id="pres-medley-title" class="font-display-hero text-[24px] sm:text-[32px] lg:text-[40px] leading-[1.05] tracking-wide uppercase flex flex-wrap items-baseline gap-x-2.5 gap-y-1"></h1>
        </div>
        <div class="flex items-center gap-4 shrink-0">
          <div class="flex flex-col items-start lg:items-end">
            <span id="pres-now-label" class="font-label-sm text-[11px] uppercase tracking-[0.16em] font-bold">Tocando Agora</span>
            <span id="pres-now-title" class="font-title-sm text-[15px] sm:text-[17px] font-semibold"></span>
          </div>
          <div id="pres-timer-pill" class="px-3.5 py-2 rounded-xl border font-label-sm text-[15px] tracking-wider tabular-nums">
            <span id="pres-time-cur" class="font-bold">00:00</span>
            <span class="mx-1 opacity-45">/</span>
            <span id="pres-time-tot">${totalFormatted}</span>
          </div>
        </div>
      </header>

      <div id="pres-body-wrap" class="flex-1 min-h-0 flex items-center justify-center overflow-hidden transition-all duration-300">
        <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-center">
          <section id="pres-lyrics-section" class="lg:col-span-6 lg:order-1 flex flex-col gap-2.5 min-w-0">
            <div class="shrink-0 flex items-center justify-between gap-3 px-1 h-5">
              <div id="pres-lyrics-badge" class="inline-flex items-center gap-2 font-label-sm text-[12px] uppercase tracking-[0.18em] font-bold truncate">
                <span class="material-symbols-outlined text-[17px] shrink-0">menu_book</span>
                <span id="pres-lyrics-header" class="truncate">Letra</span>
              </div>
              <span id="pres-track-author" class="font-body-sm text-[12px] truncate shrink-0 max-w-[45%]"></span>
            </div>
            <div id="pres-lyrics-shell" class="h-[clamp(220px,33vh,310px)] lg:h-[clamp(360px,57vh,530px)] rounded-3xl border p-5 sm:p-6 lg:p-7 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col justify-center">
              <div id="pres-lyrics-box"></div>
            </div>
          </section>

          <aside id="pres-info-aside" class="lg:col-span-6 lg:order-2 flex flex-col gap-2.5 min-w-0">
            <div class="shrink-0 flex items-center justify-between gap-3 px-1 h-5">
              <span id="pres-details-badge" class="inline-flex items-center gap-2 font-label-sm text-[12px] uppercase tracking-[0.18em] font-bold">
                <span class="material-symbols-outlined text-[16px] shrink-0">auto_awesome</span>
                <span>Detalhes do Louvor</span>
              </span>
              <div id="pres-slide-dots" class="flex items-center gap-2"></div>
            </div>
            <div id="pres-info-card" class="h-[clamp(220px,33vh,310px)] lg:h-[clamp(360px,57vh,530px)] rounded-3xl border p-5 sm:p-6 lg:p-7 flex flex-col justify-between gap-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)] overflow-hidden"></div>
          </aside>
        </div>
      </div>
    </div>
  </div>

  <script>
    const TRACKS = ${tracksJson};
    const MODAL_DATA = ${modalPayloadsJson};
    const THEME_KEY = 'rec-music-theme-preference';
    const PRES_META = ${JSON.stringify({
      badgeLabel: session.badgeLabel,
      recordedDate: session.recordedDate,
      ministry: session.ministry,
      styleCategory: session.styleCategory,
      videoBroadcast: session.videoBroadcast,
      waveformPeaks: session.waveformPeaks,
    }).replace(/<\//g, '<\\/')};
    const audio = document.getElementById('worship-audio');
    const playIcon = document.getElementById('main-play-icon');
    const playLabel = document.getElementById('main-play-label');
    const playBtn = document.getElementById('main-play-btn');
    const eqIcon = document.getElementById('player-eq');
    const timeCurEl = document.getElementById('player-time-current');
    const timeTotEl = document.getElementById('player-time-total');
    const trackTitleEl = document.getElementById('player-track-title');
    const waveformEl = document.getElementById('waveform-container');
    const bars = Array.from(waveformEl.querySelectorAll('.waveform-bar'));
    const modalEl = document.getElementById('info-modal');
    const toastEl = document.getElementById('player-toast');
    let toastTimer = null;
    let activeTrackIdx = 0;

    function showToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.style.display = 'block';
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.style.display = 'none'; }, 2400);
    }

    function applyTheme(dark, persist) {
      document.documentElement.classList.toggle('dark', dark);
      const icon = document.getElementById('theme-toggle-icon');
      if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
      if (persist) {
        try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) {}
      }
    }

    function toggleTheme() {
      const next = !document.documentElement.classList.contains('dark');
      applyTheme(next, true);
      showToast(next ? 'Modo escuro ativado' : 'Modo claro ativado');
    }

    (function initTheme() {
      try {
        const saved = localStorage.getItem(THEME_KEY) || localStorage.getItem('rec-music-home-theme-v2');
        if (saved === 'dark') applyTheme(true, false);
        else if (saved === 'light') applyTheme(false, false);
      } catch (e) {}
    })();

    // Data relativa automática extraída do navegador do visitante
    (function updateBrowserRelativeDate() {
      const el = document.getElementById('relative-date-text');
      if (!el) return;
      const rawDate = el.getAttribute('data-date') || '';
      const slugSeed = ${JSON.stringify(session.slug)} + ':' + rawDate;

      const MONTHS = {
        janeiro: 0, jan: 0, fevereiro: 1, fev: 1, marco: 2, mar: 2,
        abril: 3, abr: 3, maio: 4, mai: 4, junho: 5, jun: 5,
        julho: 6, jul: 6, agosto: 7, ago: 7, setembro: 8, set: 8,
        outubro: 9, out: 9, novembro: 10, nov: 10, dezembro: 11, dez: 11
      };

      function parseDate(str) {
        if (!str) return null;
        const iso = /^(\\d{4})-(\\d{1,2})-(\\d{1,2})/.exec(str.trim());
        if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
        const br = /^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/.exec(str.trim());
        if (br) return new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
        const norm = str.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
        const pt = /^(\\d{1,2})\\s+de\\s+([a-z]+)\\s+de\\s+(\\d{4})$/.exec(norm);
        if (pt && MONTHS[pt[2]] !== undefined) {
          return new Date(Number(pt[3]), MONTHS[pt[2]], Number(pt[1]));
        }
        return null;
      }

      const target = parseDate(rawDate);
      if (!target) return;

      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
      const diffDays = Math.round((todayStart - targetStart) / 86400000);

      let hash = 0;
      for (let i = 0; i < slugSeed.length; i++) {
        hash = (hash * 31 + slugSeed.charCodeAt(i)) >>> 0;
      }
      function pick(arr) { return arr[hash % arr.length]; }

      let text = '';
      if (diffDays === 0) {
        text = pick(['Gravado hoje', 'Culto de hoje', 'Publicado hoje', 'Ministração de hoje']);
      } else if (diffDays < 0) {
        const abs = Math.abs(diffDays);
        if (abs === 1) text = pick(['Agendado para amanhã', 'Culto amanhã', 'Transmissão amanhã']);
        else if (abs < 7) text = pick(['Em ' + abs + ' dias', 'Daqui a ' + abs + ' dias']);
        else if (abs < 30) { const w = Math.max(1, Math.floor(abs / 7)); text = 'Daqui a ' + w + ' ' + (w === 1 ? 'semana' : 'semanas'); }
        else { const m = Math.max(1, Math.round(abs / 30)); text = 'Daqui a ' + m + ' ' + (m === 1 ? 'mês' : 'meses'); }
      } else if (diffDays === 1) {
        text = pick(['Gravado ontem', 'Culto de ontem', 'Ontem', 'Publicado ontem']);
      } else if (diffDays === 7) {
        text = pick(['Gravado há 1 semana', 'Há 1 semana', 'Culto há 7 dias']);
      } else if (diffDays < 14) {
        text = pick(['Gravado há ' + diffDays + ' dias', 'Há ' + diffDays + ' dias', 'Culto há ' + diffDays + ' dias', 'Publicado há ' + diffDays + ' dias']);
      } else if (diffDays < 30) {
        const w = Math.floor(diffDays / 7);
        text = pick(['Gravado há ' + w + ' ' + (w === 1 ? 'semana' : 'semanas'), 'Há ' + w + ' ' + (w === 1 ? 'semana' : 'semanas'), 'Culto há ' + w + ' ' + (w === 1 ? 'semana' : 'semanas')]);
      } else if (diffDays < 365) {
        const m = Math.max(1, Math.floor(diffDays / 30));
        text = pick(['Gravado há ' + m + ' ' + (m === 1 ? 'mês' : 'meses'), 'Há ' + m + ' ' + (m === 1 ? 'mês' : 'meses'), 'Publicado há ' + m + ' ' + (m === 1 ? 'mês' : 'meses')]);
      } else {
        const y = Math.max(1, Math.floor(diffDays / 365));
        text = pick(['Gravado há ' + y + ' ' + (y === 1 ? 'ano' : 'anos'), 'Há ' + y + ' ' + (y === 1 ? 'ano' : 'anos'), 'Culto há ' + y + ' ' + (y === 1 ? 'ano' : 'anos')]);
      }
      el.textContent = text;
    })();

    function fmt(sec) {
      if (!isFinite(sec) || sec < 0) return '00:00';
      const t = Math.floor(sec);
      return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    }

    function updateUI() {
      const dur = audio.duration && isFinite(audio.duration) ? audio.duration : ${session.defaultDurationSec};
      const cur = audio.currentTime || 0;
      const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;

      timeCurEl.textContent = fmt(cur);
      timeTotEl.textContent = fmt(dur);

      bars.forEach((bar, i) => {
        const filled = ((i + 0.5) / bars.length) <= ratio;
        if (filled) {
          bar.className = 'waveform-bar flex-1 max-w-[4px] rounded-full bg-secondary dark:bg-[#D94E18] transition-colors duration-150';
        } else {
          bar.className = 'waveform-bar flex-1 max-w-[4px] rounded-full bg-outline/80 dark:bg-[#3A332E] transition-colors duration-150';
        }
      });

      let idx = TRACKS.findIndex((tr, i) => cur >= tr.startSec && (i === TRACKS.length - 1 || cur < TRACKS[i + 1].startSec));
      if (idx < 0) idx = 0;
      activeTrackIdx = idx;

      const active = TRACKS[idx];
      if (active) {
        trackTitleEl.textContent = active.title;
      }
      const counterEl = document.getElementById('medley-track-counter');
      if (counterEl && TRACKS.length > 1) {
        counterEl.textContent = String(idx + 1).padStart(2, '0') + '/' + String(TRACKS.length).padStart(2, '0');
      }

      document.querySelectorAll('.track-row').forEach((row, i) => {
        const isAct = i === idx;
        row.classList.toggle('bg-surface-container-low/45', isAct);
        row.classList.toggle('dark:bg-[#221D1A]', isAct);
        const status = row.querySelector('.track-status');
        const badge = row.querySelector('.track-badge');
        const time = row.querySelector('.track-time');
        if (status) {
          status.classList.toggle('hidden', !isAct);
          status.textContent = audio.paused ? 'Pausado' : 'Tocando';
        }
        if (badge) {
          if (isAct && !audio.paused) {
            badge.className = 'track-badge w-7 h-7 rounded-full bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center flex-shrink-0 font-label-md text-[11px] font-semibold';
          } else if (isAct) {
            badge.className = 'track-badge w-7 h-7 rounded-full bg-secondary/15 dark:bg-[#D94E18]/20 text-secondary dark:text-[#E85D24] flex items-center justify-center flex-shrink-0 font-label-md text-[11px] font-semibold';
          } else {
            badge.className = 'track-badge w-7 h-7 rounded-full bg-surface-container dark:bg-[#26211D] text-on-surface-variant dark:text-[#A69D95] flex items-center justify-center flex-shrink-0 font-label-md text-[11px] font-semibold';
          }
        }
        if (time) {
          time.classList.toggle('text-secondary', isAct);
          time.classList.toggle('dark:text-[#E85D24]', isAct);
          time.classList.toggle('font-bold', isAct);
          time.classList.toggle('text-on-surface-variant', !isAct);
          time.classList.toggle('dark:text-[#A69D95]', !isAct);
        }
      });

      const playing = !audio.paused;
      playIcon.textContent = playing ? 'pause' : 'play_arrow';
      playLabel.textContent = playing ? 'Pausar' : 'Tocar';
      playBtn.classList.toggle('shadow-[0_6px_18px_-2px_rgba(194,65,12,0.45)]', playing);
      eqIcon.classList.toggle('text-secondary', playing);
      eqIcon.classList.toggle('dark:text-[#E85D24]', playing);
      eqIcon.classList.toggle('text-on-surface-variant', !playing);
      eqIcon.classList.toggle('dark:text-[#A69D95]', !playing);
    }

    function togglePlayState() {
      if (audio.paused) {
        audio.muted = false;
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
      } else {
        audio.pause();
      }
      updateUI();
    }

    function selectTrack(idx) {
      const tr = TRACKS[idx];
      if (!tr) return;
      audio.currentTime = tr.startSec;
      if (audio.paused) {
        audio.muted = false;
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
      }
      updateUI();
    }

    function prevTrack() {
      const curTrack = TRACKS[activeTrackIdx];
      if (!curTrack) return;
      if (audio.currentTime - curTrack.startSec > 4 || activeTrackIdx === 0) {
        audio.currentTime = curTrack.startSec;
      } else {
        selectTrack(activeTrackIdx - 1);
      }
      updateUI();
    }

    function nextTrack() {
      selectTrack((activeTrackIdx + 1) % TRACKS.length);
    }

    function toggleLyrics(id, trigger) {
      const box = document.getElementById(id);
      const chevron = trigger.querySelector('.lyrics-chevron');
      const textSpan = trigger.querySelector('.lyrics-btn-text');
      const hidden = box.classList.contains('hidden');
      box.classList.toggle('hidden', !hidden);
      if (chevron) chevron.classList.toggle('rotate-180', hidden);
      if (textSpan) textSpan.textContent = hidden ? 'Ocultar letra' : 'Ver letra';
    }

    function toggleHeart(btn) {
      const icon = btn.querySelector('.material-symbols-outlined');
      const label = btn.querySelector('.font-label-sm');
      const liked = icon.textContent === 'favorite';
      icon.textContent = liked ? 'favorite_border' : 'favorite';
      icon.style.fontVariationSettings = liked ? "'FILL' 0" : "'FILL' 1";
      if (label) label.textContent = liked ? 'Favoritar' : 'Salvo';
      btn.classList.toggle('bg-secondary', !liked);
      btn.classList.toggle('text-white', !liked);
      btn.classList.toggle('bg-secondary/10', liked);
      showToast(liked ? 'Removido dos favoritos' : 'Adicionado aos favoritos');
    }

    function shareCurrentTime() {
      const sec = Math.floor(audio.currentTime || 0);
      const shareUrl = window.location.href.split('?')[0] + '?t=' + sec;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl).then(() => {
          showToast('Link copiado em ' + fmt(sec));
        }).catch(() => {
          showToast('Minutagem atual: ' + fmt(sec));
        });
      } else {
        showToast('Minutagem atual: ' + fmt(sec));
      }
    }

    function openInfoModal(key) {
      const data = MODAL_DATA[key];
      if (!data || !modalEl) return;
      if (key === 'video' && !audio.paused) {
        audio.pause();
        updateUI();
      }
      document.getElementById('modal-kicker').textContent = data.kicker || '';
      document.getElementById('modal-title').textContent = data.title || '';
      document.getElementById('modal-body').textContent = data.body || '';
      const primaryBtn = document.getElementById('modal-primary-btn');
      if (data.actionUrl) {
        primaryBtn.textContent = data.actionLabel || 'Abrir transmissão';
        primaryBtn.onclick = function() {
          const link = document.createElement('a');
          link.href = data.actionUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        };
      } else {
        primaryBtn.textContent = audio.paused ? 'Ouvir gravação' : 'Continuar ouvindo';
        primaryBtn.onclick = function() {
          closeInfoModal();
          if (audio.paused) togglePlayState();
        };
      }
      modalEl.style.display = 'flex';
    }

    function closeInfoModal() {
      if (modalEl) modalEl.style.display = 'none';
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeInfoModal();
        closeQueueModal();
      }
    });

    const CURRENT_SLUG = ${JSON.stringify(session.slug)};
    const QUEUE_KEY = 'rec-music-shuffle-queue-v1';
    const PRES_THEME_KEY = 'rec-music-pres-theme-state-v1';
    const PRES_THEMES = ${JSON.stringify(
      PRESENTATION_THEMES.map((t) => ({
        id: t.id,
        name: t.name,
        backgroundCss: `radial-gradient(circle at 22% 28%, ${t.accent}44 0%, ${t.baseColor} 72%)`,
        cardBg: t.cardBg,
        cardBorder: t.cardBorder,
        textPrimary: t.textPrimary,
        textMuted: t.textMuted,
        accent: t.accent,
        accentSoft: t.accent,
        pillBg: t.accent,
        pillText: '#FFFFFF',
        rayTopRgba: 'rgba(255,255,255,',
        rayMidRgba: 'rgba(255,255,255,',
        particleWarmRgb: '255,255,255',
        particleCoolRgb: '255,255,255',
        wavePlayedRgb: '255,255,255',
        waveIdleRgb: '255,255,255',
      }))
    ).replace(/<\//g, '<\\/')};
    let catalogItems = [];
    let autoPlayDone = false;
    let activePresThemeIdx = 0;

    function normalizePath(p) {
      try {
        return decodeURIComponent(p || '').replace(/\\/+$/, '').toLowerCase();
      } catch (e) {
        return String(p || '').toLowerCase();
      }
    }

    function buildSig(items) {
      return items.map((i) => i.slug).sort().join('|');
    }

    function shuffleSlugs(arr) {
      const c = arr.slice();
      for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = c[i]; c[i] = c[j]; c[j] = t;
      }
      return c;
    }

    function genOrder(items, startSlug) {
      const all = Array.from(new Set(items.map((i) => i.slug)));
      if (!all.length) return [];
      if (startSlug && all.indexOf(startSlug) >= 0) {
        return [startSlug].concat(shuffleSlugs(all.filter((s) => s !== startSlug)));
      }
      return shuffleSlugs(all);
    }

    function readQueue() {
      try {
        const raw = sessionStorage.getItem(QUEUE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        return p && Array.isArray(p.order) ? p : null;
      } catch (e) { return null; }
    }

    function writeQueue(q) {
      try { sessionStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
    }

    function ensureQueue() {
      if (!catalogItems.length) return null;
      const sig = buildSig(catalogItems);
      const validSet = new Set(catalogItems.map((i) => i.slug));
      const ex = readQueue();
      if (ex && ex.order.length > 0) {
        const cleaned = ex.order.filter((s) => validSet.has(s));
        if (ex.customized && cleaned.length > 0 && cleaned.indexOf(CURRENT_SLUG) >= 0) {
          const idx = cleaned.indexOf(CURRENT_SLUG);
          const upd = { order: cleaned, cursor: idx, signature: ex.signature || sig, customized: true };
          if (cleaned.length !== ex.order.length || ex.cursor !== idx) writeQueue(upd);
          return upd;
        }
        if (ex.signature === sig) {
          const idx = cleaned.indexOf(CURRENT_SLUG);
          if (idx >= 0) {
            if (ex.cursor !== idx) {
              const upd = { order: cleaned, cursor: idx, signature: sig, customized: Boolean(ex.customized) };
              writeQueue(upd);
              return upd;
            }
            return ex;
          }
        }
      }
      const order = genOrder(catalogItems, CURRENT_SLUG);
      const created = { order, cursor: Math.max(0, order.indexOf(CURRENT_SLUG)), signature: sig, customized: false };
      writeQueue(created);
      return created;
    }

    function getQueueStep(direction) {
      if (!catalogItems.length) return { target: null, wrappedToStart: false };
      const q = ensureQueue();
      const order = q && q.order.length ? q.order : catalogItems.map((i) => i.slug);
      const curIdx = Math.max(0, order.indexOf(CURRENT_SLUG));
      const rawNext = curIdx + direction;
      const wrappedToStart = direction > 0 && rawNext >= order.length;
      const nextIdx = (rawNext + order.length) % order.length;
      const nextSlug = order[nextIdx];
      const target = catalogItems.find((i) => i.slug === nextSlug) || catalogItems[0] || null;
      return { target, wrappedToStart };
    }

    function navigateToItem(target, keepPres) {
      if (!target || !target.href) return;
      const sep = target.href.includes('?') ? '&' : '?';
      window.location.href = target.href + sep + 'autoplay=1' + (keepPres ? '&presentation=1' : '');
    }

    function navigateWorship(direction) {
      const step = getQueueStep(direction);
      const target = step.target;
      if (!target || !target.href) {
        showToast('Nenhum outro louvor encontrado no catálogo');
        return;
      }
      if (catalogItems.length <= 1 && normalizePath(target.href) === normalizePath(window.location.pathname)) {
        showToast('Apenas este louvor está disponível no momento');
        return;
      }
      if (step.wrappedToStart) {
        showToast('Lista aleatória concluída · Recomeçando do início');
      }
      navigateToItem(target, presOpen);
    }

    function getOrderedQueueItems() {
      const q = ensureQueue();
      const order = q && q.order.length ? q.order : catalogItems.map((i) => i.slug);
      const ordered = [];
      order.forEach((s) => {
        const found = catalogItems.find((i) => i.slug === s);
        if (found) ordered.push(found);
      });
      if (!q || !q.customized) {
        catalogItems.forEach((i) => {
          if (!ordered.some((o) => o.slug === i.slug)) ordered.push(i);
        });
      }
      return ordered;
    }

    function moveQueueEntry(slug, direction) {
      const ordered = getOrderedQueueItems();
      const slugs = ordered.map((i) => i.slug);
      const idx = slugs.indexOf(slug);
      if (idx < 0) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= slugs.length) return;
      const swapped = slugs.slice();
      const tmp = swapped[idx];
      swapped[idx] = swapped[targetIdx];
      swapped[targetIdx] = tmp;
      const sig = buildSig(catalogItems);
      writeQueue({ order: swapped, cursor: Math.max(0, swapped.indexOf(CURRENT_SLUG)), signature: sig, customized: true });
      renderQueueModalList();
    }

    function removeQueueEntry(slug) {
      if (slug === CURRENT_SLUG) {
        showToast('Não é possível remover o louvor que está tocando agora');
        return;
      }
      const ordered = getOrderedQueueItems();
      if (ordered.length <= 1) {
        showToast('Mantenha pelo menos 1 louvor na fila');
        return;
      }
      const nextSlugs = ordered.map((i) => i.slug).filter((s) => s !== slug);
      const sig = buildSig(catalogItems);
      writeQueue({ order: nextSlugs, cursor: Math.max(0, nextSlugs.indexOf(CURRENT_SLUG)), signature: sig, customized: true });
      renderQueueModalList();
      showToast('Louvor removido da fila');
    }

    function renderQueueModalList() {
      const listEl = document.getElementById('queue-list-items');
      const titleEl = document.getElementById('queue-modal-title');
      if (!listEl) return;
      const ordered = getOrderedQueueItems();
      if (titleEl) titleEl.textContent = 'Fila de Reprodução (' + ordered.length + ')';
      if (!ordered.length) {
        listEl.innerHTML = '<p class="py-6 text-center text-[13px] text-on-surface-variant dark:text-[#A69D95]">Nenhum outro louvor carregado.</p>';
        return;
      }
      listEl.innerHTML = ordered.map((item, idx) => {
        const isCur = item.slug === CURRENT_SLUG;
        const safeHref = escHtmlClient(item.href + (item.href.includes('?') ? '&' : '?') + 'autoplay=1' + (presOpen ? '&presentation=1' : ''));
        const safeSlug = escHtmlClient(item.slug);
        const upDisabled = idx === 0 ? 'disabled style="opacity:0.25;pointer-events:none"' : '';
        const downDisabled = idx === ordered.length - 1 ? 'disabled style="opacity:0.25;pointer-events:none"' : '';
        const delDisabled = (isCur || ordered.length <= 1) ? 'disabled style="opacity:0.25;pointer-events:none"' : '';
        return '<div class="w-full px-2.5 py-2 rounded-2xl border flex items-center justify-between gap-2 ' + (isCur ? 'bg-secondary/10 dark:bg-[#D94E18]/15 border-secondary/50 dark:border-[#E85D24]/60' : 'bg-surface-container-low/50 dark:bg-[#151210] border-outline/40 dark:border-[#2C2622] hover:bg-surface-container-low dark:hover:bg-[#221D1A]') + '">' +
          '<button type="button" onclick="' + (isCur ? 'closeQueueModal()' : 'window.location.href=&quot;' + safeHref + '&quot;') + '" class="flex-1 min-w-0 text-left flex items-center gap-2.5 py-0.5">' +
            '<span class="font-label-sm text-[11px] font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0 tabular-nums ' + (isCur ? 'bg-secondary dark:bg-[#D94E18] text-white' : 'bg-surface-container dark:bg-[#26201D] text-on-surface-variant dark:text-[#A69D95]') + '">' + String(idx + 1).padStart(2, '0') + '</span>' +
            '<div class="min-w-0 flex-1">' +
              '<div class="font-title-sm text-[13px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">' + escHtmlClient(item.title) + '</div>' +
              '<div class="font-body-sm text-[11px] text-on-surface-variant dark:text-[#A69D95] truncate">' + escHtmlClient(item.singer) + (isCur ? ' <strong class="text-secondary dark:text-[#E85D24] uppercase text-[10px]">· Tocando agora</strong>' : '') + '</div>' +
            '</div>' +
          '</button>' +
          '<div class="flex items-center gap-0.5 shrink-0">' +
            '<button type="button" data-slug="' + safeSlug + '" onclick="moveQueueEntry(this.dataset.slug,-1)" aria-label="Mover para cima" ' + upDisabled + ' class="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-white dark:hover:bg-[#26201D] hover:text-secondary"><span class="material-symbols-outlined text-[16px]">arrow_upward</span></button>' +
            '<button type="button" data-slug="' + safeSlug + '" onclick="moveQueueEntry(this.dataset.slug,1)" aria-label="Mover para baixo" ' + downDisabled + ' class="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-white dark:hover:bg-[#26201D] hover:text-secondary"><span class="material-symbols-outlined text-[16px]">arrow_downward</span></button>' +
            '<button type="button" data-slug="' + safeSlug + '" onclick="removeQueueEntry(this.dataset.slug)" aria-label="Remover da fila" ' + delDisabled + ' class="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-red-600"><span class="material-symbols-outlined text-[16px]">delete</span></button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    function openQueueModal() {
      const qModal = document.getElementById('queue-modal');
      if (!qModal) return;
      renderQueueModalList();
      qModal.style.display = 'flex';
    }

    function closeQueueModal() {
      const qModal = document.getElementById('queue-modal');
      if (qModal) qModal.style.display = 'none';
    }

    function reshuffleQueueOrder() {
      if (!catalogItems.length) return;
      const sig = buildSig(catalogItems);
      const order = genOrder(catalogItems, CURRENT_SLUG);
      writeQueue({ order, cursor: Math.max(0, order.indexOf(CURRENT_SLUG)), signature: sig, customized: false });
      renderQueueModalList();
      showToast('Nova lista aleatória gerada');
    }

    (function loadCatalog() {
      if (window.location.protocol === 'file:') return;
      fetch('/api/catalog', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || !Array.isArray(data.items)) return;
          catalogItems = data.items;
          ensureQueue();
          const prevStep = getQueueStep(-1);
          const nextStep = getQueueStep(1);
          const prevBtn = document.getElementById('btn-prev-worship');
          const nextBtn = document.getElementById('btn-next-worship');
          if (prevBtn && prevStep.target) prevBtn.title = 'Anterior: ' + prevStep.target.title;
          if (nextBtn && nextStep.target) nextBtn.title = 'Próximo: ' + nextStep.target.title;
        })
        .catch(() => {});
    })();

    function handleAudioEnded() {
      updateUI();
      if (audio.loop) return;
      const step = getQueueStep(1);
      const picked = step.target;
      if (picked && picked.href && (catalogItems.length > 1 || picked.slug !== CURRENT_SLUG)) {
        showToast(step.wrappedToStart ? ('Lista concluída · Recomeçando: ' + picked.title) : ('Próximo da fila aleatória: ' + picked.title));
        const keepPres = presOpen;
        setTimeout(() => {
          navigateToItem(picked, keepPres);
        }, 850);
      }
    }

    // === MODO APRESENTACAO PARA TV / TABLETS / PC ===
    const presOverlay = document.getElementById('presentation-overlay');
    const presCanvas = document.getElementById('pres-canvas');
    const presControls = document.getElementById('pres-controls');
    const presStage = document.getElementById('pres-stage');
    const presBodyWrap = document.getElementById('pres-body-wrap');
    const presLyricsSection = document.getElementById('pres-lyrics-section');
    const presInfoAside = document.getElementById('pres-info-aside');
    let presOpen = false;
    let presRaf = 0;
    let presSlideIdx = 0;
    let presDriftStep = 0;
    let presSwapped = false;
    let presSlideTimer = null;
    let presSwapTimer = null;
    let presSwapFadeTimer = null;
    let presHideTimer = null;
    let presWakeLock = null;
    let presLastFrame = 0;
    let presSmoothEnergy = 0.25;

    const PRES_DRIFT = [
      'translate3d(0px,0px,0)', 'translate3d(4px,-2px,0)', 'translate3d(-4px,2px,0)',
      'translate3d(2px,4px,0)', 'translate3d(-2px,-4px,0)', 'translate3d(3px,2px,0)'
    ];
    const presParticles = Array.from({ length: 30 }, (_, i) => ({
      x: ((i * 97) % 100) / 100,
      y: ((i * 53) % 100) / 100,
      vx: ((i % 7) - 3) * 0.000018,
      vy: -(0.000022 + (i % 5) * 0.000009),
      r: i % 4 === 0 ? 15 + (i % 5) * 4 : 2.0 + (i % 4) * 1.2,
      alpha: i % 4 === 0 ? 0.08 + (i % 3) * 0.03 : 0.28 + (i % 5) * 0.07,
      phase: i * 0.9,
      warm: i % 2 === 0
    }));
    const presRays = [
      { anchorX: 0.14, width: 0.22, angle: 0.22, speed: 0.00022, phase: 0.2, alpha: 0.10 },
      { anchorX: 0.48, width: 0.26, angle: 0.14, speed: 0.00018, phase: 2.1, alpha: 0.08 },
      { anchorX: 0.82, width: 0.20, angle: -0.16, speed: 0.00025, phase: 4.3, alpha: 0.09 }
    ];

    function escHtmlClient(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function resolvePresThemeIndex() {
      const total = PRES_THEMES.length;
      try {
        const raw = sessionStorage.getItem(PRES_THEME_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.index === 'number') {
            if (parsed.slug === CURRENT_SLUG) return ((parsed.index % total) + total) % total;
            const nextIdx = (parsed.index + 1) % total;
            sessionStorage.setItem(PRES_THEME_KEY, JSON.stringify({ slug: CURRENT_SLUG, index: nextIdx }));
            return nextIdx;
          }
        }
        let seed = 0;
        for (let i = 0; i < CURRENT_SLUG.length; i++) seed = (seed * 31 + CURRENT_SLUG.charCodeAt(i)) | 0;
        const startIdx = Math.abs(seed) % total;
        sessionStorage.setItem(PRES_THEME_KEY, JSON.stringify({ slug: CURRENT_SLUG, index: startIdx }));
        return startIdx;
      } catch (e) { return 0; }
    }

    function applyPresThemeStyles() {
      const th = PRES_THEMES[activePresThemeIdx] || PRES_THEMES[0];
      if (!presOverlay) return;
      presOverlay.style.background = th.backgroundCss;
      presOverlay.style.color = th.textPrimary;

      document.querySelectorAll('.pres-ctrl-btn').forEach((btn) => {
        btn.style.backgroundColor = th.cardBg;
        btn.style.borderColor = th.cardBorder;
        btn.style.color = th.textPrimary;
      });
      const playBtnPres = document.getElementById('pres-play-btn');
      if (playBtnPres) {
        playBtnPres.style.backgroundColor = th.pillBg;
        playBtnPres.style.color = th.pillText;
      }
      const hdr = document.getElementById('pres-top-header');
      if (hdr) hdr.style.borderColor = th.cardBorder;
      const kicker = document.getElementById('pres-brand-kicker');
      if (kicker) kicker.style.color = th.accent;
      const mic = document.getElementById('pres-mic-icon');
      if (mic) mic.style.color = th.accent;
      const singMuted = document.getElementById('pres-singing-muted');
      if (singMuted) singMuted.style.color = th.textMuted;
      const singName = document.getElementById('pres-singing-name');
      if (singName) singName.style.color = th.textPrimary;
      const nowLbl = document.getElementById('pres-now-label');
      if (nowLbl) nowLbl.style.color = th.accent;
      const nowTit = document.getElementById('pres-now-title');
      if (nowTit) nowTit.style.color = th.textPrimary;
      const tPill = document.getElementById('pres-timer-pill');
      if (tPill) {
        tPill.style.backgroundColor = th.cardBg;
        tPill.style.borderColor = th.cardBorder;
        tPill.style.color = th.textPrimary;
      }
      const tCur = document.getElementById('pres-time-cur');
      if (tCur) tCur.style.color = th.accent;
      const lBadge = document.getElementById('pres-lyrics-badge');
      if (lBadge) lBadge.style.color = th.accent;
      const dBadge = document.getElementById('pres-details-badge');
      if (dBadge) dBadge.style.color = th.accent;
      const auth = document.getElementById('pres-track-author');
      if (auth) auth.style.color = th.textMuted;
      const lShell = document.getElementById('pres-lyrics-shell');
      if (lShell) {
        lShell.style.backgroundColor = th.cardBg;
        lShell.style.borderColor = th.cardBorder;
      }
      const cardEl = document.getElementById('pres-info-card');
      if (cardEl) {
        cardEl.style.backgroundColor = th.cardBg;
        cardEl.style.borderColor = th.cardBorder;
      }
    }

    function cyclePresTheme() {
      activePresThemeIdx = (activePresThemeIdx + 1) % PRES_THEMES.length;
      try { sessionStorage.setItem(PRES_THEME_KEY, JSON.stringify({ slug: CURRENT_SLUG, index: activePresThemeIdx })); } catch (e) {}
      applyPresThemeStyles();
      renderPresLyricsAndHeader();
      renderPresInfoCard();
    }

    function fitPresLyrics(lineCount) {
      const boxEl = document.getElementById('pres-lyrics-shell');
      const contentEl = document.getElementById('pres-lyrics-content');
      if (!boxEl || !contentEl || !lineCount) return;
      const style = window.getComputedStyle(boxEl);
      const padY = parseFloat(style.paddingTop || '0') + parseFloat(style.paddingBottom || '0');
      const padX = parseFloat(style.paddingLeft || '0') + parseFloat(style.paddingRight || '0');
      const availH = Math.max(120, boxEl.clientHeight - padY);
      const availW = Math.max(200, boxEl.clientWidth - padX);
      const maxFont = lineCount <= 6 ? 26 : lineCount <= 12 ? 21 : lineCount <= 24 ? 18 : 16;
      const minFont = 9.5;
      let chosen = minFont;

      for (let fs = maxFont; fs >= minFont; fs -= 0.5) {
        const lh = fs >= 18 ? 1.32 : fs >= 13 ? 1.24 : 1.15;
        const rg = fs >= 16 ? 5 : fs >= 12 ? 3 : 2;
        contentEl.style.fontSize = fs + 'px';
        contentEl.style.lineHeight = String(lh);
        contentEl.style.rowGap = rg + 'px';
        contentEl.querySelectorAll('[data-lyric-col="true"]').forEach((c) => { c.style.rowGap = rg + 'px'; });
        if (contentEl.scrollHeight <= availH && contentEl.scrollWidth <= availW) {
          chosen = fs;
          break;
        }
      }
      if (chosen === minFont && contentEl.scrollHeight > availH) {
        contentEl.style.fontSize = minFont + 'px';
        contentEl.style.lineHeight = '1.10';
        contentEl.style.rowGap = '1px';
        contentEl.querySelectorAll('[data-lyric-col="true"]').forEach((c) => { c.style.rowGap = '1px'; });
      }
    }

    function renderPresLyricsAndHeader() {
      if (!presOpen) return;
      const th = PRES_THEMES[activePresThemeIdx] || PRES_THEMES[0];
      const tr = TRACKS[activeTrackIdx] || TRACKS[0];
      if (!tr) return;

      const titleEl = document.getElementById('pres-medley-title');
      if (titleEl) {
        titleEl.innerHTML = TRACKS.map((t, i) => {
          const active = i === activeTrackIdx;
          const plus = i > 0 ? '<span style="color:' + th.accent + ';opacity:0.8;" class="mr-2.5">+</span>' : '';
          const st = active
            ? 'color:' + th.textPrimary + ';text-decoration-line:underline;text-decoration-color:' + th.accent + ';text-decoration-thickness:2.5px;text-underline-offset:7px;'
            : 'color:' + th.textMuted + ';opacity:0.45;';
          return '<span class="inline-flex items-baseline">' + plus + '<span style="' + st + '">' + escHtmlClient(t.title) + '</span></span>';
        }).join('');
      }

      const nowLbl = document.getElementById('pres-now-label');
      const nowTit = document.getElementById('pres-now-title');
      const curEl = document.getElementById('pres-time-cur');
      const totEl = document.getElementById('pres-time-tot');
      const lyrHdr = document.getElementById('pres-lyrics-header');
      const lyrBox = document.getElementById('pres-lyrics-box');
      const authEl = document.getElementById('pres-track-author');
      const pIcon = document.getElementById('pres-play-icon');
      const pLbl = document.getElementById('pres-play-label');

      const dur = audio.duration && isFinite(audio.duration) ? audio.duration : ${session.defaultDurationSec};
      if (nowLbl) nowLbl.textContent = 'Tocando Agora (' + tr.number + ')';
      if (nowTit) nowTit.textContent = tr.title;
      if (curEl) curEl.textContent = fmt(audio.currentTime || 0);
      if (totEl) totEl.textContent = fmt(dur);
      if (lyrHdr) lyrHdr.textContent = 'Letra · ' + tr.title;
      if (authEl) authEl.textContent = tr.artist;
      if (pIcon) pIcon.textContent = audio.paused ? 'play_arrow' : 'pause';
      if (pLbl) pLbl.textContent = audio.paused ? 'Tocar' : 'Pausar';

      const lines = (tr.lyrics || []).map((l) => String(l).trim()).filter(Boolean);
      const n = lines.length;
      if (lyrBox) {
        if (n === 0) {
          lyrBox.innerHTML = '<div class="py-6 flex flex-col gap-2"><p style="color:' + th.textPrimary + '" class="font-display-hero text-[28px] sm:text-[34px] uppercase">' + escHtmlClient(tr.title) + '</p><p style="color:' + th.textMuted + '" class="font-body-sm text-[16px]">Ministrada ao vivo por ' + escHtmlClient(PRES_META.ministry.name) + ' · ' + escHtmlClient(tr.artist) + '</p></div>';
        } else {
          const cols = n > 34 ? 3 : (n > 10 ? 2 : 1);
          const perCol = Math.ceil(n / cols);
          const colCls = cols === 3 ? 'grid grid-cols-2 xl:grid-cols-3 gap-x-6 items-start' : (cols === 2 ? 'grid grid-cols-2 gap-x-7 items-start' : 'flex flex-col');
          let colsHtml = '';
          for (let c = 0; c < cols; c++) {
            const slice = lines.slice(c * perCol, (c + 1) * perCol);
            if (!slice.length) continue;
            const borderCls = c > 0 ? 'border-l pl-5 lg:pl-6' : '';
            const borderSty = c > 0 ? 'border-color:' + th.cardBorder + ';' : '';
            const ps = slice.map((ln) => '<p style="color:' + th.textPrimary + '" class="font-body-sm font-semibold tracking-tight">' + escHtmlClient(ln) + '</p>').join('');
            colsHtml += '<div data-lyric-col="true" style="' + borderSty + '" class="flex flex-col ' + borderCls + '">' + ps + '</div>';
          }
          lyrBox.innerHTML = '<div id="pres-lyrics-content" class="' + colCls + '">' + colsHtml + '</div>';
          fitPresLyrics(n);
          requestAnimationFrame(() => fitPresLyrics(n));
        }
      }
    }

    function renderPresInfoCard() {
      if (!presOpen) return;
      const th = PRES_THEMES[activePresThemeIdx] || PRES_THEMES[0];
      const cardEl = document.getElementById('pres-info-card');
      const dotsEl = document.getElementById('pres-slide-dots');
      const tr = TRACKS[activeTrackIdx] || TRACKS[0] || { artist: PRES_META.ministry.name, number: '01', title: '' };
      const relText = (document.getElementById('relative-date-text')?.textContent || '').trim();

      if (cardEl) {
        if (presSlideIdx === 0) {
          const thumbHtml = PRES_META.videoBroadcast?.thumbnailUrl
            ? '<div style="border-color:' + th.cardBorder + '" class="relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden bg-black/40 border"><img src="' + escHtmlClient(PRES_META.videoBroadcast.thumbnailUrl) + '" referrerpolicy="no-referrer" class="w-full h-full object-cover" /><div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"></div><div class="absolute bottom-3 left-3 right-3"><span style="color:' + th.accent + '" class="font-label-sm text-[11px] uppercase tracking-widest font-bold">' + escHtmlClient(PRES_META.videoBroadcast.badge || 'TRANSMISSÃO AO VIVO') + '</span></div></div>'
            : '';
          cardEl.innerHTML =
            '<div class="shrink-0 flex items-center justify-between gap-2"><span style="color:' + th.accent + '" class="font-label-sm text-[11px] uppercase tracking-[0.18em] font-bold">Registro ao Vivo</span><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase">' + escHtmlClient(PRES_META.videoBroadcast?.timestampLabel || 'Culto Completo') + '</span></div>' +
            thumbHtml +
            '<div class="shrink-0 flex flex-col gap-1.5"><h2 style="color:' + th.textPrimary + '" class="font-title-sm text-[17px] sm:text-[19px] lg:text-[21px] font-bold leading-snug">Esse louvor foi gravado ao vivo no ' + escHtmlClient(PRES_META.badgeLabel) + ' no dia ' + escHtmlClient(PRES_META.recordedDate) + '</h2><p style="color:' + th.textMuted + '" class="font-body-sm text-[13px] line-clamp-2">' + escHtmlClient(relText) + ' · ' + escHtmlClient(PRES_META.videoBroadcast?.title || 'Culto em Vídeo') + '</p></div>';
        } else if (presSlideIdx === 1) {
          const albImg = PRES_META.styleCategory?.imageUrl
            ? '<div style="border-color:' + th.cardBorder + '" class="w-28 h-28 sm:w-36 sm:h-36 lg:w-44 lg:h-44 rounded-2xl overflow-hidden bg-black/30 border shrink-0 shadow-lg"><img src="' + escHtmlClient(PRES_META.styleCategory.imageUrl) + '" referrerpolicy="no-referrer" class="w-full h-full object-cover" /></div>'
            : '';
          cardEl.innerHTML =
            '<div class="shrink-0 flex items-center justify-between gap-2"><span style="color:' + th.accent + '" class="font-label-sm text-[11px] uppercase tracking-[0.18em] font-bold">Álbum · Estilo & Raiz</span><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase">' + escHtmlClient(PRES_META.styleCategory?.name) + '</span></div>' +
            '<div class="flex-1 min-h-0 flex flex-col sm:flex-row items-center justify-center gap-5">' + albImg + '<div class="min-w-0 flex-1 flex flex-col gap-1.5 text-center sm:text-left"><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase tracking-widest">Criador / Ministério Original</span><h2 style="color:' + th.textPrimary + '" class="font-title-sm text-[19px] sm:text-[22px] lg:text-[24px] font-bold leading-tight">O criador desse louvor é ' + escHtmlClient(tr.artist) + '</h2><p style="color:' + th.accentSoft + '" class="font-body-sm text-[13px] sm:text-[14px] mt-1">Álbum: ' + escHtmlClient(PRES_META.styleCategory?.name) + ' · ' + escHtmlClient(PRES_META.styleCategory?.subtitle) + '</p></div></div>' +
            (PRES_META.styleCategory?.description ? '<p style="color:' + th.textMuted + ';border-color:' + th.cardBorder + '" class="shrink-0 font-body-sm text-[13px] border-t pt-3 line-clamp-3">' + escHtmlClient(PRES_META.styleCategory.description) + '</p>' : '');
        } else if (presSlideIdx === 2) {
          const minImg = PRES_META.ministry?.imageUrl
            ? '<div style="border-color:' + th.cardBorder + '" class="w-28 h-28 sm:w-36 sm:h-36 lg:w-44 lg:h-44 rounded-2xl overflow-hidden bg-black/30 border shrink-0 shadow-lg"><img src="' + escHtmlClient(PRES_META.ministry.imageUrl) + '" referrerpolicy="no-referrer" class="w-full h-full object-cover object-top" /></div>'
            : '';
          cardEl.innerHTML =
            '<div class="shrink-0 flex items-center justify-between gap-2"><span style="color:' + th.accent + '" class="font-label-sm text-[11px] uppercase tracking-[0.18em] font-bold">Ministração no Altar</span><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase">Igreja Reviver Em Cristo</span></div>' +
            '<div class="flex-1 min-h-0 flex flex-col sm:flex-row items-center justify-center gap-5">' + minImg + '<div class="min-w-0 flex-1 flex flex-col gap-1.5 text-center sm:text-left"><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase tracking-widest">' + escHtmlClient(PRES_META.ministry?.kicker || 'MINISTRAÇÃO') + '</span><h2 style="color:' + th.textPrimary + '" class="font-title-sm text-[21px] sm:text-[24px] font-bold leading-tight">' + escHtmlClient(PRES_META.ministry?.name) + '</h2><p style="color:' + th.accentSoft + '" class="font-body-sm text-[13px] sm:text-[14px]">' + escHtmlClient(PRES_META.ministry?.role) + '</p></div></div>' +
            '<p style="color:' + th.textMuted + ';border-color:' + th.cardBorder + '" class="shrink-0 font-body-sm text-[13px] border-t pt-3 line-clamp-3">' + escHtmlClient(PRES_META.ministry?.bio || 'Adoração congregacional gravada ao vivo.') + '</p>';
        } else {
          const rows = TRACKS.slice(0, 5).map((t, idx) => {
            const act = idx === activeTrackIdx;
            const rowSty = 'background:' + (act ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.03)') + ';border-color:' + (act ? th.accent : th.cardBorder) + ';color:' + (act ? th.textPrimary : th.textMuted) + ';';
            const badgeSty = act ? ('background:' + th.pillBg + ';color:' + th.pillText) : ('background:rgba(255,255,255,0.1);color:' + th.textMuted);
            return '<button type="button" onclick="selectTrack(' + idx + '); renderPresLyricsAndHeader();" style="' + rowSty + '" class="w-full text-left px-3.5 py-2 rounded-xl border flex items-center justify-between gap-3"><div class="flex items-center gap-3 min-w-0"><span style="' + badgeSty + '" class="font-label-sm text-[12px] font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0">' + escHtmlClient(t.number) + '</span><div class="min-w-0"><div class="font-title-sm text-[14px] font-semibold truncate">' + escHtmlClient(t.title) + '</div><div style="color:' + th.textMuted + '" class="font-body-sm text-[11px] truncate opacity-80">' + escHtmlClient(t.artist) + '</div></div></div><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] tabular-nums shrink-0">' + escHtmlClient(t.timeRangeLabel) + '</span></button>';
          }).join('');
          cardEl.innerHTML =
            '<div class="shrink-0 flex items-center justify-between gap-2"><span style="color:' + th.accent + '" class="font-label-sm text-[11px] uppercase tracking-[0.18em] font-bold">Sequência do Louvor</span><span style="color:' + th.textMuted + '" class="font-label-sm text-[11px] uppercase">' + TRACKS.length + (TRACKS.length === 1 ? ' canção' : ' canções') + '</span></div>' +
            '<div class="flex-1 min-h-0 flex flex-col justify-center gap-2 overflow-hidden">' + rows + '</div>' +
            '<p style="color:' + th.textMuted + '" class="shrink-0 text-[12px] pt-1">Modo TV contínuo · Alternando fundo, posição e cartões automaticamente</p>';
        }
      }

      if (dotsEl) {
        dotsEl.innerHTML = [0,1,2,3].map((d) =>
          '<button type="button" onclick="presSlideIdx=' + d + '; renderPresInfoCard();" style="background:' + (presSlideIdx === d ? th.accent : th.cardBorder) + '" class="h-1.5 rounded-full transition-all duration-300 ' + (presSlideIdx === d ? 'w-7' : 'w-2') + '"></button>'
        ).join('');
      }
    }

    function drawPresCanvas(now) {
      if (!presOpen || !presCanvas) return;
      presRaf = requestAnimationFrame(drawPresCanvas);
      if (now - presLastFrame < 32) return;
      presLastFrame = now;

      const ctx = presCanvas.getContext('2d');
      if (!ctx) return;
      const th = PRES_THEMES[activePresThemeIdx] || PRES_THEMES[0];
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (presCanvas.width !== Math.floor(w * dpr) || presCanvas.height !== Math.floor(h * dpr)) {
        presCanvas.width = Math.floor(w * dpr);
        presCanvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const dur = audio.duration && isFinite(audio.duration) ? audio.duration : ${session.defaultDurationSec};
      const ratio = dur > 0 ? Math.max(0, Math.min(1, (audio.currentTime || 0) / dur)) : 0;
      const peaks = PRES_META.waveformPeaks && PRES_META.waveformPeaks.length ? PRES_META.waveformPeaks : [0.5];
      const pIdx = Math.min(peaks.length - 1, Math.max(0, Math.floor(ratio * peaks.length)));
      const vol = audio.muted ? 0 : (isFinite(audio.volume) ? audio.volume : 0.9);
      const songPeak = peaks[pIdx] || 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0022);
      const targetEnergy = !audio.paused
        ? Math.max(0.18, (0.32 + songPeak * 0.52 + pulse * 0.16) * (0.35 + vol * 0.65))
        : 0.14 + 0.05 * Math.sin(now * 0.0009);
      presSmoothEnergy += (targetEnergy - presSmoothEnergy) * 0.07;

      for (const ray of presRays) {
        const sway = Math.sin(now * ray.speed + ray.phase) * 0.07;
        const cx = (ray.anchorX + sway) * w;
        const topW = ray.width * w * 0.45;
        const botW = ray.width * w * 1.1;
        const shiftX = Math.tan(ray.angle + sway * 0.4) * h;
        const grad = ctx.createLinearGradient(cx, 0, cx + shiftX, h);
        const ro = ray.alpha * (0.65 + presSmoothEnergy * 0.85);
        grad.addColorStop(0, th.rayTopRgba + ro.toFixed(3) + ')');
        grad.addColorStop(0.55, th.rayMidRgba + (ro * 0.48).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx - topW, 0);
        ctx.lineTo(cx + topW, 0);
        ctx.lineTo(cx + shiftX + botW, h);
        ctx.lineTo(cx + shiftX - botW, h);
        ctx.closePath();
        ctx.fill();
      }

      const speedBoost = 0.65 + presSmoothEnergy * 1.15;
      for (const p of presParticles) {
        p.x += p.vx * speedBoost * 16;
        p.y += p.vy * speedBoost * 16;
        if (p.y < -0.05) { p.y = 1.05; p.x = (p.x + 0.37) % 1; }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
        const px = p.x * w;
        const py = p.y * h;
        const tw = 0.65 + 0.35 * Math.sin(now * 0.0014 + p.phase);
        const a = p.alpha * tw * (0.6 + presSmoothEnergy * 0.8);
        const rgb = p.warm ? th.particleWarmRgb : th.particleCoolRgb;
        if (p.r > 8) {
          const g = ctx.createRadialGradient(px, py, 0, px, py, p.r * (0.9 + presSmoothEnergy * 0.25));
          g.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
          g.addColorStop(1, 'rgba(' + rgb + ',0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 1.25, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(' + rgb + ',' + Math.min(0.85, a).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const barCount = Math.min(80, Math.max(44, Math.floor(w / 18)));
      const padX = Math.max(24, w * 0.04);
      const stepW = (w - padX * 2) / barCount;
      const barW = Math.max(2.5, Math.min(4.2, stepW * 0.42));
      const baseY = h - 10;
      const maxBarH = Math.min(24, Math.max(14, h * 0.03));
      for (let i = 0; i < barCount; i++) {
        const nx = i / (barCount - 1);
        const bp = peaks[Math.floor(nx * (peaks.length - 1))] || 0.45;
        const wm = 0.55 + 0.45 * Math.sin(now * (!audio.paused ? 0.0042 : 0.0012) + i * 0.38);
        const amp = !audio.paused ? bp * (0.45 + presSmoothEnergy * 0.95) * wm : bp * 0.25 * (0.7 + 0.3 * wm);
        const bh = Math.max(4, amp * maxBarH);
        const bx = padX + i * stepW;
        ctx.fillStyle = nx <= ratio
          ? 'rgba(' + th.wavePlayedRgb + ',' + (0.62 + presSmoothEnergy * 0.34).toFixed(2) + ')'
          : 'rgba(' + th.waveIdleRgb + ',' + (0.18 + presSmoothEnergy * 0.14).toFixed(2) + ')';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, baseY - bh, barW, bh, barW / 2);
        else ctx.rect(bx, baseY - bh, barW, bh);
        ctx.fill();
      }
    }

    function revealPresControls() {
      if (!presOpen || !presOverlay || !presControls) return;
      presOverlay.style.cursor = 'default';
      presControls.style.opacity = '1';
      presControls.style.pointerEvents = 'auto';
      if (presHideTimer) clearTimeout(presHideTimer);
      presHideTimer = setTimeout(() => {
        if (!presOpen) return;
        presOverlay.style.cursor = 'none';
        presControls.style.opacity = '0';
        presControls.style.pointerEvents = 'none';
      }, 3500);
    }

    async function acquirePresWakeLock() {
      try {
        if (navigator.wakeLock && presOpen) {
          presWakeLock = await navigator.wakeLock.request('screen');
        }
      } catch (e) {}
    }

    function togglePresFullscreen() {
      if (!document.fullscreenElement) {
        (presOverlay.requestFullscreen ? presOverlay.requestFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }

    function applyPresSideOrder() {
      if (presLyricsSection) {
        presLyricsSection.classList.toggle('lg:order-1', !presSwapped);
        presLyricsSection.classList.toggle('lg:order-2', presSwapped);
      }
      if (presInfoAside) {
        presInfoAside.classList.toggle('lg:order-2', !presSwapped);
        presInfoAside.classList.toggle('lg:order-1', presSwapped);
      }
    }

    function enterPresentationMode() {
      if (!presOverlay || window.innerWidth < 768) return;
      presOpen = true;
      presSlideIdx = 0;
      presSwapped = false;
      applyPresSideOrder();
      if (presBodyWrap) presBodyWrap.style.opacity = '1';
      activePresThemeIdx = resolvePresThemeIndex();
      presOverlay.style.display = 'flex';
      applyPresThemeStyles();
      renderPresLyricsAndHeader();
      renderPresInfoCard();
      revealPresControls();
      acquirePresWakeLock();
      presSlideTimer = setInterval(() => {
        presSlideIdx = (presSlideIdx + 1) % 4;
        presDriftStep = (presDriftStep + 1) % PRES_DRIFT.length;
        if (presStage) presStage.style.transform = PRES_DRIFT[presDriftStep];
        renderPresInfoCard();
      }, 17000);
      presSwapTimer = setInterval(() => {
        if (presBodyWrap) {
          presBodyWrap.style.opacity = '0';
          presBodyWrap.style.transform = 'scale(0.985)';
        }
        presSwapFadeTimer = setTimeout(() => {
          presSwapped = !presSwapped;
          applyPresSideOrder();
          if (presBodyWrap) {
            presBodyWrap.style.opacity = '1';
            presBodyWrap.style.transform = 'scale(1)';
          }
          const tr = TRACKS[activeTrackIdx] || TRACKS[0];
          const n = tr ? (tr.lyrics || []).map((l) => String(l).trim()).filter(Boolean).length : 0;
          if (n > 0) requestAnimationFrame(() => fitPresLyrics(n));
        }, 240);
      }, 60000);
      presRaf = requestAnimationFrame(drawPresCanvas);
    }

    function exitPresentationMode() {
      presOpen = false;
      if (presOverlay) presOverlay.style.display = 'none';
      if (presRaf) cancelAnimationFrame(presRaf);
      if (presSlideTimer) clearInterval(presSlideTimer);
      if (presSwapTimer) clearInterval(presSwapTimer);
      if (presSwapFadeTimer) clearTimeout(presSwapFadeTimer);
      if (presHideTimer) clearTimeout(presHideTimer);
      if (presWakeLock) { presWakeLock.release().catch(() => {}); presWakeLock = null; }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('presentation')) {
          url.searchParams.delete('presentation');
          window.history.replaceState({}, '', url.toString());
        }
      } catch (e) {}
    }

    (function initPresentationFromParam() {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('presentation') === '1' && window.innerWidth >= 768) {
          enterPresentationMode();
        }
      } catch (e) {}
    })();

    window.addEventListener('resize', () => {
      if (presOpen) {
        if (window.innerWidth < 768) {
          exitPresentationMode();
        } else {
          const tr = TRACKS[activeTrackIdx] || TRACKS[0];
          const n = tr ? (tr.lyrics || []).map((l) => String(l).trim()).filter(Boolean).length : 0;
          if (n > 0) fitPresLyrics(n);
        }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && presOpen) acquirePresWakeLock();
    });
    ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach((ev) => {
      window.addEventListener(ev, (e) => {
        if (!presOpen) return;
        revealPresControls();
        if (ev === 'keydown' && e.key === 'Escape') {
          if (!document.fullscreenElement) exitPresentationMode();
        }
      }, { passive: true });
    });

    let dragging = false;
    function seekFromPointer(clientX) {
      const rect = waveformEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const dur = audio.duration && isFinite(audio.duration) ? audio.duration : ${session.defaultDurationSec};
      audio.currentTime = ratio * dur;
      updateUI();
    }
    waveformEl.addEventListener('pointerdown', (e) => { dragging = true; seekFromPointer(e.clientX); });
    window.addEventListener('pointermove', (e) => { if (dragging) seekFromPointer(e.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; });

    function tryAutoplayFromParam() {
      if (autoPlayDone) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autoplay') === '1') {
        autoPlayDone = true;
        audio.muted = false;
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
      }
    }

    function applyInitialAudioSetup() {
      const params = new URLSearchParams(window.location.search);
      const t = Number(params.get('t'));
      if (isFinite(t) && t > 0 && t <= (audio.duration || ${session.defaultDurationSec})) {
        audio.currentTime = t;
      }
      if (isFinite(audio.duration) && audio.duration > 0) {
        const setlistMetaEl = document.getElementById('setlist-meta');
        if (setlistMetaEl) {
          setlistMetaEl.textContent = '${session.tracks.length} ${session.tracks.length === 1 ? 'Louvor' : 'Louvores'} • ' + fmt(audio.duration);
        }
      }
      tryAutoplayFromParam();
      updateUI();
      renderPresLyricsAndHeader();
    }

    audio.addEventListener('loadedmetadata', applyInitialAudioSetup);
    audio.addEventListener('canplay', tryAutoplayFromParam);
    audio.addEventListener('durationchange', () => { updateUI(); renderPresLyricsAndHeader(); });
    audio.addEventListener('timeupdate', () => { updateUI(); renderPresLyricsAndHeader(); });
    audio.addEventListener('play', () => { updateUI(); renderPresLyricsAndHeader(); });
    audio.addEventListener('pause', () => { updateUI(); renderPresLyricsAndHeader(); });
    audio.addEventListener('ended', handleAudioEnded);
    if (audio.readyState >= 1) applyInitialAudioSetup();
    else tryAutoplayFromParam();
    updateUI();
  </script>
</body>
</html>`;
}
