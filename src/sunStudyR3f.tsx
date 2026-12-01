/** The same sun study through the R3F wrapper. Used to prove both paths render the same frame. */
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { LabClock, startTicker } from './lib/clock';
import { danvilleLabel } from './lib/danville';
import { DanvilleSun } from './three/r3f';
import { buildStandInRoom } from './three/standInRoom';
import { SunPath } from './three/sunPath';
import type { SunRig } from './three/sunRig';

const qs = new URLSearchParams(location.search);
const clock = new LabClock();
const at = qs.get('at')?.match(/^(\d{1,2}):(\d{2})$/);
if (at) clock.scrubTo(Number(at[1]) * 60 + Number(at[2]));
startTicker(clock);
const still = qs.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function useLabTime() {
  const [t, setT] = useState(clock.time);
  useEffect(() => clock.subscribe((c) => setT(c.time)), []);
  return t;
}

function Room({ time }: { time: Date }) {
  const room = useMemo(() => buildStandInRoom(), []);
  const path = useMemo(() => new SunPath(), []);
  useEffect(() => room.setTilt(25), [room]);
  useFrame(({ clock: c }) => room.tick(still ? 0 : c.elapsedTime));
  const onUpdate = (rig: SunRig) => path.update(time, rig.state.dir);
  return (
    <>
      <DanvilleSun time={time} haze={0.3} focus={room.center} onUpdate={onUpdate} />
      <primitive object={room.group} />
      <primitive object={path.group} />
    </>
  );
}

function App() {
  const time = useLabTime();
  const cam = useMemo(() => buildStandInRoom().camera, []);
  return (
    <>
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: innerWidth / innerHeight < 0.8 ? 78 : cam.fov, near: 0.05, far: 20000, position: cam.position.toArray() }}
        onCreated={({ camera }) => camera.lookAt(cam.target)}
        style={{ position: 'fixed', inset: 0 }}
      >
        <Room time={time} />
      </Canvas>
      <p className="r3f-label">React Three Fiber · {danvilleLabel(time)} in Danville · <a href={`/studies/sun/${location.search}`}>plain three.js version</a></p>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
