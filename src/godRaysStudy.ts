import * as THREE from 'three';
import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { FrameMeter } from './lib/frameMeter';
import { mountSunControls } from './ui/sunControls';
import { LightCookie } from './three/cookie';
import { GodRays, qualityPlan } from './three/godRays';
import { buildLightRoom } from './three/lightRoom';
import { SoftShadows } from './three/softShadows';
import { AmbientOcclusion } from './three/ssao';
import { SunRig } from './three/sunRig';

const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new LabClock();
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const canvas = document.querySelector<HTMLCanvasElement>('#rays-canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const dpr = () => Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr());

const scene = new THREE.Scene();
const room = buildLightRoom();
scene.add(room.group);
const rig = new SunRig();
rig.focus.copy(room.center);
rig.attach(scene, renderer);
renderer.shadowMap.autoUpdate = false;

const camera = new THREE.PerspectiveCamera(room.camera.fov, 1, 0.05, 20000);
// Two views: into the room (the usual one), and from the back toward the window,
// where you look INTO the light, so forward scattering makes the shafts bright.
room.group.updateMatrixWorld();
const VIEWS = {
  window: { pos: room.group.localToWorld(new THREE.Vector3(1.55, 1.45, 2.0)), look: room.group.localToWorld(new THREE.Vector3(-0.35, 1.25, -2.3)) },
  room: { pos: room.camera.position.clone(), look: room.camera.target.clone() },
};
type View = keyof typeof VIEWS;

const cookie = new LightCookie(room);
cookie.setMode('cookie');
// Plain opening by default: no grid, blinds or leaves, and a blank backdrop instead
// of the sky, so the study is just the shafts. ?window brings the window back.
const showWindow = qs.has('window');
if (!showWindow) {
  for (const m of [...room.slats, ...room.bars]) {
    m.visible = false;
    m.castShadow = false;
  }
  cookie.uniforms.uCookieOn.value = 0; // nothing in the opening to stencil the light
  rig.sky.visible = false;
  scene.background = new THREE.Color(0xf4f1ec);
}
const soft = new SoftShadows(renderer, rig.sun, room.materials);
const clip = new THREE.Box3().setFromObject(room.group).expandByScalar(0.2);
const ao = new AmbientOcclusion(renderer, scene, camera, room.materials, clip);
const rays = new GodRays(renderer, scene, camera, rig.sun, cookie);

const knobs = {
  view: (qs.get('view') as View) in VIEWS ? (qs.get('view') as View) : ('window' as View),
  on: qs.get('rays') !== '0',
  haze: Number(qs.get('haze') ?? 0.25),
  strength: Number(qs.get('strength') ?? 1),
  raysOnly: qs.has('raysonly'),
  sway: !qs.has('still'),
};

const meterEl = document.querySelector<HTMLElement>('[data-meter]')!;
let plan = qualityPlan(0);
// ?lock keeps full quality (for screenshots in browsers without a GPU, where every frame is slow).
const meter = new FrameMeter(20, 2000, qs.has('lock') ? 0 : 2, (t) => {
  plan = qualityPlan(t);
  rig.setQuality(plan.shadowTier);
  ao.setQuality(plan.aoTier);
  resize();
});

function setView(v: View) {
  knobs.view = v;
  camera.position.copy(VIEWS[v].pos);
  camera.lookAt(VIEWS[v].look);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v));
}

const lightDir = new THREE.Vector3();
function update(timeS = 0) {
  rig.update(clock.time, { haze: knobs.haze });
  lightDir.copy(rig.sun.position).sub(rig.sun.target.position).normalize();
  room.setTilt(20);
  cookie.update(lightDir, { tilt: 20, leaves: 140, treeDist: 6, softness: 2, sway: knobs.sway && !reduced.matches }, timeS);
  soft.set('pcss', 2, plan.shadowTier);
  document.documentElement.dataset.phase = rig.state.phase === 'night' ? 'night' : 'day';
}

let drewRays = false;
function draw() {
  renderer.shadowMap.needsUpdate = true;
  ao.render(true, 0.9, false);
  drewRays = rays.render({ on: knobs.on && plan.rays, haze: knobs.haze, strength: knobs.strength, raysOnly: knobs.raysOnly }, rig.state.elevation);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? room.camera.fov + 16 : room.camera.fov;
  camera.updateProjectionMatrix();
  ao.resize();
  rays.resize();
}

let last = performance.now();
const t0 = last;
function frame(now: number) {
  meter.push(now - last, now);
  last = now;
  update(knobs.sway ? (now - t0) / 1000 : 0);
  draw();
  const why = !knobs.on ? 'off' : !plan.rays ? 'dropped for budget' : !drewRays ? 'sun down' : 'on';
  meterEl.textContent = `Rays ${why} · ${meter.avg.toFixed(1)} ms (${Math.round(1000 / meter.avg)} fps) · sun ${rig.state.elevation.toFixed(1)}°${meter.tier ? ` · quality −${meter.tier}` : ''}`;
  requestAnimationFrame(frame);
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view as View));
for (const input of document.querySelectorAll<HTMLInputElement>('[data-knob]')) {
  const k = input.dataset.knob as keyof typeof knobs;
  const out = document.querySelector<HTMLOutputElement>(`[data-out="${k}"]`);
  const fmt: Record<string, (v: number) => string> = {
    haze: (v) => `${Math.round(v * 100)}%`,
    strength: (v) => `×${v}`,
  };
  const show = () => out && (out.textContent = fmt[k]?.(Number(knobs[k])) ?? '');
  if (input.type === 'checkbox') input.checked = Boolean(knobs[k]);
  else input.value = String(knobs[k]);
  show();
  input.addEventListener('input', () => {
    (knobs as unknown as Record<string, number | boolean>)[k] = input.type === 'checkbox' ? input.checked : Number(input.value);
    show();
    meter.reset();
  });
}

/** Benchmark for the M5 gate: n frames back to back, GPU-synced. */
(window as unknown as { lightLabBench: (on: boolean, n?: number) => object }).lightLabBench = (on, n = 30) => {
  const prev = knobs.on;
  knobs.on = on;
  const gl = renderer.getContext();
  draw();
  gl.finish();
  const t = performance.now();
  for (let i = 0; i < n; i++) draw();
  gl.finish();
  const ms = (performance.now() - t) / n;
  knobs.on = prev;
  return { rays: on, msPerFrame: Number(ms.toFixed(2)) };
};
/** Test hook: force a quality tier (to show the budget drop order). */
(window as unknown as { lightLabTier: (t: number) => object }).lightLabTier = (t) => {
  plan = qualityPlan(t);
  return plan;
};

addEventListener('resize', resize);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
setView(knobs.view);
resize();
update();
requestAnimationFrame(frame);
