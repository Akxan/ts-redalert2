# Breakable land: design and working core

The player: enough bombs bring a cliff down, more bombs turn the rubble into a real way right through the high ground.
Workspace `lab/w/breach` (commits on top of `dd45ea5`), contract for the three tracks `lab/results/breach-design.md`, pictures `lab/results/breach/`, scripts and test map `lab/w/breach-tmp/` (stay in the lab).

**What runs already.** With `gameOpts.breakableTerrain` cliffs crack, fall, leave a slope of rubble that people, tracks and hover craft use at once, are crushed to gravel (wheels too) and then are eaten away cell by cell until a level way goes right through a hill, a ridge or a plateau. Everything that stands there goes along, falls or dies, the way finding knows it, both players have the same state. The lobby does not have the switch yet (rules track R1), so nothing changes in a normal match.

**How to trigger it**
* No browser: `cd lab/w/breach-tmp; bun run tanks.ts MTNK 4 3000` (four tanks and a cliff), `follow.ts HTNK 4 9000` (one order, a way through 22 cells), `big.ts nuke 49 57 300`, `storm.ts`, `bots.ts` (list in the contract, section 0).
* In the 3D view: `./run.sh collapse.mjs CLIFF=hillfront TAG=x BLASTS=300,250,250,250,500,1000`.
* By hand in a match that has the option: `__ra2debug.game.breachTrait.strike({ power: 1000, falloff: 0.5, radius: 0, isTotal: false, tile: <foot or edge cell>, blow: { x: 1, y: 0 } })`.

| what was checked | result | how | still open |
|---|---|---|---|
| four Grizzlys at a cliff | cracks from 5.6 s, falls after 25.6–25.9 s, crushed at 39.6 and 53.5 s, next cell at 78 s | `tanks.ts`, `big.ts`, test | |
| big weapons | one Kirov 33 s with its flight, then one cell every 10 s; two V3 46 s; nuclear strike a bay of 9 and more cells at once and right through a ridge | `big.ts`, tests | several nuclear strikes one after the other |
| one order is enough | four Rhinos dig a level way through 22 cells in 479 s, drive after it and stop | `follow.ts`, test | |
| who can pass | people, tracks, hover craft from the first collapse, wheels from the first crush, ships never; flat cells of the way can be built on | tests, `sweep.ts` on hill, ridge, lake, terraces | wheels that stand on rubble |
| water | the heap becomes land, amphibious things drive up a high bank | `sweep.ts lake …` | never drawn |
| nobody locked in, nobody stuck | 60 units drive about under 125 strikes, four maps: none stuck, none locked in, two copies equal | `storm.ts`, test | |
| computer players | two of them, ten minutes, 600 strikes, 72 cuts: no exception, they build as without strikes, two copies equal | `bots.ts`, test | whether they really use a new way |
| switch off | not one bit changed: 70 state hashes of three battles are the same as on the original sources | `same.ts` | `replay-old` in the browser |
| what never moves | border, start places, bridges, tunnels, drills; for the time being cells under a building, water under a ship, the last way down of somebody | tests | |
| costs | shell on flat ground 1–2 µs, step 2–5 ms (60 cuts 7–9), one way graph 4–7 ms, **all 14 graphs 60–80 ms, most 178** | `cost.ts`, `many.ts` | R9, R12 |
| 3D view | section sinks, dust, ravine with rock walls, tank goes down with its ground and tilts, no error, no module switched off | `core-*.png`, `front-*.png`, `test-*.png`, looked at | see below |
| classic view | shows **nothing** of it, the hill stays drawn as it was and hides who is in the cut | `test-classic.png`, looked at | G9 |

**Seen in the pictures and still wrong** (all of it has a place in the contract): grass on slope and floor, the row of stones at the foot of the old wall crosses the new way (G3) · old scorch marks float at their old height (G5) · the ground drops in one frame (G1) · no falling rocks (S2) · classic view (G9).

**Corrected on the way.** The first shader for cracks painted nothing but single dots, nobody could have seen it: now the joints between the blocks of the wall open. Fresh walls did not turn lighter because the wrong cell was asked. The names of the big boulders in the contract were wrong (they are SROCK04 and TROCK04 in the 3D view). Crates, drums and pallets of the maps have rules but no art, the game never shows them.

**Tried and thrown away.** Working out only the cuts near the one that moves: the same ground, but not faster.

**A slip of mine.** The temporary folder that my session was given is a link into `replay.noindex/scratchpad`, which others use too and which is out of bounds. Before I noticed, I wrote ten small things there, and one command began with deleting a folder `scratchpad/base` without looking whether there was one. No record of any session names such a folder, so most probably nothing was lost, but I cannot prove it. My ten things are out of there again (`lab/w/breach-tmp/scratch/`).
