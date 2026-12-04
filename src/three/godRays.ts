/**
 * God rays: sunlight scattering off haze inside the room.
 *
 * Mental model: air is full of tiny particles. Where a sunbeam crosses them,
 * some light bounces toward your eye, so the beam itself becomes visible. What
 * you see along one line of sight is the sum, over every point on that line,
 * of: is this point in the sun? × how much does the air scatter? × how much of
 * that heads toward the eye (the phase function) × how much survives the trip.
 *
 * Per pixel (half resolution) we march that line from the camera to the first
 * surface in 32 steps. "Is this point in the sun?" is two lookups we already
 * have: the shadow map (walls, shapes) and the M3 light cookie (bars, blinds,
 * leaves). So the shafts get exactly the stripes the floor gets.
 *
 * Composite: scene (linear HDR) + rays, then tone mapping and sRGB, once.
 */
import * as THREE from 'three';
import { COOKIE_GLSL_CORE, type LightCookie } from './cookie';
import { ROOM } from './lightRoom';

/** Haze → scattering coefficient (per metre). Clean air still scatters a little. */
export const scattering = (haze: number) => 0.012 + 0.11 * Math.min(1, Math.max(0, haze));

/** Henyey–Greenstein phase function: share of light scattered at angle θ (cosθ given). */
export function henyeyGreenstein(cosTheta: number, g: number): number {
  const d = 1 + g * g - 2 * g * cosTheta;
  return (1 - g * g) / (4 * Math.PI * Math.pow(d, 1.5));
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How strong the shafts are for a sun elevation (deg) and haze, before the sun's
 * own colour/intensity. Zero once the sun is below the horizon (the moon is too
 * dim to read), fades in over the first few degrees, and scales with haze.
 */
export const godRayStrength = (elevationDeg: number, haze: number) => smooth(-1, 4, elevationDeg) * scattering(haze);

/**
 * The quality ladder: god rays are the FIRST thing dropped when the frame
 * budget is blown; shadows and AO only degrade after that.
 */
export function qualityPlan(tier: number) {
  return {
    rays: tier < 1,
    shadowTier: Math.max(0, tier - 1), // tier 2 here = rig tier 1 (1024 shadows)
    aoTier: Math.max(0, tier - 1),
  };
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const RAYS_FRAG = /* glsl */ `
${COOKIE_GLSL_CORE}
uniform sampler2D tDepth;
uniform sampler2D uShadowDepth;
uniform mat4 uShadowMatrix;
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec3 uLightDir;   // world, toward the light
uniform float uSigma;     // scattering per metre
uniform float uG;         // phase anisotropy
uniform float uMaxDist;
uniform vec3 uRoomBox;   // W, H, D (room-local: x centred, y up from the floor, z centred)
varying vec2 vUv;

const int STEPS = 32;

float hg(float c, float g) {
  float d = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (12.5663706 * d * sqrt(d));
}

float sunVisible(vec3 p) {
  // Only the room's own air: the beam outside the window isn't part of this study,
  // and marching it made the window glass a jagged bright block at half resolution.
  vec3 q = (uRoomInv * vec4(p, 1.0)).xyz;
  if (abs(q.x) > 0.5 * uRoomBox.x || q.y < 0.0 || q.y > uRoomBox.y || abs(q.z) > 0.5 * uRoomBox.z) return 0.0;
  vec4 sc = uShadowMatrix * vec4(p, 1.0);
  sc.xyz /= sc.w;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 0.0;
  float lit = step(sc.z - 0.002, texture2D(uShadowDepth, sc.xy).r);
  return lit * lightCookieAt(p);
}

void main() {
  float depth = texture2D(tDepth, vUv).r;
  vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 world = (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz;
  vec3 ray = world - uCamPos;
  float len = min(length(ray), uMaxDist);
  vec3 dir = normalize(ray);
  float dt = len / float(STEPS);
  // Jitter the start per pixel so 32 steps read as fine grain, not bands.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float phase = mix(1.0 / 12.5663706, hg(dot(dir, uLightDir), uG), 0.7);
  float acc = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + jitter) * dt;
    vec3 p = uCamPos + dir * t;
    acc += sunVisible(p) * exp(-uSigma * t);
  }
  gl_FragColor = vec4(vec3(acc * uSigma * phase * dt), 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
#include <common>
uniform sampler2D tScene;
uniform sampler2D tRays;
uniform vec2 uRaysTexel;
uniform vec3 uSunColor;  // colour × intensity
uniform float uStrength;
uniform float uRaysOnly;
varying vec2 vUv;
void main() {
  // 5-tap tent over the half-res rays hides the step jitter.
  vec3 r = texture2D(tRays, vUv).rgb * 0.4
    + texture2D(tRays, vUv + vec2( 1.2,  0.4) * uRaysTexel).rgb * 0.15
    + texture2D(tRays, vUv + vec2(-1.2, -0.4) * uRaysTexel).rgb * 0.15
    + texture2D(tRays, vUv + vec2(-0.4,  1.2) * uRaysTexel).rgb * 0.15
    + texture2D(tRays, vUv + vec2( 0.4, -1.2) * uRaysTexel).rgb * 0.15;
  vec3 rays = r * uSunColor * uStrength;
  rays = rays / (1.0 + 0.6 * rays); // soft knee: thick haze glows, never floods the room
  vec3 col = uRaysOnly > 0.5 ? rays : texture2D(tScene, vUv).rgb + rays;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface GodRayKnobs {
  on: boolean;
  haze: number;
  strength: number;
  raysOnly: boolean;
}

export class GodRays {
  private sceneRT: THREE.WebGLRenderTarget;
  private raysRT: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private raysMat: THREE.ShaderMaterial;
  private compMat: THREE.ShaderMaterial;
  private lightDir = new THREE.Vector3();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private sun: THREE.DirectionalLight,
    cookie: LightCookie,
  ) {
    this.sceneRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    this.sceneRT.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    this.raysRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.raysMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: RAYS_FRAG,
      uniforms: {
        ...cookie.uniforms, // same uniform objects: the rays always match the cookie
        tDepth: { value: this.sceneRT.depthTexture },
        uShadowDepth: { value: null },
        uShadowMatrix: { value: sun.shadow.matrix },
        uProjInv: { value: camera.projectionMatrixInverse },
        uCamWorld: { value: camera.matrixWorld },
        uCamPos: { value: new THREE.Vector3() },
        uLightDir: { value: this.lightDir },
        uSigma: { value: scattering(0.4) },
        uG: { value: 0.55 },
        uMaxDist: { value: 12 },
        uRoomBox: { value: new THREE.Vector3(ROOM.W, ROOM.H, ROOM.D) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tRays: { value: this.raysRT.texture },
        uRaysTexel: { value: new THREE.Vector2(1, 1) },
        uSunColor: { value: new THREE.Color() },
        uStrength: { value: 1 },
        uRaysOnly: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.raysMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.sceneRT.setSize(size.x, size.y);
    const hx = Math.max(1, Math.round(size.x / 2)), hy = Math.max(1, Math.round(size.y / 2));
    this.raysRT.setSize(hx, hy);
    (this.compMat.uniforms.uRaysTexel.value as THREE.Vector2).set(1 / hx, 1 / hy);
  }

  /** Renders the frame. `elevation` in degrees (for the fade). Returns false if rays were skipped. */
  render(knobs: GodRayKnobs, elevation: number): boolean {
    const strength = godRayStrength(elevation, knobs.haze);
    if (!knobs.on || strength <= 1e-4) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return false;
    }
    // 1) the lit scene, linear HDR, with depth
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(this.scene, this.camera);
    // 2) the rays at half resolution
    const u = this.raysMat.uniforms;
    u.uShadowDepth.value = this.sun.shadow.map?.depthTexture ?? null;
    this.lightDir.copy(this.sun.position).sub(this.sun.target.position).normalize();
    (u.uCamPos.value as THREE.Vector3).setFromMatrixPosition(this.camera.matrixWorld);
    u.uSigma.value = scattering(knobs.haze);
    this.quad.material = this.raysMat;
    this.renderer.setRenderTarget(this.raysRT);
    this.renderer.render(this.quadScene, this.quadCam);
    // 3) composite + tone map to the screen
    const c = this.compMat.uniforms;
    (c.uSunColor.value as THREE.Color).copy(this.sun.color).multiplyScalar(this.sun.intensity);
    // Normalise so "strength 1" reads the same at any haze: the fade lives in godRayStrength.
    c.uStrength.value = knobs.strength * 13 * (strength / scattering(knobs.haze));
    c.uRaysOnly.value = knobs.raysOnly ? 1 : 0;
    this.quad.material = this.compMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
    return true;
  }
}
