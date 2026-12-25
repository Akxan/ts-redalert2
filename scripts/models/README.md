# Models

The sources of all 3D models of the game. `packs/<source>.mjs` draws them with code, `build.mjs` turns them into the packs
`public/res/models/<NAME>.pack` and writes the list of them, `packs.json`. Plain node, no packages.

| Read | for |
|---|---|
| [REAL.md](REAL.md) | the rules: scale, levels, budgets, parts and points, what a finished model has to have |
| [BUILDINGS.md](BUILDINGS.md) | structures: the kit `lib/house.mjs`, order of work, mistakes |
| [VEHICLES.md](VEHICLES.md) | vehicles: the kit `lib/gear.mjs`, order of work, mistakes |
| this file | the tools, the calls that all kits are made of, ships and aircraft, what the game does with the parts |

```
node scripts/models/build.mjs allied --each --model GAPOWR,GAREFN        these models of a source, each as a pack of its own
node scripts/models/build.mjs allied --each                              all of them
node scripts/models/build.mjs --each --jobs 2                            everything, about 50 minutes (sources that begin with _ only by name)
node scripts/models/build.mjs allied --each --model GAPOWR --cost --out /tmp/x       somewhere else, and the dearest lines of its source
node scripts/models/build.mjs --palette                                  MasterPalette.ts after a change in lib/palette.mjs
node scripts/models/preview.mjs --fresh --pack allied --model GAPOWR --check          what is wrong with it, in a few seconds
node scripts/models/preview.mjs --fresh --pack allied --model GAPOWR --out x.png      eight sides, straight from the source
node scripts/models/shoot.mjs --fresh --model HTNK --zoom 2,4 --yaw 30,210 --beside GI --out x.png     with the renderer of the game
```

`shoot.mjs` is the judge: light, shadows, ground, surfaces, rust and weather of the game itself, as many pixels as the player sees
(`--zoom 2` is the start of a match, 4 is close). An option with a list makes a picture of every combination: `--age 0,0.7 --snow 0,0.6
--hour 0,1`. `--against ../other-workspace` puts another state of the same models beside it, `--focus turret --size 150x110 --enlarge 3`
shows single pixels. `preview.mjs` is quicker and plain; it paints no surfaces. All options stand in the heads of both files.

## A source

It exports `models`, by the image name of the game in upper case, and `rigs` if there are bodies. 1 m = 8 units, a cell is 40 x 40 units,
a person 15 high. `X = +rx, Y = +ry, Z` up. Structures begin at (0, 0), the corner of their footprint; everything else stands around the
origin and **faces +X**, its right hand side is +Y.

```js
import { G, S } from '../lib/gear.mjs';
import { M } from '../lib/kit.mjs';
import { PERSON } from '../lib/rig.mjs';

const CONCRETE = M.paint('stone:4.6', { surface: 'concrete' }), PAINT = M.paint('steel:4.4', { surface: 'plate' }), WOOD = M.paint('timber:4.4', { surface: 'planks' });

// Transformer of a street, 3 x 2 m and 2.4 m high, on one cell
function transformer(m) {
    m.group('base');                                             // rises first during construction
    m.box(6, 10, -2, 34, 30, 1.2, CONCRETE, { bevel: 0.2 });
    m.group('tank', 0.3);
    m.chamfer(10, 13, 1.1, 30, 27, 17, 0.3, PAINT, { top: S.team });
    m.detail(() => {                                             // cooling fins, from about 6 cm on
        for (let x = 12.4; x < 29; x += 2.2) m.box(x, 26.9, 3, x + 0.5, 29, 15, PAINT);
        for (const x of [14, 20, 26]) m.round(0.5, (n) => m.lathe(x, 20, [[0.5, 16.9], [0.8, 17.4], [0.4, 18], [0.8, 18.6], [0.4, 19.6]], S.bright, { n }));
    });
    m.fine(() => { for (const x of [11, 29]) for (const z of [2.4, 15.6]) m.push().move(x, 27, z).rotX(-Math.PI / 2).cyl(0, 0, -0.1, 0.24, 0.2, 0.2, S.bright, { n: 6 }).pop(); });
    m.part('fan', { pivot: [10, 20, 9], casts: false });         // moves on its own
    m.push().move(10, 20, 9).rotY(-Math.PI / 2);
    for (let i = 0; i < 4; i++) m.push().rotZ((i * Math.PI) / 2).box(-0.3, 0, 0.2, 0.3, 3, 0.5, S.fitting).pop();
    m.round(0.6, (n) => m.cyl(0, 0, -0.1, 0.7, 0.6, 0.6, S.fitting, { n }));
    m.pop();
    m.anim('GAEXMP_A', { kind: 'spin', part: 'fan', axis: [1, 0, 0], turnsPerSecond: 2 });
    m.part('tank');
    m.point('spark', 20, 20, 19.6).point('fire', 20, 27, 12);
    m.hole(20, 28, 13, 6);                                       // torn open in the state `damaged`
}

// Trailer with one axle, 3 x 1.6 m
function trailer(m) {
    G.wheels(m, [0], { y: 7.4, r: 2.52, w: 1.6, spring: 'coil' });
    m.part('body', { parent: null });
    m.box(-12, -5.4, 5, 11.8, 5.4, 5.5, WOOD);
    m.beam([11, 0, 4.7], [22, 0, 4.7], 0.9, 0.7, S.fitting);
    m.beam([-11.5, 0, 4.7], [11, 0, 4.7], 0.9, 0.7, S.fitting);
    m.both(() => {                                               // once for the right side, once mirrored
        m.box(-12, 5.3, 5.4, 12, 5.6, 9, S.team, { bevel: 0.08 });
        m.beam([-11.5, 3.6, 4.7], [11.5, 3.6, 4.7], 0.7, 0.7, S.fitting);
    });
    m.box(11.65, -5.35, 5.4, 11.95, 5.35, 8.9, S.team);
    m.beam([20.5, 0, 0], [20.5, 0, 4.7], 0.5, 0.5, S.fitting);
    m.part('ramp', { parent: 'body', pivot: [-12, 0, 5.4], open: { axis: [0, 1, 0], angle: -2.2 } });      // hinge at its lower edge
    m.box(-12.2, -5.2, 5.4, -11.9, 5.2, 9, WOOD);
    m.part('body');
    m.point('tow', 22, 0, 4.7);
}

// A worker: every function draws one part, origin in its joint, x forward, arms and legs hang down
const SIZE = { k: 0.54 }, { UPPER, FORE, THIGH, SHIN } = PERSON.lengths, skin = M.paint('skin:5.6', { surface: 'skin' }), suit = M.paint('orange:4', { surface: 'cloth' }), boot = M.paint('ink:5', { surface: 'leather' }), helmet = M.paint('gold:5', { casts: false });
const bone = (m, r0, r1, l, mat, n) => m.ball(0, 0, 0, r0, mat, { n, rows: n / 2 }).lathe(0, 0, [[r1, -l], [r0, 0]], mat, { n });
const limb = (...size) => (m) => { m.core(() => bone(m, ...size, 4)); m.detail(() => bone(m, ...size, 12)); };
const hand = (m) => { limb(1.2, 1, FORE, suit)(m); m.ball(0, 0, -FORE, 1.1, skin, { n: 6, rows: 3 }); };
const foot = (m) => m.box(-1.4, -1.2, -0.9, 2.6, 1.2, 1.4, boot, { bevel: 0.4 });
const worker = (m) => PERSON.dress(m, {
    hips(q) { q.rounded(-1.9, -2.7, -1.2, 1.9, 2.7, 1.6, 1.2, suit); },
    chest(q) { q.rounded(-2.2, -3.4, -0.4, 2.2, 3.4, 7, 1.4, S.team); q.cyl(0.2, 0, 6.6, 9.4, 1.1, 1, skin, { n: 8 }); },
    head(q) { q.ball(0.2, 0, 1.2, 2.1, skin, { n: 10, rows: 6 }); q.move(-0.4, 0, 0.6).rotY(-0.25).dome(0, 0, 1.8, 2.7, 2.5, helmet, { n: 12, rows: 4 }); },
    armL: limb(1.5, 1.2, UPPER, suit), armR: limb(1.5, 1.2, UPPER, suit), foreL: hand, foreR: hand,
    thighL: limb(1.9, 1.5, THIGH, suit), thighR: limb(1.9, 1.5, THIGH, suit), shinL: limb(1.5, 1.2, SHIN, suit), shinR: limb(1.5, 1.2, SHIN, suit), footL: foot, footR: foot,
    weapon(q) { q.beam([-4, 0, 0], [8, 0, 0], 0.4, 0.4, WOOD); q.box(7, -1.6, -1.2, 9, 1.6, 1.2, S.iron); },
}, SIZE);
const GRIP = { at: [2.6, 2.6, 3.6], dir: [0.8, -0.5, 0.3] }, stride = (a) => [Math.sin(a) * 5, undefined, 0.9 + Math.max(0, Math.cos(a)) * 2.4];
const clips = {
    Ready: PERSON.clip({ seconds: 2, poses: 4, ...SIZE }, (t) => ({ z: 11.6 + Math.sin(t * 6.28) * 0.1, gun: GRIP })),
    Walk: PERSON.clip({ seconds: 0.8, poses: 8, ...SIZE }, (t) => ({ z: 11.1, lean: 0.12, L: stride(t * 6.28), R: stride(t * 6.28 + Math.PI), gun: GRIP })),
};

export const models = {
    GAEXMP: { kind: 'building', real: true, budget: 'prop', foundation: [1, 1], states: ['damaged'], build: transformer },
    TRAILER: { kind: 'vehicle', real: true, budget: 'prop', build: trailer },
    WORKER: { kind: 'person', real: true, rig: 'worker', build: worker },
};
export const rigs = { worker: { parts: PERSON.parts, clips } };
```

| Field of a definition | |
|---|---|
| `kind` | `building vehicle ship aircraft person animal projectile prop tree wall overlay bridge` … : decides on texels, budget and what the game does with it |
| `real: true` | built to the scale of life. Without it the game corrects the size, see `things/proportions.ts` |
| `states` | `['damaged', 'wreck', 'ruin', 'occupied']`, those there are. `build(m)` runs once for each, `m.state` and `m.damaged` tell which; parts and their order stay the same |
| `texels`, `budget` | texels per unit; what it is measured by: `tank car aircraft ship house works person tree prop projectile bridge` |
| `same: 'TIB01'` | drawn like that one |
| `pack: 'GAWALL'` | shares a pack with all that name the same one: for things the game always needs together, such as the pieces of a wall. A source whose models all belong together says `export const together = true` |

## Drawing

| | |
|---|---|
| Parts | `m.group(name, rise)` begins a piece of a structure that rises from this moment (0..1) of the construction. `m.part(name, { pivot, parent, casts, open })` begins a piece that moves; a known name continues that part. `open: { axis, angle }` or `{ way }` tells how the game opens a door, hatch or ramp, right-handed: around +Z from X to Y. |
| Movement | `m.anim(name, { kind: 'spin'\|'swing'\|'slide'\|'blink'\|'frames'\|'tread'\|'belt'\|'wheel', … })`, fields as `AnimDef` in ModelPack.ts, but parts by name and axes as in the model. Name it like the picture of the game it replaces (`GAPOWR_A`). |
| Places | `m.point('muzzle', x, y, z)`: on the part that is drawn now. Several of one name are allowed, also on several parts, and keep their order. |
| Levels | What stands outside of all of them is `core`: weak devices and all shadows. `m.detail(fn)` adds what everybody sees, `m.fine(fn)` what one sees from zoom 1.75 on. `m.level(coarse, fine)` draws one or the other, `m.core(fn)` only the core, `m.round(r, (n) => …)` gives round things their number of facets. |
| Surfaces | `m.surface('cast', fn)` or `{ surface: 'cast' }` in a material: fine structure that the renderer lays over it. Do not draw it yourself. |
| Damage | `m.hole(x, y, z, r)`: torn open there in the states `damaged` and `wreck`, burnt inside, sooty around; `{ room: false }` where the source draws what one sees behind it. |
| Frame | `push pop move rotX rotY rotZ scale`, `at(x, y, z, fn)`, `both(fn)` = once as given, once mirrored to −Y. |
| Settings | `kind('masonry', fn)` where the colour tells the wrong material; `texels(1, fn)` = texels per unit for large plain slabs; `sway(0.5)` = what follows moves in the wind; `oneSided(fn)` = nobody sees its back; `hollow(fn)` = only the inner side of a hull: a lining, or with a material that has holes (`cut`) the far wall behind what stands in it. |
| Solids | `box prism chamfer rounded extrude lathe cyl dome ball torus loft rod beam pipe cable gable hip mast flag poly skin`, options in lib/Model.mjs. Rings and rims need `open: true, bottom: null`. |
| Kits | `H.*` lib/house.mjs, `G.*` lib/gear.mjs, `B.*` lib/ship.mjs, `A.*` lib/plane.mjs, `R.*` lib/rockets.mjs, `PERSON` lib/rig.mjs with people/body.mjs, trees and rocks in nature/. `K.*` and `P.*` (lib/kit.mjs, lib/parts.mjs) belong to models that are not yet to scale. |
| Colours | `M.*` in lib/materials.mjs, `'ramp:tone'` (tone 0 dark to 7 light, may be broken) or `'#hex'` (nearest one). Ramps: `team steel stone cream white gun asphalt olive field leaf conifer teal glass cloth wood timber sand skin brick terracotta copper red orange gold violet blossom snow soot ink`. A `shade` that paints by the place (`X Y Z`) needs `place: true`: small faces otherwise share their texels. Vehicles, ships and aircraft get `Y` without its sign; `o.y` tells left from right. |
| People | `PERSON.dress(m, { part: fn }, { k })` and `PERSON.clip({ seconds, loop, poses, k }, (t, i) => pose)`; the clips are named like the sequences of the game (`Ready Walk FireUp Prone Crawl Die1` …). |

At most 254 parts per model. Equal things share their texels: ten crates cost those of one. The same source always gives the same bytes.

**Taking over an older model**: keep the names of its parts, points, animations and states, the game asks for them. Its painted windows,
seams and bolts become real ones, everything gets its size in life.

## Ships: lib/ship.mjs

`B.*` draws hulls out of frames and everything that stands on a deck. **z = 0 is the surface of the water**: below it is a real hull with
screws, rudders and keels. A harbour launch:

```js
import { B, M, S } from '../lib/ship.mjs';

const WHITE = M.steel('white:5', { px: 8, py: 5, seam: 0.78, rivets: false });

function launch(m) {
    const paint = B.paint({ side: 'gun:3.6', text: [[6, 3.4, 2.4, '12']], fields: [[-18, 18, 4.6, 6, 'team:5']], ports: [[-12, 0, 3, 3, 0.4]] });
    const h = B.hull(m, [[-16, 5, 4.4, 5], [-6, 6, 5.4, 5], [6, 5, 3.6, 5.6], [15, 0.4, 0.2, 7]], { mat: paint, deck: S.deckWood, deep: 3 });
    B.railing(m, h, -15, 10, { n: 5 });
    B.sides(h, 11, 4.6, () => B.anchor(m, 0.6));                 // on the plating, once per side
    B.bridge(m, -3, 5, 3.6, 5.2, 6, { mat: WHITE, roof: S.house });
    B.mast(m, -1, 11.2, 6, { yard: 2.4 });
    for (const s of [1, -1]) B.bitts(m, 9, s * (h.wide(9) - 1.4), h.deck(9));
    B.ensign(m, -15.4, 0, 5, { h: 5 });
    B.screw(m, 'screwR', -14.6, 0, -1.6, 1.4);
    B.rudder(m, -16, 0, -2.8, 0);
}
```

| | |
|---|---|
| Hull | `paint({ side, low, belt, line, seams, fields, ports, text, marks })` = paint by height and place, `hull(m, frames, { mat, deck, deep, rake, flare, wall })` with the answers `deck(x) wide(x) half(x, z) on(x, z, side, fn)`, `sides transom keels screw rudder` |
| Deck | `rail railing fence bitts anchor windlass ring raft boat dinghy tyre door ladder stairs hatch locker reel mushroom cowl sailor` |
| Houses | `block(…, { front, back, side, cut, rear, lip })`, `bridge funnel tower mast whip radar dome searchlight ensign` |
| Weapons | `gun mount ciws cells torpedoes` |

The default sizes of this kit are older than REAL.md: give every call its own. Loose things (rails, rafts, rings, boats) are missing in
about half of their places in the state `damaged`.

## Aircraft: lib/plane.mjs

The origin lies on the ground below the middle, wheels stand on z = 0; the renderer lifts the aircraft. `A.body` lays a skin around cross
sections, `A.livery` paints it by the place, `A.wing` cuts control surfaces out of a wing and makes parts of them, `A.canopy` is a
cockpit one can look into. `A.half(list, x, z, k)` and `A.crown(list, x, y, k)` tell where the skin of a body is, so that nothing set
on it hangs in the air. `A.patchy(paint)` lets the joints of a paint rust here and there instead of all along; `A.livery` and `skin`
do so already. A small jet (sizes older than REAL.md here too):

```js
import { A, H, S, skin } from '../lib/plane.mjs';

function trainer(m) {
    m.part('body');
    const paint = A.livery({ belly: 'steel:4', at: 3, fields: [[7, 9, 0, 9, 'team:5']], text: [[-6, 4, 1.6, '12', 'ink:6']] }), plate = skin('white:4.8');
    A.body(m, [[-12, 0.8, 3, 4.6], [-4, 1.8, 2, 5.4], [5, 1.7, 2, 5.4], [11, 0.5, 2.8, 3.8]], paint);
    A.canopy(m, [[-1, 0.5, 5, 5.6], [1.4, 1.2, 4.6, 7.4], [5, 1, 4.4, 6.8], [7.6, 0.2, 4, 4.6]], { hoops: [2], crew: [3.4] });
    m.both((s) => {
        A.wing(m, [-4, 3, 1.4, 3.4], [-5, -2, 12, 3.8], { mat: plate, cuts: [[0.6, plate], [1, H]], surfaces: [[0.5, 0.95, s > 0 ? 'aileronR' : 'aileronL']] });
        A.wing(m, [-12, -8, 0.6, 4.2], [-13, -11, 5, 4.2], { t: 0.6, mat: plate });
        A.intake(m, 0, 3.4, 2, 3.6, 0.7, 1, plate);
        A.tipLamp(m, s, -3, 12, 3.8);
    });
    A.upright(m, 0, 0, 4.4, 0, () => A.wing(m, [-12, -7, 0, 0], [-14, -11, 5, 0], { mat: plate, cuts: [[0.4, plate], [1, H]], surfaces: [[0.15, 0.95, 'rudder']] }));
    A.nozzle(m, -13.6, 0, 3.8, 1, { l: 2 });
    A.gear(m, [[7, 0, 0.8], [-2, 2.6, 0.9]], 2.4, { mat: plate });
}
```

`lib/rockets.mjs` puts rockets together from a profile, bands of paint and rings of fins, along x around the origin: `R.v3` and
`R.dread` stand on their ramps and fly as shots.

## What the game does with the parts

New parts of REAL.md work as soon as the game knows them; these names it knows already.

| Parts and animations | Driven by |
|---|---|
| `turret turret2`, `barrel` (child of `turret`) | turned by the game, recoil |
| `trackL trackR` (`tread` or `belt`), `wheelsL wheelsR`, `drivesL drivesR`, `rollersL rollersR` (`wheel`) | the way of **their** side: when the vehicle turns on the spot, L and R run against each other |
| `steerL steerR`, `steerL1 steerR1` for a second axle | turned around Z while the vehicle drives a bend |
| `cutter` (`spin`), `conveyor` (`frames`) | run while the miner works |
| `load` (`slide`) | not by time: the step that fits what is in the bin; 0 = full, the end of the way = empty |
| `beacon` (`blink`), `fan` and `rotor` (`spin`), `flag` | time, while the engine runs or the building has power |
| `garrison` | shown while soldiers are inside |
| `spawn0 spawn1` … | aircraft and rockets a ship carries: hidden while they are away |
| `lift0 lift1` (`slide`), `ramp` (`swing`) | a jet comes up or goes down; loading and unloading |
| `radar radar2` (`spin`), `screwR screwL`, `fan0` … | time; the way of the ship |
| `gear` (`slide`) | not by time: 0 = out, the end of the way = drawn in |
| `rotor`, `rotorDisc`, `rotorSpeed` (`frames`); also `tailrotor`, `prop…` | blades that spin; the disc takes their place at full speed, `rotorSpeed` holds both: 0 = blades, 1 = disc |
| `ammo0 ammo1` | weapons below the wings, hidden when they are gone |
| `aileronR flapR elevatorR rudder` (and `L`) | pivot on the hinge: banking, climbing, landing |
| `nozzle0 nozzle1`; `nacelleR nacelleL` with `rotorR rotorL` | turned about y between flight and hovering |
| `bayR bayL` | doors of the bomb bay, about x |
| shots: `flame` with `flame0 flame1` | fire behind a running rocket, hidden while it lies on its ramp |
| points `muzzle exhaust lamp chimney fire door trail wake dust missile hatch` | flash and recoil, smoke, light at night, wing tips, bow wave and screws, spray below a rotor, launch, where the crew gets out |

## Packs

A pack is one compressed file, `lib/container.mjs`: the index of its models, their vertices and triangles, the picture in three sizes.
`packs.json` names every pack with its models, its size and a stamp of its content; `build.mjs` writes it, nobody else. Where two packs of
the folder have the same model, the list takes the one to scale before an older one, and a pack of its own before one of many
(`chooseOwners` in lib/list.mjs). `collect` brings the best of several folders into one.

The game reads the list first and then only the packs a match needs (`src/engine/view3d/MatchModels.ts`): behind the loading screen what
stands on the map and what the players start with; while the match runs what they can build, one after the other into the cache of the
browser; at once what somebody has begun to build. A thing whose pack is still on its way keeps its classic picture until then. How many
sizes of a picture and which levels are used depends on the device; shadows are always drawn from `core`.

The menu of the published game fetches all packs in the background, in the order of `FIRST` in [`build/packFiles.ts`](../../build/packFiles.ts):
what every match shows first. A new source that every match needs is added there.

## Messages

- `turned round` while building: a face showed only its back and was turned. Harmless, but often a lid in the wrong place.
- `drawn on both sides`: open sheets cost twice; close them, or draw them `oneSided`.
- `--check`: a line with `!` is a fault and has to go, `?` is a hint: look yourself. With `--fresh` every line names the line of the source.
  `open: … shows the inside of part x at …`: one looks at the back of something there; a lid or a wall is missing.
- Errors name the model and the part.
