/**
 * Stack several onBeforeCompile patches on one three.js material.
 * (Assigning onBeforeCompile twice silently drops the first patch.)
 */
import type * as THREE from 'three';

type Patch = { key: string; apply: (shader: THREE.WebGLProgramParametersWithUniforms) => void };

export function addShaderPatch(mat: THREE.Material, key: string, apply: Patch['apply']): void {
  const list: Patch[] = (mat.userData.llPatches ??= []);
  if (list.some((p) => p.key === key)) return;
  list.push({ key, apply });
  mat.onBeforeCompile = (shader) => {
    for (const p of list) p.apply(shader);
  };
  mat.customProgramCacheKey = () => list.map((p) => p.key).join('+');
  mat.needsUpdate = true;
}

/** Replace exactly one occurrence, or fail loudly (three.js chunks change between versions). */
export function replaceOnce(src: string, find: string | RegExp, by: string, what: string): string {
  const out = src.replace(find, by);
  if (out === src) throw new Error(`shader patch "${what}" found nothing to replace (three.js changed?)`);
  return out;
}
