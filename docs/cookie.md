# Light cookie (3D): how it works

Live: https://light-lab-tan.vercel.app/studies/cookie/
- URL options: `?at=15:45`, `?mode=geometry`, `?tilt=`, `?leaves=`, `?dist=`, `?soft=`, `?still`.
- Lighting only: the same bare room and grey test shapes as the sun study.

## Mental model
1. **A cookie is a stencil for light.** The window's light shape lives in two black-and-white images: the window plane (grid + blinds) and a canopy plane outside (leaves). The panel shows both.
2. **One ray per pixel.** For each lit pixel the shader:
   - steps toward the sun until it reaches the window plane
   - reads the stencil there
   - keeps going to the canopy plane and reads that stencil too
   - multiplies the sun light by both values

   This is a ray-plane intersection, `t = (planeZ − p.z) / L.z`, done in room-local coordinates.
3. **Outside the opening means wall.** If the ray crosses the window plane outside the opening, the cookie returns 0. Returning 1 there left a thin lit seam between the frame and the shadow map's wall edge.
4. **Blur is physical.** The sun is 0.53° wide, so a shadow edge `t` metres from its caster blurs by `t × tan(0.53°)`, about 9 mm per metre:
   - the blinds, 1–4 m from the floor and walls, stay fairly sharp
   - leaves 10+ m away blur by about 10 cm, which is why real leaf shadows are soft blobs

   The shader turns that width into a mip level (a pre-blurred copy of the texture): `lod = log2(penumbra / texel)`. *Softness* scales the sun's size: ×1 is the real sun, higher acts like a hazier, bigger light.
5. **The blinds depend on the sun, not just the tilt.** A slat of depth `d` tilted by `θ` throws a shadow of `d·|sin θ + cos θ·tan(profile)|` on the window plane. The profile is how steeply the light comes down through the window. So open blinds throw 88% stripes at 12:30 and 49% at 15:45 (same 20° tilt).

## Cookie vs geometry (the gate)
Geometry mode renders the real slats, the rails and the frame, plus the same seeded leaves as invisible discs, into the shadow map:
- `colorWrite`/`depthWrite` are off on the discs, so the camera never sees them but the shadow pass does.
- Both modes put the pattern in the same place.
- Geometry edges are hard and fixed (PCF). The cookie's soften with distance.

Benchmark: `window.lightLabBench(mode, 40)` renders 40 frames back to back and waits for the GPU (`gl.finish`). Steady-state results from this Mac's browser at 1440×900:

| Sun | Cookie | Geometry |
| --- | --- | --- |
| 12:30 | 0.78–0.92 ms/frame, 49 draw calls | 1.29–1.40 ms/frame, 178 draw calls |
| 15:45 | 0.38–0.46 ms/frame, 49 draw calls | 1.02–1.10 ms/frame, 213 draw calls |

So the cookie costs about 1.5–2.5× less per frame and about 4× fewer draw calls, and it gets softer, more accurate edges. The first run of each mode is slower (shader compile), so it's excluded. Not measured on a phone GPU.

## How it plugs into three.js
`patchMaterial` hooks `onBeforeCompile` on the room's materials:
- the vertex shader passes the world position through
- the fragment shader inserts `directLight.color *= lightCookie();` right before `RE_Direct` in the directional-light loop, so the cookie multiplies after the shadow-map test

No custom material, so it works with any `MeshStandardMaterial`.

## How to recognise this next time
If a light pattern repeats (blinds, grilles, leaves, stained glass) and its caster is never seen up close, it's a texture problem, not a geometry problem. Project it, and let distance pick the blur.
