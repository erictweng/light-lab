import { danvilleInstantAt, danvilleMinutes } from './danville';

/**
 * Live vs. scrubbed time.
 * - Live: follows the real clock.
 * - Scrubbed: frozen where the visitor dragged it, until backToNow().
 * Nothing is persisted, so a reload always starts live.
 */
export type ClockMode = 'live' | 'scrubbed';

export class LabClock {
  private _mode: ClockMode = 'live';
  private scrubbed: Date | null = null;
  private listeners = new Set<(c: LabClock) => void>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  get mode(): ClockMode {
    return this._mode;
  }

  /** The instant the lab is lighting right now. */
  get time(): Date {
    return this._mode === 'live' || !this.scrubbed ? this.now() : this.scrubbed;
  }

  /** Slider position: minutes since Danville midnight (0..1439.x). */
  get minutes(): number {
    return danvilleMinutes(this.time);
  }

  /** Drag the slider: Danville wall-clock minutes on today's Danville date. */
  scrubTo(minutes: number): void {
    const clamped = Math.min(1439, Math.max(0, minutes));
    this.scrubbed = danvilleInstantAt(this.now(), clamped);
    this._mode = 'scrubbed';
    this.emit();
  }

  backToNow(): void {
    this._mode = 'live';
    this.scrubbed = null;
    this.emit();
  }

  /** Called by the live ticker; only notifies when live (scrubbed time doesn't move). */
  tick(): void {
    if (this._mode === 'live') this.emit();
  }

  subscribe(fn: (c: LabClock) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this);
  }
}

/** Ticks a live clock every `ms`, paused while the tab is hidden. Returns a stop fn. */
export function startTicker(clock: LabClock, ms = 10_000): () => void {
  let id: number | undefined;
  const start = () => {
    if (id === undefined) id = window.setInterval(() => clock.tick(), ms);
  };
  const stop = () => {
    if (id !== undefined) window.clearInterval(id);
    id = undefined;
  };
  const onVis = () => {
    if (document.hidden) stop();
    else {
      clock.tick(); // jump straight to the current sun, no replay
      start();
    }
  };
  document.addEventListener('visibilitychange', onVis);
  if (!document.hidden) start();
  return () => {
    stop();
    document.removeEventListener('visibilitychange', onVis);
  };
}
