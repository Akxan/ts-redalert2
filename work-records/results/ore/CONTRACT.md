# Ore like in nature: contract for everybody

The player's words (24 December 14:31): **"还有矿石的贴图做的自然点，现在还是一块 一块的 不自然 不真实"**
(Make the ore look more natural. It is still block by block, not natural, not real.)

## 1. Why it looks wrong today
Every cell with ore carries one finished heap (`TIB01` … `TIB12`, gems `GEM01` … in the pack `ore`, eleven sizes; `OverlaySkin` in `src/engine/view3d/things/ScenerySkin.ts`), all of the same size, exactly one per cell, turned by quarters. The eye sees the grid at once. The classic view does the same with small pictures.
A real field of ore: rock and earth coloured by metal, veins that run through it, a rich middle and edges that fray out into single stones and dust; stones of all sizes from sand to boulders, half buried, sorted by nobody; trodden and dug places; wet and dark after rain.

## 2. The idea: one field, not many cells
`src/engine/view3d/ground/ore/OreField.ts` (owner: **ore-field**), one per match, made from the overlay objects of the map (`TiberiumTrait.getBailCount()`, 0 to 12 per cell):
```ts
export enum OreKind { Gold, Gems }
export interface OreField {
    /** 0 nothing to 1 the richest place. Smooth across the borders of cells, with an outline and veins frayed by noise of the world: nowhere may one see a cell. */
    richnessAt(x: number, z: number, kind?: OreKind): number;
    /** Grows whenever ore of this cell or of its neighbours was taken, thrown out or has grown. */
    versionAt(rx: number, ry: number): number;
    /** Lets ore look as if it had been taken out here first (scoop of a miner, a shell, a track); total and time follow what the match counts. x, z, reach in world units. */
    dig(x: number, z: number, reach: number, share: number): void;
    /** Cells whose look has changed since the last call. */
    takeChanges(): readonly { rx: number; ry: number }[];
}
```
Shown richness follows the bails of the match slowly (about a second), never by jumps, and takes stones away one by one where the miner stands, starting on the side it digs. What the match counts is the truth in the end: an empty cell shows bare dug earth with a few worthless crumbs.
The rules (`src/game`) are NOT changed: which cells carry ore, how much, growth, worth, way finding, mouse, small map stay as they are.

## 3. Who does what (all start at once)
| Group | Workspace | Owns |
|---|---|---|
| **ore-field** | `lab/w/ore-field` | `OreField`, the coloured ground below and around it, the golden stones and boulders in 3D |
| **ore-gems** | `lab/w/ore-gems` | gems: crystals that grow out of cracks in the rock, in 3D; the ore drill (`TIBTRE*`) and its surroundings; **the classic 2D view** of ore and gems |
| **ore-life** | `lab/w/ore-life` | everything that happens to it: miners, tracks, shells, growth, rain, snow, mud, dust, glitter, sounds |
Join: `lab/w/ore`. Base of all: the next version (`cp -Rc $WORK/next lab/w/<key>; git checkout -q -b <key>`). Until `OreField` is there, the others use a small stand-in with the same interface (weighted mean of the bails of the 3 x 3 cells around a place plus noise) and swap it later: ore-field commits the real interface first, within its first half hour.

## 4. How it has to look
- **Ground**: earth turns rusty, ochre and brown towards the middle, with gravel, dust of gold, cracks and veins that cross cells; it fades out over one to two metres beyond the last ore, never along the edge of a cell. Grass thins out and stops there, tufts between stones at the edge. An own mesh or an own pass with own textures:
  **the shader of the land has no texture unit left** (16 of 16). It follows relief, craters and slopes, and lies below tracks, blood, snow and puddles.
- **Stones**: from grit (5 cm) to lumps (30 to 60 cm) and now and then a boulder of brown rock with golden veins (1 to 1.6 m) in the rich middle; many small, few big ones; in clusters along the veins, half buried, tilted, touching each other, no two neighbours alike; positions from a hash of the world (blue noise), each stone with its own threshold so that the field thins out stone by stone.
  Colours between dull ochre, dark brown rock and gold, metal only on some facets; small glints with the sun. A person (1.88 m) stands between them ankle to knee deep, vehicles drive through.
- **Gems**: groups of crystals of very different height (10 cm to 1.2 m) that lean out of a crack in dark rock, with chips around them, clear facets, light that seems to come from inside, colours of the original (mixed blue, green, violet, red); not one bunch per cell.
- **Miners** leave dug bare earth, ruts, crumbs; scoops really take stones (`vfx/traffic/Harvest.ts` exists). **Shells** throw stones out, a crater in ore shows raw earth with ore in its walls. **Growth**: small stones push slowly out of the earth, earth cracks open. **Weather**: wet stones dark and shiny, puddles between them, snow lies on top of the big ones first and covers slowly, melts slowly; dust in the wind.
- Everything stands still when the camera moves; readable at a glance from the normal distance: rich, poor, gems or gold (the player has to find it on the map).
- **Cost**: fields of 300 cells are common. One draw call per kind of stone at most, stones per level of quality (Minimal: about today's cost), grit only near the camera, no work when nothing changes. Give numbers before and after (draw calls, triangles, processor time per frame and for one harvested bail).
