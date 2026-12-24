# air-rain: what moving air does to rain, puddles, wet roads and mud

Workspace `lab/w/air-rain` (branch `air-rain`, base `54edc26`, with the core up to `5a23223`). Scripts `lab/w/air-rain-tmp/`, pictures `lab/results/wind/air-rain/`.
All of it is display only: `src/game` is untouched. Everything new runs in the 3D view only (`viewFrame.isSolid`), the classic view stays as it was.

## Where it lives

| File | What it does |
|---|---|
| `vfx/air/wet/BlownWater.ts` | remembers what air has done to the water on the ground: level of the puddles and film on the road, blocks of 8 m that wake and sleep |
| `vfx/air/wet/WetAirModule.ts` | asks the one field of air for rotors, jets, trails, fires and fronts and hands them to the water; mud on units and walls |
| `vfx/air/wet/WetSpray.ts` | what flies: sheets and strings of drops, mist ring, spiral off the blades, white dome of a heavy front, steam |
| `vfx/air/wet/RainAir.ts` | bends falling rain and hail on the graphics card: rotors, gaps behind explosions, tornado, lee of houses |
| `vfx/air/wet/Squall.ts` | sheets of rain, waves on puddles and drying on the windward side, all from one wind |
| `vfx/air/wet/Tremors.ts` | rings on puddles below heavy tracks and with far explosions |
| `vfx/outdoors/Showers.ts` | drops and ice that trees, wires and roofs let go when something shakes them |
| `view3d/ground/wetAirShader.ts` | all of it on the ground. Stored in the two free channels of `uPress`: the land shader stands at exactly 16 textures |
| `test/vfx/BlownWater.test.ts` | ten tests: calm costs nothing, a rotor empties a pool, the water comes back, it sleeps again, one gap per explosion |
