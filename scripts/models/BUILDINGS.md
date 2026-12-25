# Structures to the scale of life

The kit is `lib/house.mjs` (parts in `lib/house/*`): `import { H, M, MAT, TEAM } from '../lib/house.mjs'`. The old `K.*` and `S.*` stay for models that are not rebuilt yet; do not mix them into a new one, their sizes are wrong.
Samples: `allied/barracks.mjs` (GAPILE), `town/house1.mjs` (HOUSE_2x2_1), `packs/_house.mjs` (show rooms `ROOFS STEEL SERVICES YARD ROOMS` and the example below). Look at the show rooms first, everything the kit has stands there:
`nice node scripts/models/preview.mjs --fresh --pack _house --model YARD --yaw 30,210 --zoom 4 --scale 1 --level fine --jobs 2 --out <png>`

1 metre = 8 units, 1 cell = 40 units, 12.5 cm = 1 unit. X = east, Y = south (towards the viewer at yaw 0), Z up, the plot begins at (0, 0). All sizes of REAL.md are in `H.SIZE` (door, window, storey, rail, rise, run ...): use them, do not guess.

## Order of work

1. **Plan on paper first.** What is this place for, who works here, how does a person or a vehicle come in, where do power, water and air come from, where does the rain go? Put the plan as numbers at the head of the source: plot, house `[x0, y0, x1, y1]`, floors, height. Leave 14 units before a door with three steps (landing 9.6 + 2 x 2.24), or let the steps run along the wall: `stoop: { side: '+' }`.
2. `H.breach(m, x, y, z, r)`, in every state and **before everything else** (it sets the point `fire` in the normal state too): what is drawn afterwards with walls, floors and roofs of the kit is torn there, with bricks, reinforcement and battens at the rim. One big breach (r 12 to 16) at an upper corner, seen from the front, and perhaps a small one. It must not take the wall under something that stays: corner columns are drawn by `storeys` itself. Wooden walls take `...H.SPLINTER` in the style of `storeys`: splintered boards instead of bricks. Only the entrance and the rooms a breach reaches are furnished in this state.
3. `m.group('base', 0)`: `H.yard`, paths, foundations. Doors, gates and downpipes find the height of a yard by themselves, so it comes before them.
4. `m.group('house', 0.1)`: `H.storeys(...)`: walls, windows, doors, ports, floors, rooms, furniture, points. Wings are further calls; the side that touches another wing is `null`.
5. `m.group('roof', 0.5)`: `flatRoof`, `gable`, `hip` ... on the returned `rect` and `top`, then what stands on it.
6. `m.group('yard', 0.75)`: steps outside, machines, stores, plants, flag. `rise` is the moment of the build-up at which a group begins to come up, so nothing may stand on what comes later.
7. Animated parts, points that the kit cannot know (`fire`, `smoke`).
8. Look and check after every step, in this order: `--check` (every line is a real fault, only `?` are hints), zoom 4 from four sides beside `GI`, `--pitch 25`, `--open 1`, `--state damaged`, `--night`, `--snow 0.7`, and at the end `shoot.mjs` with the real renderer.

`H.structure(w, h, build, more)` makes the definition: `real: true`, state `damaged`, soot around the breaches and the part `garrison` at the end. `more`: `states`, `garrison: false` or `{ doors: 1 }` (sandbags only beside door0), `budget: 'works'`.

## Example (`SAMPLE` in packs/_house.mjs, 4500 triangles, no fault)

```js
SAMPLE: H.structure(2, 2, (m) => {
    H.breach(m, 66, 52, 36, 15);
    m.group('base', 0); H.yard(m, [1, 1, 79, 79]);
    m.group('house', 0.1);
    const a = H.storeys(m, [8, 8, 66, 52], 4.9, [24, 24], MAT.white, {
        S: ['w D w', 'w w w w'], E: ['w w', 'w w'], N: ['w . w', 'w w w'],
        W: [[['d', 18, { stoop: { side: '+' } }], ['w', 40]], 'w o'],
    }, { inside: 'barracks', band: MAT.light, door: { kind: 'steel', mat: TEAM, canopy: 'slab' }, ports: { S: 3, E: 2, N: 2, W: 1 } });
    m.group('roof', 0.6);
    H.flatRoof(m, a.rect, a.top, { drains: [['E', 16], ['W', 44]], hatch: [18, 20] });
    H.aircon(m, 48, 20, a.top, { part: 'fan' }); m.anim('_SPIN', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.8 });
    H.vent(m, 34, 16, a.top); H.antenna(m, 58, 42, a.top, { h: 20 });
    m.group('yard', 0.8);
    H.flagpole(m, 56, 70, 0.8); H.sandbags(m, [[8, 70], [24, 70]], 0.8, { rows: 5 }); H.crate(m, 14, 62, 0.8); H.drum(m, 73, 30, 0.8);
}),
```

## storeys(m, rect, z0, levels, skin, plan, style)

`plan` has one text per storey and side, one letter per bay, spread evenly: `w` window, `W` wide, `l` lit, `o` small and high, `v` down to the floor with a railing, `b` door with balcony, `s` shop window, `h` loophole, `p` `P` window that is a firing port in any case, `d` door, `D` double door, `g` garage, `.` nothing. A list `[['w', 14], ['D', 40, { canopy: 'glass' }]]` sets the middle of each opening and its own settings (those of `windowIn`, `doorIn` or `gateIn`). One text is used for all storeys above it. A missing side is a plain wall, `null` no wall.
`style`: `window { w h sill bars [across, up] head 'lintel arch trim hood none' headMat ledge shutters box mat look depth }`, `door { kind 'panel glazed glass plank steel armour' mat double transom canopy 'slab gable sheet glass cloth' canopyMat light surround stoop { wide deep rail side cheeks } }`, `garage { w h kind mat }`, `lit` (share of lit windows, 0.36), `ports` (2 per side, or `{ S: 3, E: 2 }`; the game takes 4 to 10 in all), `inside` (`home barracks office hall empty`, or a function `(m, { rect, z, top, level, openings })` that places `H.room(m, 'kitchen', rect, z, 'S')`, `H.partition`, `H.flight` and `H.put` itself), `lining floorIn foot band corner t under ground`.
It returns `{ top, rect, z0, levels, openings }`.

## What there is

Triangles: core / detail / fine as they stay after hidden ones are left out. Budget of a structure on up to 6 cells: 2000 / 4000 to 9000 / 20000, of a larger one or with `budget: 'works'`: 3500 / 8000 to 14000 / 45000.

| Function | Size in units | Triangles |
| --- | --- | --- |
| `storeys` 60 x 46, two storeys, 15 windows, door, furnished | storey 24, industry 28.8 | 940 / 2100 / 5600 |
| `windowIn(m, w, h, …)` in the frame of `H.on` | 9.6 x 11.2, sill 7.2 | 4 / 72 / 233, shutters +150, flowers +250 |
| `doorIn(m, …)` with 3 steps, opening `doorHole({ … })` | 7.6 x 16.8, double 14.4 | 58 / 187 / 328, double steel with canopy 80 / 279 / 557 |
| `gateIn(m, w, h, { kind })` sectional roller slide swing | 40 x 32, large 41.6 x 36.8 | 116 / 534 / 544 |
| `wall partition floor base ring quoins balcony railing curtain port` | wall 2.4, inner wall 0.96, slab 2, rail 8.4 | railing 36 long 0 / 54 / 126 |
| `flatRoof` parapet, felt, drains, hatch, lightning wire | parapet 7.2 | 44 / 260 / 846 |
| `gable` / `hip` tiles, gutters, pipes, ridge, verges | eaves 2.4, tile 2.4, pitch 42 / 38 degrees | 98 / 318 / 1330, 70 / 190 / 2010 |
| `shed vault sawtooth` sheet roofs | | 18 / 82 / 234, 76 / 268, 50 / 190 |
| `chimney dormer roofWindow skylight roofHatch` | 6.4 x 4.4 | chimney 42 / 184 / 288 |
| `hall(m, rect, z, h, { holes })` steel frames, sheet walls | bay 20 | about 900 detail for 80 x 54 |
| `girder column truss brace platform` | post 1.6, deck of grating | platform 24 x 16: 114 / 494 / 1006 |
| `stairs`, `stairsUp(m, side, at, a, z0, z1)` ends at an edge | 8 wide, rise 1.36, run 2.24 | 24 high: 50 / 315 / 645 |
| `ladder(m, side, at, a, z0, z1)` cage from 20 up | 3.6 wide | 40 high: 10 / 334 / 716 |
| `pipe duct tray` on saddles and feet | r 0.8 to 2 | 40 long: 18 / 186 / 646 |
| `aircon vent rotor generator tank transformer insulator` | 9.6 x 6.4 x 7.2 | aircon 46 / 196 / 626, transformer 28 / 243 / 1280, tank 116 / 349 / 587 |
| `switchbox meter wallLamp streetLamp floodlight extinguisher sign` | | street lamp 82 / 113 / 210 |
| `antenna(kind whip yagi mast panel) dish` guys from 44 up | | mast 56 high 20 / 739 / 745, dish 93 / 174 / 588 |
| `yard path manhole gully marking` | yard 0.8 high | |
| `sandbags barbedWire crate drum pallet jerrycan gasBottle awning mess kitchen flagpole` | bag 4.8 x 2.4 x 1.2, drum 4.64 x 7.04 | bags 24 long, 6 rows 10 / 445 / 1283; flag 153 / 171 / 254 |
| `fence(kind picket mesh bars boards) gate hedge bush tree bed bench bin letterBox hydrant washLine barrel logs signpost` | fence 8 or 16, bench 14.4 | tree 348 / 1211 / 1253, picket 32 long 166 / 166 / 346 |
| `breach scorch ruins rubble burnt garrison structure` | breach r 12 to 16 | damaged state +1500 to 2500 |

Materials: `MAT.*` (white cream trim oak pine slab light foot felt gravel tiles steel zinc iron galvanised rust copper grating wire board parquet lino …), makers `H.plaster(c) concrete brick stone tile felt earth wood planks plate cast tread cloth canvas rubber ceramic sheet louvre slats mesh lamp`; colours are `'white:5'` (family and brightness 0 to 8). Courses of brick, tiles from afar, boards and grain come from the renderer: give the right maker, do not draw them. Team colour `TEAM TEAMDARK TEAMCLOTH` on 20 to 30 %: doors, gates, a band, canvas, flag.

**Frames.** `H.on(m, 'S', at, a, z, fn)`: on a wall that faces S (+y), E (+x), N or W: x along the wall, y out of it, z up. `H.stand(m, x, y, z, quarterTurns, fn)`: something that stands. In a frame `y = 0` is the face of the wall, so what hangs on it begins at -0.1.
**Levels.** All functions of the kit have their three levels. Own things: what carries the outline stands free, small things in `m.detail`, screws, seams, handles, sashes in `m.fine`, both ways of a thing in `m.level(coarse, fine)`, round things in `m.round(r, (n) => …)`.
**Points** come from the kit: `door way<n> port<S> window lamp eave spout drift chimney vent smoke beacon`. The source adds `fire` (up to 3, inside a breach) and `spark steam` if there is something that sparks or steams.

## Typical mistakes

- **Two faces closer than 0.08** become one plane and flicker: positions are stored in steps of 1/16. Let things overlap by 0.1 or stand off by 0.1, never by 0.02. The same for two boxes whose sides lie in one plane: make one a little larger.
- **Something floats.** Every piece touches another within 0.3: a lamp has an arm, a sign two brackets, a pipe saddles, a crate a floor. What stands on a roof stands on `a.top`, on a yard on 0.8, on grass on 0.
- **Things in the way.** 14 units free before every door, a soldier (4 wide, 15 high) must reach every door and machine; nothing within 24 units before a firing port at the height of the muzzle (sill + 2.8).
- **Breach called too late**, or walls made with plain `m.box`: they stay whole. Use `H.wall` with `inside: false`, `H.floor`, `H.slope`. Furniture and small things inside the breach are left out with `if (!H.isTorn(m, x, y, z))`.
- **Too many windows lit and too many different windows.** One type of window per house, one in three lit, the wide wall rhythm even, a pause where the stairs are.
- **Machines like toys.** Everything is known from daily life, so it has the size of life: compare with `--beside GI`.
- **A core that is only a box.** At the level core the outline must stay within 3 % of the full model: parapets, chimneys, masts and tanks belong to it, railings do not.
- **The back is empty.** The camera turns. Every side has at least a door, a machine, a pipe or a store with a reason to be there, and no side is overloaded: one third of a wall stays quiet.
- **Everything new and everywhere the same.** Not noise and dirt (the renderer paints weather and age) but use: an open crate, a chair at the door, a bicycle, a coat, laundry, a stack of tyres.

`NODE_OPTIONS="--import=<path>/deep.mjs"` (`w/real-build-shots/deep.mjs`) before `preview.mjs --check` names the line inside the kit instead of yours, `SPOTS=1` lists every ray that sees an inside. If a function of the kit is wrong, write to its owner; if one is missing, write it into your own file with the same arguments and name it in your report.
