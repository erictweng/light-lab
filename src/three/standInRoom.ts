/**
 * The stand-in room: the M1 city room, now in 3D. A concrete loft room with a
 * south-west steel-grid window, venetian blinds, an oak table on hairpin legs,
 * a snake plant, books and a mug, a street tree outside and a fogged skyline.
 * Everything is built in code; textures reuse the M1 SVG assets.
 * When the real Room portfolio exists, the SunRig moves there and this goes away.
 */
import * as THREE from 'three';

export interface StandInRoom {
  group: THREE.Group;
  /** Blind slat tilt in degrees (0 = open, 80 = nearly shut). */
  setTilt(deg: number): void;
  /** Street-tree sway; t in seconds (pass a constant to freeze). */
  tick(t: number): void;
  /** Where the camera should sit/look, in world space. */
  camera: { position: THREE.Vector3; target: THREE.Vector3; fov: number };
  /** Close to the glass, looking out and up at the sky (to see the sun path). */
  windowView: { position: THREE.Vector3; target: THREE.Vector3; fov: number };
  /** World-space centre of the room (for the sun's shadow camera). */
  center: THREE.Vector3;
}

export const ROOM = { W: 4.2, D: 4.6, H: 2.8 };
/** The window's outward normal points south-west (compass 225°), like M1. */
export const WINDOW_AZIMUTH = 225;

function svgTexture(url: string, repeat: [number, number], srgb = true): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

export function buildStandInRoom(assetBase = '/assets/'): StandInRoom {
  const { W, D, H } = ROOM;
  const room = new THREE.Group();
  room.name = 'stand-in-room';

  const concrete = new THREE.MeshStandardMaterial({ color: 0xe6e0d6, roughness: 0.92, map: svgTexture(`${assetBase}concrete.svg`, [2, 1]) });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8d8a85, roughness: 0.55, metalness: 0.0, map: svgTexture(`${assetBase}concrete.svg`, [3, 3]) });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xd9d5ce, roughness: 0.95 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.45, metalness: 0.6 });
  const slatMat = new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.6, side: THREE.DoubleSide });
  const oak = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, map: svgTexture(`${assetBase}oak-grain.svg`, [1, 1]) });
  const oakEdge = new THREE.MeshStandardMaterial({ color: 0x8e5f37, roughness: 0.6 });

  // ---- shell: floor, ceiling, three walls, and the window wall built around its opening
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const t = 0.18; // wall thickness
  // The ceiling is a solid slab that casts shadows; a plane would let the sun leak through.
  const ceil = box(W + 2 * t, t, D + 2 * t, ceilMat, 0, H + t / 2, 0);
  room.add(floor, ceil);
  room.add(box(t, H, D + 2 * t, concrete, W / 2 + t / 2, H / 2, 0)); // +X: desk wall
  room.add(box(t, H, D + 2 * t, concrete, -W / 2 - t / 2, H / 2, 0)); // -X
  room.add(box(W, H, t, concrete, 0, H / 2, D / 2 + t / 2)); // back wall

  // Window wall at z = -D/2 with an opening 2.2 m wide, sill 0.8 m, head 2.4 m
  const ox = 2.2, sill = 0.8, head = 2.4, wz = -D / 2 - t / 2;
  const side = (W - ox) / 2;
  room.add(box(side, H, t, concrete, -W / 2 + side / 2, H / 2, wz));
  room.add(box(side, H, t, concrete, W / 2 - side / 2, H / 2, wz));
  room.add(box(ox, sill, t, concrete, 0, sill / 2, wz));
  room.add(box(ox, H - head, t, concrete, 0, (head + H) / 2, wz));

  // Steel grid: frame, two mullions, one transom (same layout as the M1 patch)
  const bar = 0.045, oh = head - sill, gz = -D / 2 - 0.05;
  for (const [w, h, x, y] of [
    [ox, bar, 0, sill + bar / 2],
    [ox, bar, 0, head - bar / 2],
    [bar, oh, -ox / 2 + bar / 2, (sill + head) / 2],
    [bar, oh, ox / 2 - bar / 2, (sill + head) / 2],
    [bar, oh, -ox / 6, (sill + head) / 2],
    [bar, oh, ox / 6, (sill + head) / 2],
    [ox, bar, 0, head - 0.32 * oh],
  ] as const)
    room.add(box(w, h, 0.05, steel, x, y, gz));

  // Venetian blinds, pulled down over the top 60% of the window: real slats that
  // cast real shadows (M3 swaps these for a light cookie). The clear bottom shows the sky.
  const slats: THREE.Mesh[] = [];
  const n = 15, drop = oh * 0.6, pitch = drop / n;
  const slatGeo = new THREE.BoxGeometry(ox - 0.08, 0.003, 0.05);
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(slatGeo, slatMat);
    s.position.set(0, head - 0.06 - i * pitch, -D / 2 + 0.06);
    s.castShadow = s.receiveShadow = true;
    slats.push(s);
    room.add(s);
  }
  room.add(box(ox - 0.04, 0.05, 0.07, slatMat, 0, head - 0.02, -D / 2 + 0.06)); // head rail
  room.add(box(ox - 0.06, 0.018, 0.055, slatMat, 0, head - 0.06 - n * pitch, -D / 2 + 0.06)); // bottom rail

  // ---- table on the desk wall: oak top, black hairpin legs
  const tl = 1.8, td = 0.72, th = 0.74, tx = W / 2 - td / 2 - 0.02, tz = -0.2;
  const top = box(td, 0.04, tl, oak, tx, th, tz);
  room.add(top);
  room.add(box(td + 0.002, 0.036, tl + 0.002, oakEdge, tx, th - 0.002, tz)); // end grain edge
  const rod = new THREE.CylinderGeometry(0.006, 0.006, 1, 8);
  for (const zEnd of [tz - tl / 2 + 0.12, tz + tl / 2 - 0.12]) {
    for (const xEnd of [tx - td / 2 + 0.1, tx + td / 2 - 0.1]) {
      for (const spread of [-0.06, 0.06]) {
        const a = new THREE.Vector3(xEnd, th - 0.02, zEnd + spread);
        const b = new THREE.Vector3(xEnd, 0, zEnd);
        const m = new THREE.Mesh(rod, steel);
        m.position.copy(a).lerp(b, 0.5);
        m.scale.y = a.distanceTo(b);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
        m.castShadow = true;
        room.add(m);
      }
    }
  }

  // ---- snake plant in a concrete pot, near the window end of the table
  const plant = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.22, 24), new THREE.MeshStandardMaterial({ color: 0xa9a59e, roughness: 0.9 }));
  pot.position.y = 0.11;
  pot.castShadow = pot.receiveShadow = true;
  plant.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b5a3f, roughness: 0.55, side: THREE.DoubleSide });
  const rnd = mulberry(7);
  for (let i = 0; i < 9; i++) {
    const h = 0.45 + rnd() * 0.35, w = 0.045 + rnd() * 0.03;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.quadraticCurveTo(-w * 0.9, h * 0.55, 0, h);
    shape.quadraticCurveTo(w * 0.9, h * 0.55, w / 2, 0);
    const leaf = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), leafMat);
    const ang = (i / 9) * Math.PI * 2 + rnd() * 0.5;
    leaf.position.set(Math.cos(ang) * 0.04, 0.2, Math.sin(ang) * 0.04);
    leaf.rotation.set(Math.sin(ang) * 0.22, ang, Math.cos(ang) * 0.18);
    leaf.castShadow = true;
    plant.add(leaf);
  }
  plant.position.set(tx - 0.05, th + 0.02, tz - tl / 2 + 0.28);
  room.add(plant);

  // ---- books + mug at the other end
  const books = new THREE.Group();
  [[0x3a3a3c, 0.24, 0.17, 0.035, 0], [0x9a4a2f, 0.22, 0.16, 0.03, 0.12], [0x7d8b74, 0.2, 0.15, 0.028, -0.08]].forEach(([c, w, d, h, r], i) => {
    const b = box(w, h, d, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }), 0, 0.02 + i * 0.033 + h / 2, 0);
    b.rotation.y = r;
    books.add(b);
  });
  books.position.set(tx, th + 0.02, tz + tl / 2 - 0.35);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.1, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xf1efea, roughness: 0.3, side: THREE.DoubleSide }));
  mug.position.set(tx - 0.1, th + 0.07, tz + tl / 2 - 0.1);
  mug.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 8, 16, Math.PI), mug.material);
  handle.position.set(mug.position.x - 0.05, mug.position.y, mug.position.z);
  handle.rotation.set(0, Math.PI / 2, -Math.PI / 2);
  room.add(books, mug, handle);

  // ---- outside: ground, a street tree 5 m out, and a fogged skyline
  const outside = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -3.2; // the room is on the 2nd floor
  ground.receiveShadow = true;
  outside.add(ground);
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 7, 8), new THREE.MeshStandardMaterial({ color: 0x4a3b2e, roughness: 1 }));
  trunk.position.y = 0.3;
  trunk.castShadow = true;
  tree.add(trunk);
  const foliage = new THREE.MeshStandardMaterial({ color: 0x45603c, roughness: 0.9, flatShading: true });
  const tr = mulberry(21);
  for (let i = 0; i < 26; i++) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + tr() * 0.45, 0), foliage);
    blob.position.set((tr() - 0.5) * 2.6, 2.6 + tr() * 2.2, (tr() - 0.5) * 2.0);
    blob.castShadow = true;
    tree.add(blob);
  }
  tree.position.set(-2.2, -3.2 + 3.5, -D / 2 - 5); // off to one side, so the low sun straight out the window stays clear
  outside.add(tree);
  const sk = mulberry(99);
  const bldg = new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.9 });
  for (let i = 0; i < 46; i++) {
    const ang = (sk() - 0.5) * 2.4;
    // Low-rise city: rooftops stay under ~10° from the window, so the low sun still gets in.
    const dist = 90 + sk() * 230;
    const w = 10 + sk() * 22, h = 6 + sk() * (dist > 220 ? 45 : 20);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8 + sk() * 14), bldg);
    b.position.set(Math.sin(ang) * dist, -3.2 + h / 2, -D / 2 - Math.cos(ang) * dist);
    b.rotation.y = sk() * 0.4;
    b.receiveShadow = true;
    outside.add(b);
  }
  room.add(outside);

  // Turn the whole room so the window faces south-west.
  // Local -Z must point to compass 225°: rotate +135° about Y.
  room.rotation.y = THREE.MathUtils.degToRad(135);
  room.updateMatrixWorld(true);

  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(room.matrixWorld);
  return {
    group: room,
    setTilt(deg: number) {
      const r = THREE.MathUtils.degToRad(deg);
      for (const s of slats) s.rotation.x = r;
    },
    tick(time: number) {
      tree.rotation.z = Math.sin(time * 0.9) * 0.012;
      tree.rotation.x = Math.sin(time * 0.7 + 1) * 0.01;
    },
    camera: { position: toWorld(-1.9, 1.55, -1.75), target: toWorld(1.1, 0.85, 1.4), fov: 70 },
    windowView: { position: toWorld(0.0, 1.25, -1.2), target: toWorld(0.0, 4.2, -14), fov: 70 },
    center: toWorld(0, 1.2, -1.2),
  };
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
