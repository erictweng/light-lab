# Sun (3D): how it works

Live: https://light-lab-tan.vercel.app/studies/sun/
- `?at=15:45` pins a time, `?window=1` starts at the window.
- The same scene through React Three Fiber: `/studies/sun/r3f.html`.

## The scene (lighting only)
- a bare matte room: off-white walls and a grey floor
- a south-west window with a grid and venetian blinds over the top 60% (the light's shape)
- three grey test primitives (sphere, cube, cylinder), so shadows and shading have something to land on

No textures and no props: every colour comes from the sun, the sky or the night.

## Mental model
1. **One sun, every value.** `SunRig.update(date)` is the only thing that touches the lights. It sets the sun light's direction, colour and strength, the shadow camera, the sky dome, the hemisphere fill (sky colour above, ground colour below), the fog colour and density, and the exposure. Nothing can drift out of sync because nothing else writes those values.
2. **The direction is the M0 maths.** NOAA gives the sun's elevation and azimuth. `skyDirection(az, el)` turns them into a vector (+X east, −Z north, +Y up). The room is rotated 135° so its window faces compass 225°, south-west. So the patches land where they would in a real south-west room in Danville:
   - In the morning the sun is south-east, so light grazes in onto the side wall.
   - By mid-afternoon it's straight out the window, so the full window-and-blinds patch lands on the back wall.
3. **Colour comes from the air.**
   - A low sun crosses more atmosphere, blue scatters out, and the light turns amber.
   - The sky dome is Preetham's scattering model (three.js `Sky`).
   - Haze adds particles: higher turbidity and Mie scattering give a whiter sky, thicker air and a weaker sun.
4. **A shadow is a depth photo from the sun.** The shadow map renders the scene from the light's point of view. Anything farther away than what the light "sees" is in shadow.
   - The blinds, the window grid and the test shapes are real geometry, so their shadows are real.
   - Light leaks, and how they were fixed:
     - The ceiling has to be a solid slab. A one-sided plane let the sun straight through, as bright triangles on the upper walls.
     - Walls run through the floor and ceiling slabs and past each other at the corners.
     - The shell casts shadows from its outer faces (`shadowSide = FrontSide`). three.js renders back faces into the shadow map by default, which is the ceiling's inner face, exactly where the walls meet it. That leaked thin lines of light along every seam.
   - Slats are 6 mm thick, more than one shadow texel, or they sparkle.
5. **Night** swaps to one dim blue moon light from the south-east (only one directional light, so shadows never double up) and raises the exposure, the way your eyes adjust.

## Plain three.js and R3F
- `src/three/sunRig.ts` is the core: plain three.js with no framework.
- `src/three/r3f.tsx` is `<DanvilleSun time haze focus quality />`. It attaches the same `SunRig` to R3F's scene and renderer and adds no logic of its own.
- The proof: the plain page and the R3F page, screenshotted at 12:00 and 15:45, are **byte-identical** (difference 0).

## Frame time and quality
The meter is the same as M1. Over 20 ms for 2 s steps quality down one tier, and it never steps back up:
- tier 1: shadow map 2048 → 1024 and pixel ratio 1
- tier 2: shadow map 512 and the tree stops swaying

## How to recognise this next time
If a 3D scene's lighting looks "off", check whether the light direction, the sky and the fog come from the same source. If they're set separately they drift apart. Drive them all from one function of the sun.
