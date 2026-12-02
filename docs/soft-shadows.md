# Soft shadows + AO (3D): how it works

Live: https://light-lab-tan.vercel.app/studies/soft-shadows/
- URL options: `?at=15:30`, `?shadow=hard|fixed|pcss`, `?sun=6`, `?ao=0`, `?aoview`, `?aoi=0.9`, `?aor=0.35`.
- Lighting only: the same bare room, three grey shapes and the M3 light cookie.

## Mental model: the sun has a size
The sun is a disc 0.53° wide, not a point. Picture standing in a shadow's soft edge: you can see part of the sun's disc. So:

**penumbra (m) = gap between the caster and the receiver × tan(0.53° × sun size)**

That's about 9 mm per metre for the real sun. A shadow is sharp where the object touches the floor (gap 0) and softens as the gap grows. That's called *contact hardening*. A blur that's the same everywhere can't do it.

## PCSS, step by step (per pixel)
1. **Blocker search.** Read the shadow map at 16 points around this pixel. Average the depths of whatever sits between it and the sun.
2. **Penumbra estimate.** The shadow camera is orthographic, so depth is linear: `gap (m) = (receiver depth − blocker depth) × (far − near)`. Then apply the formula above.
3. **Filter.** Average 16 shadow tests over a disc that wide.

**Pitfalls handled:**
- **Receiver-plane depth bias.** On a tilted floor the depth changes across a wide filter disc. If every sample is compared against the centre depth, the floor shadows itself (acne). The shader uses screen-space derivatives to work out the floor's depth slope and compares each sample against the floor's depth at that sample.
- **Raw depths.** three's PCF shadow map uses hardware compare samplers, which only answer lit/unlit. PCSS needs the actual depth (step 1), so the renderer switches to `BasicShadowMap` and the one-tap test is replaced with `llSoftShadow()`.
- **Patch by code, not comments.** three's build strips GLSL comments, so the patch looks for the line `float depth = texture2D( shadowMap, shadowCoord.xy ).r;`. A unit test runs every patch against three's real shader, so an upgrade that moves it fails in CI.

## Ambient occlusion that only dims sky light
AO answers "how much of the sky can this point see?" A corner, or the floor right under the sphere, sees less sky, so less *sky and bounce* light arrives there.

It must not dim direct sun: if the sun reaches a point, it reaches it fully, and that's the shadow map's job. Most post-process AO multiplies the finished image, which also darkens sunlit patches. Here:
1. GTAO (three's `GTAOPass`, output off) renders a half-resolution AO texture first.
2. The room's materials read it at their own pixel and multiply only `indirectDiffuse` and `indirectSpecular`.

Measured at 15:30 (screenshots, AO off → on):

| Region | Change |
| --- | --- |
| Floor under the sphere | −25% |
| Cube base | −11% |
| Back corner | −7% |
| Open floor | 0% |
| **Sunlit wall patch** | **0%** (the sun is untouched) |

## One sun
The *Sun size* knob drives both the shadow-map penumbra and the M3 cookie's blur, because it's the same sun.

## Cost
`window.lightLabBench({shadow, ao}, 30)` renders 30 frames GPU-synced. Results on this Mac's browser at 1440×900:

| Setup | ms/frame |
| --- | --- |
| Hard | 0.42–0.47 |
| PCSS | 0.26–0.62 (noisy) |
| PCSS + AO | 0.90–0.97 |

Quality step-down:
- tier 1: 8 samples instead of 16, AO at quarter resolution, 1024 shadow map
- tier 2: AO off, 512 shadow map

## How to recognise this next time
- If shadows look "pasted on", check whether they sharpen at contact.
- If corners look flat, check whether the ambient light is occluded there.
- If sunlit areas look muddy, check whether your AO is darkening direct light. It shouldn't.
