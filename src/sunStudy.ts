import * as THREE from 'three';
import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { FrameMeter } from './lib/frameMeter';
import { mountSunControls } from './ui/sunControls';
import { buildStandInRoom } from './three/standInRoom';
import { SunPath } from './three/sunPath';
import { SunRig } from './three/sunRig';

const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => qs.has('still') || reduced.matches;

const clock = new LabClock();
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const canvas = document.querySelector<HTMLCanvasElement>('#sun-canvas')!;
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  document.body.classList.add('no-webgl');
  document.querySelector('.sun-fallback')!.removeAttribute('hidden');
  throw new Error('WebGL unavailable: showing the CSS fallback link');
}
const dpr = () => Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr());

const scene = new THREE.Scene();
const room = buildStandInRoom();
scene.add(room.group);
const rig = new SunRig();
rig.focus.copy(room.center);
rig.attach(scene, renderer);
const path = new SunPath();
scene.add(path.group);

const camera = new THREE.PerspectiveCamera(room.camera.fov, 1, 0.05, 20000);
camera.position.copy(room.camera.position);
camera.lookAt(room.camera.target);

const knobs = { tilt: 25, haze: 0.3, path: true, view: false };
const meterEl = document.querySelector<HTMLElement>('[data-meter]')!;
const meter = new FrameMeter(20, 2000, 2, (tier) => {
  rig.setQuality(tier);
  renderer.setPixelRatio(tier >= 1 ? 1 : dpr());
  resize();
});

function placeCamera() {
  const v = knobs.view ? room.windowView : room.camera;
  camera.position.copy(v.position);
  camera.lookAt(v.target);
  resize();
}

function update() {
  room.setTilt(knobs.tilt);
  const s = rig.update(clock.time, { haze: knobs.haze });
  path.group.visible = knobs.path;
  path.update(clock.time, s.dir);
  document.documentElement.dataset.phase = s.phase === 'night' ? 'night' : 'day';
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // Phones in portrait: widen the view so the window and the desk both fit.
  const fov = knobs.view ? room.windowView.fov : room.camera.fov;
  camera.fov = camera.aspect < 0.8 ? fov + 16 : fov;
  camera.updateProjectionMatrix();
}

let last = performance.now();
const t0 = last;
function frame(now: number) {
  meter.push(now - last, now);
  last = now;
  room.tick(still() || meter.tier >= 2 ? 0 : (now - t0) / 1000);
  renderer.render(scene, camera);
  meterEl.textContent = `three.js · ${meter.avg.toFixed(1)} ms (${Math.round(1000 / meter.avg)} fps) · shadows ${rig.sun.shadow.mapSize.x}px${meter.tier ? ` · quality −${meter.tier}` : ''}`;
  requestAnimationFrame(frame);
}

for (const input of document.querySelectorAll<HTMLInputElement>('[data-knob]')) {
  const k = input.dataset.knob as keyof typeof knobs;
  const out = document.querySelector<HTMLOutputElement>(`[data-out="${k}"]`);
  const show = () => {
    if (!out) return;
    out.textContent = k === 'tilt' ? `${knobs.tilt}°` : k === 'haze' ? `${Math.round(knobs.haze * 100)}%` : '';
  };
  if (input.type === 'checkbox') input.checked = Boolean(knobs[k]);
  else input.value = String(knobs[k]);
  show();
  input.addEventListener('input', () => {
    (knobs as Record<string, number | boolean>)[k] = input.type === 'checkbox' ? input.checked : Number(input.value);
    show();
    if (k === 'view') placeCamera();
    update();
  });
}

addEventListener('resize', resize);
clock.subscribe(update);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
if (qs.has('window')) {
  knobs.view = true;
  document.querySelector<HTMLInputElement>('[data-knob="view"]')!.checked = true;
}
placeCamera();
update();
requestAnimationFrame(frame);
