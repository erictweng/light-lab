import { css, MAX_LEAVES, type Layout, type Rig } from './rig';

/**
 * CSS renderer: the light layer is plain DOM. A patch div in the light colour,
 * shade-coloured slats, window bars, leaf blobs and a plant-shaped mask on top,
 * each with its own blur(). The whole layer multiplies onto the wall.
 */
/** The renderer's own styles, injected once, so the same code works inside any host page. */
const STYLE = `
.rwc-patch{position:absolute;transform-origin:50% 50%;overflow:hidden}
.rwc-slats,.rwc-leaves{position:absolute;inset:0}
.rwc-frame{position:absolute;inset:0;border-style:solid}
.rwc-bar{position:absolute}
.rwc-leaf{position:absolute;border-radius:50%;animation:rwc-sway 4s ease-in-out infinite}
@keyframes rwc-sway{0%,100%{translate:0 0}50%{translate:var(--ax) var(--ay)}}
.rwc-still .rwc-leaf{animation-play-state:paused!important}
@media (prefers-reduced-motion: reduce){.rwc-leaf{animation-play-state:paused!important}}
.rwc-plant{position:absolute;transform-origin:50% 100%;-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}
`;
function injectStyle() {
  if (document.getElementById('rwc-style')) return;
  const st = document.createElement('style');
  st.id = 'rwc-style';
  st.textContent = STYLE;
  document.head.append(st);
}

export class CssLight {
  private patch: HTMLDivElement;
  private slats: HTMLDivElement;
  private bars: HTMLDivElement[];
  private leafHost: HTMLDivElement;
  private leaves: HTMLDivElement[] = [];
  private plant: HTMLDivElement | null = null;
  private leafKey = '';
  quality = 0;

  constructor(private host: HTMLElement, plantUrl?: string) {
    injectStyle();
    host.innerHTML = '';
    this.patch = el('div', 'rwc-patch');
    this.slats = el('div', 'rwc-slats');
    this.bars = [el('div', 'rwc-frame'), el('div', 'rwc-bar'), el('div', 'rwc-bar'), el('div', 'rwc-bar')];
    this.leafHost = el('div', 'rwc-leaves');
    this.patch.append(this.slats, ...this.bars, this.leafHost);
    host.append(this.patch);
    if (plantUrl) {
      this.plant = el('div', 'rwc-plant');
      this.plant.style.maskImage = this.plant.style.webkitMaskImage = `url("${plantUrl}")`;
      host.append(this.plant);
    }
  }

  set visible(v: boolean) {
    this.host.hidden = !v;
  }

  render(r: Rig, L: Layout): void {
    const shade = css(r.shade);
    this.host.style.background = shade;
    const p = r.patch;
    const s = this.patch.style;
    s.left = `${p.cx - p.w / 2}px`;
    s.top = `${p.cy - p.h / 2}px`;
    s.width = `${p.w}px`;
    s.height = `${p.h}px`;
    s.transform = `skewX(${p.skew}deg) scaleY(${p.stretch})`;
    s.background = css(r.patchColor);
    s.filter = `blur(${p.soft}px)`;

    const per = p.h / r.slats.count;
    const on = r.slats.duty * per;
    this.slats.style.background = `repeating-linear-gradient(to bottom, ${shade} 0 ${on}px, transparent ${on}px ${per}px)`;

    const [frame, v1, v2, t] = this.bars;
    frame.style.borderColor = shade;
    frame.style.borderWidth = `${r.bar}px`;
    for (const [b, x] of [[v1, p.w / 2 - p.w / 6], [v2, p.w / 2 + p.w / 6]] as const) {
      Object.assign(b.style, { left: `${x - r.bar / 2}px`, top: '0', width: `${r.bar}px`, height: '100%', background: shade });
    }
    Object.assign(t.style, { left: '0', top: `${p.h / 2 - 0.18 * p.h - r.bar / 2}px`, width: '100%', height: `${r.bar}px`, background: shade });

    // Leaves: rebuild only when their geometry changes (size/softness/quality), not every tick.
    const n = this.quality >= 1 ? Math.ceil(MAX_LEAVES / 2) : MAX_LEAVES;
    const key = `${p.w.toFixed(0)}x${p.h.toFixed(0)}:${r.leaves[0]?.blur.toFixed(2)}:${n}`;
    if (key !== this.leafKey) {
      this.leafKey = key;
      this.leafHost.innerHTML = '';
      this.leaves = r.leaves.slice(0, n).map((l) => {
        const d = el('div', 'rwc-leaf');
        Object.assign(d.style, {
          left: `${p.w / 2 + l.x - l.rx}px`,
          top: `${p.h / 2 + l.y - l.ry}px`,
          width: `${l.rx * 2}px`,
          height: `${l.ry * 2}px`,
          transform: `rotate(${l.rot}deg)`,
          filter: this.quality >= 1 ? 'none' : `blur(${l.blur}px)`,
          animationDuration: `${l.dur}s`,
          animationDelay: `${-l.phase * l.dur}s`,
        });
        d.style.setProperty('--ax', `${l.amp}px`);
        d.style.setProperty('--ay', `${l.amp * 0.4}px`);
        this.leafHost.append(d);
        return d;
      });
    }
    for (const d of this.leaves) {
      d.style.background = shade;
      d.style.animationPlayState = this.quality >= 2 ? 'paused' : '';
    }

    if (!this.plant) return;
    const pl = L.plant;
    const sh = r.plantShadow;
    Object.assign(this.plant.style, {
      left: `${pl.left}px`,
      top: `${pl.top}px`,
      width: `${pl.width}px`,
      height: `${pl.height}px`,
      background: shade,
      transform: `translate(${sh.dx}px, ${sh.dy}px) scale(${sh.scale})`,
      filter: `blur(${sh.blur}px)`,
    });
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}
