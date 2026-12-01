/**
 * Thin React Three Fiber wrapper around the plain-three.js core.
 * All the light maths lives in SunRig; this only attaches it to R3F's scene.
 *
 *   <Canvas shadows>
 *     <DanvilleSun time={date} haze={0.3} focus={room.center} />
 *     <primitive object={room.group} />
 *   </Canvas>
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { SunRig } from './sunRig';

export interface DanvilleSunProps {
  time: Date;
  haze?: number;
  /** Centre of the shadow camera (usually the room). */
  focus?: THREE.Vector3;
  /** Frame-meter tier: 0 full, 1 = 1024 shadows, 2 = 512 shadows. */
  quality?: number;
  onUpdate?: (rig: SunRig) => void;
}

export function DanvilleSun({ time, haze = 0.3, focus, quality = 0, onUpdate }: DanvilleSunProps) {
  const { scene, gl, invalidate } = useThree();
  const rig = useMemo(() => new SunRig(), []);

  useLayoutEffect(() => {
    if (focus) rig.focus.copy(focus);
    rig.attach(scene, gl);
    return () => rig.detach();
  }, [scene, gl, rig, focus]);

  useLayoutEffect(() => {
    rig.update(time, { haze });
    onUpdate?.(rig);
    invalidate();
  }, [rig, time, haze, invalidate, onUpdate]);

  useEffect(() => rig.setQuality(quality), [rig, quality]);
  return null;
}
