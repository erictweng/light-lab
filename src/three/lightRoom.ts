/**
 * The light room: a bare test room for lighting, nothing decorative.
 * Plain off-white walls, a grey floor, a south-west window with a steel grid
 * and venetian blinds (the light's shape), and three grey test primitives
 * (sphere, cube, cylinder) so shadows and shading have something to land on.
 * No textures, no props. When the real Room portfolio exists, the SunRig moves there.
 */
import * as THREE from 'three';

export interface LightRoom {
  group: THREE.Group;
  /** Shadow casters that make up the window's light shape (for cookie vs geometry). */
  slats: THREE.Mesh[];
  bars: THREE.Mesh[];
  /** Every surface that receives light (for shader patches like the light cookie). */
  receivers: THREE.MeshStandardMaterial[];
  /** Every material in the room (for shadow and AO patches). */
  materials: THREE.MeshStandardMaterial[];
  /** Blind slat tilt in degrees (0 = open, 80 = nearly shut). */
  setTilt(deg: number): void;
  /** Where the camera should sit/look, in world space. */
  camera: { position: THREE.Vector3; target: THREE.Vector3; fov: number };
  /** Close to the window, looking out and up at the sky (to see the sun path). */
  windowView: { position: THREE.Vector3; target: THREE.Vector3; fov: number };
  /** World-space centre of the room (for the sun's shadow camera). */
  center: THREE.Vector3;
}

export const ROOM = { W: 4.2, D: 4.6, H: 2.8 };
/** Window opening in room-local metres: width, sill and head heights, plane z, blinds. */
export const WINDOW = { width: 2.2, sill: 0.8, head: 2.4, z: -ROOM.D / 2, slats: 15, drop: 0.6, slatDepth: 0.05, bar: 0.045 };
/** The window's outward normal points south-west (compass 225°). */
export const WINDOW_AZIMUTH = 225;

const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

export function buildLightRoom(): LightRoom {
  const { W, D, H } = ROOM;
  const room = new THREE.Group();
  room.name = 'light-room';

  // Neutral, matte materials: the light is the only thing with colour.
  const wall = new THREE.MeshStandardMaterial({ color: 0xe9e6e1, roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xa8a6a2, roughness: 0.85 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xbdbab5, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.6 });
  const slatMat = new THREE.MeshStandardMaterial({ color: 0xe9e6e1, roughness: 0.8, side: THREE.DoubleSide });
  // Shell slabs cast shadows from their OUTER faces. By default three.js renders back
  // faces into the shadow map, i.e. the inner face of the ceiling, which sits exactly
  // where the walls meet it, so light leaked in as thin lines along every seam.
  wall.shadowSide = THREE.FrontSide;
  floorMat.shadowSide = THREE.FrontSide;

  // ---- shell. Solid slabs everywhere: a one-sided plane lets the sun leak through.
  const t = 0.18;
  room.add(box(W + 2 * t, t, D + 2 * t, floorMat, 0, -t / 2, 0)); // floor
  room.add(box(W + 2 * t, t, D + 2 * t, wall, 0, H + t / 2, 0)); // ceiling
  // Walls run through the floor and ceiling slabs and past each other at the corners:
  // overlapping solids leave no seam for the sun to sneak through.
  const HH = H + 2 * t;
  room.add(box(t, HH, D + 2 * t, wall, W / 2 + t / 2, H / 2, 0)); // +X
  room.add(box(t, HH, D + 2 * t, wall, -W / 2 - t / 2, H / 2, 0)); // -X
  room.add(box(W + 2 * t, HH, t, wall, 0, H / 2, D / 2 + t / 2)); // back

  // Window wall at z = -D/2: opening 2.2 m wide, sill 0.8 m, head 2.4 m
  const { width: ox, sill, head } = WINDOW;
  const wz = -D / 2 - t / 2;
  const side = (W - ox) / 2;
  room.add(box(side + t, HH, t, wall, -W / 2 + side / 2 - t / 2, H / 2, wz));
  room.add(box(side + t, HH, t, wall, W / 2 - side / 2 + t / 2, H / 2, wz));
  room.add(box(ox, sill + t, t, wall, 0, (sill - t) / 2, wz));
  room.add(box(ox, H - head + t, t, wall, 0, (head + H + t) / 2, wz));

  // Window grid: frame, two mullions, one transom (same layout as the 2D study)
  const bar = WINDOW.bar, oh = head - sill, gz = -D / 2 - 0.05;
  const bars: THREE.Mesh[] = [];
  for (const [w, h, x, y] of [
    [ox, bar, 0, sill + bar / 2],
    [ox, bar, 0, head - bar / 2],
    [bar, oh, -ox / 2 + bar / 2, (sill + head) / 2],
    [bar, oh, ox / 2 - bar / 2, (sill + head) / 2],
    [bar, oh, -ox / 6, (sill + head) / 2],
    [bar, oh, ox / 6, (sill + head) / 2],
    [ox, bar, 0, head - 0.32 * oh],
  ] as const) {
    const b = box(w, h, 0.05, steel, x, y, gz);
    bars.push(b);
    room.add(b);
  }

  // Venetian blinds over the top 60% of the window (M3 swaps these for a light cookie)
  const slats: THREE.Mesh[] = [];
  const n = WINDOW.slats, drop = oh * WINDOW.drop, pitch = drop / n;
  const slatGeo = new THREE.BoxGeometry(ox - 0.08, 0.006, WINDOW.slatDepth); // thicker than one shadow texel, or it sparkles
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(slatGeo, slatMat);
    s.position.set(0, head - 0.06 - i * pitch, -D / 2 + 0.06);
    s.castShadow = s.receiveShadow = true;
    slats.push(s);
    room.add(s);
  }
  // Head and bottom rails count as blind parts (they're in the cookie too).
  const headRail = box(ox - 0.04, 0.05, 0.07, slatMat, 0, head - 0.02, -D / 2 + 0.06);
  const bottomRail = box(ox - 0.06, 0.018, 0.055, slatMat, 0, head - 0.06 - n * pitch, -D / 2 + 0.06);
  slats.push(headRail, bottomRail);
  room.add(headRail, bottomRail);

  // ---- three grey test primitives on the floor: shadow direction, softness, shading
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 32), grey);
  sphere.position.set(-0.7, 0.32, 0.2);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), grey);
  cube.position.set(0.35, 0.275, -0.3);
  cube.rotation.y = 0.5;
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 40), grey);
  cyl.position.set(1.1, 0.55, 0.6);
  for (const m of [sphere, cube, cyl]) {
    m.castShadow = m.receiveShadow = true;
    room.add(m);
  }

  // Turn the room so the window faces south-west: local -Z → compass 225° (+135° about Y).
  room.rotation.y = THREE.MathUtils.degToRad(135);
  room.updateMatrixWorld(true);
  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(room.matrixWorld);

  return {
    group: room,
    slats,
    bars,
    receivers: [wall, floorMat, grey],
    materials: [wall, floorMat, grey, steel, slatMat],
    setTilt(deg: number) {
      const r = THREE.MathUtils.degToRad(deg);
      for (const s of slats.slice(0, n)) s.rotation.x = r;
    },
    camera: { position: toWorld(-1.9, 1.55, -1.75), target: toWorld(1.1, 0.75, 1.4), fov: 70 },
    windowView: { position: toWorld(0.0, 1.25, -1.2), target: toWorld(0.0, 4.2, -14), fov: 70 },
    center: toWorld(0, 1.2, -0.6),
  };
}
