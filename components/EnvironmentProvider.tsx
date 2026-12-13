'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  parseSeasonPref,
  PREF_KEYS,
  readStorage,
  resolveInitialMotionTier,
  resolveSeason,
  writeStorage,
  type CompanionMode,
  type MotionTier,
  type Season,
  type SeasonPref,
} from '../lib/environment';
import { nudgeRaf } from '../lib/raf-hub';

type EnvironmentContextValue = {
  dark: boolean | null;
  season: Season;
  seasonPref: SeasonPref;
  motionTier: MotionTier;
  motionEnabled: boolean;
  sfx: boolean;
  companionMode: CompanionMode;
  applyTheme: (next: boolean, origin?: { x: number; y: number }) => void;
  setSeasonPref: (next: SeasonPref) => void;
  setMotionTier: (next: MotionTier) => void;
  toggleMotion: () => MotionTier;
  setSfx: (next: boolean) => void;
  setCompanionMode: (next: CompanionMode) => void;
};

const EnvironmentContext = createContext<EnvironmentContextValue>({
  dark: null,
  season: 'spring',
  seasonPref: 'auto',
  motionTier: 'immersive',
  motionEnabled: true,
  sfx: false,
  companionMode: 'active',
  applyTheme: () => {},
  setSeasonPref: () => {},
  setMotionTier: () => {},
  toggleMotion: () => 'static',
  setSfx: () => {},
  setCompanionMode: () => {},
});

export const useEnvironment = () => useContext(EnvironmentContext);

export function EnvironmentProvider({ children, initialSeason }: { children: ReactNode; initialSeason: Season }) {
  const [dark, setDark] = useState<boolean | null>(null);
  const [seasonPref, setSeasonPrefState] = useState<SeasonPref>('auto');
  // Hydrate with the season embedded in the static page, then apply the local date and preferences.
  const [season, setSeason] = useState<Season>(initialSeason);
  const [motionTier, setMotionTierState] = useState<MotionTier>('immersive');
  const [sfx, setSfxState] = useState(false);
  const [companionMode, setCompanionModeState] = useState<CompanionMode>('active');

  const darkRef = useRef<boolean | null>(null);
  const tierRef = useRef<MotionTier>('immersive');
  const lastNonStaticTier = useRef<'immersive' | 'lite'>('immersive');
  darkRef.current = dark;
  tierRef.current = motionTier;

  // Initial client hydration from localStorage & device capabilities
  useEffect(() => {
    const savedTheme = readStorage(PREF_KEYS.theme) === 'dark';
    const savedSeasonPref = parseSeasonPref(readStorage(PREF_KEYS.season));
    const resolvedSeason = resolveSeason(savedSeasonPref);
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const navMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const initialTier = resolveInitialMotionTier({
      reducedMotion: reduced.matches,
      savedMotion: readStorage(PREF_KEYS.motion),
      savedTier: readStorage(PREF_KEYS.motionTier),
      width: window.innerWidth,
      saveData: conn?.saveData,
      hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemory: navMem,
    });
    if (initialTier !== 'static') lastNonStaticTier.current = initialTier;
    const savedSfx = readStorage(PREF_KEYS.sfx) === 'on';
    const rawComp = readStorage(PREF_KEYS.companion);
    const savedCompanion: CompanionMode =
      rawComp === 'docked' || rawComp === 'hidden' ? rawComp : 'active';

    setDark(savedTheme);
    setSeasonPrefState(savedSeasonPref);
    setSeason(resolvedSeason);
    setMotionTierState(initialTier);
    setSfxState(savedSfx);
    setCompanionModeState(savedCompanion);

    const root = document.documentElement;
    // Keep <html> classList strictly reserved for 'dark'
    root.classList.toggle('dark', savedTheme);
    root.dataset.season = resolvedSeason;
    root.dataset.motionTier = initialTier;
    root.dataset.motion = initialTier === 'static' ? 'off' : 'on';
    root.dataset.sfx = savedSfx ? 'on' : 'off';

    const onReducedChange = () => {
      if (reduced.matches) {
        setMotionTierState('static');
        root.dataset.motionTier = 'static';
        root.dataset.motion = 'off';
      } else if (readStorage(PREF_KEYS.motion) !== 'off') {
        const restore = lastNonStaticTier.current;
        setMotionTierState(restore);
        root.dataset.motionTier = restore;
        root.dataset.motion = 'on';
        nudgeRaf();
      }
    };
    reduced.addEventListener('change', onReducedChange);

    // Honor external mutations to html[data-motion] (e.g. Playwright evaluations)
    const mo = new MutationObserver(() => {
      const attr = root.dataset.motion;
      if (attr === 'off' && tierRef.current !== 'static') {
        setMotionTierState('static');
        root.dataset.motionTier = 'static';
      } else if (attr === 'on' && tierRef.current === 'static' && !reduced.matches) {
        const restore = lastNonStaticTier.current;
        setMotionTierState(restore);
        root.dataset.motionTier = restore;
        nudgeRaf();
      }
    });
    mo.observe(root, { attributes: true, attributeFilter: ['data-motion'] });

    return () => {
      reduced.removeEventListener('change', onReducedChange);
      mo.disconnect();
    };
  }, []);

  const applyTheme = useCallback((next: boolean, origin?: { x: number; y: number }) => {
    writeStorage(PREF_KEYS.theme, next ? 'dark' : 'light');
    const root = document.documentElement;
    const commit = () => {
      root.classList.toggle('dark', next);
      setDark(next);
    };
    const animated =
      tierRef.current !== 'static' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function';
    if (!animated) {
      commit();
      return;
    }
    root.style.setProperty('--vt-x', `${origin?.x ?? window.innerWidth - 60}px`);
    root.style.setProperty('--vt-y', `${origin?.y ?? 40}px`);
    root.dataset.vt = 'theme';
    try {
      const vt = (
        document as Document & {
          startViewTransition: (cb: () => void) => {
            ready?: Promise<unknown>;
            finished?: Promise<unknown>;
            updateCallbackDone?: Promise<unknown>;
          };
        }
      ).startViewTransition(commit);
      vt?.updateCallbackDone?.catch(() => {});
      vt?.ready?.catch(() => {});
      vt?.finished
        ?.catch(() => {})
        .finally(() => {
          delete root.dataset.vt;
        });
    } catch {
      delete root.dataset.vt;
      commit();
    }
  }, []);

  const setSeasonPref = useCallback((next: SeasonPref) => {
    writeStorage(PREF_KEYS.season, next);
    const resolved = resolveSeason(next);
    setSeasonPrefState(next);
    setSeason(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.season = resolved;
    }
    nudgeRaf();
  }, []);

  const setMotionTier = useCallback((next: MotionTier) => {
    if (next !== 'static') lastNonStaticTier.current = next;
    writeStorage(PREF_KEYS.motionTier, next);
    writeStorage(PREF_KEYS.motion, next === 'static' ? 'off' : 'on');
    setMotionTierState(next);
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.dataset.motionTier = next;
      root.dataset.motion = next === 'static' ? 'off' : 'on';
    }
    if (next !== 'static') nudgeRaf();
  }, []);

  const toggleMotion = useCallback((): MotionTier => {
    const next: MotionTier = tierRef.current === 'static' ? lastNonStaticTier.current : 'static';
    setMotionTier(next);
    return next;
  }, [setMotionTier]);

  const setSfx = useCallback((next: boolean) => {
    writeStorage(PREF_KEYS.sfx, next ? 'on' : 'off');
    setSfxState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.sfx = next ? 'on' : 'off';
    }
  }, []);

  const setCompanionMode = useCallback((next: CompanionMode) => {
    writeStorage(PREF_KEYS.companion, next);
    setCompanionModeState(next);
  }, []);

  const value = useMemo<EnvironmentContextValue>(
    () => ({
      dark,
      season,
      seasonPref,
      motionTier,
      motionEnabled: motionTier !== 'static',
      sfx,
      companionMode,
      applyTheme,
      setSeasonPref,
      setMotionTier,
      toggleMotion,
      setSfx,
      setCompanionMode,
    }),
    [
      dark,
      season,
      seasonPref,
      motionTier,
      sfx,
      companionMode,
      applyTheme,
      setSeasonPref,
      setMotionTier,
      toggleMotion,
      setSfx,
      setCompanionMode,
    ],
  );

  return <EnvironmentContext.Provider value={value}>{children}</EnvironmentContext.Provider>;
}
