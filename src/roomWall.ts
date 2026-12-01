import './styles.css';
import { LabClock, startTicker } from './lib/clock';
import { mountSunControls } from './ui/sunControls';
import { bindWall } from './ui/wall';

const clock = new LabClock();
bindWall(document.querySelector<HTMLElement>('.wall')!, clock);
mountSunControls(document.querySelector<HTMLElement>('#controls')!, clock);
startTicker(clock);
