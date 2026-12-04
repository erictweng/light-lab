# Tasks

## M0 — Shell + sun (by Dec 3)
- [x] Vite + TS multi-page scaffold — agent
- [x] `sun.ts` (NOAA) + PyEphem fixtures, within 0.5° — agent
- [x] Danville clock, slider, Back to now; reload = live — agent
- [x] Index lit by the live sun; room-wall placeholder — agent
- [x] Vercel deploy — agent
- [x] M0 committed locally (branch m0) — agent

## M1 — Room wall + CSS layer (by Dec 15)
- [x] Own urban assets (concrete wall, oak table + hairpin legs, snake plant, books + mug) instead of photos — agent (Eric's call)
- [x] Keep the vercel.app URL, no custom domain — Eric
- [x] Room-wall study: CSS + GLSL, toggle, frame time, knobs, How it works — agent
- [x] Sunlight layer `/lib/sunlight.js` + demo `/sunlight/` — agent
- [x] PR erictweng/eric-portfolio#1 (layer behind erictweng.com) — agent
- [x] Merge erictweng/eric-portfolio#1 — agent on Eric's go (live on www.erictweng.com)
- [ ] Real-phone frame-time check — Eric
- [x] docs/room-wall.md + docs/M1.md — agent

## M2 — 3D stand-in room + sun (by Dec 22)
- [x] Stand-in city room in three.js (shared SVG assets) — agent
- [x] SunRig: sun light, sky, hemi fill, fog, exposure from one Date — agent
- [x] Knobs: blind tilt, haze, sun path, window view — agent
- [x] R3F wrapper + example; byte-identical frame vs plain three — agent
- [x] docs/sun.md + docs/M2.md — agent
- [ ] Real-phone frame-time check (room wall + sun) — Eric

## M3 — Light cookie (by Dec 31)
- [x] Cookie projection (window + canopy planes) patched into MeshStandardMaterial — agent
- [x] Physical penumbra: distance × tan(0.53°) → mip level — agent
- [x] Sun-dependent slat width — agent
- [x] Cookie vs Geometry toggle + GPU-synced bench — agent
- [x] docs/cookie.md + docs/M3.md — agent
- [ ] Merge the M3 PR — Eric

## M4 — Soft shadows + AO (by Jan 8)
- [x] PCSS (blocker search, penumbra from gap × tan(0.53° × size), receiver-plane bias) — agent
- [x] GTAO applied to indirect light only — agent
- [x] Hard / fixed / PCSS toggle, sun size shared with the cookie — agent
- [x] Shader-patch tests against three's real chunks — agent
- [x] docs/soft-shadows.md + docs/M4.md — agent
- [ ] Merge M3 then M4 PRs — Eric

## M5 — God rays (by Jan 15)
- [x] Raymarched in-scattering through shadow map + cookie, HG phase — agent
- [x] Fade with elevation and haze; rays first to drop on budget — agent
- [x] Spaces section on erictweng.com (eric-portfolio PR #2) — agent
- [ ] Merge light-lab PRs #1 → #2 → #3, then eric-portfolio PR #2 — Eric
