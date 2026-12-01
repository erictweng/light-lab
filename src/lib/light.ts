import { sunPhase, type SunPhase, type SunPosition } from './sun';

/**
 * Turns a sun position into the handful of numbers a wall needs.
 * Mental model for the window patch on the wall:
 *   - higher sun → the patch drops toward the floor and gets shorter
 *   - sun to the side → the patch slides and skews sideways
 *   - low sun → warmer (longer path through air scatters blue away), dimmer
 */
export interface WallLight {
  phase: SunPhase;
  /** 0..1 strength of direct sunlight on the wall. */
  sun: number;
  /** Light colour as [r,g,b] 0..255. */
  color: [number, number, number];
  /** Ambient wall tint as [r,g,b]. */
  ambient: [number, number, number];
  /** Patch offset as fractions of the viewport (centre-relative). */
  offsetX: number;
  offsetY: number;
  /** Skew in degrees (sun to the side → slanted patch). */
  skew: number;
  /** Vertical stretch of the patch. */
  stretch: number;
  /** Shadow edge softness in px (low sun → softer). */
  blur: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(lerp(v, b[i], t))) as [number, number, number];

const NOON: [number, number, number] = [255, 247, 232];
const GOLD: [number, number, number] = [255, 210, 158];
const MOON: [number, number, number] = [176, 196, 255];

/** The window faces this compass direction (south-west wall gets afternoon sun). */
export const WINDOW_FACING = 225;

export function wallLight(pos: SunPosition): WallLight {
  const phase = sunPhase(pos.elevation);
  const e = pos.elevation;

  // Direct sun only when the sun is up AND on the window's side of the house.
  const rel = ((pos.azimuth - WINDOW_FACING + 540) % 360) - 180; // -180..180
  const facing = clamp01(Math.cos((rel * Math.PI) / 180));
  const up = clamp01(e / 4); // fades in over the first 4° above the horizon
  const night = phase === 'night' || phase === 'twilight';

  const sun = night ? 0.18 * clamp01((-e - 4) / 6) : up * (0.35 + 0.65 * facing);
  const warmth = clamp01(1 - (e - 2) / 20); // 1 near horizon, 0 above ~22°
  const color = night ? MOON : mix(NOON, GOLD, warmth);

  const ambient = night
    ? mix([62, 66, 84], [92, 88, 96], clamp01((e + 18) / 18))
    : mix([222, 215, 204], [218, 198, 178], warmth); // the wall in shade: sunlit patch must read brighter

  const elevForGeom = night ? 30 : Math.max(e, 1);
  return {
    phase,
    sun,
    color,
    ambient,
    offsetX: clamp01((rel + 90) / 180) - 0.5,
    offsetY: lerp(-0.15, 0.25, clamp01(elevForGeom / 70)),
    skew: Math.max(-35, Math.min(35, -rel * 0.4)),
    stretch: lerp(1.6, 0.7, clamp01(elevForGeom / 70)),
    blur: lerp(14, 3, clamp01(elevForGeom / 50)),
  };
}
