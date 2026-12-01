import { LabClock } from '../lib/clock';
import { DANVILLE } from '../lib/danville';
import { wallLight } from '../lib/light';
import { sunPosition } from '../lib/sun';

/** Drives the CSS variables of a `.wall` element from the lab clock. */
export function bindWall(wall: HTMLElement, clock: LabClock): void {
  const apply = () => {
    const l = wallLight(sunPosition(clock.time, DANVILLE.lat, DANVILLE.lon));
    // Vars go on <html> so the page, cards and controls share the wall's light.
    const s = document.documentElement.style;
    s.setProperty('--sun', l.sun.toFixed(3));
    s.setProperty('--light', `rgb(${l.color.join(' ')})`);
    s.setProperty('--ambient', `rgb(${l.ambient.join(' ')})`);
    s.setProperty('--dx', `${(l.offsetX * 60).toFixed(2)}vw`);
    s.setProperty('--dy', `${(l.offsetY * 60).toFixed(2)}vh`);
    s.setProperty('--skew', `${l.skew.toFixed(2)}deg`);
    s.setProperty('--stretch', l.stretch.toFixed(3));
    s.setProperty('--blur', `${l.blur.toFixed(1)}px`);
    wall.dataset.phase = l.phase;
    document.documentElement.dataset.phase = l.phase;
  };
  clock.subscribe(apply);
  apply();
}
