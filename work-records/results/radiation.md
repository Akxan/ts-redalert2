# Radiation that frightens

Workspace `$WORK/lab/w/radiation`, on top of `dd45ea5`. Pictures in `$WORK/lab/results/radiation/`
(sheets with labels; the single pictures are in `raw/`). Nothing of `src/game` is touched.

The player: the radiation looks mediocre, its colour is too much like the grass, also that of the desolator; make it terrifying.

Why it was so: the only thing one saw was a pale green tint on the tiles, drawn by the light of the match, on a meadow that is green already.
Nothing died, nothing glowed, nobody in it looked sick.

## 1. How it works now

| Part | What one sees | Where |
|---|---|---|
| Memory of the land | every cell knows glow, death, healing and a wave of light, 30 steps per second, sleeps when nothing changes | `vfx/radiation/Contamination.ts` |
| The land dies | grass pale, rust, black, broken; bare crust with cracks; snow turns to yellow slush with holes; asphalt blisters; water dead with scum and foam; ragged front, no diamonds; stays dead when the glow has gone, comes back slowly | `view3d/ground/poisonShader.ts`, `vfx/terrain/paint/*` |
| The poison glows | nearly white in the core, acid yellow-green, always in cracks and pools between black, cold violet shimmer at the strongest places, breathes, goes out crack by crack; light from below on people, hulls, walls, trees | `LandPoison.ts`, `poisonShader.ts`, `lightShader.ts` |
| The air | low rolling fog lit by the pools, fumes, ash that glows and flies away with the wind, bursting blisters, hissing rain and melting snow, short discharges, white specks for one frame, heat shimmer | `PoisonFog.ts`, `PoisonAir.ts`, `poisonParticles.ts` |
| Living things and machines | glowing skin with veins, drops, coughing breath; eight kinds of death, flesh dissolves down to a glowing skeleton that crumbles; bodies rot fast; birds fall; trees lose their leaves; dust and burnt edges on hulls and walls, sparks | `Sufferers.ts`, `Doll.ts`, `melted.ts`, `LeafFall.ts`, `sicknessShader.ts` |
| The desolator | tanks and hoses pulse, torn ray with a white core and a black-violet rim that spits drops, the skeleton shines through the victim, deployed: a ring of light runs through all cracks with every pulse | `Desolators.ts`, `XRay.ts`, `things/tanks.ts`, `energy/beams.ts` |
| Sound | single clicks of a counter, faster the nearer the middle of the picture is to the zone and the stronger it is, hum, brew, hiss | `vfx/sound/Fallout.ts`, `public/res/sound/radiation/` |

A mod whose `RadColor` is not green gives its own hue to all of it (`poisonColors.ts`).

## 2. Checked

(being filled in)

## 3. For whoever joins the tracks

**Two commits are newer than the state that was joined at 15:25 (`d32e761`), please take them too:** `95270ed` (in the joined state `Aging.update` writes the rust of every tree
before `wither` reads its share out of the same number, so no tree would lose its leaves any more; now the share has a number of its own) and `2a7f035` (painters look for poison only in
a box around it). Both touch only files of mine, but for `Figure.ts`.

Trial merges of the state of 15:20 with every other track (in a clone of my own). Everything not named here joins without a conflict. In every case both sides stay.

| Track | File | What to do |
|---|---|---|
| perf, pieces, perf-* | `FigureBatch.ts` (their `figureNumbers.ts`), `FigureField.ts` | in their `writeFigure` the second number of the last four is `(figure.hasPower ? 1 : 0) + packSickness(figure)`; the material of the models gets `uPoison, uPoisonScale, uPoisonLight` out of `landPoison.uniforms` (also the material of the heaps) |
| curtain, chrono, air-plants | `modelShader.ts`, `lightShader.ts`, sound tables, `shots.ts` | keep my line `sicken(...)` as the last one that changes `seen`, only the white flash comes after it; the poisoned light comes before the mixing with `surface.a` |
| people-hit, weather-units | `PersonSkin.ts`, `VehicleSkin.ts` | keep `figure.taint = taintOf(unit)` |
| air-snow | `landShader.ts` | their snow first, then mine: it takes from `snow.over` and makes slush of what is left |
| air-water | `waterShader.ts` | their `coverWater(water)` first, then `poisonWater(...)` |
| air-heat | `ShimmerLayer.ts` | mine makes the air above the zone wobble too (`HeatWave.ts`, `weatherNoise.ts`) |
| air-living | `Flock.ts` | mine lets birds fall out of the poisoned air |
| breach-ground | `landMap.ts` | r and b of `uGroundMap` carry the number of the tile part (there is no `uPartNumbers` in the 3D shader any more) |

Textures of the land shader: `uTones` and `uPartNumbers` are gone (the table of tones stands behind the ramps in `uLandTones`, see `TONE_ROWS`; the numbers of the parts are in two
free channels of `uGroundMap`), `uPoison` is new: 15 with banks, regrown meadows and building sites. `src/test/rendering/ShaderLimits.test.ts` counts the textures of all shaders in all
variants and finds names that two painters share: run it after every merge (`node` is enough, see its head).
