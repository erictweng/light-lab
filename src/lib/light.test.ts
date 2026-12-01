import { describe, expect, it } from 'vitest';
import { wallLight } from './light';

const pos = (elevation: number, azimuth: number) => ({ elevation, azimuth, declination: 0, equationOfTime: 0 });

describe('wallLight', () => {
  it('no direct sun at night, moonlight colour', () => {
    const l = wallLight(pos(-20, 0));
    expect(l.phase).toBe('night');
    expect(l.color).toEqual([176, 196, 255]);
    expect(l.sun).toBeLessThanOrEqual(0.18);
  });
  it('low sun is warmer than high sun', () => {
    const low = wallLight(pos(3, 240));
    const high = wallLight(pos(60, 180));
    expect(low.color[2]).toBeLessThan(high.color[2]);
  });
  it('sun on the window side is brighter than behind the house', () => {
    expect(wallLight(pos(20, 225)).sun).toBeGreaterThan(wallLight(pos(20, 45)).sun);
  });
  it('higher sun → shorter, sharper patch', () => {
    const low = wallLight(pos(5, 225));
    const high = wallLight(pos(60, 225));
    expect(high.stretch).toBeLessThan(low.stretch);
    expect(high.blur).toBeLessThan(low.blur);
  });
});
