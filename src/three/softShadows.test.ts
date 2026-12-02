import { describe, expect, it } from 'vitest';
import { pcssPenumbra } from './softShadows';

describe('PCSS penumbra', () => {
  it('is zero at contact and grows linearly with the gap', () => {
    expect(pcssPenumbra(0)).toBe(0);
    expect(pcssPenumbra(2)).toBeCloseTo(2 * pcssPenumbra(1), 12);
  });
  it('real sun: about 9.25 mm per metre', () => {
    expect(pcssPenumbra(1) * 1000).toBeCloseTo(9.25, 1);
  });
  it('a bigger sun gives a wider penumbra', () => {
    expect(pcssPenumbra(1, 3)).toBeGreaterThan(2.9 * pcssPenumbra(1, 1));
  });
  it('the 1.1 m cylinder: crisp at the base, ~1 cm soft at the tip (real sun, sun 45° up)', () => {
    const tipGap = 1.1 / Math.sin(Math.PI / 4);
    expect(pcssPenumbra(0.02)).toBeLessThan(0.001);
    expect(pcssPenumbra(tipGap) * 100).toBeCloseTo(1.44, 1);
  });
});
