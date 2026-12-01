import * as THREE from 'three';
import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { FrameMeter } from './lib/frameMeter';
import { mountSunControls } from './ui/sunControls';
import { LightCookie, type CookieKnobs } from './three/cookie';
import { buildLightRoom } from './three/lightRoom';
import { SunRig } from './three/sunRig';

const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new LabClock();
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const canvas = document.querySelector<HTMLCanvasElement>('#cookie-canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const dpr = () => Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr());

const scene = new THREE.Scene();
const room = buildLightRoom();
scene.add(room.group);
const rig = new SunRig();
rig.focus.copy(room.center);
rig.attach(scene, renderer);
const cookie = new LightCookie(room);

const camera = new THREE.PerspectiveCamera(room.camera.fov, 1, 0.05, 20000);
camera.position.copy(room.camera.position);
camera.lookAt(room.camera.target);

type Mode = 'cookie' | 'geometry';
let mode: Mode = qs.get('mode') === 'geometry' ? 'geometry' : 'cookie';
const knobs: CookieKnobs & { haze: number } = {
  tilt: Number(qs.get('tilt') ?? 20),
  leaves: Number(qs.get('leaves') ?? 140),
  treeDist: Number(qs.get('dist') ?? 6),
  softness: Number(qs.get('soft') ?? 1),
  sway: !qs.has('still'),
  haze: 0.3,
};

const meterEl = document.querySelector<HTMLElement>('[data-meter]')!;
const meter = new FrameMeter(20, 2000, 2, (tier) => {
  rig.setQuality(tier);
  renderer.setPixelRatio(tier >= 1 ? 1 : dpr());
  resize();
});

const lightDir = new THREE.Vector3();
function update(timeS = 0) {
  rig.update(clock.time, { haze: knobs.haze });
  lightDir.copy(rig.sun.position).sub(rig.sun.target.position).normalize();
  room.setTilt(knobs.tilt);
  cookie.update(lightDir, { ...knobs, sway: knobs.sway && !reduced.matches }, timeS);
  document.documentElement.dataset.phase = rig.state.phase === 'night' ? 'night' : 'day';
}

function setMode(m: Mode) {
  mode = m;
  cookie.setMode(m);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  meter.reset();
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? room.camera.fov + 16 : room.camera.fov;
  camera.updateProjectionMatrix();
}

let last = performance.now();
const t0 = last;
let calls = 0;
function frame(now: number) {
  meter.push(now - last, now);
  last = now;
  update(knobs.sway ? (now - t0) / 1000 : 0);
  renderer.render(scene, camera);
  calls = renderer.info.render.calls;
  meterEl.textContent = `${mode === 'cookie' ? 'Cookie' : 'Geometry'} · ${meter.avg.toFixed(1)} ms (${Math.round(1000 / meter.avg)} fps) · ${calls} draw calls · slat shadow ${(cookie.duty * 100).toFixed(0)}% of pitch${meter.tier ? ` · quality −${meter.tier}` : ''}`;
  requestAnimationFrame(frame);
}

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode as Mode));
for (const input of document.querySelectorAll<HTMLInputElement>('[data-knob]')) {
  const k = input.dataset.knob as keyof typeof knobs;
  const out = document.querySelector<HTMLOutputElement>(`[data-out="${k}"]`);
  const fmt: Record<string, (v: number) => string> = {
    tilt: (v) => `${v}°`,
    leaves: (v) => (v ? String(v) : 'none'),
    treeDist: (v) => `${v} m`,
    softness: (v) => `×${v}`,
    haze: (v) => `${Math.round(v * 100)}%`,
  };
  const show = () => out && (out.textContent = fmt[k]?.(Number(knobs[k])) ?? '');
  if (input.type === 'checkbox') input.checked = Boolean(knobs[k]);
  else input.value = String(knobs[k]);
  show();
  input.addEventListener('input', () => {
    (knobs as unknown as Record<string, number | boolean>)[k] = input.type === 'checkbox' ? input.checked : Number(input.value);
    show();
  });
}

// Show the two cookie textures: this is literally what the sun shines through.
const prev = document.querySelector<HTMLElement>('[data-cookies]')!;
for (const [c, label] of [[cookie.blindsCanvas, 'window plane'], [cookie.leavesCanvas, 'canopy plane']] as const) {
  const fig = document.createElement('figure');
  c.setAttribute('aria-hidden', 'true');
  fig.append(c, Object.assign(document.createElement('figcaption'), { textContent: label }));
  prev.append(fig);
}

/**
 * Benchmark hook for the M3 gate: renders `n` frames back to back in a mode and
 * waits for the GPU (gl.finish) so the time covers the shadow pass + shading.
 */
(window as unknown as { lightLabBench: (m: Mode, n?: number) => object }).lightLabBench = (m, n = 60) => {
  const prevMode = mode;
  setMode(m);
  const gl = renderer.getContext();
  renderer.render(scene, camera);
  gl.finish();
  const t = performance.now();
  for (let i = 0; i < n; i++) renderer.render(scene, camera);
  gl.finish();
  const ms = (performance.now() - t) / n;
  const info = { mode: m, msPerFrame: Number(ms.toFixed(2)), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  setMode(prevMode);
  return info;
};

addEventListener('resize', resize);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
resize();
update();
setMode(mode);
requestAnimationFrame(frame);
