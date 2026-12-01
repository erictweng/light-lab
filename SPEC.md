# Light Lab — Spec

Status: spec locked 2026-12-01 after a 4-round interview. Waiting on go.
Thread: Project — Light Lab (shaders + lighting) (`1577437307517014200`).
References: https://www.sunlit.place/ and https://www.chloeyan.me/digital-spaces/sunlight (teardown in `refs/` and the Appendix).

## Pitch & problem
A lab of small light studies lit by the real sun over Danville, CA. Each study is a live demo, a "how it works" page with the mental model, and a module Eric's other sites import.

- **Problem:** Eric wants to learn shaders and lighting for 2D and 3D. He also needs portfolio pieces that show it, plus reusable light for his own sites (erictweng.com, the Room portfolio).
- **Differentiator:** sunlit.place fakes a sunlit wall in pure CSS. Light Lab builds each 2D effect twice (CSS and GLSL) and shows the frame time of each. The light follows Danville's real sun, so the room it shows is a live window into Eric's day.
- **Success in 30 days:** the lab is live at https://light-lab-tan.vercel.app with the room-wall 2D study, the CSS sunlight runs behind content on erictweng.com, and the 3D sun study is underway.

## Goals / Non-goals
**Goals**
- Five v1 studies: one 2D (the room wall) and four 3D (sun, cookie, soft shadows/AO, god rays).
- Reusable modules: a CSS sunlight layer for DOM sites, plus a TS/three.js/GLSL core with a thin R3F wrapper for the Room portfolio.
- Each study page teaches the mental model, with knobs that make the idea visible.

**Non-goals (v1)** — [agent] Eric didn't object to this list, so it's treated as confirmed.
- Path tracing or physically exact light.
- Accounts, a CMS or user uploads.
- Analytics beyond Vercel's built-in stats.
- Golf world integration.
- Geolocation (no location prompt).
- A real-weather API.
- More than one 2D study (others wait for v2).

## Users & permissions
- Public visitors with no auth. Everything is read-only and there's no user data.
- Eric is the only author. Changes go through git and Vercel deploys.

## Core flows
1. **Index:** a visitor opens https://light-lab-tan.vercel.app. The index is an off-white wall lit by the live Danville sun, with a label like "6:12 PM in Danville". Each study shows as a card.
2. **Study page:** they open a study. The full-screen live demo starts at Danville's current time.
3. **Scrub:** they drag the time slider. The light follows. It stays where they left it until they tap "Back to now", and a reload resets it to live.
4. **Compare (2D):** they flip CSS ⇄ GLSL. The frame-time readout updates for the active version.
5. **Learn:** they turn 2–4 knobs (e.g. blur = distance, cookie size, haze) and open "How it works", a collapsible panel with the mental model. "Source" links to the GitHub file and to `docs/<study>.md`.
6. **From erictweng.com:** the "spaces" section links into the lab. The CSS sunlight layer sits behind that site's content.

## Data model
No database. Static data only:
- `Location`: Danville, CA, about 37.82° N, 122.00° W, timezone `America/Los_Angeles`. It's a constant.
- `SunState` (computed every frame or tick): time, elevation, azimuth, and a phase (night, dawn, day, golden hour, dusk). It also gives light color, intensity and haze.
- `Study` (`studies.ts`): slug, title, kind (2d or 3d), status, knobs[], doc path, source path.

## Screens & states
- **Index:** a card per study, the live sun label, and study status (live or coming soon).
- **Study page:** full-screen demo; time slider and "Back to now"; CSS ⇄ GLSL toggle (2D only); frame-time readout; knobs; "How it works" panel; source link.
- **States:**
  - Loading: a still CSS frame shows first, then WebGL takes over.
  - Night: moonlight through the blinds, not black.
  - Reduced motion: a still frame at the current sun, with no sway.
  - No WebGL: the CSS version plus a note.
  - Hidden tab: paused.

## Edge cases & handling
- Visitor in another timezone → the sun shows Danville's time, and the label says so.
- Daylight-saving changes → time comes from `Intl` with `America/Los_Angeles`, never a fixed offset.
- Tab hidden → animation stops (`visibilitychange`). On return it jumps to the current sun without replaying.
- Slider scrubbed and left alone → it stays there. Only "Back to now" or a reload returns to live.
- Frame time over budget for 2 s → quality drops one step (fewer leaves or blur strips, lower shadow-map size, fewer god-ray samples). It never steps back up mid-session, so it can't oscillate.
- `prefers-reduced-motion` → a still frame with no sway or animated fades. The slider still works.
- No WebGL or the context is lost → fall back to the CSS version. On context loss, retry once.
- CSS layer on a host site → `position: fixed`, `z-index` below content, `pointer-events: none`, so it never blocks clicks or lowers text contrast.
- Host site already uses blur-heavy CSS → the layer exposes a `quality` attribute, and the host can choose `low`.
- Very wide or ultra-tall screens → the shadow rig scales to the viewport's long edge, so no bare edges show.

## Integrations & limits
- **Hosting:** its own Vercel project `light-lab` at https://light-lab-tan.vercel.app (Eric kept the vercel.app URL). www.erictweng.com is the Vercel project `eric-portfolio` (repo erictweng/eric-portfolio, git-connected).
- **Sun math:** the NOAA solar position equations, run in the browser. No API.
- **Consumers:**
  - erictweng.com uses the CSS layer.
  - The Room portfolio (`portfolio-garden-webgl`, R3F 9 + three 0.187) uses the R3F wrapper once the room exists.
  - Amy's site (plain three.js) can import the core.
- **Repo:** public at `erictweng/light-lab`. Commits use Eric's noreply identity.

## Non-functional requirements
- At least 60 fps on a recent iPhone, at least 30 fps on a mid-range Android, with quality stepping down automatically. Desktop at 60 fps.
- CSS layer: under 2 ms of style/paint per frame on desktop, and no layout shift on the host page.
- Initial JS per study page: under 300 KB gzipped, not counting three.js.
- Accessibility: knobs and the slider work by keyboard and have labels. Reduced motion is respected.
- No cookies and no tracking.

## MVP scope / v2 backlog
**v1:** the lab shell; the sun module; the room-wall 2D study (CSS + GLSL); the CSS sunlight layer on erictweng.com; a stand-in 3D room; the four 3D studies; the R3F wrapper; a `docs/<study>.md` for each study.
**v2:**
- More 2D studies (water caustics, toon/painterly light).
- Dropping the modules into the real Room portfolio once it exists.
- CSS layer on Amy's site and Quest Coder.
- Real weather.

## Milestones & acceptance criteria
- **M0 — Shell + sun (by Dec 3):** Vite + TS multi-page repo, `sun.ts`, the clock with slider and "Back to now", the index, and a Vercel preview.
  - ✔ Elevation and azimuth are within 0.5° of the NOAA calculator at 3 Danville times (sunrise, noon, an hour before sunset).
  - ✔ The label shows Danville time in another timezone (tested with TZ override).
  - ✔ The slider stays put until "Back to now", and a reload goes live.
- **M1 — Room-wall 2D study + CSS layer (by Dec 15):** blinds and a plant on a wall, built in CSS and in GLSL, with the toggle, frame time, knobs, "How it works" and `docs/room-wall.md`. Also the CSS sunlight layer package, wired behind content on erictweng.com. (Renamed in the UI to "Window light"; URL kept.)
  - ✔ Both versions match the sun at 4 set times (side-by-side screenshots).
  - ✔ Frame-time budget met on iPhone and desktop.
  - ✔ The host page's text contrast is unchanged and clicks pass through.
  - ✔ Reduced motion gives a still frame.
- **M2 — 3D stand-in room + sun (by Dec 22):** desk wall, window with blinds, plant and floor. The sun drives the sky, directional light, shadows and fog. Includes the R3F wrapper and a test example.
  - ✔ Noon, golden hour and night read correctly.
  - ✔ 60 fps on desktop and at least 30 fps on a mid-range phone.
  - ✔ The R3F example renders the same frame as the plain three.js version.
- **M3 — Light cookie (by Dec 31):** blinds and leaves projected into the room through a texture, with sway.
  - ✔ The cookie's angle follows the sun's azimuth.
  - ✔ The softness knob changes the blur in real time.
- **M4 — Soft shadows + AO (by Jan 8):** PCSS-style softening (shadows get softer farther from the object) plus ambient occlusion (AO), with the quality step-down.
  - ✔ Contact shadows look darker in the A/B screenshots.
  - ✔ The phone budget is still met.
- **M5 — God rays (by Jan 15):** light shafts through haze from the window.
  - ✔ The rays fade with sun elevation and haze.
  - ✔ They're the first effect dropped on budget overrun.
  - ✔ All five studies are linked from the "spaces" section on erictweng.com.

## Decisions log
- Product = a lab of small light studies (demo + how-it-works + module) — Eric
- 2D studies are built in CSS and in GLSL side by side, with frame time — Eric
- The four 3D effects are in v1, built in the order sun → cookie → soft shadows/AO → god rays — Eric
- Own repo; "spaces" on erictweng.com; modules reused — Eric
- The sun follows Danville, CA's real sun on Danville's real time, with a label — Eric
- Slider stays until "Back to now"; reload resets — Eric
- First 2D scene = a wall with window blinds (props later removed: lighting only) — Eric
- Core = plain TS + three.js + GLSL, with a thin R3F wrapper for the Room portfolio (not the golf world) — Eric
- CSS sunlight layer for any DOM site, placed behind content with pointer-events off — Eric
- 3D studies light a bare test room until the real room exists — Eric
- Study page = full-screen demo + slider + toggle + knobs + collapsible "How it works" — Eric
- Phone budget: 60 fps on iPhone, 30 floor on Android, auto step-down, still frame for reduced motion — Eric
- Soft targets: shell + first study by Dec 15, all 3D by mid-January — Eric
- CSS layer goes on erictweng.com first — Eric
- Hosted on its own Vercel project (custom domain later dropped, see below) — Eric
- Lab look: quiet, sunlit-style off-white wall, mono labels, index lit live — Eric
- v1 = 5 studies — Eric
- Public repo with `docs/<study>.md` mental-model notes — Eric
- Stay on https://light-lab-tan.vercel.app; no `lab.erictweng.com` (2026-12-01) — Eric
- ~~Room-wall scene = wooden table + own urban assets~~ superseded: **the lab is lighting only, no drawn assets** (2026-12-01). 2D = a bare wall with window grid, blinds and leaf shadows. 3D = a bare matte room with three grey test primitives — Eric
- Grey test primitives (sphere, cube, cylinder) kept in 3D as light receivers so shadows/AO have something to land on — Decided by agent (lighting test convention; easy to remove)
- The sunlight layer blends screen on dark pages and multiply on light pages, with the background change capped at 0.12 so text stays AA — Decided by agent (erictweng.com is black, where multiply would do nothing)
- No WebGL → CSS version; pause when hidden; moonlight at night — Decided by agent (no objection)
- Non-goals list — Decided by agent (no objection)
- Quality never steps back up mid-session — Decided by agent (avoids oscillation)
- NOAA equations for the sun — Decided by agent (no API, accurate to well under 0.5°)

## Open questions / parked
- Resolved: the Vercel project `eric-portfolio` (repo erictweng/eric-portfolio, git-connected) serves www.erictweng.com. The live bundle hash matches the local build.

## Risks
1. **The CSS blur stack on phones:** sunlit.place's many blurred divs are heavy. Mitigation: the quality attribute, step-down, and measuring on a real iPhone in M1.
2. **Without the photos, the room is generic.** It loses the "it's my room" point. Mitigation: ask again at M1 and swap in the real look later.
3. **Scope:** four 3D effects in 6 weeks during a job hunt. Mitigation: each milestone ships on its own, and god rays are last and cuttable.
4. **The Room portfolio may change shape before integration.** Mitigation: a thin wrapper plus a plain-three.js core with no room-specific assumptions.

## Appendix — reference teardown
sunlit.place uses no WebGL, canvas or shaders: it's React plus pure CSS. From back to front:
- a rotated window rig (shutter slats plus one bar)
- leaf divs, each with its own `blur()` (blur stands in for distance from the wall)
- six progressive blur strips
- a falloff gradient
- a `multiply` overlay for sunset
- a grain layer

Leaves sway on 3–6 s CSS loops, and the sunset fade takes about 10 s. It reads as real because it copies how a sunlit wall looks, not because it computes light. Screenshots are in `refs/`.
