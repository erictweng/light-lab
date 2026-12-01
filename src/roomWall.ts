import './styles.css';
import './studies/roomWall/roomWall.css';
import { LabClock, startTicker } from './lib/clock';
import { DANVILLE } from './lib/danville';
import { FrameMeter } from './lib/frameMeter';
import { sunPosition } from './lib/sun';
import { mountSunControls } from './ui/sunControls';
import { CssLight } from './studies/roomWall/cssRenderer';
import { GlLight } from './studies/roomWall/glRenderer';
import { css, DEFAULT_KNOBS, layout, rig, type Knobs, type Layout, type Rig } from './studies/roomWall/rig';

const PLANT = '/assets/plant.svg';
const qs = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => qs.has('still') || reducedMotion.matches;

const clock = new LabClock();
// ?at=16:20 starts scrubbed at that Danville time (for links and side-by-side screenshots).
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));

const scene = document.querySelector<HTMLElement>('.rw-scene')!;
const cssLayer = new CssLight(document.querySelector<HTMLElement>('.rw-light-css')!, PLANT);
const glCanvas = document.querySelector<HTMLCanvasElement>('.rw-light-gl')!;
let gl: GlLight | null = null;
try {
  gl = new GlLight(glCanvas, PLANT);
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

/* ---------- objects: table, plant, books ---------- */
function placeObjects() {
  const set = (sel: string, s: Partial<CSSStyleDeclaration>) => Object.assign(document.querySelector<HTMLElement>(sel)!.style, s);
  const t = L.table;
  set('.rw-table-top', { left: `${t.left}px`, top: `${L.tableTop - 10}px`, width: `${t.width}px`, height: '12px' });
  set('.rw-table-slab', { left: `${t.left}px`, top: `${L.tableTop}px`, width: `${t.width}px`, height: `${t.slab}px` });
  const legTop = L.tableTop + t.slab - 2;
  const legW = Math.max(26, t.width * 0.035);
  set('.rw-leg-l', { left: `${t.left + t.width * 0.06}px`, top: `${legTop}px`, width: `${legW}px`, height: `${L.H - legTop}px` });
  set('.rw-leg-r', { left: `${t.left + t.width * 0.94 - legW}px`, top: `${legTop}px`, width: `${legW}px`, height: `${L.H - legTop}px` });
  set('.rw-under', { left: `${t.left}px`, top: `${L.tableTop + t.slab}px`, width: `${t.width}px`, height: `${Math.min(140, L.H * 0.12)}px` });
  const p = L.plant;
  set('.rw-plant', { left: `${p.left}px`, top: `${p.top}px`, width: `${p.width}px`, height: `${p.height}px` });
  const b = L.books;
  set('.rw-books', { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
}

function tintObjects(r: Rig) {
  // feColorMatrix multiplies each channel: the objects take the room's light colour.
  const [cr, cg, cb] = r.objects;
  document.querySelector('#rw-tint feColorMatrix')!.setAttribute(
    'values',
    `${cr} 0 0 0 0  0 ${cg} 0 0 0  0 0 ${cb} 0 0  0 0 0 1 0`,
  );
  scene.style.setProperty('--shade', css(r.shade));
}

/* ---------- render ---------- */
function update() {
  R = rig(sunPosition(clock.time, DANVILLE.lat, DANVILLE.lon), L, knobs);
  tintObjects(R);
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
  const show = () => (out.textContent = k === 'tilt' ? `${knobs.tilt}°` : k === 'plantGap' ? `${knobs.plantGap} cm` : `×${knobs.softness.toFixed(1)}`);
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
  placeObjects();
  update();
});
reducedMotion.addEventListener('change', update);
clock.subscribe(update);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
if (innerWidth < 640) document.querySelector('.rw-knobs')?.removeAttribute('open');
placeObjects();
setMode(mode);
requestAnimationFrame(frame);
