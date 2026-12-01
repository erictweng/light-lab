/**
 * Light-cookie maths, shared by the shader (mirrored in GLSL) and the tests.
 * Room-local coordinates: window in the plane z = WINDOW.z, room on the +z side,
 * y up, metres. `L` is the unit vector from a point TOWARD the light.
 */
import { rng } from '../studies/roomWall/rig';

export interface Vec3 { x: number; y: number; z: number }

/** The sun is ~0.53° wide, so every shadow edge blurs by distance × tan(0.53°). */
export const SUN_ANGULAR_DIAMETER_DEG = 0.53;
export const PENUMBRA_PER_METRE = Math.tan((SUN_ANGULAR_DIAMETER_DEG * Math.PI) / 180);

/** Where the ray from p toward the light crosses the plane z = planeZ (null if it doesn't). */
export function hitPlane(p: Vec3, L: Vec3, planeZ: number): { x: number; y: number; t: number } | null {
  if (L.z >= -1e-6) return null; // light isn't on the window side
  const t = (planeZ - p.z) / L.z;
  if (t <= 0) return null;
  return { x: p.x + L.x * t, y: p.y + L.y * t, t };
}

/** Penumbra width (m) of an edge `t` metres from the receiver, times an artistic softness. */
export const penumbra = (t: number, softness = 1) => t * PENUMBRA_PER_METRE * softness;

/**
 * Fraction of each slat pitch that is shadow on the window plane.
 * A slat is a strip of depth `depth` tilted by `tiltDeg`. Seen along the light,
 * its vertical shadow is depth·|sin(tilt) + cos(tilt)·tan(profile)|, where the
 * profile angle is how steeply the light comes down through the window.
 * So even fully open blinds (tilt 0) throw wider stripes when the sun is high.
 */
export function slatDuty(tiltDeg: number, L: Vec3, depth: number, pitch: number, thickness = 0.006): number {
  const tilt = (tiltDeg * Math.PI) / 180;
  const tanProfile = L.y / Math.max(1e-4, -L.z);
  const shadow = depth * Math.abs(Math.sin(tilt) + Math.cos(tilt) * tanProfile) + thickness;
  return Math.min(1, shadow / pitch);
}

export interface CanopyLeaf { x: number; y: number; rx: number; ry: number; rot: number }

/** The canopy outside, in metres on its own plane: x across the window, y up. Seeded. */
export const CANOPY = { halfWidth: 4, bottom: 0.5, height: 9 };
export function canopyLeaves(count: number): CanopyLeaf[] {
  const r = rng(4242);
  const out: CanopyLeaf[] = [];
  for (let i = 0; i < count; i++) {
    // Clustered into a few branches so the light breaks into dapples, not noise.
    // Branches spread over the canopy's height, so low winter sun and high summer sun both catch leaves.
    const branch = Math.floor(r() * 7);
    const bx = -2.8 + (branch % 4) * 1.8 + (branch > 3 ? 0.9 : 0), by = branch > 3 ? 5.6 : 2.8 + Math.sin(branch * 1.7) * 0.6;
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.25;
    const size = 0.16 + r() * 0.22;
    out.push({ x: bx + Math.cos(a) * d * 1.3, y: by + Math.sin(a) * d, rx: size, ry: size * (0.45 + r() * 0.2), rot: r() * Math.PI });
  }
  return out;
}
