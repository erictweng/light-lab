import { describe, expect, it } from 'vitest';
import { LabClock } from './clock';

describe('LabClock: slider stays until Back to now', () => {
  const fakeNow = () => {
    let t = new Date('2026-12-01T20:00:00Z').getTime(); // noon in Danville
    return { now: () => new Date(t), advance: (ms: number) => (t += ms) };
  };

  it('starts live (a reload always resets to live)', () => {
    const c = new LabClock();
    expect(c.mode).toBe('live');
  });

  it('scrub freezes the time even as the real clock moves', () => {
    const f = fakeNow();
    const c = new LabClock(f.now);
    c.scrubTo(18 * 60);
    const frozen = c.time.toISOString();
    expect(frozen).toBe('2026-12-02T02:00:00.000Z');
    f.advance(3_600_000);
    expect(c.time.toISOString()).toBe(frozen);
    expect(c.mode).toBe('scrubbed');
  });

  it('backToNow returns to the live clock', () => {
    const f = fakeNow();
    const c = new LabClock(f.now);
    c.scrubTo(300);
    c.backToNow();
    f.advance(60_000);
    expect(c.mode).toBe('live');
    expect(c.time.toISOString()).toBe('2026-12-01T20:01:00.000Z');
  });

  it('ticks only notify while live', () => {
    const c = new LabClock();
    let n = 0;
    c.subscribe(() => n++);
    c.tick();
    c.scrubTo(100); // +1
    c.tick(); // ignored
    expect(n).toBe(2);
  });

  it('clamps the slider range', () => {
    const f = fakeNow();
    const c = new LabClock(f.now);
    c.scrubTo(5000);
    expect(Math.round(c.minutes)).toBe(1439);
  });
});
