import { describe, expect, it } from 'vitest';
import { godRayStrength, henyeyGreenstein, qualityPlan, scattering } from './godRays';

describe('god rays', () => {
  it('fade with sun elevation: none below the horizon, full a few degrees up', () => {
    expect(godRayStrength(-6, 0.5)).toBe(0);
    expect(godRayStrength(-1, 0.5)).toBe(0);
    expect(godRayStrength(1.5, 0.5)).toBeGreaterThan(0);
    expect(godRayStrength(1.5, 0.5)).toBeLessThan(godRayStrength(10, 0.5));
    expect(godRayStrength(10, 0.5)).toBeCloseTo(godRayStrength(60, 0.5), 12);
  });
  it('fade with haze: thicker air, brighter shafts (clean air still scatters a little)', () => {
    expect(godRayStrength(30, 0)).toBeGreaterThan(0);
    expect(godRayStrength(30, 1)).toBeGreaterThan(5 * godRayStrength(30, 0));
    expect(scattering(2)).toBe(scattering(1));
  });
  it('phase function: integrates to 1 and favours looking into the light', () => {
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const c = -1 + (2 * (i + 0.5)) / n;
      sum += henyeyGreenstein(c, 0.55) * 2 * Math.PI * (2 / n);
    }
    expect(sum).toBeCloseTo(1, 3);
    expect(henyeyGreenstein(1, 0.55)).toBeGreaterThan(20 * henyeyGreenstein(-1, 0.55));
    expect(henyeyGreenstein(0.3, 0)).toBeCloseTo(1 / (4 * Math.PI));
  });
  it('budget: god rays are the first effect dropped', () => {
    expect(qualityPlan(0)).toEqual({ rays: true, shadowTier: 0, aoTier: 0 });
    expect(qualityPlan(1)).toEqual({ rays: false, shadowTier: 0, aoTier: 0 });
    expect(qualityPlan(2).rays).toBe(false);
    expect(qualityPlan(2).shadowTier).toBe(1);
  });
});
