import { describe, expect, it } from 'vitest';
import { DEFAULT_KNOBS, layout, rig, type RGB } from '../studies/roomWall/rig';
import { contrast, hostColors } from './sunlight';

// Worst case over a whole day: every 10 minutes, the darkest/brightest the layer can make the background.
const L = layout(1440, 900);
const states = Array.from({ length: 144 }, (_, i) => {
  const t = new Date(Date.UTC(2026, 11, 1, 8, 0) + i * 600_000);
  return t;
});
import { sunPosition } from '../lib/sun';
import { DANVILLE } from '../lib/danville';
const rigs = states.map((t) => rig(sunPosition(t, DANVILLE.lat, DANVILLE.lon), L, DEFAULT_KNOBS));

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const screen = (a: RGB, b: RGB): RGB => a.map((v, i) => 1 - (1 - v) * (1 - b[i])) as RGB;
const multiply = (a: RGB, b: RGB): RGB => a.map((v, i) => v * b[i]) as RGB;

describe('sunlight layer keeps erictweng.com text readable (WCAG AA ≥ 4.5:1)', () => {
  it('dark theme: white and orange text on black + the brightest patch', () => {
    const bg = hex('#000000');
    for (const r of rigs) {
      const { base, patch } = hostColors(r, 'dark', 0.12);
      for (const layer of [base, patch]) {
        const out = screen(bg, layer);
        expect(contrast(hex('#ffffff'), out)).toBeGreaterThan(4.5);
        expect(contrast(hex('#f97316'), out)).toBeGreaterThan(4.5);
      }
    }
  });
  it('light theme: black and navy text on white × the darkest shade', () => {
    const bg = hex('#ffffff');
    for (const r of rigs) {
      const { base, patch } = hostColors(r, 'light', 0.12);
      for (const layer of [base, patch]) {
        const out = multiply(bg, layer);
        expect(contrast(hex('#000000'), out)).toBeGreaterThan(4.5);
        expect(contrast(hex('#1e3a5f'), out)).toBeGreaterThan(4.5);
      }
    }
  });
  it('reports the worst case', () => {
    let worst = Infinity;
    for (const r of rigs) {
      const { patch } = hostColors(r, 'dark', 0.12);
      worst = Math.min(worst, contrast(hex('#f97316'), screen(hex('#000000'), patch)));
    }
    console.log(`worst orange-on-black contrast with the layer: ${worst.toFixed(2)}:1 (${contrast(hex('#f97316'), hex('#000000')).toFixed(2)}:1 without)`);
    expect(worst).toBeGreaterThan(4.5);
  });
});
