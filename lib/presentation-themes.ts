export interface BlurredBlobSpec {
  gradient: string;
  positionClass: string;
  sizeClass: string;
  moveX: [number, number, number];
  moveY: [number, number, number];
  scale: [number, number, number];
  durationSec: number;
}

export interface PresentationTheme {
  id: string;
  name: string;
  baseColor: string;
  blobs: [BlurredBlobSpec, BlurredBlobSpec, BlurredBlobSpec];
  // 100% harmonized UI palette matching the blurred gradient colors
  textPrimary: string;
  textMuted: string;
  textSubtle: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  cardBg: string;
  cardBorder: string;
  topBarBg: string;
  topBarBorder: string;
  trayBg: string;
  activeTrackBg: string;
  progressTrack: string;
  progressFill: string;
  controlBtnBg: string;
  playBtnBg: string;
  playBtnIcon: string;
}

export const PRESENTATION_THEMES: PresentationTheme[] = [
  {
    // Referência 1, 2 e 3: Carmim profundo à esquerda desvanecendo para preto absoluto à direita
    id: 'crimson-obsidian-velvet',
    name: 'Carmim & Obsidiana',
    baseColor: '#050203',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(168, 16, 30, 0.92) 0%, rgba(112, 8, 18, 0.55) 48%, rgba(5, 2, 3, 0) 76%)',
        positionClass: '-top-[18%] -left-[12%]',
        sizeClass: 'w-[76vw] h-[76vw] max-w-[1080px] max-h-[1080px]',
        moveX: [0, 55, -20],
        moveY: [0, 35, -15],
        scale: [1, 1.08, 0.97],
        durationSec: 24,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(205, 28, 46, 0.65) 0%, rgba(98, 10, 20, 0.34) 52%, rgba(5, 2, 3, 0) 76%)',
        positionClass: 'top-[22%] left-[8%]',
        sizeClass: 'w-[62vw] h-[62vw] max-w-[880px] max-h-[880px]',
        moveX: [0, -45, 35],
        moveY: [0, -30, 40],
        scale: [1.03, 0.95, 1.07],
        durationSec: 28,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(72, 8, 14, 0.68) 0%, rgba(5, 2, 3, 0) 72%)',
        positionClass: '-bottom-[20%] right-[2%]',
        sizeClass: 'w-[58vw] h-[58vw] max-w-[820px] max-h-[820px]',
        moveX: [0, -35, 25],
        moveY: [0, -40, 20],
        scale: [0.98, 1.06, 1],
        durationSec: 32,
      },
    ],
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(255, 236, 238, 0.78)',
    textSubtle: 'rgba(255, 212, 218, 0.56)',
    accent: '#F05A66',
    badgeBg: 'rgba(182, 28, 42, 0.48)',
    badgeText: '#FFDCE0',
    cardBg: 'rgba(92, 12, 20, 0.34)',
    cardBorder: 'rgba(255, 165, 174, 0.22)',
    topBarBg: 'rgba(26, 6, 9, 0.72)',
    topBarBorder: 'rgba(255, 175, 182, 0.16)',
    trayBg: 'rgba(8, 2, 3, 0.56)',
    activeTrackBg: 'rgba(255, 255, 255, 0.14)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#ED5360',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#180507',
  },
  {
    // Referência 4: Preto à esquerda com transição azul petróleo e âmbar dourado à direita
    id: 'amber-petrol-horizon',
    name: 'Azul Petróleo & Âmbar',
    baseColor: '#040507',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(212, 134, 22, 0.88) 0%, rgba(142, 74, 8, 0.48) 50%, rgba(4, 5, 7, 0) 76%)',
        positionClass: 'top-[6%] -right-[10%]',
        sizeClass: 'w-[70vw] h-[70vw] max-w-[980px] max-h-[980px]',
        moveX: [0, -50, 20],
        moveY: [0, 36, -24],
        scale: [1, 1.07, 0.96],
        durationSec: 25,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(24, 98, 136, 0.84) 0%, rgba(12, 52, 76, 0.44) 52%, rgba(4, 5, 7, 0) 76%)',
        positionClass: 'top-[12%] left-[24%]',
        sizeClass: 'w-[58vw] h-[58vw] max-w-[840px] max-h-[840px]',
        moveX: [0, 42, -36],
        moveY: [0, -32, 28],
        scale: [1.02, 0.95, 1.06],
        durationSec: 29,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(186, 108, 18, 0.54) 0%, rgba(4, 5, 7, 0) 74%)',
        positionClass: '-bottom-[18%] right-[16%]',
        sizeClass: 'w-[54vw] h-[54vw] max-w-[760px] max-h-[760px]',
        moveX: [0, -30, 30],
        moveY: [0, -25, 20],
        scale: [0.97, 1.05, 1],
        durationSec: 31,
      },
    ],
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(242, 236, 225, 0.78)',
    textSubtle: 'rgba(232, 218, 196, 0.56)',
    accent: '#F5B041',
    badgeBg: 'rgba(212, 134, 22, 0.30)',
    badgeText: '#FFE7BD',
    cardBg: 'rgba(14, 28, 38, 0.42)',
    cardBorder: 'rgba(250, 204, 130, 0.22)',
    topBarBg: 'rgba(10, 14, 19, 0.72)',
    topBarBorder: 'rgba(245, 196, 120, 0.16)',
    trayBg: 'rgba(4, 6, 9, 0.56)',
    activeTrackBg: 'rgba(245, 176, 65, 0.20)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#F5B041',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#140F08',
  },
  {
    // Referência image_2314b2bc.png: Aura noturna índigo com faixa diagonal coral e azul elétrico
    id: 'aura-coral-cobalt',
    name: 'Aura Coral & Azul Real',
    baseColor: '#020612',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(24, 114, 228, 0.90) 0%, rgba(10, 56, 156, 0.50) 50%, rgba(2, 6, 18, 0) 76%)',
        positionClass: '-bottom-[16%] -left-[8%]',
        sizeClass: 'w-[76vw] h-[76vw] max-w-[1060px] max-h-[1060px]',
        moveX: [0, 48, -25],
        moveY: [0, -34, 22],
        scale: [1, 1.07, 0.96],
        durationSec: 26,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(226, 108, 74, 0.86) 0%, rgba(235, 168, 136, 0.44) 44%, rgba(2, 6, 18, 0) 75%)',
        positionClass: 'top-[8%] right-[4%]',
        sizeClass: 'w-[60vw] h-[60vw] max-w-[840px] max-h-[840px]',
        moveX: [0, -45, 32],
        moveY: [0, 38, -22],
        scale: [0.98, 1.06, 1],
        durationSec: 23,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(84, 166, 248, 0.62) 0%, rgba(2, 6, 18, 0) 74%)',
        positionClass: 'bottom-[12%] right-[12%]',
        sizeClass: 'w-[56vw] h-[56vw] max-w-[780px] max-h-[780px]',
        moveX: [0, -32, 36],
        moveY: [0, -28, 24],
        scale: [1.02, 0.95, 1.05],
        durationSec: 30,
      },
    ],
    textPrimary: '#F8FAFF',
    textMuted: 'rgba(225, 237, 255, 0.80)',
    textSubtle: 'rgba(204, 224, 255, 0.56)',
    accent: '#FF9876',
    badgeBg: 'rgba(226, 108, 74, 0.34)',
    badgeText: '#FFE2D8',
    cardBg: 'rgba(8, 24, 54, 0.40)',
    cardBorder: 'rgba(180, 214, 255, 0.22)',
    topBarBg: 'rgba(6, 15, 36, 0.72)',
    topBarBorder: 'rgba(180, 214, 255, 0.16)',
    trayBg: 'rgba(3, 8, 20, 0.56)',
    activeTrackBg: 'rgba(125, 185, 255, 0.22)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#FF8D68',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#0A1633',
  },
  {
    // Referência image_e7393c4b.png: Prisma noturno com preto em cima e magenta, laranja e cobalto embaixo
    id: 'nocturne-prism-sunset',
    name: 'Prisma Noturno',
    baseColor: '#030306',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(246, 132, 24, 0.90) 0%, rgba(224, 62, 42, 0.48) 48%, rgba(3, 3, 6, 0) 76%)',
        positionClass: '-bottom-[18%] -left-[10%]',
        sizeClass: 'w-[70vw] h-[70vw] max-w-[960px] max-h-[960px]',
        moveX: [0, 52, -20],
        moveY: [0, -34, 18],
        scale: [1, 1.07, 0.97],
        durationSec: 25,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(214, 26, 148, 0.86) 0%, rgba(96, 28, 164, 0.48) 50%, rgba(3, 3, 6, 0) 76%)',
        positionClass: '-bottom-[12%] -right-[8%]',
        sizeClass: 'w-[70vw] h-[70vw] max-w-[960px] max-h-[960px]',
        moveX: [0, -48, 26],
        moveY: [0, -30, 20],
        scale: [0.97, 1.06, 1],
        durationSec: 27,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(26, 120, 152, 0.72) 0%, rgba(20, 60, 146, 0.36) 50%, rgba(3, 3, 6, 0) 75%)',
        positionClass: 'top-[28%] left-[18%]',
        sizeClass: 'w-[54vw] h-[54vw] max-w-[760px] max-h-[760px]',
        moveX: [0, 38, -32],
        moveY: [0, 26, -24],
        scale: [1.03, 0.95, 1.04],
        durationSec: 31,
      },
    ],
    textPrimary: '#FFF9FC',
    textMuted: 'rgba(248, 228, 240, 0.78)',
    textSubtle: 'rgba(235, 204, 224, 0.56)',
    accent: '#FB7185',
    badgeBg: 'rgba(214, 26, 148, 0.34)',
    badgeText: '#FFD8EE',
    cardBg: 'rgba(24, 10, 32, 0.40)',
    cardBorder: 'rgba(248, 175, 224, 0.22)',
    topBarBg: 'rgba(14, 8, 22, 0.72)',
    topBarBorder: 'rgba(248, 175, 224, 0.16)',
    trayBg: 'rgba(6, 4, 12, 0.56)',
    activeTrackBg: 'rgba(244, 114, 182, 0.22)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#FB7185',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#1A081E',
  },
  {
    // Referência image_a24a9939.png: Seda preta e pérola quente com coral e turquesa
    id: 'silk-pearl-turquoise',
    name: 'Seda Pérola & Turquesa',
    baseColor: '#030305',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(236, 104, 108, 0.86) 0%, rgba(224, 152, 86, 0.50) 48%, rgba(3, 3, 5, 0) 76%)',
        positionClass: '-bottom-[16%] left-[12%]',
        sizeClass: 'w-[68vw] h-[68vw] max-w-[940px] max-h-[940px]',
        moveX: [0, 44, -28],
        moveY: [0, -34, 20],
        scale: [1, 1.07, 0.96],
        durationSec: 26,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(228, 212, 192, 0.62) 0%, rgba(212, 142, 76, 0.42) 45%, rgba(3, 3, 5, 0) 74%)',
        positionClass: 'top-[20%] -left-[8%]',
        sizeClass: 'w-[58vw] h-[58vw] max-w-[820px] max-h-[820px]',
        moveX: [0, 36, -24],
        moveY: [0, 30, -24],
        scale: [0.96, 1.05, 1],
        durationSec: 29,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(14, 165, 233, 0.82) 0%, rgba(12, 72, 164, 0.48) 52%, rgba(3, 3, 5, 0) 76%)',
        positionClass: 'top-[12%] -right-[8%]',
        sizeClass: 'w-[64vw] h-[64vw] max-w-[900px] max-h-[900px]',
        moveX: [0, -44, 28],
        moveY: [0, 32, -26],
        scale: [1.02, 0.96, 1.06],
        durationSec: 24,
      },
    ],
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(235, 240, 245, 0.80)',
    textSubtle: 'rgba(214, 224, 234, 0.56)',
    accent: '#FDBA74',
    badgeBg: 'rgba(232, 114, 96, 0.34)',
    badgeText: '#FFE4DC',
    cardBg: 'rgba(14, 24, 38, 0.42)',
    cardBorder: 'rgba(226, 234, 244, 0.22)',
    topBarBg: 'rgba(12, 15, 23, 0.72)',
    topBarBorder: 'rgba(226, 234, 244, 0.16)',
    trayBg: 'rgba(5, 7, 11, 0.56)',
    activeTrackBg: 'rgba(253, 186, 116, 0.22)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#FB923C',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#10141D',
  },
  {
    // Referência image_a56c59f8.png: Ciano brilhante, coral quente e safira profunda
    id: 'cyan-coral-sapphire',
    name: 'Ciano & Safira',
    baseColor: '#020410',
    blobs: [
      {
        gradient:
          'radial-gradient(circle, rgba(28, 212, 248, 0.88) 0%, rgba(14, 116, 184, 0.48) 50%, rgba(2, 4, 16, 0) 76%)',
        positionClass: 'top-[22%] -right-[8%]',
        sizeClass: 'w-[68vw] h-[68vw] max-w-[960px] max-h-[960px]',
        moveX: [0, -48, 24],
        moveY: [0, 34, -26],
        scale: [1, 1.07, 0.96],
        durationSec: 24,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(214, 92, 68, 0.78) 0%, rgba(142, 44, 42, 0.40) 48%, rgba(2, 4, 16, 0) 75%)',
        positionClass: 'top-[6%] right-[12%]',
        sizeClass: 'w-[54vw] h-[54vw] max-w-[760px] max-h-[760px]',
        moveX: [0, -34, 32],
        moveY: [0, -24, 30],
        scale: [0.97, 1.05, 1],
        durationSec: 28,
      },
      {
        gradient:
          'radial-gradient(circle, rgba(28, 62, 212, 0.88) 0%, rgba(16, 26, 148, 0.50) 52%, rgba(2, 4, 16, 0) 76%)',
        positionClass: '-bottom-[18%] -left-[6%]',
        sizeClass: 'w-[74vw] h-[74vw] max-w-[1040px] max-h-[1040px]',
        moveX: [0, 44, -22],
        moveY: [0, -36, 20],
        scale: [1.02, 0.96, 1.06],
        durationSec: 30,
      },
    ],
    textPrimary: '#F4FAFF',
    textMuted: 'rgba(216, 240, 255, 0.80)',
    textSubtle: 'rgba(186, 224, 255, 0.56)',
    accent: '#38BDF8',
    badgeBg: 'rgba(56, 189, 248, 0.28)',
    badgeText: '#D8F3FF',
    cardBg: 'rgba(6, 18, 46, 0.40)',
    cardBorder: 'rgba(165, 224, 255, 0.22)',
    topBarBg: 'rgba(5, 10, 28, 0.72)',
    topBarBorder: 'rgba(165, 224, 255, 0.16)',
    trayBg: 'rgba(2, 5, 16, 0.56)',
    activeTrackBg: 'rgba(56, 189, 248, 0.22)',
    progressTrack: 'rgba(255, 255, 255, 0.18)',
    progressFill: '#38BDF8',
    controlBtnBg: 'rgba(255, 255, 255, 0.08)',
    playBtnBg: '#FFFFFF',
    playBtnIcon: '#06112C',
  },
];

const THEME_SESSION_KEY = 'rec-music-pres-theme-state-v2';

export function resolveThemeIndexForSession(slug: string): number {
  const total = PRESENTATION_THEMES.length;
  if (typeof window === 'undefined') return 0;
  try {
    const raw = sessionStorage.getItem(THEME_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { slug?: string; index?: number };
      if (parsed && typeof parsed.index === 'number') {
        if (parsed.slug === slug) {
          return ((parsed.index % total) + total) % total;
        }
        const nextIdx = (parsed.index + 1) % total;
        sessionStorage.setItem(
          THEME_SESSION_KEY,
          JSON.stringify({ slug, index: nextIdx })
        );
        return nextIdx;
      }
    }
    const seed = Math.abs(
      slug.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 0)
    );
    const startIdx = seed % total;
    sessionStorage.setItem(
      THEME_SESSION_KEY,
      JSON.stringify({ slug, index: startIdx })
    );
    return startIdx;
  } catch {
    return 0;
  }
}

export function saveExplicitThemeIndex(slug: string, index: number): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      THEME_SESSION_KEY,
      JSON.stringify({ slug, index: index % PRESENTATION_THEMES.length })
    );
  } catch {
    // Ignore storage errors
  }
}
