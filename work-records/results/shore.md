# Banks of rivers, lakes and seas

Workspace `$WORK/lab/w/shore`, on top of `dd45ea5`. Pictures in `$WORK/lab/results/shore/`
(single pictures in `raw/`). Nothing of `src/game` is touched. Nearly everything lies in new files in `view3d/ground/shore/`.

The player: the river bank looks only mediocre.

## 1. How it works now

| Part | What one sees | Where |
|---|---|---|
| Character of a place | sand, gravel, meadow down to the water, edge of earth, wall in towns; chosen by a hash of the place, the same for every player | `BankTraits.ts`, `quays.ts` |
| Shallows | the bottom goes down below clear water: ripples of sand, pebbles, weed, sand banks; pale green, then deep blue by depth; refraction and nets of light | `beachShader.ts` |
| Wash | every tongue has its own time, leaves dark wet sand and a lace of foam that sinks in; breakers on the windward side, calm in bays; ships, shells and wading people push it up | `beachShader.ts`, `Surges.ts` |
| Current | runs along the bends of the river, whirls behind points of land and stones; oil and blood drift with it | `RiverFlow.ts`, `BankWakes.ts` |
| What stands and lies there | reeds, sedge, lawns, stones with moss, driftwood, water lilies, floes; bend with the gusts, are pressed, torn out, burnt | `growthPlan.ts`, `BankGrowth.ts`, `plantShader.ts`, `findMesh.ts`, `findShader.ts` |
| Edges and walls | earth with roots and hanging grass, quay walls with kerb, stains, weed, drains, ladders | `bankLines.ts`, `edgeMesh.ts`, `edgeShader.ts` |
| Life | dragonflies, small fish that flee, frogs that jump | `BankLife.ts`, `lifeShader.ts` |
| Weather | rain raises the water, makes it brown at earth banks and runs down in runnels; drought lowers and clears it; storm throws spray at walls and stones; winter: one sheet of ice in bays, loose floes outside | `Shore3D.ts`, `BankSpray.ts` |
| Mirror | banks, trees, bridges and ships in calm water (from High on) | `WaterMirror.ts`, `mirrorShader.ts` |
| Hits | pits that fill with water and are levelled by the waves, tracks and blood are washed out of the sand | `BedPits.ts`, `Shallows.ts`, `landShader.ts` |
| Sound | small water laps near the middle of the picture, more in wind, a frog now and then | `vfx/sound/Lapping.ts`, `public/res/sound/bank/` |

## 2. Checked

(being filled in)
