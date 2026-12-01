# Window light (2D): how it works

Live: https://light-lab-tan.vercel.app/studies/room-wall/
- `?at=16:20` pins a time
- `?mode=gl` starts on the shader
- `?still=1` stops the sway

**Lighting only:** no drawn assets. A bare off-white wall and the light that falls on it.

## Mental model
1. **You never see the window, only its light.** The patch is the window's shape projected onto the wall.
   - A higher sun drops the patch lower and squashes it.
   - A sun off to the side slides the patch and slants it (skew).
2. **Anything between the window and the wall cuts shapes out of the patch:** the window grid, the blind slats, and the leaves of a tree outside.
3. **Blur = distance.**
   - The blinds sit in the window, so their stripes stay fairly sharp.
   - The tree is metres away, so its leaves are soft blobs.
   - The *Tree distance* knob moves the tree: farther gives softer, smaller leaf shadows.
4. **Colour = multiply.** The wall is painted fully lit. The light layer is a shade map that multiplies it: the shade colour where the sun is blocked, the sun's colour in the patch. Golden hour is just a warmer patch and shade.

## One rig, two renderers
`src/studies/roomWall/rig.ts` turns the sun plus the knobs into numbers:
- patch centre, size, skew and stretch
- edge softness
- slat duty (how much of each slat period is shadow)
- leaf ellipses (seeded, so both renderers get the same leaves)

The two renderers draw from those numbers:
- **CSS** (`cssRenderer.ts`): divs. A patch in the light colour, shade-coloured slats (`repeating-linear-gradient`), grid bars and leaf blobs, each with its own `filter: blur()`, multiplied onto the wall.
- **GLSL** (`glRenderer.ts`): one fragment shader. Each shape is a distance from an edge. CSS `blur()` is a Gaussian, and a Gaussian-blurred band has an exact formula, `Φ((hw − d)/σ) − Φ((−hw − d)/σ)`, so the shader uses that formula.

**Parity:** screenshots of the CSS and GLSL versions differ by 0.20–0.53 levels out of 255 on average (95th percentile ≤ 3).

## Frame time and quality
- The readout is the page's frame cadence (`requestAnimationFrame` deltas over the last 60 frames).
- If it stays over 20 ms for 2 s, quality drops one step and never comes back up:
  - CSS: half the leaves and no per-leaf blur, then the sway pauses.
  - GLSL: 60% resolution, then half the leaves and no sway.

## How to recognise this next time
If a shadow "looks fake", check three things:
- Is its softness proportional to how far the caster is from the surface?
- Is the shade colour tinted rather than grey or black?
- Does it multiply the surface rather than cover it?
