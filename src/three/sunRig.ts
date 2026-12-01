/**
 * Danville sun for three.js: ONE object that owns every light value.
 * Feed it a Date; it sets the sun light (direction, colour, intensity, shadows),
 * the sky dome, the hemisphere fill, the fog and the exposure together, so they
 * can never disagree. Framework-agnostic: plain three.js and the R3F wrapper
 * (./r3f.tsx) both drive this same class.
 *
 * World convention: +X = east, -Z = north, +Y = up. 1 unit = 1 metre.
 */
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { DANVILLE, danvilleInstantAt } from '../lib/danville';
import { sunPhase, sunPosition, type SunPhase } from '../lib/sun';

export interface SunOptions {
  /** 0..1: thin air → hazy (fog density, sky turbidity). */
  haze: number;
}

export interface SunState {
  elevation: number;
  azimuth: number;
  phase: SunPhase;
  /** Unit vector pointing from the scene toward the sun. */
  dir: THREE.Vector3;
}

/** Compass azimuth/elevation (degrees) → unit vector toward that point in the sky. */
export function skyDirection(azimuthDeg: number, elevationDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuthDeg);
  const e = THREE.MathUtils.degToRad(elevationDeg);
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

const clamp01 = THREE.MathUtils.clamp;
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const lerpColor = (a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number) =>
  new THREE.Color(a).lerp(new THREE.Color(b), clamp01(t, 0, 1));

/** Moon stand-in: fixed high in the south-east, so night has soft blue shadows. */
const MOON_DIR = skyDirection(150, 40);

export class SunRig {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd4ff, 0x8a7f72, 1);
  readonly sky = new Sky();
  readonly fog = new THREE.FogExp2(0xc8d4e2, 0.01);
  /** The shadow camera is centred here (put it on the room). */
  readonly focus = new THREE.Vector3();
  state: SunState = { elevation: 0, azimuth: 0, phase: 'day', dir: new THREE.Vector3(0, 1, 0) };
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private exposure = 0.6;

  constructor(opts: { shadowExtent?: number; shadowMapSize?: number } = {}) {
    const ext = opts.shadowExtent ?? 4.5; // just the room: smaller texels, crisper blinds
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(opts.shadowMapSize ?? 2048, opts.shadowMapSize ?? 2048);
    Object.assign(s.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 80 });
    // Small biases: big ones push the shadow off contact edges and light leaks into corners.
    s.shadow.bias = -0.0002;
    s.shadow.normalBias = 0.004;
    s.shadow.radius = 3;
    this.sky.scale.setScalar(5000);
    this.sky.name = 'danville-sky';
    const u = this.sky.material.uniforms;
    u.mieDirectionalG.value = 0.8;
  }

  attach(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    this.scene = scene;
    this.renderer = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.add(this.sun, this.sun.target, this.hemi, this.sky);
    scene.fog = this.fog;
  }

  detach(): void {
    if (!this.scene) return;
    this.scene.remove(this.sun, this.sun.target, this.hemi, this.sky);
    if (this.scene.fog === this.fog) this.scene.fog = null;
    this.scene = null;
    this.renderer = null;
  }

  /** Quality tier from the frame meter: 0 = full, 1 = 1024 shadows, 2 = 512 shadows. */
  setQuality(tier: number): void {
    const size = tier >= 2 ? 512 : tier >= 1 ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    }
  }

  update(date: Date, opts: SunOptions): SunState {
    const p = sunPosition(date, DANVILLE.lat, DANVILLE.lon);
    const phase = sunPhase(p.elevation);
    const e = p.elevation;
    const dir = skyDirection(p.azimuth, e);
    const haze = clamp01(opts.haze, 0, 1);

    const day = smooth(-4, 6, e); // 0 at night → 1 once the sun is clear of the horizon
    const warmth = clamp01(1 - (e - 2) / 22, 0, 1);
    const night = 1 - smooth(-12, -2, e);

    // Sun (or moon at night) — one directional light, so shadows never double up.
    const above = smooth(-1, 3, e);
    const useMoon = above < 0.05;
    const lightDir = useMoon ? MOON_DIR : dir;
    this.sun.position.copy(this.focus).addScaledVector(lightDir, 30);
    this.sun.target.position.copy(this.focus);
    this.sun.color = useMoon ? new THREE.Color(0x9fb4ff) : lerpColor(0xfff3e2, 0xff9a52, warmth);
    this.sun.intensity = useMoon ? 0.8 * night : 4.2 * above * (1 - 0.35 * haze);

    // Sky fill: blue by day, amber at golden hour, navy at night.
    const skyCol = lerpColor(lerpColor(0x4a5c9a, 0xf3c9a8, smooth(-8, 0, e)), 0xc4d6f5, smooth(4, 20, e));
    this.hemi.color = skyCol;
    this.hemi.groundColor = lerpColor(0x3a3c48, 0x9a9895, day); // bounce off the grey floor
    this.hemi.intensity = 0.9 + 1.45 * smooth(-10, 8, e); // light bouncing in from the sky and the street

    // Sky dome (Preetham). It handles the colour of the light; we only tune the air.
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(useMoon ? skyDirection(p.azimuth, e) : dir);
    u.turbidity.value = 2 + 8 * haze;
    u.rayleigh.value = 1 + 1.5 * warmth * day + 0.5 * night;
    u.mieCoefficient.value = 0.003 + 0.012 * haze;

    // Fog = the same air the sky is made of (thicker with haze).
    this.fog.color = lerpColor(lerpColor(0x0b0e18, 0xe9a774, smooth(-8, 1, e)), 0xc9d6e4, smooth(5, 25, e));
    this.fog.density = 0.002 + 0.02 * haze;

    // Exposure: the eye adapts — brighter at night, darker at noon.
    this.exposure = THREE.MathUtils.lerp(1.7, 0.72, smooth(-10, 25, e));
    if (this.renderer) this.renderer.toneMappingExposure = this.exposure;

    this.state = { elevation: e, azimuth: p.azimuth, phase, dir };
    return this.state;
  }
}

/** Points along today's sun path in Danville (every 10 min, above the horizon). */
export function sunPathPoints(day: Date, radius: number): THREE.Vector3[] {
  // Walk Danville's own calendar day (not the UTC day, which splits the arc in two).
  const pts: THREE.Vector3[] = [];
  const start = danvilleInstantAt(day, 0).getTime();
  for (let m = 0; m <= 24 * 60; m += 10) {
    const p = sunPosition(new Date(start + m * 60000), DANVILLE.lat, DANVILLE.lon);
    if (p.elevation > -1) pts.push(skyDirection(p.azimuth, p.elevation).multiplyScalar(radius));
  }
  return pts;
}
