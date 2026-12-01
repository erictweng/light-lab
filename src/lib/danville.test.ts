import { describe, expect, it } from 'vitest';
import { danvilleInstantAt, danvilleLabel, danvilleMinutes } from './danville';

// These run under TZ=America/New_York, Asia/Tokyo and UTC (npm run test:tz):
// the visitor's own timezone must never change what Danville's clock says.
describe('Danville time, whatever the visitor timezone', () => {
  it(`label (process TZ=${process.env.TZ ?? 'unset'})`, () => {
    expect(danvilleLabel(new Date('2026-12-02T02:12:00Z'))).toBe('6:12 PM'); // PST, UTC-8
    expect(danvilleLabel(new Date('2026-07-01T01:12:00Z'))).toBe('6:12 PM'); // PDT, UTC-7
  });

  it('minutes since Danville midnight', () => {
    expect(danvilleMinutes(new Date('2026-12-01T20:30:00Z'))).toBe(12 * 60 + 30);
  });

  it('instant for a Danville wall time, standard + daylight time', () => {
    const winter = danvilleInstantAt(new Date('2026-12-01T20:00:00Z'), 18 * 60 + 12);
    expect(winter.toISOString()).toBe('2026-12-02T02:12:00.000Z');
    const summer = danvilleInstantAt(new Date('2026-07-01T20:00:00Z'), 9 * 60);
    expect(summer.toISOString()).toBe('2026-07-01T16:00:00.000Z');
  });

  it('DST change days (Mar 8 and Nov 1, 2026)', () => {
    // Spring forward: 10:00 that day is already PDT.
    expect(danvilleInstantAt(new Date('2026-03-08T20:00:00Z'), 600).toISOString()).toBe('2026-03-08T17:00:00.000Z');
    // Fall back: 10:00 that day is PST again.
    expect(danvilleInstantAt(new Date('2026-11-01T20:00:00Z'), 600).toISOString()).toBe('2026-11-01T18:00:00.000Z');
  });

  it('uses the Danville calendar day, not the visitor day', () => {
    // 02:00Z Dec 2 is still Dec 1 in Danville (6 PM) — noon should be Dec 1 noon.
    expect(danvilleInstantAt(new Date('2026-12-02T02:00:00Z'), 720).toISOString()).toBe('2026-12-01T20:00:00.000Z');
  });
});
