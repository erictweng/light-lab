import './styles.css';
import { LabClock, startTicker } from './lib/clock';
import { STUDIES } from './lib/studies';
import { mountSunControls } from './ui/sunControls';
import { bindWall } from './ui/wall';

const clock = new LabClock();
bindWall(document.querySelector<HTMLElement>('.wall')!, clock);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);

const list = document.querySelector<HTMLElement>('#studies')!;
list.innerHTML = STUDIES.map(
  (s) => `
  <li class="study" data-status="${s.status}">
    <a href="/studies/${s.slug}/" ${s.status === 'soon' ? 'aria-disabled="true"' : ''}>
      <span class="study-kind">${s.kind.toUpperCase()} · ${s.milestone}</span>
      <span class="study-title">${s.title}</span>
      <span class="study-blurb">${s.blurb}</span>
      <span class="study-status">${s.status === 'live' ? 'Open' : 'Coming soon'}</span>
    </a>
  </li>`,
).join('');
