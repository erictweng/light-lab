import { describe, expect, it } from 'vitest';
import { FrameMeter } from './frameMeter';

describe('FrameMeter', () => {
  it('stays at full quality at 60 fps', () => {
    const m = new FrameMeter();
    for (let t = 0; t < 5000; t += 16.7) m.push(16.7, t);
    expect(m.tier).toBe(0);
    expect(m.avg).toBeCloseTo(16.7, 1);
  });
  it('steps down after 2 s over budget, one tier at a time, never back up', () => {
    const tiers: number[] = [];
    const m = new FrameMeter(20, 2000, 2, (t) => tiers.push(t));
    let t = 0;
    for (; t < 3000; t += 33) m.push(33, t);
    expect(m.tier).toBe(1);
    for (; t < 9000; t += 33) m.push(33, t);
    expect(m.tier).toBe(2);
    for (; t < 15000; t += 8) m.push(8, t);
    expect(m.tier).toBe(2);
    expect(tiers).toEqual([1, 2]);
  });
  it('a short spike does not step down', () => {
    const m = new FrameMeter();
    let t = 0;
    for (; t < 1000; t += 16.7) m.push(16.7, t);
    for (; t < 1800; t += 40) m.push(40, t); // 0.8 s hitch
    for (; t < 5000; t += 16.7) m.push(16.7, t);
    expect(m.tier).toBe(0);
  });
  it('ignores tab-switch gaps', () => {
    const m = new FrameMeter();
    m.push(5000, 0);
    expect(m.avg).toBe(16.7);
  });
});
