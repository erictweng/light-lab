/**
 * Ambient occlusion that only darkens ambient light.
 *
 * Mental model: AO answers "how much of the sky can this point see?". A point
 * in a corner, or where a cube meets the floor, sees less sky, so it gets less
 * SKY and BOUNCE light. It must not dim direct sunlight: if the sun reaches a
 * point, it reaches it fully (that's the shadow map's job, not AO's).
 *
 * Most post-process AO multiplies the finished image, which also darkens sunlit
 * patches. Here GTAO (three.js GTAOPass) renders an AO texture first; then the
 * room's materials read it at their own pixel and apply it only to indirect light.
 */
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { addShaderPatch, replaceOnce } from './shaderPatch';

export class AmbientOcclusion {
  readonly pass: GTAOPass;
  readonly uniforms = {
    uSSAO: { value: null as THREE.Texture | null },
    uSSAORes: { value: new THREE.Vector2(1, 1) },
    uAoOn: { value: 1 },
    uAoIntensity: { value: 1 },
    uAoView: { value: 0 },
  };
  enabled = true;
  private scale = 0.5;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, materials: THREE.Material[], clip?: THREE.Box3) {
    this.pass = new GTAOPass(scene, camera, 2, 2);
    this.pass.output = GTAOPass.OUTPUT.Off; // we only want the AO texture
    if (clip) this.pass.setSceneClipBox(clip);
    this.setRadius(0.35);
    this.uniforms.uSSAO.value = this.pass.gtaoMap;
    for (const m of materials) this.patch(m);
  }

  setRadius(radius: number) {
    this.pass.updateGtaoMaterial({ radius, distanceExponent: 1, thickness: 1, scale: 1, samples: 24, distanceFallOff: 1, screenSpaceRadius: false });
    this.pass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 12, rings: 3, samples: 24 });
  }

  /** Quality tier: 0 = half res, 1 = quarter res, 2 = off. */
  setQuality(tier: number) {
    this.scale = tier >= 1 ? 0.25 : 0.5;
    if (tier >= 2) this.enabled = false;
    this.resize();
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.uniforms.uSSAORes.value.copy(size);
    this.pass.setSize(Math.max(1, Math.round(size.x * this.scale)), Math.max(1, Math.round(size.y * this.scale)));
  }

  /** Render the AO texture for this frame (call before the main render). */
  render(on: boolean, intensity: number, view: boolean) {
    const live = on && this.enabled;
    this.uniforms.uAoOn.value = live ? 1 : 0;
    this.uniforms.uAoIntensity.value = intensity;
    this.uniforms.uAoView.value = view ? 1 : 0;
    if (!live) return;
    const prev = this.renderer.getRenderTarget();
    const none = null as unknown as THREE.WebGLRenderTarget;
    this.pass.render(this.renderer, none, none, 0, false);
    this.renderer.setRenderTarget(prev);
  }

  private patch(mat: THREE.Material) {
    const uniforms = this.uniforms;
    addShaderPatch(mat, 'ssao', (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = replaceOnce(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nuniform sampler2D uSSAO; uniform vec2 uSSAORes; uniform float uAoOn; uniform float uAoIntensity; uniform float uAoView;',
        'ssao uniforms',
      );
      shader.fragmentShader = replaceOnce(
        shader.fragmentShader,
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
float llAo = 1.0;
if (uAoOn > 0.5) {
  llAo = mix(1.0, texture2D(uSSAO, gl_FragCoord.xy / uSSAORes).r, uAoIntensity);
  reflectedLight.indirectDiffuse *= llAo;   // sky + bounce only, never the sun
  reflectedLight.indirectSpecular *= llAo;
}`,
        'ssao apply',
      );
      shader.fragmentShader = replaceOnce(
        shader.fragmentShader,
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\nif (uAoView > 0.5) gl_FragColor = vec4(vec3(llAo), 1.0);',
        'ssao view',
      );
    });
  }
}
