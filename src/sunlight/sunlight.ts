/**
 * Light Lab sunlight layer: drop the Danville sun into any page.
 *
 *   <script src="https://light-lab-tan.vercel.app/lib/sunlight.js" defer></script>
 *
 * - Sits BEHIND the page (fixed, z-index -1, pointer-events: none), so it never
 *   blocks clicks and never sits on top of text.
 * - Light pages: a faint shade map multiplies the background.
 *   Dark pages: a faint light patch is added (screen) to the background.
 * - `intensity` caps how far the background can move (default 0.12), which keeps
 *   text contrast at WCAG AA or better (see contrast.test.ts).
 */
import { LabClock, startTicker } from '../lib/clock';
import { DANVILLE } from '../lib/danville';
import { sunPosition } from '../lib/sun';
import { CssLight } from '../studies/roomWall/cssRenderer';
import { DEFAULT_KNOBS, layout, rig, type RGB, type Rig } from '../studies/roomWall/rig';

export interface SunlightOptions {
  intensity?: number; // 0..0.3, default 0.12
  zIndex?: number; // default -1
  quality?: 'auto' | 'low';
  /** Force a blend; by default it follows the page background's lightness. */
  tone?: 'auto' | 'light' | 'dark';
  /** Class added to <html> while mounted, so hosts can let section backgrounds show the layer. */
  htmlClass?: string;
}

export function luminance([r, g, b]: RGB): number {
  const f = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Recolour the rig for a host page: what the layer may do to the background, at most `k`. */
export function hostColors(r: Rig, tone: 'light' | 'dark', k: number): { base: RGB; patch: RGB } {
  if (tone === 'dark') {
    // screen: black = no change; the patch adds at most k of the light colour.
    const s = Math.min(1, r.sun / 0.7);
    return { base: [0, 0, 0], patch: r.patchColor.map((c) => c * k * s) as RGB };
  }
  // multiply: white = no change; shade darkens by at most k.
  const lift = (c: RGB) => c.map((v) => 1 - k * (1 - v)) as RGB;
  return { base: lift(r.shade), patch: lift(r.patchColor) };
}

function pageTone(): 'light' | 'dark' {
  const pick = (el: Element) => getComputedStyle(el).backgroundColor;
  let c = pick(document.body);
  if (/rgba\(.*,\s*0\)$/.test(c) || c === 'transparent') c = pick(document.documentElement);
  const m = c.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255];
  return luminance([m[0] / 255, m[1] / 255, m[2] / 255]) < 0.2 ? 'dark' : 'light';
}

export function mountSunlight(opts: SunlightOptions = {}): () => void {
  const k = Math.max(0, Math.min(0.3, opts.intensity ?? 0.12));
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.dataset.lightLab = 'sunlight';
  Object.assign(host.style, {
    position: 'fixed',
    inset: '0',
    zIndex: String(opts.zIndex ?? -1),
    pointerEvents: 'none',
    overflow: 'hidden',
    willChange: 'transform',
  });
  document.body.prepend(host);
  const htmlClass = opts.htmlClass ?? 'll-sunlight';
  document.documentElement.classList.add(htmlClass);

  const light = new CssLight(host);
  if (opts.quality === 'low') light.quality = 1;
  const clock = new LabClock();
  let tone: 'light' | 'dark' = 'light';

  const draw = () => {
    tone = opts.tone && opts.tone !== 'auto' ? opts.tone : pageTone();
    host.style.mixBlendMode = tone === 'dark' ? 'screen' : 'multiply';
    const L = layout(innerWidth, innerHeight);
    const r = rig(sunPosition(clock.time, DANVILLE.lat, DANVILLE.lon), L, DEFAULT_KNOBS);
    const c = hostColors(r, tone, k);
    light.render({ ...r, shade: c.base, patchColor: c.patch }, L);
  };
  const unsub = clock.subscribe(draw);
  const stopTicker = startTicker(clock, 30_000);
  addEventListener('resize', draw);
  // Theme toggles (class or data-theme on <html>) flip the blend.
  // Re-check after the host's colour transition settles (most sites fade the background).
  const mo = new MutationObserver(() => {
    requestAnimationFrame(draw);
    setTimeout(draw, 450);
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  const onTe = (e: TransitionEvent) => {
    if (e.target === document.body || e.target === document.documentElement) draw();
  };
  document.addEventListener('transitionend', onTe);
  draw();

  return () => {
    unsub();
    stopTicker();
    mo.disconnect();
    document.removeEventListener('transitionend', onTe);
    removeEventListener('resize', draw);
    host.remove();
    document.documentElement.classList.remove(htmlClass);
  };
}
