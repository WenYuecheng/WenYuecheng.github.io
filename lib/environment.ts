export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonPref = Season | 'auto';
export type MotionTier = 'immersive' | 'lite' | 'static';
export type CompanionMode = 'active' | 'docked' | 'hidden';
export type ReadingViewMode = 'shelf' | 'list';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'] as const;
export const MOTION_TIERS: readonly MotionTier[] = ['immersive', 'lite', 'static'] as const;

export const PREF_KEYS = {
  theme: 'yuecheng-theme',
  motion: 'yuecheng-motion',
  motionTier: 'yuecheng-motion-tier',
  season: 'yuecheng-season',
  readingView: 'yuecheng-reading-view',
  companion: 'yuecheng-companion',
  sfx: 'yuecheng-sfx',
} as const;

/** Infer local meteorological season from calendar month (Northern Hemisphere). */
export function detectSeason(date: Date = new Date()): Season {
  const month = date.getMonth() + 1;
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export function parseSeasonPref(raw: string | null | undefined): SeasonPref {
  if (raw === 'spring' || raw === 'summer' || raw === 'autumn' || raw === 'winter') return raw;
  return 'auto';
}

export function resolveSeason(pref: SeasonPref, date: Date = new Date()): Season {
  return pref === 'auto' ? detectSeason(date) : pref;
}

export type DeviceProbe = {
  reducedMotion: boolean;
  savedMotion: string | null;
  savedTier: string | null;
  width: number;
  saveData?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
};

/**
 * Resolve effective motion tier:
 * 1. OS reduced-motion or explicit legacy motion='off' always yields 'static'.
 * 2. Explicit saved motion tier ('immersive' | 'lite' | 'static') is honored.
 * 3. Desktop defaults to 'immersive' (unless saveData); mobile adapts to device capability.
 */
export function resolveInitialMotionTier(probe: DeviceProbe): MotionTier {
  if (probe.reducedMotion || probe.savedMotion === 'off') return 'static';
  if (probe.savedTier === 'immersive' || probe.savedTier === 'lite' || probe.savedTier === 'static') {
    // If legacy motion was explicitly re-enabled after static, upgrade static -> immersive/lite
    if (probe.savedTier === 'static' && probe.savedMotion === 'on') {
      return probe.width < 768 ? 'lite' : 'immersive';
    }
    return probe.savedTier;
  }
  if (probe.saveData) return 'lite';
  if (probe.width < 768) {
    const cores = probe.hardwareConcurrency ?? 4;
    const mem = probe.deviceMemory ?? 4;
    return cores >= 8 && mem >= 6 ? 'immersive' : 'lite';
  }
  return 'immersive';
}

export function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Private browsing still keeps in-memory state working. */
  }
}

export const SEASON_LABELS: Record<
  Season,
  { zh: string; en: string; poeticZh: string; poeticEn: string; symbol: string }
> = {
  spring: {
    zh: '春',
    en: 'Spring',
    poeticZh: '春樱 · 暖风',
    poeticEn: 'Sakura & warm breeze',
    symbol: '❀',
  },
  summer: {
    zh: '夏',
    en: 'Summer',
    poeticZh: '夏叶 · 星萤',
    poeticEn: 'Green leaves & fireflies',
    symbol: '✦',
  },
  autumn: {
    zh: '秋',
    en: 'Autumn',
    poeticZh: '秋枫 · 银杏',
    poeticEn: 'Ginkgo & golden dusk',
    symbol: '🍁',
  },
  winter: {
    zh: '冬',
    en: 'Winter',
    poeticZh: '冬雪 · 暖灯',
    poeticEn: 'Snowfall & hearthlight',
    symbol: '❅',
  },
};

export const MOTION_TIER_LABELS: Record<
  MotionTier,
  { zh: string; en: string; descZh: string; descEn: string }
> = {
  immersive: {
    zh: '沉浸',
    en: 'Immersive',
    descZh: '完整分层场景、湖面光影与环境互动',
    descEn: 'Full layered scenery, water shaders & ambient physics',
  },
  lite: {
    zh: '轻盈',
    en: 'Lite',
    descZh: '保留主要镜头与交互，精简着色器与粒子',
    descEn: 'Core transitions & interactions with lighter particles',
  },
  static: {
    zh: '静态',
    en: 'Static',
    descZh: '关闭持续环境动画，保留全部内容与操作',
    descEn: 'Still environment with full content & controls',
  },
};
