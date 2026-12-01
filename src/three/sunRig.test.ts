import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DANVILLE } from '../lib/danville';
import { sunPosition } from '../lib/sun';
import { skyDirection, SunRig, sunPathPoints } from './sunRig';
import { WINDOW_AZIMUTH } from './lightRoom';

describe('SunRig', () => {
  it('skyDirection: +X east, -Z north, +Y up', () => {
    const n = skyDirection(0, 0), e = skyDirection(90, 0), s = skyDirection(180, 0), up = skyDirection(0, 90);
    expect(n.z).toBeCloseTo(-1);
    expect(e.x).toBeCloseTo(1);
    expect(s.z).toBeCloseTo(1);
    expect(up.y).toBeCloseTo(1);
  });

  it('the sun light points from the real Danville sun position', () => {
    const t = new Date('2026-12-01T20:00:00Z'); // noon
    const rig = new SunRig();
    const st = rig.update(t, { haze: 0.3 });
    const p = sunPosition(t, DANVILLE.lat, DANVILLE.lon);
    const toSun = rig.sun.position.clone().sub(rig.sun.target.position).normalize();
    expect(toSun.angleTo(skyDirection(p.azimuth, p.elevation))).toBeLessThan(1e-6);
    expect(st.phase).toBe('day');
    expect(rig.sun.intensity).toBeGreaterThan(2);
  });

  it('low sun is warmer, night uses the dim blue moon', () => {
    const rig = new SunRig();
    rig.update(new Date('2026-12-01T20:00:00Z'), { haze: 0.3 });
    const noon = rig.sun.color.clone();
    rig.update(new Date('2026-12-02T00:40:00Z'), { haze: 0.3 }); // ~4:40 PM, sun just up
    const late = rig.sun.color.clone();
    expect(late.b / late.r).toBeLessThan(noon.b / noon.r);
    rig.update(new Date('2026-12-02T06:00:00Z'), { haze: 0.3 }); // 10 PM
    expect(rig.sun.intensity).toBeLessThan(1); // moon: a fraction of the ~4 daytime sun
    expect(rig.sun.color.b).toBeGreaterThan(rig.sun.color.r);
  });

  it('haze thickens fog and weakens the sun', () => {
    const rig = new SunRig();
    rig.update(new Date('2026-12-01T20:00:00Z'), { haze: 0 });
    const clear = { fog: rig.fog.density, sun: rig.sun.intensity };
    rig.update(new Date('2026-12-01T20:00:00Z'), { haze: 1 });
    expect(rig.fog.density).toBeGreaterThan(clear.fog);
    expect(rig.sun.intensity).toBeLessThan(clear.sun);
  });

  it('exposure is higher at night than at noon', () => {
    const r = { toneMappingExposure: 1 } as unknown as THREE.WebGLRenderer;
    const rig = new SunRig();
    (rig as unknown as { renderer: THREE.WebGLRenderer }).renderer = r;
    rig.update(new Date('2026-12-01T20:00:00Z'), { haze: 0.3 });
    const noon = r.toneMappingExposure;
    rig.update(new Date('2026-12-02T06:00:00Z'), { haze: 0.3 });
    expect(r.toneMappingExposure).toBeGreaterThan(noon);
  });

  it("sun path is one continuous arc for Danville's day, rising in the SE and setting in the SW (Dec)", () => {
    const pts = sunPathPoints(new Date('2026-12-02T03:00:00Z'), 900); // 7 PM Dec 1 in Danville
    expect(pts.length).toBeGreaterThan(50);
    const az = (v: THREE.Vector3) => (Math.atan2(v.x, -v.z) * 180) / Math.PI + 360;
    expect(az(pts[0]) % 360).toBeGreaterThan(100);
    expect(az(pts[0]) % 360).toBeLessThan(130);
    expect(az(pts[pts.length - 1]) % 360).toBeGreaterThan(230);
    expect(az(pts[pts.length - 1]) % 360).toBeLessThan(260);
    for (let i = 1; i < pts.length; i++) expect(pts[i].distanceTo(pts[i - 1])).toBeLessThan(60);
  });

  it('the room rotation (+135° about Y) turns the window (local -Z) to face south-west', () => {
    const out = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(135));
    expect(out.angleTo(skyDirection(WINDOW_AZIMUTH, 0))).toBeLessThan(1e-9);
  });
});
