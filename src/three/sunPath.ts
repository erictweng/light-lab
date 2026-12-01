import * as THREE from 'three';
import { danvilleWallClock } from '../lib/danville';
import { sunPathPoints } from './sunRig';

const danvilleWallDay = (d: Date) => {
  const c = danvilleWallClock(d);
  return `${c.year}-${c.month}-${c.day}`;
};

/** Today's sun arc + a marker for "now": makes the sun maths visible in the sky. */
export class SunPath {
  readonly group = new THREE.Group();
  private line: THREE.Mesh;
  private marker: THREE.Mesh;
  private dayKey = '';

  constructor(private radius = 900) {
    // A thin tube rather than a GL line: lines are 1 px wide on most GPUs and vanish at 900 m.
    this.line = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0xff9a3d, fog: false }),
    );
    this.marker = new THREE.Mesh(
      new THREE.SphereGeometry(16, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xffc23d, fog: false }),
    );
    this.group.add(this.line, this.marker);
    this.group.name = 'sun-path';
  }

  update(date: Date, dir: THREE.Vector3): void {
    const key = danvilleWallDay(date);
    if (key !== this.dayKey) {
      this.dayKey = key;
      this.line.geometry.dispose();
      const pts = sunPathPoints(date, this.radius);
      this.line.geometry =
        pts.length > 1 ? new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 3.2, 6, false) : new THREE.BufferGeometry();
    }
    this.marker.position.copy(dir).multiplyScalar(this.radius);
    this.marker.visible = dir.y > -0.03;
  }
}
