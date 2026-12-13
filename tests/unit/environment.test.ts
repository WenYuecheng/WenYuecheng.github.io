import { describe, expect, it } from 'vitest';
import {
  detectSeason,
  parseSeasonPref,
  resolveInitialMotionTier,
  resolveSeason,
} from '../../lib/environment';

describe('seasonal calendar detection & preferences', () => {
  it('maps calendar months accurately across spring, summer, autumn and winter', () => {
    expect(detectSeason(new Date('2026-03-15T09:00:00Z'))).toBe('spring');
    expect(detectSeason(new Date('2026-05-30T09:00:00Z'))).toBe('spring');
    expect(detectSeason(new Date('2026-06-01T09:00:00Z'))).toBe('summer');
    expect(detectSeason(new Date('2026-08-20T09:00:00Z'))).toBe('summer');
    expect(detectSeason(new Date('2026-09-10T09:00:00Z'))).toBe('autumn');
    expect(detectSeason(new Date('2026-11-28T09:00:00Z'))).toBe('autumn');
    expect(detectSeason(new Date('2026-12-12T09:00:00Z'))).toBe('winter');
    expect(detectSeason(new Date('2026-01-18T09:00:00Z'))).toBe('winter');
  });

  it('normalizes user season preference and resolves auto vs manual overrides', () => {
    expect(parseSeasonPref('spring')).toBe('spring');
    expect(parseSeasonPref('winter')).toBe('winter');
    expect(parseSeasonPref('invalid')).toBe('auto');
    expect(parseSeasonPref(null)).toBe('auto');

    const dec = new Date('2026-12-12T08:00:00Z');
    expect(resolveSeason('auto', dec)).toBe('winter');
    expect(resolveSeason('spring', dec)).toBe('spring');
  });
});

describe('three-tier adaptive motion engine', () => {
  it('forces static tier when prefers-reduced-motion or legacy motion=off is active', () => {
    expect(
      resolveInitialMotionTier({
        reducedMotion: true,
        savedMotion: 'on',
        savedTier: 'immersive',
        width: 1440,
      }),
    ).toBe('static');

    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: 'off',
        savedTier: 'immersive',
        width: 1440,
      }),
    ).toBe('static');
  });

  it('defaults desktop to immersive and mobile to lite unless high-end or explicitly overridden', () => {
    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: null,
        savedTier: null,
        width: 1440,
      }),
    ).toBe('immersive');

    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: null,
        savedTier: null,
        width: 390,
        hardwareConcurrency: 4,
        deviceMemory: 4,
      }),
    ).toBe('lite');

    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: null,
        savedTier: null,
        width: 390,
        hardwareConcurrency: 8,
        deviceMemory: 8,
      }),
    ).toBe('immersive');

    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: null,
        savedTier: null,
        width: 1440,
        saveData: true,
      }),
    ).toBe('lite');

    expect(
      resolveInitialMotionTier({
        reducedMotion: false,
        savedMotion: 'on',
        savedTier: 'lite',
        width: 1440,
      }),
    ).toBe('lite');
  });
});
