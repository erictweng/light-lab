/**
 * The room-wall shadow rig: ONE description of the light, consumed by both
 * renderers (CSS and GLSL). If the two versions ever disagree, the bug is in
 * a renderer, never here.
 *
 * Mental model (from sunlit.place, rebuilt for a city room):
 *   - The window is out of frame. All you see is its light patch on the wall.
 *   - Everything between the window and the wall cuts shapes out of the patch:
 *     the steel window grid, the blind slats, a street tree outside, the plant.
 *   - Blur = distance. A shadow caster far from the wall (the tree) gives a
 *     soft shadow; one close to the wall (the plant) gives a crisp one.
 *   - Colour = multiply. The wall is painted fully lit; the light layer
 *     multiplies it down to shade everywhere the sun doesn't reach.
 */
import { sunPhase, type SunPhase, type SunPosition } from '../../lib/sun';

export type RGB = [number, number, number]; // 0..1 multipliers

export interface Knobs {
  /** Blind slat tilt in degrees: 0 = open, 80 = nearly shut. */
  tilt: number;
  /** Global softness multiplier for every shadow edge. */
  softness: number;
  /** How far the plant stands from the wall, in cm. */
  plantGap: number;
}

export const DEFAULT_KNOBS: Knobs = { tilt: 25, softness: 1, plantGap: 14 };

export interface Leaf {
  /** Patch-local centre in px (relative to patch centre, before skew/stretch). */
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number; // deg
  blur: number; // px (CSS blur std-dev)
  dur: number; // s, one sway cycle
  phase: number; // 0..1 of a cycle
  amp: number; // px sway
}

export interface Layout {
  W: number;
  H: number;
  tableTop: number; // px from top
  table: { left: number; width: number; slab: number };
  plant: { left: number; top: number; width: number; height: number };
  books: { left: number; top: number; width: number; height: number };
}

export interface Rig {
  phase: SunPhase;
  shade: RGB; // multiplier for wall in shade
  patchColor: RGB; // multiplier for wall in the light patch
  objects: RGB; // tint for the table, plant and books
  sun: number; // 0..1 strength of the patch
  patch: { cx: number; cy: number; w: number; h: number; skew: number; stretch: number; soft: number };
  bar: number; // steel window-grid bar thickness, px
  slats: { count: number; duty: number };
  leaves: Leaf[];
  plantShadow: { dx: number; dy: number; scale: number; blur: number; opacity: number };
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rad = (d: number) => (d * Math.PI) / 180;

/** The window faces south-west, so it catches the afternoon sun. */
export const WINDOW_FACING = 225;
/** Pixels per cm on the wall (for the plant-gap knob). */
const PX_PER_CM = 4;

export function layout(W: number, H: number): Layout {
  const tableTop = Math.round(H * 0.7);
  const tw = Math.min(W * 0.88, 1240);
  const ph = Math.min(H * 0.48, tableTop * 0.62, W * 0.62);
  const pw = ph / 2;
  const bw = Math.min(tw * 0.34, 300);
  const bh = bw * (150 / 320);
  return {
    W,
    H,
    tableTop,
    table: { left: (W - tw) / 2, width: tw, slab: Math.max(18, Math.min(42, H * 0.045)) },
    plant: { left: (W - tw) / 2 + tw * 0.27, top: tableTop - ph + ph * 0.02, width: pw, height: ph },
    books: { left: (W - tw) / 2 + tw * 0.64, top: tableTop - bh + 2, width: bw, height: bh },
  };
}

/** Deterministic pseudo-random (mulberry32) so CSS and GLSL get the same leaves. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_LEAVES = 24;

/** The street tree outside: leaf clusters in the upper corner of the window. */
export function makeLeaves(w: number, h: number, softness: number, count = MAX_LEAVES): Leaf[] {
  const r = rng(1201);
  const leaves: Leaf[] = [];
  for (let i = 0; i < count; i++) {
    // Clustered toward the top-right corner, where the tree's canopy reaches the window.
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const size = lerp(0.022, 0.05, r()) * w;
    leaves.push({
      x: w * 0.3 + Math.cos(a) * d * w * 0.26,
      y: -h * 0.36 + Math.sin(a) * d * h * 0.24,
      rx: size,
      ry: size * lerp(0.42, 0.62, r()),
      rot: lerp(-50, 50, r()),
      blur: lerp(4, 10, r()) * softness, // far away → soft
      dur: lerp(3, 6, r()),
      phase: r(),
      amp: lerp(3, 8, r()),
    });
  }
  return leaves;
}

export function rig(pos: SunPosition, L: Layout, knobs: Knobs): Rig {
  const phase = sunPhase(pos.elevation);
  const e = pos.elevation;
  const rel = ((pos.azimuth - WINDOW_FACING + 540) % 360) - 180; // sun vs window, -180..180
  const facing = clamp01(Math.cos(rad(rel)));
  const up = clamp01(e / 4);
  const night = phase === 'night';
  const twilight = phase === 'twilight';

  const warmth = clamp01(1 - (e - 2) / 20); // 1 at the horizon, 0 above ~22°
  const sunCol: RGB = mix([1, 0.975, 0.93], [1, 0.8, 0.6], warmth);
  const moonCol: RGB = [0.6, 0.66, 0.84];

  const dayShade: RGB = mix([0.7, 0.71, 0.76], [0.64, 0.58, 0.58], warmth);
  const nightShade: RGB = mix([0.2, 0.22, 0.32], [0.42, 0.42, 0.5], clamp01((e + 18) / 16));
  const shade = night || twilight ? nightShade : dayShade;

  const sun = night ? 0.32 : twilight ? 0 : up * (0.3 + 0.7 * facing);
  const light = night ? moonCol : sunCol;
  const patchColor = mix(shade, light, sun);
  const objects = mix(shade, light, 0.25 + 0.45 * sun);

  // Geometry: a higher sun drops the patch and squashes it; a side sun slides and slants it.
  const g = night || twilight ? 32 : Math.max(e, 1);
  const w = Math.min(L.W * 0.52, 640);
  const h = Math.min(L.H * 0.5, 520);
  const soft = lerp(9, 2.5, clamp01(g / 50)) * knobs.softness;

  // Plant shadow: light comes down through the window, so the shadow lands
  // below and to the side of the plant, further away the bigger the gap.
  const gapPx = knobs.plantGap * PX_PER_CM;
  const plantShadow = {
    dx: Math.max(-1, Math.min(1, Math.tan(rad(Math.max(-60, Math.min(60, rel)))))) * gapPx * -1,
    dy: Math.tan(rad(Math.min(g, 70))) * gapPx,
    scale: 1 + knobs.plantGap / 160,
    blur: (0.8 + knobs.plantGap * 0.22) * knobs.softness,
    opacity: 1,
  };

  return {
    phase,
    shade,
    patchColor,
    objects,
    sun,
    patch: {
      cx: L.W / 2 + (clamp01((rel + 90) / 180) - 0.5) * L.W * 0.55,
      cy: L.H * 0.34 + lerp(-0.1, 0.16, clamp01(g / 70)) * L.H,
      w,
      h,
      skew: Math.max(-32, Math.min(32, -rel * 0.38)),
      stretch: lerp(1.45, 0.72, clamp01(g / 70)),
      soft,
    },
    bar: Math.max(6, w * 0.016),
    slats: { count: 16, duty: Math.min(0.92, 0.1 + 0.85 * Math.sin(rad(knobs.tilt))) },
    leaves: makeLeaves(w, h, knobs.softness),
    plantShadow,
  };
}

/** Patch-local → screen. Same maths as CSS `transform: skewX(a) scaleY(s)` about the centre. */
export function patchToScreen(p: Rig['patch'], x: number, y: number): [number, number] {
  return [p.cx + x + Math.tan(rad(p.skew)) * p.stretch * y, p.cy + p.stretch * y];
}

/** Leaf sway offset at time t (s). CSS uses an ease-in-out keyframe; this is its cosine twin. */
export function sway(l: Leaf, t: number): [number, number] {
  const s = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / l.dur + l.phase));
  return [s * l.amp, s * l.amp * 0.4];
}

export const css = (c: RGB) => `rgb(${c.map((v) => Math.round(clamp01(v) * 255)).join(' ')})`;
