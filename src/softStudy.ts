import * as THREE from 'three';
import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { FrameMeter } from './lib/frameMeter';
import { mountSunControls } from './ui/sunControls';
import { LightCookie } from './three/cookie';
import { buildLightRoom } from './three/lightRoom';
import { SoftShadows, type ShadowMode } from './three/softShadows';
import { AmbientOcclusion } from './three/ssao';
import { SunRig } from './three/sunRig';

const qs = new URLSearchParams(location.search);
const clock = new LabClock();
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const canvas = document.querySelector<HTMLCanvasElement>('#soft-canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const dpr = () => Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr());

const scene = new THREE.Scene();
const room = buildLightRoom();
scene.add(room.group);
const rig = new SunRig();
rig.focus.copy(room.center);
rig.attach(scene, renderer);
renderer.shadowMap.autoUpdate = false; // the AO pass must not re-render the shadow map

const camera = new THREE.PerspectiveCamera(room.camera.fov, 1, 0.05, 20000);
camera.position.copy(room.camera.position);
camera.lookAt(room.camera.target);

const cookie = new LightCookie(room);
cookie.setMode('cookie'); // blinds come from the cookie, not from slats in the shadow map
const soft = new SoftShadows(renderer, rig.sun, room.materials);
const clip = new THREE.Box3().setFromObject(room.group).expandByScalar(0.2);
const ao = new AmbientOcclusion(renderer, scene, camera, room.materials, clip);

const knobs = {
  shadow: (qs.get('shadow') as ShadowMode) || 'pcss',
  sunSize: Number(qs.get('sun') ?? 2),
  ao: qs.get('ao') !== '0',
  aoIntensity: Number(qs.get('aoi') ?? 0.9),
  aoRadius: Number(qs.get('aor') ?? 0.35),
  aoView: qs.has('aoview'),
};

const meterEl = document.querySelector<HTMLElement>('[data-meter]')!;
let tier = 0;
const meter = new FrameMeter(20, 2000, 2, (t) => {
  tier = t;
  rig.setQuality(t);
  ao.setQuality(t);
  renderer.setPixelRatio(t >= 1 ? 1 : dpr());
  resize();
});

const lightDir = new THREE.Vector3();
function update() {
  rig.update(clock.time, { haze: 0.3 });
  lightDir.copy(rig.sun.position).sub(rig.sun.target.position).normalize();
  room.setTilt(20);
  // One sun, one size: the cookie's blur and the shadow-map penumbra use the same knob.
  cookie.update(lightDir, { tilt: 20, leaves: 140, treeDist: 6, softness: knobs.sunSize, sway: false }, 0);
  soft.set(knobs.shadow, knobs.sunSize, tier);
  ao.setRadius(knobs.aoRadius);
  document.documentElement.dataset.phase = rig.state.phase === 'night' ? 'night' : 'day';
}

function draw() {
  renderer.shadowMap.needsUpdate = true;
  ao.render(knobs.ao, knobs.aoIntensity, knobs.aoView);
  renderer.render(scene, camera);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? room.camera.fov + 16 : room.camera.fov;
  camera.updateProjectionMatrix();
  ao.resize();
}

let last = performance.now();
function frame(now: number) {
  meter.push(now - last, now);
  last = now;
  draw();
  meterEl.textContent = `${knobs.shadow.toUpperCase()}${knobs.ao ? ' + AO' : ''} · ${meter.avg.toFixed(1)} ms (${Math.round(1000 / meter.avg)} fps)${tier ? ` · quality −${tier}` : ''}`;
  requestAnimationFrame(frame);
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-shadow]')) {
  b.addEventListener('click', () => {
    knobs.shadow = b.dataset.shadow as ShadowMode;
    for (const o of document.querySelectorAll<HTMLButtonElement>('[data-shadow]')) o.setAttribute('aria-pressed', String(o === b));
    meter.reset();
    update();
  });
  b.setAttribute('aria-pressed', String(b.dataset.shadow === knobs.shadow));
}
for (const input of document.querySelectorAll<HTMLInputElement>('[data-knob]')) {
  const k = input.dataset.knob as keyof typeof knobs;
  const out = document.querySelector<HTMLOutputElement>(`[data-out="${k}"]`);
  const fmt: Record<string, (v: number) => string> = {
    sunSize: (v) => (v === 1 ? '×1 (real sun)' : `×${v}`),
    aoIntensity: (v) => `${Math.round(v * 100)}%`,
    aoRadius: (v) => `${Math.round(v * 100)} cm`,
  };
  const show = () => out && (out.textContent = fmt[k]?.(Number(knobs[k])) ?? '');
  if (input.type === 'checkbox') input.checked = Boolean(knobs[k]);
  else input.value = String(knobs[k]);
  show();
  input.addEventListener('input', () => {
    (knobs as unknown as Record<string, number | boolean>)[k] = input.type === 'checkbox' ? input.checked : Number(input.value);
    show();
    update();
  });
}

/** Benchmark for the M4 gate: n frames back to back, GPU-synced. */
(window as unknown as { lightLabBench: (cfg: { shadow: ShadowMode; ao: boolean }, n?: number) => object }).lightLabBench = (cfg, n = 40) => {
  const prev = { shadow: knobs.shadow, ao: knobs.ao };
  Object.assign(knobs, cfg);
  update();
  const gl = renderer.getContext();
  draw();
  gl.finish();
  const t = performance.now();
  for (let i = 0; i < n; i++) draw();
  gl.finish();
  const ms = (performance.now() - t) / n;
  Object.assign(knobs, prev);
  update();
  return { ...cfg, msPerFrame: Number(ms.toFixed(2)) };
};

addEventListener('resize', resize);
clock.subscribe(() => update());
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
resize();
update();
requestAnimationFrame(frame);
