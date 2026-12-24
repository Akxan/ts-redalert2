# REAL.md: the second pass of all models

Read this whole file, then `scripts/models/README.md` (tools), then the sources you take over. Where this file and the README
differ, this file wins. `$S` = /private/tmp/claude-501/s/340308472179/scratchpad.

## 1. What the player asked for

He plays the game in the 3D view, starts at zoom 2 on a 2x screen and zooms in to 4. In his words: vehicles look rough and not
refined when enlarged; sizes of people, vehicles and buildings must match reality; all details must be lifelike, obey gravity and the
laws of physics; every detail of every building refined; weather must act on all of them; soldiers who enter a building must be seen
going in, with firing holes; at the default size everything must already look sharp and fine. The style stays "realistic 3D painted with
an 8-bit palette": real forms and proportions, calm colour areas from the ramps, crisp light. Reference for the mood:
`$S/style/reference2.png`, `$S/style/reference4.png`.

**The measure: at zoom 4 a model has to look like a museum model in 1:16 of a real machine or house that an engineer would accept.**
At zoom 1 the player must still recognise at a glance which unit of the game it is: keep what is typical of each one (two guns and rocket
pods of the Apocalypse, crystal of the prism tank, coils of the tesla tank, flat roof and flag of the barracks ...), but build it so that
it could work.

What is wrong with the first pass (`$S/quick/shots/cmp-a2.png`): hull too short, turret and gun too large, machine gun as thick as an arm,
bolts like fists, drums with eight sides, large plates without anything on them, boxes stuck into each other, doors and storeys of houses
too small or too large for the people. The old advice "exaggerate, chunky shapes, nothing thinner than one unit" is void.

## 2. Scale

1 cell = 5 m = 40 units in the tools = 256 world units. **1 m = 8 units, 1 unit = 12.5 cm, 1 cm = 0.08 units.** Stored positions have
steps of 0.06 units (8 mm). Gravity in the game is 9.81 m/s2.

| Person with helmet | 1.88 m = 15 units, shoulders 0.5 m = 4, eye 1.7 m = 13.6, muzzle standing 1.45 m = 11.6, kneeling 0.95 m = 7.6 |
|---|---|
| Doors | 2.1 x 0.95 m = 16.8 x 7.6; double 2.1 x 1.8; leaf 5 cm thick, frame 8 cm, handle at 1.05 m; hangar and war factory gate 5.2 x 4.6 m (an MCV fits), other gates 5 x 4 m |
| Storeys | 3.0 m = 24 (industry, offices 3.6 m = 28.8); floors 0.25 m thick; walls 0.3 m |
| Windows | 1.2 x 1.4 m, sill at 0.9 m; frame 6 cm, bars 3 cm; glass 12 cm behind the wall |
| Safety | railing 1.05 m, posts 4 cm every 1.5 m; parapet 0.9 to 1.1 m; ladder 0.45 m wide, rungs 2.5 cm every 0.3 m, cage from 2.5 m up |
| Stairs | rise 0.17, run 0.28 m; every door above the ground has stairs or a ramp |
| Roof | gutter 15 cm, downpipe 10 cm with clips every 1.5 m, tile 30 cm, ridge caps, roof hatch 0.8 m, chimney pots |
| Masonry | brick 24 x 7 cm, concrete block 40 x 20, formwork boards 15 cm, kerb 15 cm |
| Goods | sandbag 60 x 30 x 15 cm, 200-litre drum 58 x 88 cm, crate 1.2 x 0.8 x 0.8 m, pallet 1.2 x 0.8 x 0.14, jerrycan 47 x 35 x 17 cm, gas bottle 23 x 150 cm |
| Street | lamp post 5 to 8 m, fence 2 m, hydrant 0.8 m, bench 1.8 m, car lane 3.25 m |
| Bolts | heads 3 cm, large flange bolts 5 cm; rivets 2.5 cm; weld bead 2 cm; handrail 3 cm; cable 1 to 3 cm |

**Vehicles: length of the hull x width x height without aerials, in metres.** A part that sticks out further (gun, crane) in brackets.
GTNK 6.3x3.3x2.4 (gun +1.9), SREF 6.3x3.3x3.1, RTNK 6.0x3.2x2.3, TNKD 6.4x3.3x2.2 (casemate), HWTZ 6.2x3.1x3.0, ROBO 4.2x2.9x2.0,
BFRT 8.5x5.2x4.0, FV 5.4x2.6x2.3, CMIN/CMON 7.0x3.6x3.3, MCV 8.5x4.2x3.8, LCRF 14x7x5; HTNK 6.2x3.4x2.4 (T-55 class, gun +1.9), MTNK
7.4x4.4x3.0 (twin guns +1.6), LTNK 5.6x3.1x2.3, YTNK 5.6x3.1x3.0, TTNK 6.0x3.3x2.9, TELE 6.0x3.2x3.8, MIND 6.5x3.8x3.4, CAOS 2.2x1.6x1.2,
HTK 6.0x2.4x2.6, V3 7.8x3.1x3.0 (rocket 7.5 long), DTRUCK 6.6x2.5x2.7, HARV/HORV 7.4x3.7x3.4, SMCV/PCV 8.6x4.2x3.8, SMIN 8.0x4.4x3.8,
DRON 1.6x1.6x0.9; car 4.5x1.8x1.45, SUV 4.8x1.95x1.85, limousine 7.5, pickup 5.4, bus 9.5x2.5x3.0, double-decker 9.5x2.5x4.4, lorry
7x2.5x2.8, tractor 4x2x2.6. Aircraft: Harrier 14 long, 9.3 span; Black Eagle 14x10; Hornet 17x12 shrunk to 13x9; Osprey 17x14; helicopters
17 long, rotor 17; Kirov 60 to 75 m; transport planes 30 m. Ships are only approximated: destroyer 45 m, carrier 60 m, dreadnought 50 m,
submarine 30 m, hydrofoil 13 m. Measure your model (`--check` prints it in metres).

**Parts of a vehicle in life:** track 0.50 to 0.62 m wide, link pitch 0.14 to 0.17, link 6 cm thick with 8 cm guide horns and real gaps; road
wheel 0.65 to 0.83 m with a rubber tyre of 4 cm, hub cap with bolts, swing arm; return roller 0.25; sprocket 0.62 with 13 teeth that bite
between the links; ground clearance 0.45; gun of 100 to 125 mm: outside 16 cm at the muzzle, 26 cm at the mantlet, with bore evacuator or
thermal sleeve and a real bore; 12.7 mm machine gun 1.6 m long, barrel 3.5 cm, on a ring with cradle, belt and box; hatch 0.6 m across, 4 cm
thick, with hinge, spring and handles; periscope 16 x 10 x 8 cm; headlamp 19 cm with a guard of 1.5 cm rods; smoke launcher tube 9 x 25 cm;
tow cable 2.8 cm with eyes; aerial 2.4 m, 1.2 cm, with a spring base; lifting eyes, travel lock, mud flaps, grilles with real slats and a dark
engine room below, exhaust with a heat shield, tool rack with straps, casting seams, weld beads along the joints of plates, plate edges with
their true thickness, drain holes, foot steps, number plates.
Lorry tyre 1.15 x 0.32 m, car tyre 0.63 x 0.2 m with a rim, valve and brake disc behind it. Cars have seats, a steering wheel, mirrors, wipers,
door gaps and handles, lamps with reflectors behind glass, a floor pan, exhaust, spare wheel.

A model that is ready says so: `real: true` in its definition. The game then draws it in its own size, without the correcting factors of
`src/engine/view3d/things/proportions.ts`.

## 3. Three levels

| | who sees it | how |
|---|---|---|
| core | weak devices, shadows | what is drawn outside of `m.detail`/`m.fine` |
| detail | everybody below zoom 1.75 | `m.detail(() => ...)`: things from about 6 cm on |
| fine | from zoom 1.75 on | `m.fine(() => ...)`: things from about 1.5 cm on, and rounder versions |

`m.level(coarse, fine)` draws the first below and only the second at the fine level (a wheel with 12 or with 28 sides).
Round things: the flat of a facet may stand off the true circle by 0.06 units at the fine level and by 0.2 before: `seg(r)` gives the
number (radius 0.5: 7, 1.2: 10, 2.4: 14, 3.3: 17, 9: 27).

| Triangles | core at most | detail | fine at most |
|---|---|---|---|
| tank, miner, MCV | 1500 | 4000 - 8000 | 22000 |
| car, lorry, small vehicle | 900 | 2500 - 4500 | 12000 |
| aircraft | 1200 | 3000 - 6000 | 16000 |
| ship | 2500 | 8000 - 14000 | 35000 |
| small structure, turret, house | 2000 | 4000 - 9000 | 20000 |
| large structure | 3500 | 8000 - 14000 | 45000 |
| person / animal | 700 | 1200 - 1600 | 3500 |

`fine` exists for the state `normal` and for people who are dug in (`deployed`, budgets times 1.6); `damaged` and `wreck` stop at `detail`. Shadows use `core`: the outline must be complete there.

Texels per unit (`STYLE` in lib/bake.mjs, `m.texels(factor, fn)` for single surfaces): vehicles, aircraft, people, turrets 5 in the state
`normal` and 3 in the others; ships 3; structures 2.5 and 2, up to 3 m above the ground and at doors 4, roofs seen from far and hidden
backs 1.5. The atlas of one model is at most 4096 x 4096, aim at 1024 x 1024 for a vehicle and 2048 x 2048 for a structure.

**One pack per model.** Sources stay grouped (`packs/tanks-soviet.mjs` exports many models), but `build.mjs tanks-soviet --each` writes
`HTNK.pack` ... for each. So nobody waits for anybody, and a match loads only what it needs.

## 4. Surfaces

The renderer lays fine structure over every surface, in the space of the model, by the material: paint and small dents on plates, pores
and board marks on concrete, grain on wood, weave on canvas, granules on roofing felt. So do **not** draw noise, dirt, rust, scratches
or stains yourself. Say what a surface is made of: `surface` of a material, set by the makers in `M.*` and changeable with
`m.surface('cast', fn)`: `none plate cast sheet tread concrete plaster brick stone felt tile planks canvas rubber glass cloth leather
skin fur gravel`. Bricks, tiles and planks that one can count at zoom 4 (courses, joints) are drawn by the renderer in true size as well,
aligned to the edges of the model: do not paint them, but draw broken edges, missing tiles, quoins and lintels as geometry.

Colours: ramps of the README. Two or three main colours per model, plus black rubber, bare steel, brass, glass. The team colour covers 20 to 30 %
of what one sees, on parts that a real army would paint (turret sides, fenders, roof bands, doors, flags), never as loose square boards.
Light edges and dark seams come from the baker; bevels of 1 to 3 cm on every large body.

## 5. Vehicles

Parts the game moves (names are a contract, the present sources show them): `body turret barrel wheel# steerL/R trackL/R(tread) sprocket idler roller
gear rotor rotorBlades prop# radar ramp bin load door scoop cradle rocket spawn# ammo# nozzle# nacelle# bay# screw#`. New ones:

- `tube`, child of `barrel`: what recoils (0.3 to 0.4 m). `barrel` holds the mantlet and elevates around the trunnions: pivot there.
- `hatch0` commander, `hatch1` loader or gunner, `hatch2` driver: lids with their pivot at the hinge, opened by the game for the crew; below
  each a dark opening of 1 m with a rim, seat or ladder. Points `hatch` in the same order: middle of the opening.
- every road wheel on its own: `wheelL0` ... from the front, pivot at the axle, `arm L0` with it if it can be seen. Running gear hangs on the model
  itself (no parent), everything sprung hangs on `body`: so the hull can dive when braking and squat when firing. Leave 0.25 m of travel.
- cars and carriers: `doorL doorR ramp trunk` with pivots at the hinges where people get in; points `door` on the ground where they stand.
- Points: `muzzle` (at the bore, on `tube`), `exhaust`, `lamp`, `smoke`, `hatch`, `tow`, `dust` (where the belts leave the ground), `trail`, `wound` and what the
  present model has.

Rules: the model stands on z = 0 with its whole weight on belts or wheels; belts sag between the return rollers and hang a little before the
sprocket; nothing passes through anything while the turret turns (minimum elevation over the engine deck: -4 degrees) and the gun elevates (-5 to
+18); hatches can open; the crew has room (1.0 m high inside, 0.75 m per seat); guns balance on trunnions; coils and crystals have
insulators, cables, cooling; tanks for fuel have caps and hoses. Below and behind everything is closed: no view into nothing.

States `damaged` (torn skirt, broken lamp, dents, one hatch open, a hole with a dark inside and bent edges, a hanging cable) and `wreck` (burnt out:
hatches open, turret askew on its ring, belts off and lying on the ground, rubber gone from the wheels, floor on the ground on one side); same parts,
same order.

## 6. Structures

- **They stand.** Foundation 0.3 m deep, columns under every roof, beams under every floor and platform, brackets under everything that sticks
  out, guys on masts higher than 6 m, feet and bolts under every tank and machine, saddles under every pipe. Load goes down to the ground.
- **People can use them.** Doors where one would go in, a path to every door, stairs with a railing to every platform, ladders to every roof
  with machines, doors to every control room, lamps above the doors, signs, letter boxes, bins, fire extinguishers, valves within reach.
- **Doors move:** parts `door0`, `door1` ... (double doors: `door0` and `door0b`), pivot at the hinge at the lower edge, closed at rest, opening
  inwards unless there is a reason; behind each a room at least 2 m deep, 2.4 m high with a floor, dark but not empty (a wall, a lamp, stairs). For
  door `n` the point list `way<n>` leads in: [outside on the ground 1.2 m before the first step, before the leaf, on the threshold, 1.6 m inside]. The point
  `door` lists the thresholds in the same order. Gates of factories: `gate0` ..., with the present animations (keep their names).
- **Windows** lie in the wall, with frame, sill, lintel and glass; behind it (level fine) a dark room of 1.2 m with now and then a curtain, a blind, a
  cupboard, a lamp. Lit windows use the lamp colours, two thirds of them.
- **Firing ports.** Every structure that soldiers may occupy (all civilian houses except monuments without rooms, bunkers, battle bunkers) has 4 to
  10 windows from which one can shoot: points `portE` (+x), `portW` (-x), `portS` (+y), `portN` (-y), each a list from the best to the worst, at the height of a
  muzzle (0.35 m above the sill) in the plane of the wall. The glass of each is its own part `paneE0` ..., which the game takes away when it breaks. A part
  `garrison` (sandbags behind the sills, boards with loopholes, sandbags at the doors) is hidden until somebody is inside.
- **Points** for the effects, all where the thing really is: `chimney vent steam lamp fire smoke flag beacon spark window`, `eave` (every 1.5 m along the lower edge of
  a roof, where water drips and icicles hang), `spout` (ends of gutters and downpipes), `drift` (foot of the walls at the four sides where snow piles up).
- **`damaged`**: `m.hole` opens walls and roof; one sees floors 0.25 m thick, room walls, a staircase, pipes, cables, reinforcement, a bed or a machine; part
  of the roof has slid, windows are broken, a downpipe hangs. What is above still has something below it.
- Construction: `m.group(name, rise)` from the foundation upwards in the order in which one would build.
- Everything stays within the footprint (0.3 m of roof overhang is fine), entrances of factories and the free cells of the refinery stay clear.

## 7. Aircraft, ships, people, animals

Aircraft: real profiles of wings, flaps and rudders as gaps, landing gear with struts, doors and wheels (part `gear`), intakes with depth and fan,
cockpit with seat, panel and pilot, pylons with weapons, panel lines as thin gaps at the level fine, position lamps. Rotors as in lib/gear.mjs
`rotor` (blades as own part, no discs), rotor head with links. Ships: hull with sheer and flare, bulwark, anchor, chain, winches, bollards, lifebuoys,
rafts, railings, doors with sills, ladders between the decks, radar masts with cables, true gun turrets, bridge with windows and wipers, waterline paint,
propellers and rudders. People: real proportions (8 heads), folded cloth, belts, pouches, boots, gloves, faces with eyes, brow, nose and mouth at the level fine,
rifles in true size with magazine, sight and sling; the skeleton and the names of the rig stay as they are (`lib/rig.mjs`, ragdoll and cuts rely on them).
Animals: anatomy, hooves, ears, manes.

## 8. What is checked

`preview.mjs --fresh --pack X --model A --check` must be silent: no holes, no part without geometry, budgets, size in metres, **no floating piece**
(every connected body touches another one or the ground), no body that ends in the air without a support, nothing below the ground except
foundations, points exist and lie where they should (muzzle on the bore, port in a window, way outside to inside), pivots of doors at their edge.
Then look with your own eyes, at every model: `--level fine --zoom 4` from eight sides and from 25 and 60 degrees, `--turret 40`, doors open, damaged,
wreck, `--night`, `--snow 0.7`, `--wet 1`, `--age 0.7`; and beside a soldier and a tank at the same scale (`--beside GI,HTNK`). Ask at every picture: could one
build it, use it, repair it? Does it carry itself? Is it beautiful? If a plate looks empty, think what is there in life. If a corner looks
overloaded, take away what does not help. Compare with what you know of the real example (T-55, IS-2, M4, M48, M109, Leopard, Bradley, BTR, ZIL, MAN ...).

## 9. Working rules

Work only in the workspace you were given. Prefix heavy commands with `nice`, `--jobs 2`, at most one preview at a time. Never `npx`, no downloads.
Commit after every model (`git add -f scripts/models/... && git -c user.name=a -c user.email=a@a commit -q -m ...`); built files
(`public/res/models`) are not in git. Shared tools (`lib/*`) belong to their owner; if you need something there, write it into your own file first and name
it in your report. No names or marks of real companies, no real emblems of states or armies except simple stars, no text of others.
The same source must always give the same bytes (only the seeded noise of lib/noise.mjs).
