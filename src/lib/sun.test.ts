import { describe, expect, it } from 'vitest';
import { DANVILLE } from './danville';
import { sunPhase, sunPosition } from './sun';
import ref from './__fixtures__/sun-ephem.json';

// Acceptance (M0): within 0.5° of an independent ephemeris for Danville.
const TOL = 0.5;
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('sunPosition vs PyEphem reference (Danville)', () => {
  for (const r of ref) {
    it(r.label, () => {
      const p = sunPosition(new Date(r.iso), DANVILLE.lat, DANVILLE.lon);
      expect(Math.abs(p.elevation - r.elevation)).toBeLessThan(TOL);
      expect(angDiff(p.azimuth, r.azimuth)).toBeLessThan(TOL);
    });
  }
});

describe('sunPhase', () => {
  it('bands', () => {
    expect(sunPhase(-10)).toBe('night');
    expect(sunPhase(-3)).toBe('twilight');
    expect(sunPhase(3)).toBe('golden');
    expect(sunPhase(30)).toBe('day');
  });
});
