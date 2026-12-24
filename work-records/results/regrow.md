# Meadows that grow back

Workspace `$WORK/lab/w/regrow`, on top of `dd45ea5`. Pictures in `$WORK/lab/results/regrow/`.
All numbers (seconds, wear, stages) stand in one file: `src/engine/vfx/terrain/turf/turfRules.ts`.

## 1. What makes grass disappear, and whether it came back

| Cause | Value that did it | Before | Now |
|---|---|---|---|
| The climate alone (the player's picture) | `uMud` of the whole map: 1 after some five minutes of rain, 62 to 96 % of the blades gone | everything brown, and three minutes after the rain all of it back at once | living roots hold the earth (`ROOTS`): the meadow gets darker and wet, puddles in hollows, mud only where the turf is gone |
| Tracks, wheels | `soil` 0.57 at the very first crossing, fades with 90 s, below a crust with 1100 s | bare after one tank, grown over like a fade | one crossing bends the grass, about six of a heavy tank kill it, more in mud (`WEAR`), ragged edges |
| Boots | nothing | never | a path of its own after some thirty steps on the same line (`STEP_WEAR`) |
| Craters, thrown earth | `soil` ≥ 0.75 | bare for the whole match | shape stays, green from the rim inward, rushes on a wet bottom |
| Fire | `soot`, fades with 1500 s | black for a quarter of an hour, then a fade | black, grey ash, then the freshest green; an edge of straw |
| Blood, oil, floods | film on top of the blades | grass below unharmed | a pool of oil kills in 75 s, blood thins, 16 units of water drown in 260 s |
| Buildings | a ring in the shader (`uBuilt`), gone in the frame in which it is sold | full meadow at once | trodden down within 9 s, bare when sold, then it greens |
| Bombardment | film of `GroundScars`, 420 s and more, on top of living grass | brown film on green blades | heat dries the grass around, the film lies on bare ground only |
| Too many pages | the oldest page is given up | marks vanished at once | the turf remembers without pages |

## 2. Checked

(being filled in)
