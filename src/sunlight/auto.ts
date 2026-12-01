/** IIFE entry: `<script src=".../lib/sunlight.js" data-intensity="0.12" defer>` mounts itself. */
import { mountSunlight, type SunlightOptions } from './sunlight';

const me = document.currentScript as HTMLScriptElement | null;
const d = me?.dataset ?? {};
const opts: SunlightOptions = {
  intensity: d.intensity ? Number(d.intensity) : undefined,
  zIndex: d.zIndex ? Number(d.zIndex) : undefined,
  quality: d.quality === 'low' ? 'low' : 'auto',
  tone: d.tone === 'light' || d.tone === 'dark' ? d.tone : 'auto',
};
const start = () => {
  const stop = mountSunlight(opts);
  (window as unknown as { lightLabSunlight: { stop: () => void } }).lightLabSunlight = { stop };
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
