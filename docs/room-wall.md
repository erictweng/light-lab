# Room wall: how it works

Live: https://light-lab-tan.vercel.app/studies/room-wall/ (add `?at=16:20` to pin a time, `?mode=gl` to start on the shader, `?still=1` to stop the sway).

## The scene (all assets drawn in code, in `public/assets/`)
- **Concrete wall** (`concrete.svg`): poured-concrete panels with faint formwork seams and tie holes.
- **Oak table on black steel hairpin legs**: oak grain (`oak-grain.svg`), legs (`hairpin-leg.svg`).
- **Snake plant in a concrete pot** (`plant.svg`). Its silhouette also casts the plant's shadow.
- **Books and an enamel mug** (`books-mug.svg`).
- **Out of frame:** a steel-grid city window with blinds, and a street tree outside it.

## Mental model
1. **You never see the window, only its light.** The light patch is the window's shape projected onto the wall. A higher sun drops the patch lower and squashes it. A sun off to the side slides the patch and slants it (skew).
2. **Anything between the window and the wall cuts shapes out of the patch:** the steel grid, the blind slats, the tree's leaves, the plant.
3. **Blur = distance.** The tree is metres away, so its leaves give soft blobs. The plant is centimetres from the wall, so its shadow is crisp. The *Plant gap* knob moves the plant away from the wall: the shadow gets bigger, softer and shifts further.
4. **Colour = multiply.** The wall is painted fully lit. The light layer is a shade map that multiplies it: the shade colour where the sun is blocked, the sun's colour in the patch. Golden hour is just a warmer patch colour and a warmer shade.
5. **Objects get the room's light, not the patch.** The table, plant and books go through an SVG colour-matrix filter tinted to the room's light. They're in front of the wall, so the patch doesn't land on them.

## One rig, two renderers
`src/studies/roomWall/rig.ts` turns the sun plus the knobs into numbers: patch centre, size, skew and stretch, edge softness, slat duty (how much of each slat period is shadow), leaf ellipses (seeded, so both renderers get the same leaves), and the plant-shadow offset, scale and blur. Both renderers draw from those same numbers.

- **CSS** (`cssRenderer.ts`): divs. A patch in the light colour, shade-coloured slats (`repeating-linear-gradient`), grid bars, leaf blobs, and a plant-shaped `mask-image`. Each has its own `filter: blur()`, and the layer uses `mix-blend-mode: multiply`. The browser's compositor does the work.
- **GLSL** (`glRenderer.ts`): one fragment shader. Each shape is a distance from an edge. CSS `blur()` is a Gaussian, and a Gaussian-blurred band has an exact formula, `Φ((hw − d)/σ) − Φ((−hw − d)/σ)`, so the shader uses that instead of guessing the softness. The plant silhouette is a mipmapped texture, and the blur picks the mip level.

**Why the match matters:** screenshots of the two renderers differ by 0.25–0.53 levels out of 255 on average (95th percentile ≤ 3) at 09:30, 12:00, 15:30 and 21:00. My first shader used a `smoothstep` edge and came out visibly sharper than CSS. Blurring a striped pattern washes out the contrast far more than softening a single edge does, so I switched to the exact Gaussian formula.

## Frame time and quality
The readout is the page's frame cadence (`requestAnimationFrame` deltas over the last 60 frames). If it stays over 20 ms for 2 s, quality drops one step and never comes back up:
- CSS: tier 1 = half the leaves and no per-leaf blur; tier 2 = sway paused.
- GLSL: tier 1 = 60% resolution; tier 2 = half the leaves and no sway.

Note: CSS animations can run on the compositor thread, so the rAF number can look better than what the GPU is actually doing. Treat it as the main-thread view.

## How to recognise this next time
If a shadow "looks fake", check three things: is its softness proportional to the caster's distance, is the shade colour tinted (not grey or black), and does it multiply rather than cover? Those three carry most of the realism.
