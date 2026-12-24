# Breakable land: the contract

For the three tracks **rules**, **ground** and **show**. Everything marked CORE is written, tested and committed in
`$WORK/lab/w/breach` (branch as it is, last commits on top of `dd45ea5`). Start your workspace as a copy of that
folder, not of `game`. What is written here is decided; if you have to change something in it, change it here as well and say so in your
result. The player's aim in one line: *enough bombs bring a cliff down, more bombs turn the rubble into a real way right through the high ground.*

---

## 0a. The player has seen the first picture (24 December 14:24): "太假了啊，没有碎石效果，而且路也太平坦了，也没有弹坑啥的 你好好做下"

(This blown up cliff looks far too fake: no rubble, the way is much too smooth, no craters. Do it properly.) The picture was `breach/test-6.png`, with the look of the core only:
`~/.claude/projects/project/9e2485ef-61b9-4092-9957-b99686a600dd/tool-results/image-01d5293febcabc89d19a24484fb672443f325f4dd93b9df80f7eaf528c050b47.png`.
**This is now the first aim of everybody here.** One look must tell: *here something huge has been blown apart.* Therefore three more groups work on nothing but the look, from now on:

| Group | Workspace | Owns |
|---|---|---|
| **rock-face** | `lab/w/breach-face` | the shape and picture of every wall of rock, old and fresh: relief instead of flat boards, jagged upper edge, strata, hanging turf, side walls of cuts that lean back and crumble. (Was G4 and the picture of the walls in G2.) |
| **rock-rubble** | `lab/w/breach-rubble` | all stones that lie: blocks of 1.5 to 3 m, broken pieces, gravel, the fan of rubble before a gap, heaps at the sides, what is crushed and pushed aside. (Was S4.) |
| **rock-road** | `lab/w/breach-road` | the floor of a cut: uneven, dug up by the bombs that made it, craters, raw earth and broken rock without grass, ruts, puddles in the holes, torn edges to the meadow; how vehicles pitch and people stumble on it. (Was the look in G3.) |

**ground** keeps everything else of section 10 (motion, mesh, followers, craters for ever, water edge, light, classic view, picking), **show** everything else of section 11 (cracks, the fall itself, dust, things that go down, people, sound, hints).
Nobody waits for anybody: the three look groups start from the core as it is and put their work into new files (`engine/view3d/ground/rock/*`, `engine/vfx/breach/rubble/*`, `engine/vfx/breach/road/*`) called with one line each.
Shared rules: every random shape is a hash of its place in the world, so it is the same for everybody and in every match; nobody assumes a flat floor: ask `ground.shownY` / `terrain.reliefAt`; the relief of the floor belongs to rock-road and never differs by more than 0.6 m from the level of the match, except in craters.
Pictures for the player are only taken after **real** shells, bombs and missiles have done the damage (never `strike()` by hand), so that craters, scorch marks and wrecks are there.

## 0. Try it (two minutes)

`B=$WORK/replay/npm/node_modules/bun/bin/bun.exe`, scripts in `$WORK/lab/w/breach-tmp` (copy the folder, change the paths of the imports if your workspace has another name).

| What | How |
|---|---|
| four tanks dig through a plateau, no browser, prints the levels | `$B run tanks.ts MTNK 4 3000` · one order for the whole way: `$B run follow.ts HTNK 4 9000` |
| any place of the test map step by step, prints who can pass | `SHOW=1 $B run sweep.ts lake 81 66 1 0 12` (name, foot x y, way into the high ground dx dy, steps, `power,radius`; `FROM=2` start cell, `GUEST=50,48` puts a soldier up there) |
| nuclear strike, Kirov, V3 … | `$B run big.ts nuke 49 57 300` · `$B run big.ts unit ZEP 1 44 57 50 57 900` (`… [map]` last) |
| what every weapon does to rock | `$B run weapons.ts` |
| costs | `$B run cost.ts` · what the maps have to break: `$B run census.ts` |
| 60 units drive about while 125 strikes fall anywhere, two copies compared, looks for stuck and locked in ones | `$B run storm.ts mp03t4.map 1500 2` (map, ticks, seed) · all four maps: `./storm-all.sh` |
| ten minutes of two real computer players, a strike every second, two copies compared | `$B run bots.ts mp03t4.map 9000 1` (last number 0: without strikes) |
| how a step gets slower with 10..70 cuts, and where the time goes | `$B run many.ts ../../../../breach-tmp/breach.map` |
| switch off = not one bit changed | `$B run same.ts <folder with the sources> mp03t4.map 1500 1` once on `breach-tmp/scratch/base` (sources of `dd45ea5`) and once on yours, the hashes must be the same |
| in the 3D view, pictures after every hit | `./run.sh collapse.mjs CLIFF=hillfront TAG=x OUT=… BLASTS=600,300,200,500,500,1000 CLIP=…` (own clock, processor drawing), `SHOTS=1,4` leaves pictures out, `CLASSIC=1` / `THEN_CLASSIC=1` for the classic view. When the machine is busy `ALARM=5400 nohup ./patient.sh LOG collapse.mjs …` waits in the queue for you; a run takes 5 to 9 minutes then |
| by hand in a match | `__ra2debug.game.breachTrait.strike({ power: 1000, falloff: 0.5, radius: 0, isTotal: false, tile: __ra2debug.game.map.tiles.getByMapCoords(x, y), blow: { x: 1, y: 0 } })` with the foot or the edge cell; 1000 collapses, 500 + 500 crush, every 1000 more is one cell further |
| tests | `$B test src/test/sim/BreachGround.test.ts src/test/sim/BreachTrait.test.ts` (whole matches without a browser: `src/test/sim/headlessMatch.ts`) |

**Test map** `breach-tmp/breach.map` (made by `testmap.ts`, temperate, 2 players, 128×128, not to be delivered). `kit.mjs` hands it to the page as if the server had it. x, y are map cells:
hill without any way up `46..60, 46..60` · ridge 6 thick `64..69, 38..62` · closed valley `48..59, 70..81` in a wall 4 thick (`44..63, 66..85`) · two terraces `74..88, 42..56` (level 4) and `79..88, 42..51` (level 8) · lake `70..81, 66..82` with a high bank right at the water `82..91, 60..72` and a low bridge `y 77..79` · boulders SROCK `34..42, 44` and TROCK `34..42, 46`, fences `38..42, 50`, BOXES `34..38, 52` · high ground at the upper border (`x + y < 80`) with a way up `40..42, 38..41`. All other walls are 4 levels.
Of the 63 maps in the copy only `mp03t4` (temperate, 327 wall sides, 24 TROCK), `mp15s4` (snow, 238, 31 SROCK) and `mp33u4` (urban, 136) are real, all others are flat stand-ins, and no cliff of them stands at water. So: look at those three **and** at the test map. In mp03t4 four straight cliffs around the plateau `43..70, 44..67`: foot (49,57) up +x · (64,46) up +y · (67,59) up −y · (71,50) up −x (`CLIFF=left|back|front|right`).

---

## 1. Words and data

* **Level**: `tile.z`, whole numbers; 1 level = 104.5 units ≈ 2.04 m, a cliff has 4 levels ≈ 8.2 m, a cell is 5 m.
* **Corners** of a cell in the order of `rampHeights`: near (x, y+1), back (x, y), right (x+1, y), front (x+1, y+1). `z` is the lowest, `rampType` says which ones are higher (`game/breach/ramps.ts`: `readCorners`, `findRamp`, `SIDES`). There is a ramp type for every cell whose neighbouring corners differ by at most 1, so ground is always described by whole corner levels and nothing else.
* **Wall**: two cells side by side whose shared corners differ by **2 or more** levels (`WALL = 2`). The upper cell is the **edge**, the lower one the **foot**. This, and not `LandType.Cliff`, is what the feature calls a cliff. Steps of 1 can be walked, as always.
* **Direction**: always one of the four axes, from the low ground into the high one (`{x: 1, y: 0}` = the wall faces −x).
* **Cut** (`Cut.ts`): one piece that gave way. Frame `along` its direction, `across` it. `column` + `edges[]` + `ends[]` (first and last high cell per column), `lines[]` (level of the slope at place 0 on each border line of the columns), `rests[]` (a last slope that stays because the ground behind is higher than the ground in front), `hasHeap`, `limit` (steps until the way is level), `progress` (steps done), `work` (work done for the next step).
* **What lies on changed ground** (`Loose` in `GroundPlan.ts`) and what the tile says then:

| `Loose` | `terrainType` / `landType` | look | people | tracks | wheels | hover, amphibious | ships | buildings |
|---|---|---|---|---|---|---|---|---|
| Rubble | Rubble 16 / Rubble 11 | coarse stones up to 1 m | 60 % | 45 % | **no** | 50 % | no | no |
| Gravel | Gravel 17 / Gravel 12 | broken small, ruts | 90 % | 80 % | 65 % | 75 % | no | no |
| Cleared | Dirt 12 / Road | flat, swept, packed earth | 100 % | 100 % | 100 % | 100 % | no | **yes** |
| None | as before | only a corner has sunk beside a cut | as before | | | | | if flat |

  Speeds: `game/rules/LooseLandRules.ts` (a section `[Rubble]` / `[Gravel]` of the rules may change them).
* **Where the state lives**: only in `game.breachTrait` (`BreachTrait.ts`), which exists only when `gameOpts.breakableTerrain` is true: `excavation.cuts` (the whole history of the ground), `cracks` (work done to a wall per edge cell, 0..999), later `rocks` (work done to a boulder or rocky cell, rules track). The shape of the ground is a pure function of the first map and the list of cuts (`GroundPlan.compute`), never of the order of events. `Tile` objects are changed in place, because everybody holds references to them.
* **For the display** (read only): `breachTrait.describe(tile)` → `{ kind: 'wall' | 'slope' (| 'rock'), damage 0..1, isHeld, stepsLeft? }` or nothing, `breachTrait.cuts`, `breachTrait.getDamage(tile)`, `tiles.brokenGround.isWallBetween(a, b)`, `isEdge(tile)`.

---

## 2. How damage reaches rock

`Warhead.detonate` → `breachTrait.onBlast(warhead, damage, spread, tile, attacker)` (CORE; not for lightning, not in the air, not for negative damage). The hit is noted down and worked out **at the end of the tick**, in the order of the hits, in `BreachTrait[NotifyTick.onTick]`. So nothing moves while objects are being updated.

**Power** (`rockPower.ts`): only warheads with `Wall=yes` (not `InfDeath` electric), explosive charges (Ivan's, C4 with a weapon behind it, and all with fire deaths and `CellSpread ≥ 2`: terrorist, demolition truck, exploding barrels) and nuclear ones (`WallAbsoluteDestroyer`). Bullets, fire, electricity, dogs, radiation: nothing.
`power = damage × max(verses[Concrete], min(1, CellSpread))`, what is above 150 counts twice. Falls off linearly to `PercentAtMax` at `CellSpread`; the cell that is hit always gets all of it.

| | power | columns that break | collapse (1000) | |
|---|---|---|---|---|
| Grizzly 38 · Rhino 53 · Apocalypse 69 ×2 · howitzer 37 · destroyer 60 | | 3 | four Grizzlys 25.6 s, four Rhinos 18.9 s | |
| Harrier 112 per rocket · Black Eagle 150 | | 3 | 9 · 7 rockets | |
| V3 250 · Kirov bomb 350 · dreadnought missile 450 · Ivan 650 · C4 1050 | | 5 | 4 · 3 · 3 · 2 · 1 hits; two V3 46 s, then 31 s for each crush; one Kirov, flight included, 33 s, crushed after 36 and 39 s, then one cell every 10 s | |
| demolition truck 3000 (radius 8) · nuclear strike 6000 (radius 10) | | 9 | at once, and several cells further | `isTotal` |

**Whom it goes to**, for every hit in this order:
1. the cuts with loose ground (rubble or gravel) in the reach of the hit, or one cell before or behind it along the axis of the cut (so nobody has to aim anew after every step), if they can still go on: work goes into the cut;
2. only if there was none, or the hit `isTotal`: the walls. A hit counts for a wall when it lands on its **edge or its foot cell**. Work is kept per edge cell; at 250, 500, 750 a `RockDamageEvent` with stage 1, 2, 3; at 1000 it breaks. Several that break in one tick: the most damaged one first, then by index; the neighbours it takes along are gone from the list.
3. (rules track) boulders and rocky cells in reach, see 4.9.

Nothing repairs itself. A wall whose own cells never move (4.8) gets no cracks at all, `describe` gives nothing for it.
**Work per step**: 1000 to collapse, 500 + 500 to crush, 1000 for every further cell. What is left over goes into the next step.
**One order is enough**: guns that fire at the ground of a cut get the lower end of its slope as their new target after every step (`followSlope.ts`), drive after it by themselves and stop when the way is done.

---

## 3. What a section turns into (CORE: `findCut.ts`, `GroundPlan.ts`)

### 3.1 Which cells
Middle column = the edge cell that broke. The direction: the breakable wall of this cell that lies most along the shot (`blow`), without a shot the highest. Columns are added left and right in turn until there are 3 / 5 / 9: the neighbour's edge may lie one cell further in or out (cliffs run in steps), low and high level may differ by one, and nothing may hold the cells that sink first. A cliff that ends on one side gives way further on the other. Fewer columns than wanted are fine, one is enough.

### 3.2 The slope
For a wall from level `low` to `top` the slope passes the edge line at `(low + top) >> 1` and rises by one level per cell into the high ground. Neighbouring lines differ by at most 1. Every step of `progress` puts the whole slope one level lower, which is the same as one cell further in. For 4 levels, seen from the side (cells left of `|` are low ground, numbers are corner levels):

```
before        0 0 0 0 | 4 4 4 4 4 4 4 4
progress 0    0 0 1 2 | 2 3 4 4 4 4 4 4     coarse rubble: 2 cells of heap in front, 2 cells of slope in the high ground   (Collapse)
progress 1    0 0 0 1 | 1 2 3 4 4 4 4 4     the heap is crushed and half as high, gravel, wheels pass                       (Crush)
progress 2    0 0 0 0 | 0 1 2 3 4 4 4 4     no heap any more                                                                  (Crush)
progress 3    0 0 0 0 | 0 0 1 2 3 4 4 4     the first cell of the way is level: Cleared, can be built on                     (Advance)
progress n    ... every step one more level cell behind the slope, which is always 4 cells long
```
* **Heap** in front: as high as the slope at the edge line, falls by one level per cell to **all** sides (so its corners are ramp types 5..12), covers what is lower, never what something stands on. The two cells in front of the wall are made free of rock (`APRON`): the map closes them on cliffs.
* **Sides**: the cells beside the columns stay high. What is 2 or more levels above the slope or the floor is a fresh wall, edge and foot like every other, and can break in its turn (sideways cuts work the same way). Where the slope comes up to within one level of them the step crumbles (`sinkSides`): the neighbour lowers its corners, `loose` None. So one can leave the slope sideways at its upper end.
* **Ramp types**: whatever `findRamp(corners)` says. Straight slopes 1 (rises to +x), 2 (+y), 3 (−x), 4 (−y); heaps and crossings of cuts give all others, also the steep ones and saddles (13..20). Never assume a list of shapes.
* **Pictures** (`RampPictures.ts`): `tileNum/subTile` of the slope set of the theater (`RampBase + rampType − 1`) if it has that ramp, else any open cell of the map with it, else flat ground. They feed the colours of the small map and the classic view; they show **grass**, stones have to be drawn over them.

### 3.3 Through the high ground
* The cut ends (`findEnd`) where the ground behind is down at the level of the floor, at the next wall **up** (a second cliff: its foot; that one has to be broken by itself), at a wall **down** (the other side), at the border, or after 40 cells.
* When the slope has reached the far edge, what is left there is a thin wall: it gives way at once from the other side (cause Breakthrough, a second cut in the opposite direction with a heap of its own). Both slopes meet as a low hump, the way through is open for people and tracks. More hits on either side take the hump away: level from one side to the other.
* Ground behind that is higher than the ground in front (low 0, behind 2): `rests` keep a last slope up to it.
* **Two terraces**: the first cut runs to the foot of the upper wall and is done. The wall there is now higher (8 levels: heap 4 cells, slope 4 cells). Collapse, crush and so on again.
* **Corners and diagonals** of a cliff: an edge cell can have two walls; each cut only takes one direction, cuts may cross, everywhere the deepest slope counts and the highest rubble lies on top. Proven for all directions, 2..8 levels, both diagonals and random hills (`BreachGround.test.ts`).
* **Water** in front: the heap falls into the water, its cells become land for good (Rubble → Gravel → Cleared at level 0) and are the landing place: hover craft and amphibious ones drive up (at once), people get out of transports, ships do not go there. Where a ship lies no heap falls.
* **No room for a heap** (it would lock somebody in): the whole slope lies inside the high ground, `hasHeap` false, it starts at `progress` 2.

### 3.4 What refuses to move
* For ever (`site.isFixed`): cells that would leave the visible map at any level from 0 to 4 above their own (upper border!), 4 cells around start places, 2 around everything that carries or carried a bridge (bridge heads too), 1 around tunnels and ore drills.
* For the time being (`isHeld`): cells under a standing building that is not a wall, water below a ship. A building beside the middle column only makes the section narrower; one in the way of the slope stops it there. When it is gone the next hit goes on.
* **Nobody is locked in** (`Excavation.locksIn`): a step is refused while somebody (a unit on the ground, a building of a player) would afterwards reach less than half of the ground that he can reach now. So the slope up to a hill with a base on it stays as long as the base has no other way down, and the break through the far edge waits too.
* A refused step waits at work − 1 and is tried again with the next hit after 30 ticks; meanwhile `describe(tile).isHeld` is true (→ hint for the player).

---

## 4. What goes along with the ground

`moveGround.ts` (CORE) does this in one go at the end of the tick, for all changed cells together:

1. `Object.assign(tile, …)`: `z`, `rampType`, `terrainType`, `landType`, `tileNum`, `subTile`.
2. Loose cells are swept: terrain objects and walls are destroyed (`destroyObject`), ore, boulders, crates of the scenery and smudges are taken away (`unspawnObject`); power-up crates stay.
3. `terrain.invalidateTiles` (way finding), `mapShroudTrait.moveTiles` (what a player has seen he goes on seeing).
4. Everything whose own tile it is moves along: `position.tile = tile`, units get their new zone and tilt. Aircraft and what is on a bridge do not.
5. `TerrainBreachEvent`. 6. Only Collapse and Breakthrough: `rockFall.ts`. People on ground that rises, or falls more than one level, die (cause Crush); vehicles lose 10 % + 15 % per level, at most 50 %; buildings beside cells that rise 10 %. Invulnerable things nothing. People on the edge where only a corner sinks live.

7. Still to do (rules): **wrecks** of buildings that lie on sinking ground stay in the occupation although they are unspawned; take them away (`tileOccupation.unoccupyTileRange(obj.tile, obj)` and `world.removeObject(obj)`), and tell the display through the event cells.
8. Projectiles in flight keep their target cell. That is fine.

### 4.9 Rocks (rules track builds it, show track draws it, both rely on this)
| | names | strength | afterwards |
|---|---|---|---|
| boulder (overlay, `rules.isARock`) | SROCK01..05, TROCK01..05 | 600; SROCK04 and TROCK04, the big ones of the 3D view (16–20 m³, 2.4 m high, the others 6–12 m³): 900 | cell free, ground as the map has it |
| fences and boxes of the scenery (`LandType` Rock, no strength of their own) | FENCE01..22 (overlay), BOXES* (terrain object) | 100, one stage | the same. CRAT*, DRUM*, PALET* have rules but no art in this copy, the match never creates them: nothing to do |
| rocky cell | terrain Rock1 / Rock2, no wall beside it, not one of the cells that `computeLandBehindCliffTiles` has closed | 600 | terrain Dirt (Cleared), level ground |
| never | TIBTRE*, ICE*, VEINHOLE, everything with a health of its own (trees) | | |

Work per **cell** in `rocks: Map<index, number>`, in the hash, same power as for walls, full power on the cell that is hit and falloff in reach. Stage 1 (cracked) at 1/3, stage 2 (split) at 2/3, each one `RockDamageEvent(tile, undefined, stage, object)`; gone at 1/1: `unspawnObject` (overlay) or `destroyObject` (terrain object), `refreshLandType`, `invalidateTiles`, then `TerrainBreachEvent(BreachCause.Rock, [one cell], tile, {x: 0, y: 0}, blow, power, 0)`. Boulders on cells that never move for the reasons of 3.4 may break all the same: no level changes. The event is sent even when no value of the tile but its land has changed.

---

## 5. Events (CORE, `game/event`)

`TerrainBreachEvent` (type `EventType.TerrainBreach` = 65)
`cause` Collapse 0 · Crush 1 · Advance 2 · Breakthrough 3 · Rock 4
`cells: { tile, before, after }[]` ordered by index, `before/after: { z, rampType, terrainType, landType, tileNum, subTile }`; `tile` has the new values already. It has **all** cells that changed in any way, also those of which only a corner sank. Several events in one tick are normal (nuclear strike: ten), and a cell may be in more than one of them; they come in the order in which they happened.
`center` the edge cell in the middle of what broke off (Advance: at the slope) · `direction` low → high · `blow` way of the shot in cells or nothing (from above) · `power` · `cutId` (0 for a rock).

`RockDamageEvent` (`EventType.RockDamage` = 66): `tile` edge cell of the wall or cell of the rock, `direction` or nothing for a rock, `stage` 1..3 (walls) / 1..2 (rocks), `object?`.

Events are only sent, never answered. No handler writes into the match.

---

## 6. What has to be worked out again

**Simulation** (176×176, times on this loaded machine, processor of the player ≈ the same)

| | when | costs |
|---|---|---|
| shape of the ground, 30 cuts | every step | 2.5–4.7 ms, most 12 |
| first tick of the match | once | 3–8 ms |
| one way graph (`computePassabilityGraph`) | first path of that kind after a step | 4–7 ms |
| island numbers of all 14 graphs together | when a bot or an order asks | **60–80 ms, most 178** → rules track: see R9 |
| nuclear strike with 7 cuts | once | 24–30 ms |
| shell on flat ground | every hit | 1–2 µs |

**Display**: who keeps a copy of the ground must take part in `ctx.ground.onReshape` (indexes of the cells; `rx + ry * ground.width`) or in the event. `VfxSystem` calls `ground.reshape` **before** all modules get the event, so they find the new ground. Reads live already: picking (`GroundRay`, `MapTileIntersectHelper`), shroud picture, `groundY/mapY/floorY/slope`, `GroundModel` surfaces and roofs. The full list of copies stands under track ground.

---

## 7. The switch

* `GameOpts.breakableTerrain?: boolean` (CORE). Missing = **off**. New matches: on by default, in skirmish, LAN and online.
* Everybody plays with the value in the options of the match, which the host sends. Nobody reads a local setting.
* Off means: no trait, no `brokenGround`, not one changed bit in the simulation. Every new line in `src/game` hangs on `game.breachTrait` or `tiles.brokenGround`. Proof: harness scenario `replay-old` (30 hashes of an old recording) and the test *is not there without the option*.
* Versions: the online lobby compares the build id (`FINGERPRINT_PARTS` 'program'), so two versions of the game never play together; `PROTOCOL_VERSION` stays 1 because an unknown field is dropped by `cleanGameOpts`; the format of recordings stays, `EXTRA_RULES` gets a second name.

---

## 8. What the tracks share

| File (CORE, small) | owner | the others use |
|---|---|---|
| `engine/vfx/breach/breachTiming.ts` | show | `getMovedShare(cause, seconds)`: share 0..1 of its way that the ground has moved, `LOOSENING_SECONDS` 0.18 before anything moves, `getBreachSeconds(cause)` until it lies still (0.7–1.5 s). **Land, units, stones, dust and sound all follow this one curve.** Seconds of the match (`frame.dt`), so that pause and speed work |
| `engine/vfx/breach/RockMap.ts` (`rockMap`) | show | one texel per map cell, uniforms `uRock`, `uRockScale`: red cracks (of the wall below the cell or of the rock on it), green how fresh the ground of the cell has broken (1 → 0 in 4 min; a wall takes it from the cell at its foot, the one that sank), blue what lies there (0 map, 1/3 cleared, 2/3 gravel, 1 rubble), all of them glide. Already bound to the land, dug land and wall materials |
| `engine/view3d/ground/crackShader.ts` | show | `rockAt`, `paintCracks`, called by the wall shader: the joints of its blocks open, first around a few of them, then around all, then fissures run through; walls know their upper cell (`aCell`) |
| `engine/vfx/breach/BreachModule.ts` | show | module `breach`, registered right after the terrain; fills `rockMap`, throws a little dust |
| `GroundModel.onReshape / reshape`, `Ground3D` | ground | |
| `TerrainBreachEvent`, `RockDamageEvent`, `describe` | rules | change only by adding fields |

Files that more than one track may want: `zh-CN.json` / `en-US.json` → only show; `LobbyForm.tsx`, `PregameController.ts` → only rules; `ScenerySkin.ts`, `Bedding.ts` → boulders (new class in a new file) show, sinking with the ground (`lagAt`) ground; `landShader.ts` → only ground (show edits `crackShader.ts`); `createBattlefieldVfx.ts` → nobody, it is done; `Battlefield3D.ts` → ground.

---

## 9. Track **rules** (`src/game`, `src/network`, options, bots, small map data)

* **R1 Options.** `breakableTerrain` wherever `burningTrees` stands: `network/gamestate/Replay.ts:28`, `network/online/gameOptions.ts:114` (`=== true`), `lobby/PreferredHostOpts.ts` 15, 32, 36, 49, 82 (append as the **last** value, default `'1'`, so saved settings of older versions stay readable), `lobby/PregameController.ts` 131, 358, 423, 559, `lobby/component/LobbyForm.tsx` 33, 61, 201, `gameMenu/DiploForm.tsx` 57, 106, `DiploScreen.ts` 48. Text keys `TS:BreakableTerrain`, `TS:BreakableTerrainHint` (show writes them). Look at LAN (`LanRoomSession`) and at rooms that come back after a broken line. The maps track edits `PregameController.ts` too: smallest possible lines.
* **R2 Rocks** as in 4.9, in a new `game/breach/rocks.ts`; `describe` gets `kind: 'rock'`.
* **R3 Aiming.** Forced attack on immune scenery and boulders allowed when the trait is there (`AttackOrder.isValid`: `if (!targetObj && terrainObj?.rules.immune) return false`). Guns must hit a wall from below: `LosHelper.hasLineOfSight` refuses the way up over `LandType.Cliff`, so an order on an **edge** cell sends tanks around the hill. When the target is the ground of an edge cell and the shooter is lower, aim at the foot cell of the wall that faces the shooter. The mouse hands over the edge cell when somebody clicks on the face of a wall.
* **R4 Walls of cuts are cliffs** for `LosHelper` (no shot through the side of a cut upwards) and `CollisionHelper` (`cliffs`: level difference ≥ 4 → ≥ `WALL`), only with `brokenGround`.
* **R5 Units on their way.** `MoveTask` (~565) only looks whether the cells ahead can be passed. With `brokenGround` it also has to look at the step between two nodes (not on bridges): `isWallBetween(a, b)` or levels that differ by more than 1 → new path. Wheels that stand on Rubble when it falls around them get off at 45 %. Units under way whose cell sinks: nothing jumps in `position`, no exception in `locomotor`s, harvesters and chrono units included.
* **R6 Buildings** only on cells of one level: `ConstructionWorker.isTileBuildable` compares nothing. Same for `tileUtils.tileIsBuildable` of the bots, whose list of terrain types must know Dirt that was a cliff. A building must not be placed on both sides of a wall.
* **R7 Falling.** Wrecks (4.7), what stands on a cell beside that is taken away, paradrops and spawns onto changed cells, crates (`CrateGeneratorTrait`), super weapon targets, `RadialTileFinder` with level differences.
* **R8 Bots** use new ways through ordinary way finding. CORE: two Medium bots play ten minutes with a strike every second (72 cuts, many of them around their bases): no exception, both copies equal, they build and fight as without strikes (`bots.ts`, and a test). They only get four kinds of events, ours never reach them. Still to look at: the built-in bot (`BuiltInBotAdapter`), whether a bot really **drives** through a new way, and a bot with tanks before a closed hill (it may aim at the cliff, not necessary).
* **R9 Cost of way finding.** `computeIslandIds` for 14 graphs at once after every step is the biggest cost of the whole feature. Spread it over ticks **by tick number** (never by time), or repair only the regions that a step touches, or work a graph out only when somebody asks for it. Same results on every computer. Goal: no tick above 15 ms on a 200×200 map with 30 cuts.
* **R10 Small map**: `getTileRadarColor` by `tileNum` shows grass on slopes. Colour for Rubble, Gravel, Cleared and for walls of cuts (darker side), `MinimapModel.updateColors(cells)` on the event (`component/Minimap.tsx` 163, 283); under the shroud nothing changes.
* **R11** Minimum work for shells of the tank destroyer (2 now → about 60 per shot), torpedoes and squids nothing (they never hit rock above water), exploding oil derricks as they are.
* **R12 Many cuts.** `compute` walks over all cuts, and a collapse calls it two or three times (`open`, `breakThrough`, the rest of the work). Measured on the loaded machine, all in one small map: 2–3 ms up to 40 cuts, 7–9 with 60, 12 with 70. Half of it is `pile` (every cell of a heap against every stone), a quarter `sinkSides`. Tried and thrown away: working out only the cuts near the one that moves — same ground, but no gain, because on a map that is dug up so much they all touch. Better: cheaper heaps, one pass for collapse and break through. Goal: 60 cuts below 8 ms.
* **R13 Saved state and hash**: rocks and cracks in `getHash`, `debugGetState` complete, `replay` tests with a recorded match in which a cliff falls (record, play again, same hashes; jump forward).
* **R14 Tests**: all of the above with `headlessMatch`, plus: Kirov, V3, dreadnought at a cliff by the water, bridge head, map border, closed valley, two terraces, miner that takes a new shortcut, bot match of 10 minutes with 200 random strikes and two copies compared.

## 10. Track **ground** (the land in both views)

* **G1 Motion.** The match moves the ground in one tick, the eye must see it sink. New `engine/vfx/core/GroundMotion.ts`: for every changed cell the old corner levels, cause and age; `lagAt(x, z)` = (old − new height there) × (1 − `getMovedShare`), 0 and free of cost when nothing moves. `GroundModel.mapY` (and with it `groundY`, `shownY`, `floorY`, `slope`) includes it; everything drawn at the height of the match gets it: `SkinKeeper`, `Bedding`, `wadeAt`, `VehicleSkin`, `AircraftSkin` on the ground (they add `terrain.reliefAt` today and clamp it at 0, so it needs a term of its own), classic renderables through `SpriteMotion`. The land itself: vertex attributes with old height and start time, the same curve in GLSL, no new geometry per frame. A second event on a cell that still moves starts from where it is shown.
* **G2 Land mesh** (`Ground3D`, `groundMesh.ts`): the touched 32×32 pieces are rebuilt in the next frame (CORE); measure, at most 4 ms per frame, the rest in the frames after. **Walls in the same pieces** instead of one mesh for the whole map (CORE rebuilds all of it).
* **G3 Paint.** `uTiles` alpha has the kind of ground (3 bits, one value left), `PLAIN_BIT` and `BREAK_BITS`, made once by `paint/landMap.ts`; `uPartNumbers` the masks of `TileParts`. For changed cells and their neighbours work both out again, masks off. Rubble, gravel and cleared ways from `uRock.b` with soft edges: rock and broken stones in the colour of the wall, gravel with ruts, packed earth that goes over into the meadow. **No grass, no meadow blades, no flowers on them.** In snow and on urban maps too. Today the slope and the floor still show grass, and the row of flat stones at the foot of the old wall goes on right across the new way.
* **G4 Walls**: fresh ones are lighter (`uRock.g`), layers and blocks go on around corners, the lower end meets the floor without a gap while everything moves, no seam between old and new wall.
* **G5 Marks that hang in the air.** `DecalPool` keeps the height at which a mark was laid: after a collapse scorch marks of the old plateau float before the new wall (`breach/test-6.png`, the brown patch). There are three pools: `VfxSystem` (marks, litter, stumps), `traffic/Prints.ts` (tracks), `gore/Stains.ts` (blood). On `onReshape`: flat marks on cells that broke go, those on cells where only a corner sank lie down again, loose things fall (`onFall` exists).
* **G5b TerrainGrid pages** (CORE: `reshape` levels what lay there): craters, puddles, tracks, blood, snow on changed cells; puddles collect at the new bottom, wind and drifts look at the new edges (`TileMap`, `HillRims`, `GroundTiles`, `PuddleMap`, `TerrainFlow`).
* **G6 Craters for ever.** Pages are limited (48/64/96/160/225 by level) and `reuseSlot()` gives the oldest one up, `MapCraters.restore` … Craters must be there after an hour and at the other end of the map: keep a small list (place, size, depth, kind) per crater, paint a page again from it when it comes back into view, with a budget per frame. Measure: 2000 craters, memory, time per page, frame times. Tell in your result what it costs.
* **G7 Water edge**: `Coast`, `ShoreField`, `WaterLayer`, `waterShader`: heap cells become land (`isWater`, shore distance around them again), no water over them, foam and wet stones at the new shore; ships' wakes and `SeaModule` see it.
* **G8 Light**: `LightGrid` keeps a tint per tile that depends on `tile.z`: clear moved cells. Shadows of the 3D view come from the geometry (static shadow maps must be drawn again), classic view: `DirectionalShadowFitter`, `BuiltPicture`, `PressField`.
* **G9 Classic view.** Today it shows nothing at all of a collapse: the hill stays drawn as it was and hides whoever is in the cut (`breach/test-classic.png`). `MapTileLayer` (`isCellDrawn`, `invalidateCell`) draws pictures of the tile set that show no stones and no walls. New `engine/renderable/entity/map/BrokenGround.ts`: cells that have changed (and their new walls) are not drawn by the tile layer but as geometry of their own: tops with a stone / gravel / earth picture, walls with a rock picture, colours of the theater's palette, lit and shrouded like tiles, same depth rules, so that units stand on and behind them correctly. Everything else of the classic view stays pixel for pixel as it is.
* **G10 Shroud and picking** read live; look at both around a cut, also from below against a wall that faces the viewer and turned by 90°, 180°. A click on the face of a wall gives the edge cell above it. Selection boxes, range rings, waypoints, placement grid, target lines follow the ground.
* **G11 Quality levels**: Minimal draws the same shape without extras. Switching level, view or losing the graphics context in the middle of a collapse leaves the right ground.
* **G12** Joining late, jumping in a recording, changing the view: the display takes the ground from the tiles and `rockMap` from `breachTrait` (`cuts`, `describe`), not only from events.

### 10.1 How the ground goes down, and what everybody may call (built by **ground**, 24 December 15:40; G1 and G2 above are done differently from their text)

The height that is still to go is not in vertex attributes but in one small table, four numbers per cell (`motion.uniforms.uLag`). It is empty and free of cost while nothing moves. All of this is in `lab/w/breach-ground` (`5240e94`, `e6a72ff`, `02864fb`) and has tests (`GroundMotion`, `LandMesh`, `BrokenPaint`, `BrokenGroundThings`).

| You want | Call |
|---|---|
| the ground as one sees it right now, with what still sinks | `ctx.ground.mapY(x, z)`, with craters `groundY`, corners of a cell `shownCorners(index, target)` |
| the ground as the match has it already, for whoever builds a **copy** (mesh, texture, table) | `levelY(x, z)`, `corners(index, target)`. Never build a copy from `mapY`: it would keep a height from the middle of the fall |
| a mesh of your own that stands on the ground and must go down with it | material: `uniforms: { ...ground.motion.uniforms }`, vertex shader: `LAG_SHADER` (`core/GroundMotion.ts`), `world.y += lagAt(aCell, world.xz)` with the column and row of the cell **on which it stands**. Build it once with the final heights. A wall needs both cells: upper end by the upper cell, lower end by the lower one, see `createWallGeometry` (`aCell`, `aOut`, `aHigh`) in `view3d/ground/groundMesh.ts` |
| to put things down on it frame by frame on the processor | `ground.carry(place)` moves `place.y` (only of what lies on the ground, not on a bridge) and says whether it moved; plain number: `ground.motion.stepAt(x, z)` |
| to know what lies there | `ground.looseOf(index)`: `Loose.None / Rubble / Gravel / Cleared`. The ground remembers it itself, also after a change of view |
| to know when | three moments. **Event** (`ground.onReshape`, `TerrainBreach`): the match has the new ground, the eye still sees the old one. **`ground.motion.turned`** (cells of this frame, about 0.7 s after the event of a collapse): halfway down, dust thickest: change surfaces, pictures, flat marks **now**, `ground.breaksAt(x, z)` tells it for a place. **`motion.touched`** (cells of this frame): moving; empty when all lies still |
| whether to do anything at all in a frame | `ground.motion.isMoving`, `motion.version` |

* The walls are made per piece of 32×32 cells (`createWallGeometry(ground, left, top, size)`), at most 3 ms per frame; a wall that is about to be gone stays in its piece until the ground lies still. Whoever replaces them (rock-face) keeps these two rules and hears of changed pieces through `Ground3D`.
* Things of the match (units, trees, fences, ore) get their height through `RenderableManager.lift`; `getPosition()` of a renderable is where it is shown.
* `ground.version` still goes up with every change of the ground, `ground.builds` only when something was built or torn down.
* Craters, puddles, tracks and blood on a cell that breaks are wiped at `turned`. Shells dig new ones into rubble too (shallow ones, `Bed.Hard`).

## 11. Track **show** (what one sees, hears and reads)

New files under `engine/vfx/breach/` and `engine/view3d/things/`.

* **S1 Cracks** in walls: grow through the three stages, run from the hit, dust and single stones trickle out, darker inside, at stage 3 a gap along the upper edge (`crackShader.ts`, small stones; classic view: drawn lines on the wall).
* **S2 Rock fall**: at the event the edge breaks into 6–14 blocks of 0.5–2.5 m (cut from boulder models, `ROCK_1..9` in `nature.json` and `PieceMaker`), they tilt out over the foot, fall, bounce, roll down the slope by real mass, some reach 3–6 m further, hit units rock. Follows `getMovedShare`. `blow` and `power` decide how far they fly; a nuclear strike throws them away from its middle. No stone rolls through a wall or up a hill, none ends in the air.
* **S3 Dust**: thick, low, rolls away from the foot, rises slowly, drifts with `ctx.wind`, 5–9 s, hides the moment in which the surface changes; colour of the ground (snow: white, urban: grey), less in rain, none under water (splash instead).
* **S4 Rubble that lies there**: real stones on Rubble (6–10 per cell, 0.2–1.1 m, half buried, leaning with the slope), few small ones on Gravel, a row of crushed stones along the foot of the sides of a way. Same stones every time (hash of the cell), instanced, they sink with G1, tracks and people crush the small ones, budgets per level (Minimal none). When a cell turns from Rubble to Gravel the big ones burst into small ones.
* **S5 Boulders** in three stages as 3D models (whole, cracked with open joints, split in two or three pieces that have moved apart, then rubble that stays as low debris nobody trips over) and in the classic view. Crates, drums, fences, boxes break with the pieces that exist (`pieces.json`).
* **S6 Trees and things on cells that break** go down with the edge (lean out, fall, slide), today they burst in place and hang on the wall. Wrecks slide.
* **S7 People** under the rock: they are gone in the match, show them hit and buried (blood only with the gore setting), dust over the place; vehicles that sink rock and drop with the ground.
* **S8 Sound**: cracking (small, dry) for stages 1–3, the fall (low rumble 1.5–3 s with single heavy hits, louder with `cells.length`), stones that trickle after it, splash at water, crushing; footsteps and tracks on Rubble and Gravel. Original recordings stay as they are; new ones only fill gaps and must sound like recordings, not like chips. Distance, shroud and the number of voices as everywhere.
* **S9 Pointer and hint**: with forced attack (or a weapon that can do it) over a cliff, a slope or a boulder the attack pointer, and the tooltip (`TooltipHandler`, `TooltipDetails`) says what it is and how far: «崖壁 · 已开裂 60%», «碎石坡 · 再轰 5 段打通», «被上面的建筑撑住了» (`isHeld`), nothing where `describe` gives nothing. Once per profile a short lesson when the player first destroys a cliff («继续轰炸，可以炸出一条路»). Texts zh and en here, Spanish later.
* **S10 Lobby texts** `ts:breakableterrain` «可破坏地形» / "Destructible terrain", `ts:breakableterrainhint` «炮火能炸塌悬崖和岩石：先塌成碎石坡，继续轰炸就能炸出一条路，车辆和步兵都能走。» / "Explosions bring down cliffs and rocks: first a slope of rubble, and with more bombs a way for people and vehicles." beside `ts:burningtrees` (zh-CN.json 455). en-US.json has no entry for burning trees, see how the fallback works and add both. zh-CN.json is changed but not committed in the base: only add lines.
* **S11** No standing still: a new cut must not cost more than one long frame; count stones, sprites, sounds per level; sleep when nothing changes. Budgets: at most 2 ms per frame while a section falls, 0.2 ms afterwards.
* **S12** Everything also in the classic view (stones as sprites from the kit), in rain, snow, fog, at night light of a nuclear strike, under the shroud (nothing shown or heard that the player cannot see).

---

## 12. Traps on the way (found while building the core)

* `tiles.getByMapCoords(-1, y)` does not check: ask `plan.indexOf` or test for negative numbers first.
* `MapBounds.isWithinBounds` uses `dy − z`: high cells near the upper border are outside.
* Land behind cliffs is `Rock` and stays so for ever unless `tileOccupation.refreshLandType(tile)` is called.
* Traits are made before players and map objects, so `BreachTrait` prepares itself in its first tick; before that `describe` gives nothing.
* Way finding compares only the lowest levels of two cells; `isWallBetween` adds the shared corners for cells that have changed.
* Orders are worked out in the next tick; a player cannot fire at ground he has never seen.
* `Warhead` borrows the C4 warhead for engineers and crates (no weapon behind it): not an explosion.
* Smudges only on `LandType.Clear`, ore spreads on Clear, Road, Rough: ore may grow into a cleared way, fine.
* 7 tests in `src/test/vfx/Terrain.test.ts` and its neighbours fail without any of this.
* `tsc` shows about 500 old errors, `bun:test` is unknown to it.
* People who walk diagonally past the corner of a wall are for some ticks on the `Cliff` cell beside it, and dogs swim: that is how the game has always done it. Who looks for stuck units has to look for those that **stay** (`storm.ts` does).

## 13. When it is done (for the join and for the attackers)

1. mp03t4, mp15s4, mp33u4 and the test map, 3D and classic, straight, diagonal, corner, two terraces, water, border, bridge: films of a whole way (collapse → crush → through), looked at.
2. Two matches with the same orders, tick by tick, same hashes; one recorded and played again; the same with the option off against `replay-old`.
3. A base on a hill without a way up can be attacked over a new slope by tanks, war miners take a shortcut, a bot does too.
4. Nobody stands in the air or in the ground, no unit is stuck in 200 random strikes with 60 units moving, no exception (`storm.ts`; the core passes it on all four maps).
5. No tick above 15 ms, no frame above 33 ms from a collapse on the middle quality level, 2000 craters without a loss of speed.
