import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { DANVILLE } from './lib/danville';
import { FrameMeter } from './lib/frameMeter';
import { sunPosition } from './lib/sun';
import { mountSunControls } from './ui/sunControls';
import { CssLight } from './studies/roomWall/cssRenderer';
import { GlLight } from './studies/roomWall/glRenderer';
import { DEFAULT_KNOBS, layout, rig, type Knobs, type Layout, type Rig } from './studies/roomWall/rig';

const qs = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => qs.has('still') || reducedMotion.matches;

const clock = new LabClock();
// ?at=16:20 starts scrubbed at that Danville time (for links and side-by-side screenshots).
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const scene = document.querySelector<HTMLElement>('.rw-scene')!;
const cssLayer = new CssLight(document.querySelector<HTMLElement>('.rw-light-css')!);
const glCanvas = document.querySelector<HTMLCanvasElement>('.rw-light-gl')!;
let gl: GlLight | null = null;
try {
  gl = new GlLight(glCanvas);
  if (!gl.ok) gl = null;
} catch (e) {
  console.warn('GLSL renderer failed, staying on CSS', e);
  gl = null;
}

type Mode = 'css' | 'gl';
let mode: Mode = qs.get('mode') === 'gl' && gl ? 'gl' : 'css';
const knobs: Knobs = { ...DEFAULT_KNOBS };
let L: Layout = layout(innerWidth, innerHeight);
let R: Rig;

const meterEl = document.querySelector<HTMLElement>('[data-meter]')!;
const meter = new FrameMeter(20, 2000, 2, (tier) => {
  cssLayer.quality = tier;
  if (gl) gl.quality = tier;
  update();
});

/* ---------- render ---------- */
function update() {
  R = rig(sunPosition(clock.time, DANVILLE.lat, DANVILLE.lon), L, knobs);
  document.documentElement.dataset.phase = R.phase === 'night' ? 'night' : 'day';
  if (mode === 'css') cssLayer.render(R, L);
  scene.classList.toggle('rwc-still', still() || cssLayer.quality >= 2);
}

function setMode(m: Mode) {
  mode = m;
  cssLayer.visible = m === 'css';
  if (gl) gl.visible = m === 'gl';
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  meter.reset();
  update();
}

let last = performance.now();
const t0 = last;
function frame(now: number) {
  meter.push(now - last, now);
  last = now;
  if (mode === 'gl' && gl) gl.render(R, L, still() || gl.quality >= 2 ? 0 : (now - t0) / 1000);
  meterEl.textContent = `${mode === 'css' ? 'CSS' : 'GLSL'} · ${meter.avg.toFixed(1)} ms (${Math.round(1000 / meter.avg)} fps)${meter.tier ? ` · quality −${meter.tier}` : ''}`;
  requestAnimationFrame(frame);
}

/* ---------- controls ---------- */
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
  if (b.dataset.mode === 'gl' && !gl) {
    b.disabled = true;
    b.title = 'WebGL2 is not available in this browser, so the CSS version is shown.';
  }
  b.addEventListener('click', () => setMode(b.dataset.mode as Mode));
}
for (const input of document.querySelectorAll<HTMLInputElement>('[data-knob]')) {
  const k = input.dataset.knob as keyof Knobs;
  const out = document.querySelector<HTMLOutputElement>(`[data-out="${k}"]`)!;
  const show = () => (out.textContent = k === 'tilt' ? `${knobs.tilt}°` : k === 'treeDist' ? `${knobs.treeDist} m` : `×${knobs.softness.toFixed(1)}`);
  input.value = String(knobs[k]);
  show();
  input.addEventListener('input', () => {
    knobs[k] = Number(input.value);
    show();
    update();
  });
}

addEventListener('resize', () => {
  L = layout(innerWidth, innerHeight);
  update();
});
reducedMotion.addEventListener('change', update);
clock.subscribe(update);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
setMode(mode);
requestAnimationFrame(frame);
