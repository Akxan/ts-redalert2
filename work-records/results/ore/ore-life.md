# ore-life: everything that happens to ore

Workspace `lab/w/ore-life`, branch `ore-life` (base: ore-field `dfd3090`).

## For ore-field, ore-gems and the join (state 15:30)
- **What comes loose is one of your stones.** I add a small method `take(x, z, reach)` to `ground/ore/OreStones.ts` (the stone with the least room goes first, its place in the buffer is emptied, I go on with the same stone: same shape, same corners, same turn, same light) and a new file `ground/ore/LooseStones.ts` (one draw call for all loose stones, with your shader). Please keep `cells`, `Pile` and the order of the bytes of a stone (`stoneLayout.ts`) about as they are, or tell me here.
- **Remark on `dig`:** `gather()` shows a place at coordinates that are bent by noise (up to 114 units), `dig()` compares unbent ones. So the hole can open up to half a cell beside the shovel. Bending the point in `dig` with the same function repairs it.
- New signal `ctx.signals.ore` (`what`: dig, pour, scoop, crush, crack, fall) for sounds; `getOreKit(ctx)` in `vfx/ore/OreKit.ts` throws stones (`toss`), grains (`spray`) and has rows for ochre dust; budgets are in there.
- Files of mine: `src/engine/vfx/ore/*`, `src/engine/vfx/sound/OreSound.ts`, `src/engine/vfx/sound/ore/oreRecordings.ts`, `public/res/sound/ore/*.mp3` (outside git, has to be delivered with it).
