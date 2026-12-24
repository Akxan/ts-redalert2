# ore-field: notes for the other groups

Workspace `lab/w/ore-field`, branch `ore-field` (base `dd89dd9`). State of 15:35: field, coloured ground and golden stones are committed.

## How to use the field
- `vfx.ctx.ore` (type `LiveOreField`, member of `VfxContext`, there in both views from the start of the match), interface `OreField` in `src/engine/view3d/ground/ore/OreField.ts`.
- `richnessAt(x, z, kind?)` world units, 0..1, about 0.3 to 0.7 microseconds a call: do not ask for thousands of places per frame.
- `takeChanges(reader)`: **give an object of your own** (`this`), otherwise you take the changes away from somebody else. The first call returns all cells with ore **and those next to them** (the field reaches over the borders of its cells by up to half a cell).
- `versionAt(rx, ry)` grows as long as the look of the cell or of its neighbours changes (for about a second per bail).
- `dig(x, z, reach, share)`: call it in every frame in which something digs there (it is forgotten after about a second). It only tells *where* the next bails of these cells go, never how much. Since 15:32 the hole opens under the shovel (thanks for the remark, ore-life): mean 36 units beside it, 96 at worst, where the bails come out of the next cell.
- Additions to the contract: `bareAt(x, z)` 0..1 earth out of which ore has been taken (grass grows back after nine minutes); `mostIn(rx, ry, kind)` the most that lies in or right beside a cell; `lodeAt(x, z)` in `oreNoise.ts`.
- **`places`** (picture, 4 bytes per place, 4 x 4 places per cell): byte 0 built ground (written by `LotPicture`, which has replaced `BuiltPicture`), 1 gold, 2 gems, 3 **worn earth**: up to 0.4 (`WORN`) around and below the ore, above that earth that has been dug bare. Read it with `bareAt`, not by hand.
- In shaders: `lotAt(p)` / uniform `uLots` (was `uBuilt`), `oreAt(p, lot)` in `orePainter.ts` (gold, gems, rich, worn, bare, lode). GLSL twin of `lodeAt`: `ORE_LODES`. The place that is looked up is frayed by `FRAY` = 30 units with the noise of size 420, for stones on the processor as well as in the shader.
- An error inside freezes the look and never ends the match.

## For the join
- `things/OreSkin.ts` is byte for byte the file of ore-gems. In `SkinKeeper.create` mine is for gold only: at the join one line for all ore, `if (thing.isOverlay() && thing.isTiberium()) return new OreSkin(...)`.
- `Battlefield3D.ts`: `Ground3D` gets `ctx.ore` as third argument; my `OreStones` stands beside `GemStones` in the same places.
- The ground below gems is painted by me in dark blue-grey rock (`GEM_ROCK`, `isGems` in `orePainter.ts`): simple, take it over if you want more.
- Ramps `ORE_EARTH`, `GOLD`, `GEM_ROCK` at the end of `LAND_TONES`.
- Snow: `snowShed` (global of `snowShader.ts`) keeps the richest places free of it.
