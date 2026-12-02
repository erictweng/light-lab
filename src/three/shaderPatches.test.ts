import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { addShaderPatch, replaceOnce } from './shaderPatch';
import { SoftShadows } from './softShadows';
import { AmbientOcclusion } from './ssao';
import { SunRig } from './sunRig';

// Runs the patches against three's real (comment-stripped) standard shader, so a
// three.js upgrade that moves a chunk fails here instead of on the live page.
function compileStandard(mat: THREE.Material) {
  const lib = THREE.ShaderLib.standard;
  const shader = {
    uniforms: THREE.UniformsUtils.clone(lib.uniforms),
    vertexShader: lib.vertexShader,
    fragmentShader: lib.fragmentShader,
  } as unknown as THREE.WebGLProgramParametersWithUniforms;
  mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('shader patches', () => {
  it('replaceOnce fails loudly when the target is missing', () => {
    expect(() => replaceOnce('abc', 'zzz', 'y', 'test')).toThrow(/found nothing/);
  });

  it('patches stack instead of overwriting each other', () => {
    const m = new THREE.MeshStandardMaterial();
    addShaderPatch(m, 'a', (s) => (s.fragmentShader += '\n//A'));
    addShaderPatch(m, 'b', (s) => (s.fragmentShader += '\n//B'));
    addShaderPatch(m, 'a', (s) => (s.fragmentShader += '\n//A2')); // same key: ignored
    const sh = compileStandard(m);
    expect(sh.fragmentShader.endsWith('//A\n//B')).toBe(true);
    expect(m.customProgramCacheKey()).toBe('a+b');
  });

  it('PCSS and AO both patch the same material against the real chunks', () => {
    const m = new THREE.MeshStandardMaterial();
    const renderer = { shadowMap: {}, getDrawingBufferSize: (v: THREE.Vector2) => v.set(2, 2) } as unknown as THREE.WebGLRenderer;
    const sun = new SunRig().sun;
    const soft = new SoftShadows(renderer, sun, [m]);
    new AmbientOcclusion(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), [m]);
    expect((renderer as unknown as { shadowMap: { type: number } }).shadowMap.type).toBe(THREE.BasicShadowMap);
    const sh = compileStandard(m);
    expect(sh.fragmentShader).toContain('shadow = llSoftShadow( shadowMap, shadowMapSize, shadowCoord.xyz );');
    expect(sh.fragmentShader).toContain('reflectedLight.indirectDiffuse *= llAo;');
    expect(sh.fragmentShader).not.toMatch(/reflectedLight\.directDiffuse \*= llAo/); // AO never touches the sun
    expect(sh.uniforms.uShadowMode).toBe(soft.uniforms.uShadowMode);
    soft.set('fixed', 2, 1);
    expect(soft.uniforms.uShadowMode.value).toBe(1);
    expect(soft.uniforms.uShadowSamples.value).toBe(8);
    expect(soft.uniforms.uShadowWorld.value).toBeCloseTo(9); // shadow camera ±4.5 m
  });
});
