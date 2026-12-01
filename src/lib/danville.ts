/** The lab's one sun lives over Danville, CA (town centre). */
export const DANVILLE = {
  name: 'Danville',
  lat: 37.8216,
  lon: -121.9999,
  timeZone: 'America/Los_Angeles',
} as const;

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: DANVILLE.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const labelFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: DANVILLE.timeZone,
  hour: 'numeric',
  minute: '2-digit',
});

export interface WallClock {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** What a clock on the wall in Danville reads at this instant (DST-aware via Intl). */
export function danvilleWallClock(date: Date): WallClock {
  const get = (t: string) => Number(partsFmt.formatToParts(date).find((p) => p.type === t)!.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

/** Minutes since midnight on Danville's wall clock. */
export function danvilleMinutes(date: Date): number {
  const c = danvilleWallClock(date);
  return c.hour * 60 + c.minute + c.second / 60;
}

/** "6:12 PM" — Danville's time, whatever the visitor's own timezone is. */
export function danvilleLabel(date: Date): string {
  return labelFmt.format(date);
}

/**
 * The instant when Danville's wall clock reads `minutes` on the same Danville
 * calendar day as `ref`. Never uses a fixed UTC offset: guesses, measures the
 * miss with Intl, corrects. Two passes settle DST days.
 */
export function danvilleInstantAt(ref: Date, minutes: number): Date {
  const c = danvilleWallClock(ref);
  const wantedAsUtc = Date.UTC(c.year, c.month - 1, c.day, 0, 0, 0) + Math.round(minutes * 60000);
  let guess = wantedAsUtc + 8 * 3600000; // start from PST
  for (let i = 0; i < 3; i++) {
    const g = danvilleWallClock(new Date(guess));
    const seenAsUtc = Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute, g.second);
    const miss = wantedAsUtc - seenAsUtc;
    if (Math.abs(miss) < 1000) break;
    guess += miss;
  }
  return new Date(guess);
}
