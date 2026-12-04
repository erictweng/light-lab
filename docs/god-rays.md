# God rays (3D): how it works

Live: https://light-lab-tan.vercel.app/studies/god-rays/
- URL options: `?at=15:30`, `?view=window|room`, `?haze=0.45`, `?strength=1`, `?rays=0`, `?raysonly`, `?still`, `?lock` (no quality step-down).
- Lighting only: the same bare room, grey shapes, M3 cookie and M4 soft shadows + AO.

## Mental model: the air glows where the beam crosses it
Haze and dust bounce a little sunlight toward your eye wherever a beam passes through them. So the beam itself becomes visible. Along one line of sight, the brightness you see is the sum over every point on that line of:

**in the sun? × scattering (haze) × phase (how much heads your way) × transmittance (how much survives the trip)**

## Per pixel
1. **Reconstruct.** Read the scene's depth and rebuild the world position of the first surface.
2. **March.** Take 32 steps from the eye to that surface. The start point is jittered per pixel, so the steps read as fine grain instead of bands.
3. **In the sun?** Check two things the lab already has:
   - the **shadow map** (walls, shapes)
   - the **M3 light cookie** (bars, blinds, leaves), through the same uniform objects

   So the shafts carry exactly the stripes the floor gets. Only the room's own air counts. Marching on past the window turned the glass into a jagged bright block at half resolution.
4. **Phase.** Henyey–Greenstein with g = 0.55, mixed 70/30 with isotropic. Haze scatters mostly forward, so shafts are brightest when you look toward the window. That's why the default camera faces the window.
5. **Composite.** The scene is rendered to a linear HDR target. Then scene + rays are tone-mapped and converted to sRGB once, in one pass. Doing it twice would wash out the image. The rays run at half resolution with a 5-tap tent filter.

## Fades
`godRayStrength(elevation, haze) = smooth(−1°, 4°, elevation) × scattering(haze)`, where `scattering(haze) = 0.012 + 0.11 × haze` per metre:
- zero below the horizon
- fades in over the first few degrees above it
- clean air still shows faint shafts; haze thickens them

Unit-tested. In screenshots (3:30 PM, shaft region, compared with rays off): haze 0% adds +7, haze 45% adds +22, haze 100% adds +28 (8-bit grey). At 4:40 PM (sun 1.2°) the shafts are nearly gone.

## Budget: rays go first
`qualityPlan(tier)`:
- tier 1 turns **only** the rays off
- tier 2 then lowers the shadow-map and AO quality

The meter shows "Rays dropped for budget" when that happens. This fired by itself in the GPU-less test browser, which is why `?lock` exists for screenshots.

## Cost
GPU-synced `lightLabBench(on, 30)` on this Mac, whole frame including PCSS and AO:
- rays off: 0.86–1.27 ms
- rays on: 0.93–1.22 ms

The difference is inside the run-to-run noise here, so treat it as roughly +0.1 ms on this machine. Phone emulation: 17.9 ms (56 fps). **Not measured on a real phone GPU.**

## How to recognise this next time
If a beam should be visible, ask whether the medium between the light and the eye is being lit. Then reuse whatever already answers "is this point lit?" (shadow map, cookie) along the view ray, rather than faking it with a radial blur.

## Defaults (after Eric's review)
The first version was too strong: milky shafts flooded half the room. Now:
- **Haze:** 25% (was 45%).
- **Strength:** about half what it was.
- **Soft knee:** `rays / (1 + 0.6·rays)`, so thick haze glows but can't flood the scene.
- **Window:** the opening is plain, with no grid, blinds or leaves. It shows a blank off-white backdrop instead of the sky, so the study is only the shafts.
  - Add `?window` to the URL to bring back the grid, blinds, leaves and sky.
