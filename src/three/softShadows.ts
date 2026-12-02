/**
 * Soft shadows from the sun's real size (PCSS: percentage-closer soft shadows).
 *
 * Mental model: the sun is a 0.53°-wide disc, not a point. A shadow edge is
 * sharp where the caster touches the receiver and gets softer the farther apart
 * they are:  penumbra (m) = (receiver − blocker gap) × tan(0.53° × size).
 *
 * Per pixel: (1) blocker search: sample the shadow map around this point and
 * average the depths of whatever sits between it and the sun; (2) penumbra from
 * that gap; (3) filter: average N shadow tests over a disc that wide.
 *
 * The shadow camera is orthographic, so shadow-map depth is linear: one depth
 * unit = (far − near) metres. That makes step (2) a straight multiplication.
 *
 * Plugs into three.js by switching the renderer to BasicShadowMap (raw depths)
 * and replacing its one-tap test with llSoftShadow().
 */
import * as THREE from 'three';
import { addShaderPatch, replaceOnce } from './shaderPatch';

export type ShadowMode = 'hard' | 'fixed' | 'pcss';
const MODE: Record<ShadowMode, number> = { hard: 0, fixed: 1, pcss: 2 };

/** Penumbra width in metres for a receiver `gap` metres behind its blocker. */
export const pcssPenumbra = (gap: number, sunSize = 1) => Math.max(0, gap) * Math.tan((0.53 * sunSize * Math.PI) / 180);

const GLSL = /* glsl */ `
uniform int uShadowMode;     // 0 hard, 1 fixed blur, 2 PCSS
uniform float uSunTan;       // tan(0.53° × sun size)
uniform float uDepthRange;   // shadow camera far − near (m)
uniform float uShadowWorld;  // shadow camera width (m)
uniform float uFixedPen;     // fixed-blur penumbra (m)
uniform int uShadowSamples;  // 16 or 8

const vec2 LL_DISK[16] = vec2[16](
  vec2(-0.94201624, -0.39906216), vec2(0.94558609, -0.76890725), vec2(-0.09418410, -0.92938870), vec2(0.34495938, 0.29387760),
  vec2(-0.91588581, 0.45771432), vec2(-0.81544232, -0.87912464), vec2(-0.38277543, 0.27676845), vec2(0.97484398, 0.75648379),
  vec2(0.44323325, -0.97511554), vec2(0.53742981, -0.47373420), vec2(-0.26496911, -0.41893023), vec2(0.79197514, 0.19090188),
  vec2(-0.24188840, 0.99706507), vec2(-0.81409955, 0.91437590), vec2(0.19984126, 0.78641367), vec2(0.14383161, -0.14100790)
);

float llSoftShadow(sampler2D map, vec2 mapSize, vec3 sc) {
  if (uShadowMode == 0) return step(sc.z, texture2D(map, sc.xy).r);

  // Receiver-plane depth bias: a tilted receiver's depth changes across the
  // filter disc, so compare each sample against the receiver's depth AT that
  // sample (from screen-space derivatives), not the centre depth. Without it,
  // wide filters shadow the receiver itself (acne).
  vec3 dx = dFdx(sc), dy = dFdy(sc);
  float det = dx.x * dy.y - dx.y * dy.x;
  vec2 dz = abs(det) > 1e-14 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0);
  dz = clamp(dz, -0.05, 0.05);

  float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  mat2 rot = mat2(cos(phi), sin(phi), -sin(phi), cos(phi));

  float penM;
  if (uShadowMode == 1) {
    penM = uFixedPen;
  } else {
    // (1) blocker search over the widest penumbra we care about (a 3 m gap)
    float searchUV = 0.5 * uSunTan * 3.0 / uShadowWorld;
    float sum = 0.0, n = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uShadowSamples) break;
      vec2 o = rot * LL_DISK[i] * searchUV;
      float d = texture2D(map, sc.xy + o).r;
      if (d < sc.z + dot(dz, o)) { sum += d; n += 1.0; }
    }
    if (n < 0.5) return 1.0;
    // (2) penumbra from the blocker–receiver gap
    penM = (sc.z - sum / n) * uDepthRange * uSunTan;
  }
  // (3) filter over a disc as wide as the penumbra (at least one texel)
  float rUV = max(0.5 * penM / uShadowWorld, 1.0 / mapSize.x);
  float lit = 0.0, cnt = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uShadowSamples) break;
    vec2 o = rot * LL_DISK[i] * rUV;
    lit += step(sc.z + dot(dz, o), texture2D(map, sc.xy + o).r);
    cnt += 1.0;
  }
  return lit / cnt;
}
`;

export class SoftShadows {
  readonly uniforms = {
    uShadowMode: { value: 2 },
    uSunTan: { value: Math.tan((0.53 * Math.PI) / 180) },
    uDepthRange: { value: 79 },
    uShadowWorld: { value: 9 },
    uFixedPen: { value: 0.03 },
    uShadowSamples: { value: 16 },
  };

  constructor(renderer: THREE.WebGLRenderer, private sun: THREE.DirectionalLight, materials: THREE.Material[]) {
    renderer.shadowMap.type = THREE.BasicShadowMap; // raw depths: we do our own filtering
    for (const m of materials) this.patch(m);
  }

  set(mode: ShadowMode, sunSize: number, quality = 0): void {
    const u = this.uniforms;
    const cam = this.sun.shadow.camera as THREE.OrthographicCamera;
    u.uShadowMode.value = MODE[mode];
    u.uSunTan.value = Math.tan((0.53 * sunSize * Math.PI) / 180);
    u.uDepthRange.value = cam.far - cam.near;
    u.uShadowWorld.value = cam.right - cam.left;
    u.uShadowSamples.value = quality >= 1 ? 8 : 16;
  }

  private patch(mat: THREE.Material) {
    const uniforms = this.uniforms;
    addShaderPatch(mat, 'pcss', (shader) => {
      Object.assign(shader.uniforms, uniforms);
      // The BasicShadowMap getShadow() is the only one that reads a raw depth with texture2D.
      // (Match code, not comments: three's build strips GLSL comments.)
      const chunk = replaceOnce(
        THREE.ShaderChunk.shadowmap_pars_fragment,
        /float depth = texture2D\( shadowMap, shadowCoord\.xy \)\.r;[\s\S]*?#endif/,
        'shadow = llSoftShadow( shadowMap, shadowMapSize, shadowCoord.xyz );',
        'pcss one-tap test',
      );
      shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <shadowmap_pars_fragment>', GLSL + '\n' + chunk, 'pcss chunk');
    });
  }
}
