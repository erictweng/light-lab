/**
 * The light cookie: the window's light shape as a texture the sun shines through.
 *
 * Instead of rendering 15 slats and a tree's leaves into the shadow map, each lit
 * pixel traces one ray toward the sun, finds where it crosses the window plane
 * (and the canopy plane outside), and looks up a black-and-white pattern there.
 * Blur is physical: the sun is 0.53° wide, so the farther the crossing point,
 * the softer the edge; that distance picks the texture's mip level.
 *
 * Works by patching three.js's standard material: one line multiplies the
 * directional light by cookie(), right after the shadow-map test.
 */
import * as THREE from 'three';
import { canopyLeaves, CANOPY, slatDuty, type Vec3 } from './cookieMath';
import { WINDOW, type LightRoom } from './lightRoom';
import { addShaderPatch, replaceOnce } from './shaderPatch';

export interface CookieKnobs {
  tilt: number; // blind slat tilt, deg
  leaves: number; // canopy leaf count (0 = no tree)
  treeDist: number; // metres from the window to the canopy
  softness: number; // × the sun's real 0.53° penumbra
  sway: boolean;
}

const BLIND_W = 1024, BLIND_H = 768, LEAF_SIZE = 1024;
/** Black margin (m) drawn around the opening, so the opening's own edge is blurred by distance too. */
const MARGIN = 0.25;
const COOKIE_W = WINDOW.width + 2 * MARGIN, COOKIE_H = WINDOW.head - WINDOW.sill + 2 * MARGIN;

export class LightCookie {
  readonly blindsCanvas = document.createElement('canvas');
  readonly leavesCanvas = document.createElement('canvas');
  private blindsTex: THREE.CanvasTexture;
  private leavesTex: THREE.CanvasTexture;
  private lastDuty = -1;
  private lastLeaves = -1;
  private casters = new THREE.Group();
  readonly uniforms = {
    uCookieOn: { value: 1 },
    uCookieBlinds: { value: null as THREE.Texture | null },
    uCookieLeaves: { value: null as THREE.Texture | null },
    uRoomInv: { value: new THREE.Matrix4() },
    uLightLocal: { value: new THREE.Vector3(0, 1, -1) },
    uWin: { value: new THREE.Vector4(COOKIE_W / 2, WINDOW.sill - MARGIN, WINDOW.head + MARGIN, WINDOW.z) },
    uCanopy: { value: new THREE.Vector4(WINDOW.z - 6, CANOPY.halfWidth, CANOPY.bottom, CANOPY.height) },
    uTexel: { value: new THREE.Vector2(COOKIE_W / BLIND_W, (2 * CANOPY.halfWidth) / LEAF_SIZE) },
    uPenumbra: { value: 0.0093 },
    uLeavesOn: { value: 1 },
    uSway: { value: 1 },
    uTime: { value: 0 },
  };

  constructor(private room: LightRoom) {
    this.blindsCanvas.width = BLIND_W;
    this.blindsCanvas.height = BLIND_H;
    this.leavesCanvas.width = this.leavesCanvas.height = LEAF_SIZE;
    this.blindsTex = makeTex(this.blindsCanvas);
    this.leavesTex = makeTex(this.leavesCanvas);
    this.uniforms.uCookieBlinds.value = this.blindsTex;
    this.uniforms.uCookieLeaves.value = this.leavesTex;
    for (const m of room.receivers) patchMaterial(m, this.uniforms);
    // Geometry-mode twin: the same leaves as invisible shadow casters (for the cost comparison).
    this.casters.name = 'canopy-casters';
    room.group.add(this.casters);
  }

  /** mode 'cookie': light shape from textures. mode 'geometry': real slats + leaf discs in the shadow map. */
  setMode(mode: 'cookie' | 'geometry'): void {
    const cookie = mode === 'cookie';
    this.uniforms.uCookieOn.value = cookie ? 1 : 0;
    for (const m of [...this.room.slats, ...this.room.bars]) m.castShadow = !cookie;
    this.casters.visible = !cookie;
  }

  update(lightDirWorld: THREE.Vector3, knobs: CookieKnobs, timeS: number): void {
    const u = this.uniforms;
    this.room.group.updateMatrixWorld();
    u.uRoomInv.value.copy(this.room.group.matrixWorld).invert();
    const L = lightDirWorld.clone().transformDirection(u.uRoomInv.value);
    u.uLightLocal.value.copy(L);
    u.uCanopy.value.x = WINDOW.z - knobs.treeDist;
    u.uPenumbra.value = Math.tan((0.53 * Math.PI) / 180) * knobs.softness;
    u.uLeavesOn.value = knobs.leaves > 0 ? 1 : 0;
    u.uSway.value = knobs.sway ? 1 : 0;
    u.uTime.value = timeS;

    // Blinds pattern depends on tilt AND on how steeply the light comes in.
    const oh = WINDOW.head - WINDOW.sill;
    const pitch = (oh * WINDOW.drop) / WINDOW.slats;
    const duty = slatDuty(knobs.tilt, L as Vec3, WINDOW.slatDepth, pitch);
    if (Math.abs(duty - this.lastDuty) > 0.004) {
      this.lastDuty = duty;
      drawBlinds(this.blindsCanvas, duty);
      this.blindsTex.needsUpdate = true;
    }
    if (knobs.leaves !== this.lastLeaves) {
      this.lastLeaves = knobs.leaves;
      drawLeaves(this.leavesCanvas, knobs.leaves);
      this.leavesTex.needsUpdate = true;
      this.buildCasters(knobs.leaves);
    }
    this.casters.position.z = WINDOW.z - knobs.treeDist;
    this.casters.rotation.z = knobs.sway ? Math.sin(timeS * 0.9) * 0.004 : 0;
  }

  get duty(): number {
    return this.lastDuty;
  }

  private buildCasters(count: number) {
    this.casters.clear();
    const geo = new THREE.CircleGeometry(1, 14);
    // colorWrite/depthWrite off: invisible to the camera, but the shadow pass still sees them.
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    for (const l of canopyLeaves(count)) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(l.x, CANOPY.bottom + l.y, 0);
      m.scale.set(l.rx, l.ry, 1);
      m.rotation.z = l.rot;
      m.castShadow = true;
      this.casters.add(m);
    }
  }
}

function makeTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace; // it's a mask, not a colour
  return t;
}

/** Window plane: white = light passes. Grid bars + the blinds over the top 60%. */
function drawBlinds(c: HTMLCanvasElement, duty: number) {
  const g = c.getContext('2d')!;
  const W = c.width, H = c.height;
  const mx = W / COOKIE_W, my = H / COOKIE_H;
  g.fillStyle = '#000'; // the wall around the opening
  g.fillRect(0, 0, W, H);
  const bar = WINDOW.bar;
  const oh = WINDOW.head - WINDOW.sill;
  // Opening-local metres (0,0 = sill-left corner); canvas is flipped (texture v = 0 at the bottom).
  const rect = (x0: number, y0: number, w: number, h: number) =>
    g.fillRect((x0 + MARGIN) * mx, H - (y0 + MARGIN + h) * my, w * mx, h * my);
  g.fillStyle = '#fff';
  rect(0, 0, WINDOW.width, oh);
  g.fillStyle = '#000';
  rect(0, 0, WINDOW.width, bar);
  rect(0, oh - bar, WINDOW.width, bar);
  rect(0, 0, bar, oh);
  rect(WINDOW.width - bar, 0, bar, oh);
  rect(WINDOW.width / 2 - WINDOW.width / 6 - bar / 2, 0, bar, oh);
  rect(WINDOW.width / 2 + WINDOW.width / 6 - bar / 2, 0, bar, oh);
  rect(0, oh * 0.68 - bar / 2, WINDOW.width, bar);
  const n = WINDOW.slats, pitch = (oh * WINDOW.drop) / n;
  for (let i = 0; i < n; i++) rect(0.04, oh - 0.06 - i * pitch - duty * pitch, WINDOW.width - 0.08, duty * pitch);
  rect(0.03, oh - 0.07, WINDOW.width - 0.06, 0.05); // head rail
  rect(0.03, oh - 0.06 - n * pitch - 0.009, WINDOW.width - 0.06, 0.018); // bottom rail
}

/** Canopy plane: dark leaves on white, drawn sharp; the shader blurs them by distance. */
function drawLeaves(c: HTMLCanvasElement, count: number) {
  const g = c.getContext('2d')!;
  const S = c.width, m = S / (2 * CANOPY.halfWidth), mh = S / CANOPY.height;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#000';
  for (const l of canopyLeaves(count)) {
    g.beginPath();
    g.ellipse((l.x + CANOPY.halfWidth) * m, S - l.y * mh, l.rx * m, l.ry * mh, l.rot, 0, Math.PI * 2);
    g.fill();
  }
}

export const COOKIE_GLSL_CORE = /* glsl */ `
uniform float uCookieOn;
uniform sampler2D uCookieBlinds;
uniform sampler2D uCookieLeaves;
uniform mat4 uRoomInv;
uniform vec3 uLightLocal;
uniform vec4 uWin;      // half width, sill, head, plane z
uniform vec4 uCanopy;   // plane z, half width, bottom, height
uniform vec2 uTexel;    // metres per texel: blinds, leaves
uniform float uPenumbra; // tan(sun angular diameter) x softness
uniform float uLeavesOn;
uniform float uSway;
uniform float uTime;
float lightCookieAt(vec3 world) {
  if (uCookieOn < 0.5) return 1.0;
  vec3 p = (uRoomInv * vec4(world, 1.0)).xyz;
  vec3 L = uLightLocal;
  if (L.z > -1e-4) return 1.0;
  float c = 1.0;
  // 1) the window plane: grid + blinds
  float t = (uWin.w - p.z) / L.z;
  if (t > 0.0) {
    vec3 q = p + L * t;
    vec2 uv = vec2((q.x + uWin.x) / (2.0 * uWin.x), (q.y - uWin.y) / (uWin.z - uWin.y));
    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
      float lod = log2(max(1.0, t * uPenumbra / uTexel.x));
      c *= textureLod(uCookieBlinds, uv, lod).r;
    } else {
      // Beyond the drawn margin the ray hits the wall: no light. (Returning 1 here left a
      // thin lit seam between the frame and the shadow map's wall edge.)
      return 0.0;
    }
  }
  // 2) the canopy plane outside: leaves, farther away so softer
  if (uLeavesOn > 0.5) {
    float t2 = (uCanopy.x - p.z) / L.z;
    if (t2 > 0.0) {
      vec3 q2 = p + L * t2;
      vec2 uv2 = vec2((q2.x + uCanopy.y) / (2.0 * uCanopy.y), (q2.y - uCanopy.z) / uCanopy.w);
      uv2 += uSway * vec2(sin(uTime * 0.9 + uv2.y * 9.0), cos(uTime * 0.7 + uv2.x * 7.0)) * 0.0035;
      if (all(greaterThanEqual(uv2, vec2(0.0))) && all(lessThanEqual(uv2, vec2(1.0)))) {
        float lod2 = log2(max(1.0, t2 * uPenumbra / uTexel.y));
        c *= textureLod(uCookieLeaves, uv2, lod2).r;
      }
    }
  }
  return c;
}
`;

function patchMaterial(mat: THREE.MeshStandardMaterial, uniforms: LightCookie['uniforms']) {
  addShaderPatch(mat, 'cookie', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = replaceOnce(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vCookieWorld;', 'cookie varying');
    shader.vertexShader = replaceOnce(
      shader.vertexShader,
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvCookieWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      'cookie world pos',
    );
    const begin = THREE.ShaderChunk.lights_fragment_begin;
    const dirStart = begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
    const call = begin.indexOf('RE_Direct( directLight', dirStart);
    if (dirStart < 0 || call < 0) throw new Error('cookie: directional light loop not found');
    const patched = begin.slice(0, call) + 'directLight.color *= lightCookie();\n\t\t' + begin.slice(call);
    shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <common>', '#include <common>\n' + COOKIE_GLSL_CORE + '\nvarying vec3 vCookieWorld;\nfloat lightCookie() { return lightCookieAt(vCookieWorld); }', 'cookie glsl');
    shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <lights_fragment_begin>', patched, 'cookie light loop');
  });
}
