import { describe, expect, it } from 'vitest';
import { DEFAULT_KNOBS, layout, makeLeaves, patchToScreen, rig, sway } from './rig';

const pos = (elevation: number, azimuth: number) => ({ elevation, azimuth, declination: 0, equationOfTime: 0 });
const L = layout(1440, 900);

describe('room-wall rig', () => {
  it('leaves are identical for both renderers (seeded)', () => {
    expect(makeLeaves(600, 450, 1)).toEqual(makeLeaves(600, 450, 1));
  });
  it('closing the blinds widens the slat shadows', () => {
    const open = rig(pos(20, 225), L, { ...DEFAULT_KNOBS, tilt: 0 });
    const shut = rig(pos(20, 225), L, { ...DEFAULT_KNOBS, tilt: 80 });
    expect(shut.slats.duty).toBeGreaterThan(open.slats.duty);
  });
  it('blur = distance: a plant further from the wall casts a softer, bigger shadow', () => {
    const near = rig(pos(20, 225), L, { ...DEFAULT_KNOBS, plantGap: 2 });
    const far = rig(pos(20, 225), L, { ...DEFAULT_KNOBS, plantGap: 60 });
    expect(far.plantShadow.blur).toBeGreaterThan(near.plantShadow.blur);
    expect(far.plantShadow.scale).toBeGreaterThan(near.plantShadow.scale);
  });
  it('higher sun → patch lower on the wall and squashed', () => {
    const low = rig(pos(5, 225), L, DEFAULT_KNOBS);
    const high = rig(pos(60, 225), L, DEFAULT_KNOBS);
    expect(high.patch.cy).toBeGreaterThan(low.patch.cy);
    expect(high.patch.stretch).toBeLessThan(low.patch.stretch);
  });
  it('no sun patch in twilight; faint moon patch at night', () => {
    expect(rig(pos(-3, 250), L, DEFAULT_KNOBS).sun).toBe(0);
    const n = rig(pos(-30, 0), L, DEFAULT_KNOBS);
    expect(n.sun).toBeGreaterThan(0);
    expect(n.sun).toBeLessThan(0.5);
  });
  it('patchToScreen matches CSS skewX∘scaleY about the centre', () => {
    const p = { cx: 100, cy: 200, w: 50, h: 40, skew: 45, stretch: 2, soft: 0 };
    expect(patchToScreen(p, 0, 0)).toEqual([100, 200]);
    const [x, y] = patchToScreen(p, 0, 10);
    expect(y).toBe(220);
    expect(x).toBeCloseTo(120, 6);
  });
  it('sway starts at rest and peaks at half a cycle', () => {
    const l = { x: 0, y: 0, rx: 1, ry: 1, rot: 0, blur: 0, dur: 4, phase: 0, amp: 10 };
    expect(sway(l, 0)[0]).toBeCloseTo(0);
    expect(sway(l, 2)[0]).toBeCloseTo(10);
  });
  it('phone layout keeps the plant above the table and on screen', () => {
    const P = layout(390, 844);
    expect(P.plant.top).toBeGreaterThan(0);
    expect(P.plant.left + P.plant.width).toBeLessThan(390);
    expect(P.books.left + P.books.width).toBeLessThan(390);
  });
});
