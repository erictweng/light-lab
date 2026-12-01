/**
 * Frame-time meter + one-way quality step-down.
 * Measures requestAnimationFrame deltas (main-thread frame cadence). If the
 * average stays over budget for `holdMs`, quality drops one tier and never
 * climbs back mid-session (so it can't oscillate).
 */
export class FrameMeter {
  avg = 16.7;
  tier = 0;
  private samples: number[] = [];
  private overSince: number | null = null;

  constructor(
    private budgetMs = 20,
    private holdMs = 2000,
    private maxTier = 2,
    private onTier: (tier: number) => void = () => {},
  ) {}

  /** Feed one frame delta (ms) at time `now` (ms). */
  push(dt: number, now: number): void {
    if (dt <= 0 || dt > 250) return; // tab switch / debugger pauses aren't frames
    this.samples.push(dt);
    if (this.samples.length > 60) this.samples.shift();
    this.avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    if (this.samples.length < 30) return;
    if (this.avg > this.budgetMs) {
      this.overSince ??= now;
      if (now - this.overSince >= this.holdMs && this.tier < this.maxTier) {
        this.tier++;
        this.overSince = null;
        this.samples = [];
        this.onTier(this.tier);
      }
    } else {
      this.overSince = null;
    }
  }

  /** Fresh measurement after switching renderers (tier is kept). */
  reset(): void {
    this.samples = [];
    this.overSince = null;
  }
}
