import { LabClock } from '../lib/clock';
import { DANVILLE, danvilleLabel } from '../lib/danville';
import { sunPosition } from '../lib/sun';

const fmtMin = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  const ampm = h < 12 ? 'AM' : 'PM';
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${ampm}`;
};

/** Time label + slider + "Back to now". Mounts into `host`. */
export function mountSunControls(host: HTMLElement, clock: LabClock): void {
  host.innerHTML = `
    <div class="sun-controls" role="group" aria-label="Time of day in Danville">
      <p class="sun-label" aria-live="polite">
        <span data-time></span> in Danville
        <span class="sun-readout" data-readout></span>
      </p>
      <div class="sun-row">
        <input type="range" min="0" max="1439" step="1" data-slider
          aria-label="Time of day in Danville" />
        <button type="button" data-now hidden>Back to now</button>
      </div>
    </div>`;
  const time = host.querySelector<HTMLElement>('[data-time]')!;
  const readout = host.querySelector<HTMLElement>('[data-readout]')!;
  const slider = host.querySelector<HTMLInputElement>('[data-slider]')!;
  const now = host.querySelector<HTMLButtonElement>('[data-now]')!;

  slider.addEventListener('input', () => clock.scrubTo(Number(slider.value)));
  now.addEventListener('click', () => clock.backToNow());

  const render = () => {
    const t = clock.time;
    const p = sunPosition(t, DANVILLE.lat, DANVILLE.lon);
    time.textContent = danvilleLabel(t);
    readout.textContent = `· sun ${p.elevation.toFixed(1)}° high, ${p.azimuth.toFixed(0)}° az`;
    if (document.activeElement !== slider || clock.mode === 'live') slider.value = String(Math.floor(clock.minutes));
    slider.setAttribute('aria-valuetext', fmtMin(clock.minutes));
    now.hidden = clock.mode === 'live';
    host.dataset.mode = clock.mode;
  };
  clock.subscribe(render);
  render();
}
