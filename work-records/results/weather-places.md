# Weather, dirt and wear on everything that stands (track weather-places)

Workspace `w/weather-places`, commits on top of `dd45ea5` (list at the end). Own scripts in `w/weather-places-tmp`, pictures and tables in `results/weather-places/`.

## What was checked

| What was checked | Result before | Repaired how | Still open |
|---|---|---|---|
| Snow on every kind (base, town, walls, trees, rocks, poles, ore, bridges), 0/20/60/120 s and thaw | grows and goes everywhere, evenly (0, .15, .45, .9) | what comes during a match begins clean: buildings, walls and now crates and repaired bridges as well | |
| Snow at the edges of roofs | flat ovals that hung in the air next to the edges | `Hangings`, `SnowEdges`: a rounded roll fitted to the real edge of the model, icicles below it, slabs that break off in the thaw; gone at once when a house is sold or blown up | |
| Rain and meltwater at eaves | ran from the eaves of the old flat pictures, on two sides only | `ModelRoof`: the true edges of every model, all sides | |
| Conifers in snow | stayed green, their twigs are too steep | every twig is a small shelf (`modelShader`) | |
| Rust and stains of age | walls, fences, bridges, trees, ore: 0 for the whole match; rain changed nothing | `Aging` + `Surroundings`: everything that stands ages, a third faster where it is wet | |
| Soot | 0 everywhere, whatever burnt next to it | explosions and fires leave soot on what stands around, rain washes it off in some minutes | |
| Mud on buildings | 0 always, buildings stayed clean in the deepest mud | rain and thaw splash the ground against the foot of walls: little on paved land, much in mud; shells throw earth; it crumbles off in 40 minutes | |
| Old concrete and plaster | no cracks | `cracks.glsl.ts`: hair cracks that spread with the age | |
| Sand storm | dust on things, nothing on the land | `sandShader.ts`: streaks along the wind, hollows and lee sides fill, ripples where it is thick; goes with rain or time | |
| A hit on a building in snow | all of its snow and that of its yard was gone at once (100 to 45 percent health: 90 percent of the snow) | a shell reaches only a part of something large; where soot has settled the snow has holes | |

