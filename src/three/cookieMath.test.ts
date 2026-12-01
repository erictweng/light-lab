import { describe, expect, it } from 'vitest';
import { canopyLeaves, hitPlane, penumbra, PENUMBRA_PER_METRE, slatDuty } from './cookieMath';

const norm = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
};

describe('light cookie maths', () => {
  it('a floor point maps to the window spot on its ray to the sun', () => {
    // Sun straight out the window, 30° up: the ray from (0, 0, 0) rises 1 m per 1.732 m.
    const L = norm(0, Math.tan(Math.PI / 6), -1);
    const h = hitPlane({ x: 0, y: 0, z: 0 }, L, -2.3)!;
    expect(h.y).toBeCloseTo(2.3 * Math.tan(Math.PI / 6), 6);
    expect(h.x).toBeCloseTo(0, 9);
  });

  it('the pattern follows the sun: a lower sun hits the window lower', () => {
    const p = { x: 0.5, y: 0, z: 1 };
    const high = hitPlane(p, norm(0, 0.8, -1), -2.3)!;
    const low = hitPlane(p, norm(0, 0.3, -1), -2.3)!;
    expect(low.y).toBeLessThan(high.y);
    const side = hitPlane(p, norm(0.5, 0.5, -1), -2.3)!;
    expect(side.x).toBeGreaterThan(high.x);
  });

  it('no cookie when the light is behind the window wall', () => {
    expect(hitPlane({ x: 0, y: 0, z: 0 }, norm(0, 1, 1), -2.3)).toBeNull();
  });

  it('penumbra = distance × tan(0.53°) ≈ 9.3 mm per metre', () => {
    expect(PENUMBRA_PER_METRE * 1000).toBeCloseTo(9.25, 1);
    expect(penumbra(10)).toBeCloseTo(10 * PENUMBRA_PER_METRE);
    expect(penumbra(10, 3)).toBeCloseTo(30 * PENUMBRA_PER_METRE);
  });

  it('slat shadows: wider when tilted shut, and wider for a higher sun even when open', () => {
    const pitch = 0.064, depth = 0.05;
    const low = norm(0, 0.15, -1), high = norm(0, 1.2, -1);
    expect(slatDuty(70, low, depth, pitch)).toBeGreaterThan(slatDuty(0, low, depth, pitch));
    expect(slatDuty(0, high, depth, pitch)).toBeGreaterThan(slatDuty(0, low, depth, pitch));
    expect(slatDuty(80, high, depth, pitch)).toBeLessThanOrEqual(1);
  });

  it('canopy is seeded (texture and geometry casters agree)', () => {
    expect(canopyLeaves(50)).toEqual(canopyLeaves(50));
    expect(canopyLeaves(50).slice(0, 10)).toEqual(canopyLeaves(10));
  });
});
