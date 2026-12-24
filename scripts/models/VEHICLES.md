# Vehicles with the kit `lib/gear.mjs`

Read [REAL.md](REAL.md) (scale, parts, levels, checks) and [README.md](README.md) (the tools) first. This chapter tells how a refined tank, lorry or
car is built from the kit, in the right order. Samples: `soviet-tanks/rhino.mjs` (heavy tank), `soviet-tanks/miner.mjs` (war miner), `packs/_gear.mjs`
(every piece of the kit on a plate, for looking at it).

```js
import { G, M, S, bore, cm, onto, slope, upon } from '../lib/gear.mjs';
```

1 m = 8 units, 1 cm = 0.08 (`cm(35)`). Front = +X, right hand side = +Y, z = 0 is the ground. Write `real: true` into the definition.

## Order of work

1. **Frame of sizes.** Take the real vehicle of that class, write its length, width, height, wheel size, clearance and gun into the head of the function, in
   units. Everything else is measured against these numbers.
2. **Running gear first**, on the model itself and not on the body, because it fixes the length and where the hull has to be. `G.track` or `G.wheels`. Leave 2 units
   (25 cm) between belt or tyre and what lies above it.
3. **Hull** as part `body` with `parent: null`: one `m.extrude('y', profile, -a, a, S.armour)` for the tub, plates for glacis, sides and stern on top of it. Plates have
   thickness: `G.plate`, `bevel` 0.1 to 0.2. No painted seams (`M.steel`, `S.cream`, `S.steel` paint them, `S.armour`, `S.castArmour`, `S.team`, `S.fitting`, `S.iron` do not).
4. **Fenders and skirts**: `G.fender`, `G.skirt`.
5. **Turret** as part `turret` (`parent: 'body'`, pivot = middle of its ring), then `barrel` (`parent: 'turret'`, pivot = axis of the trunnions). Castings are `G.casting`:
   rings from the ring of the turret up, the lowest one narrower than the next, so that a shadow lies below it. The gun: `G.mantlet`, `G.gunBarrel(…, { recoil: true })`.
6. **Openings**: hatches with a `name`, grilles, fans. They cut real holes into what is drawn already on the same part, so draw the plate before them and small things
   on the plate after them.
7. **What a crew needs**: periscopes and sights, lamps, handles, steps, tow hooks, cables, tools, boxes, cans, drums, spare links, aerial, exhaust. Everything stands on
   something: foot plate, bracket, strap.
8. **Joints**: `G.seam` along plates that meet, `G.studs` along flanges, `G.eye` where a crane lifts it. Nothing of this shows below zoom 1.75, it costs only `fine`.
9. **Paint**: team colour on large, clean fields (20 to 30 % of what one sees), one sign, one number.
10. **Points** (`muzzle exhaust lamp hatch` come from the kit; `smoke tow dust wound fire` are yours), then `damaged` and `wreck` (`soviet-tanks/states.mjs`).
11. **Look** after every step: zoom 4, eight sides, pitch 25 and 60, `--turret 40`, `--open 1`, all states, `--check`.

## Levels

Every function chooses its levels itself. In your own shapes: what gives the outline stands outside of all levels; `m.detail` for what one sees at zoom 1 to 2 (from 10 cm on);
`m.fine` for bolts, welds, wires; `m.round(r, (n) => …)` for everything round; `m.level(coarse, fine)` where the fine shape replaces the plain one. `lod(m, core, detail, fine)` makes
all three, `small(m, fn)` = `detail` and `tiny(m, fn)` = `fine` for closed little things whose back nobody sees. Budget of a tank: core 1500, detail 4000 to 8000, fine 22000; of a lorry or a car: 900, 4500, 12000.

## The functions

Triangles as core / detail / fine for the default size, before hidden ones are left out.

| Function | What | Triangles |
|---|---|---|
| `G.track(m, { x0, x1, y, w, h, wheels, r, teeth, returns, dish, disc, … })` | both belts link by link (15 cm, pins, guide horns), sprocket, idler, wheels on swing arms, return rollers. `wheels` = number or list of x from the front. Returns `{ drive, idler, road, p }` | 500 / 4592 / 13430 |
| `G.chain(m, [[x, z], …], y0, y1)` | links along an open way: a belt that came off | 260 / 260 / 590 for 10 |
| `G.spareLinks(m, side, x, y, z, n)` | spare links with holders | 0 / 144 / 340 for 4 |
| `G.wheels(m, [{ x, steer, twin }], { y, r, w, spring, drive, … })` | axles with tyres 1.15 x 0.32 m (`r: 4.6, w: 2.56`), car 0.63 x 0.2 m (`r: 2.52, w: 1.6, spring: 'coil'`) | 276 / 1856 / 7757 for 3 axles |
| `G.tyre(m, r, w, { lugs, rim, dish, nuts, twin })` | one wheel in its own frame, lies flat as a spare wheel | 46 / 256 / 810, car 46 / 176 / 427 |
| `G.axle  leafSpring  coilSpring  driveShaft` | what `G.wheels` hangs its wheels on | 0 / 52 / 347; 0 / 24 / 260; 0 / 20 / 234; 0 / 10 / 128 |
| `G.arch(m, x, z, r, y0, y1)`, `G.mudFlap` | mud guard over a wheel, rubber behind it | 36 / 52 / 200; 0 / 24 / 39 |
| `G.fender(m, { x0, x1, y0, y1, z, front, rear, drop })` | sheet above a belt: ribs, rolled edge, flaps with hinges, brackets | 28 / 86 / 290 |
| `G.skirt(m, { x0, x1, y, z0, z1, plates, lost, bent })` | side skirt of single plates | 20 / 340 / 960 for 5 |
| `G.plate(m, x0, y0, z0, x1, y1, z1, mat, { bevel, weld, bolts })` | plate on a plate | 12 / 20 / 74 |
| `G.casting(m, [[z, a, b, x, e, f], …])` | smooth cast body: height, half length, half width, middle, 2 = ellipse … 4 = box, longer front | 48 / 124 / 208 |
| `G.studs(m, a, b, n, normal)`, `G.bolts`, `G.boltRing` | bolt heads 3 cm | 5 each at fine |
| `G.weld(m, a, b)`, `G.seam(m, points)` | bead of a weld 2 cm | 6 per piece at fine |
| `G.hatch(m, x, y, z, r, { name, yaw, inside, deep, angle })` | coaming, lid that opens over a real shaft; `r` = 2.4 or `[length, width]`; the hinge lies opposite of `yaw` | 34 / 429 / 881, without name 22 / 254 / 664 |
| `G.cupola(m, x, y, z, r, { name, blocks })` | commander's cupola with periscopes | 44 / 551 / 988 |
| `G.periscope  sight  visionBlock` | optics | 0 / 16 / 26; 12 / 98 / 186; 0 / 34 / 34 |
| `G.handle(m, a, b, up)`, `handrail`, `step`, `eye`, `ladder` | what one holds, steps on and lifts at | 0 / 18 / 50; 0 / 18 / 32; 0 / 24 / 48; 0 / 24 / 140; 0 / 96 / 96 |
| `G.headlamp(m, x, y, z, 0.8, { side, guard, broken })` | lamp 19 cm with bowl, ribbed glass, guard; stands on the plate 1.5 r below it; sets `lamp` | 24 / 151 / 362 |
| `G.tailLamp`, `G.beacon` | | 12 / 36 / 46; 73 / 118 / 151 |
| `G.exhaust(m, points, r)` | hollow pipe with shield and clamps; sets `exhaust` | 26 / 86 / 460 |
| `G.engineGrille(m, x0, y0, x1, y1, z, { across, pitch, deep })` | slats over a dark room cut into the deck | 24 / 83 / 153 |
| `G.fanGrille(m, x, y, z, r)` | round fan below bars | 40 / 232 / 394 |
| `G.tools(m, side, x, y, z, ['shovel', 'axe', 'pick', 'bar', 'sledge', 'jack', 'saw', 'extinguisher'])` | tools in clamps, real sizes | about 80 / 160 each |
| `G.towHook(m, x, y, z, { side, shackle })`, `G.towCable(m, points, { clamps })` | | 0 / 104 / 136; 0 / 120 / 380 |
| `G.fuelDrum(m, a, b, r)` | drum 58 x 88 cm: `r` 2.32, 7 long | 28 / 176 / 692 |
| `G.jerrycan  stowage  tarpaulin  woodenBox` | | 12 / 32 / 240; 12 / 64 / 144; 20 / 186 / 490; 12 / 44 / 192 |
| `G.aerial(m, x, y, z, h)` | whip on a spring | 0 / 64 / 214 |
| `G.smokeLaunchers(m, x, y, z, { n, yaw, rows })` | | 0 / 172 / 564 for 4 |
| `G.machineGun(m, x, y, z, { l, ring, yaw })` | 12.7 mm: `l` 12.8, 7.62 mm: 9 | 0 / 240 / 886 |
| `G.mantlet(m, x, y, z, { w, h, d, canvas })`, `G.gaiter`, `G.coaxGun` | shield of the gun with cloth cover | 38 / 278 / 634; 0 / 72 / 288 |
| `G.gunBarrel(m, x0, x1, y, z, r, { root, sleeve, evacuator, brake, recoil })` | tapered, real bore; `recoil: true` = part `tube`; sets `muzzle` | 38 / 220 / 472, with sleeve and brake 38 / 300 / 1076 |
| `G.travelLock` | | 0 / 108 / 108 |
| `G.marking(m, side, x, y, z, size, { shape, text, color, edge })`, `G.numberPlate` | painted sign, never mirrored | 0 / 2 / 2; 0 / 22 / 32 |
| `G.piston(m, a, b, r, { share })`, `G.hose(m, points, r, mat, { fittings })` | hydraulics | 16 / 106 / 298; 0 / 24 / 108 |
| `G.door(m, side, x0, x1, z0, z1, y, { name, window })` | door of a cab as a part that opens | 12 / 90 / 162 |
| `G.seat  steeringWheel  dashboard  lever  mirror  wiper` | for open doors and glass one looks through | 0 / 52 / 260; 0 / 142 / 304; 0 / 22 / 86; 0 / 38 / 38; 0 / 46 / 46; 0 / 0 / 44 |
| `G.cuttingDrum  conveyor  heap  nugget` | mining | 32 / 812 / 3788; 36 / 1084 / 1380; 84 / 564 / 1536; 12 / 12 / 28 |
| `G.hoverSkirt  fan  rotor  walkerLeg` | | 240 / 288 / 1218; 64 / 328 / 880; 148 / 284 / 514; 272 / 808 / 1892 |
| `bore(m, outline, low, high)` | cuts a convex opening into everything drawn on the current part, in the present frame | |
| `onto(m, '+y', x, y, z, fn)`, `slope(m, [x, z], [x, z], fn)`, `upon(m, point, normal, fn)` | frames on a wall, on a slanted plate, on any surface: Z stands on it | |
| `shell(m, plan, [[grow, z], …], mat)`, `oval(cx, cy, a, b, e, n, z)`, `smooth(points, k)` | rims around any outline, superellipses, round ways for pipes | |

## Mistakes that were made

- **Things without support**: a lamp in the air, a box beside its shelf. Look at pitch 25 from the side; `--check` names what floats.
- **A lid that opens into the turret.** `yaw` turns the hinge; a driver's hatch under the overhang opens to the side.
- **Team colour in stripes.** One clean field per piece: a whole skirt plate, the drum, the band of a turret. Not every second plate of everything.
- **Everything smooth, nothing empty**: plates want a reason to end (bevel, weld, hinge), but leave calm fields between the busy places. Busy: engine deck, around hatches, stern.
- **Details that are too large.** A bolt of 3 cm is 0.13 in radius. If a bolt shows at zoom 2, it is wrong.
- **`m.steel` colours of buildings** paint seams every two metres. Use the plain ones.
- **Round things from `m.cyl` with a fixed `n`** have corners from near and waste triangles from afar: `m.round`.
- **Hatches drawn before the plate** cut nothing. **Handles drawn before the grille** are cut away with the plate (only within 0.8 units above and below it).
- **Pivots of doors in `m.both`**: give both sides their own names (`doorR`, `doorL`).

## A small example

```js
// Light carrier, 5.2 x 2.6 x 1.9 m: 41.6 x 20.8 x 15.2 units
function carrier(m) {
    m.part('body', { parent: null });
    m.extrude('y', [[-19, 3.4], [15, 3.4], [20, 7], [14, 11], [-18, 11], [-19.6, 6]], -6.2, 6.2, S.armour, { bevel: 0.16 });
    G.track(m, { x0: -20.4, x1: 20.6, y: 8.3, w: 3.4, h: 7.6, wheels: 5, r: 2.6, returns: 2, sprocket: 'front', dish: 'holes' });
    m.part('body');
    m.both((s) => {
        G.fender(m, { x0: -18, x1: 14, y0: 6.2, y1: 10.2, z: 9 });
        slope(m, [14, 11], [20, 7], () => G.headlamp(m, 3, 4.6, 1.5));
        G.towHook(m, 18.6, 3.4, 5.4); G.tailLamp(m, -19.4, 5, 9);
        G.stowage(m, -14, 6.4, 9, -6, 9.6, 11.2, { mat: S.team });
    });
    G.hatch(m, 9.6, -3, 11, 2.2, { name: 'hatch2', yaw: Math.PI / 2 });
    G.engineGrille(m, 4, 1, 12, 5, 11, { across: 'y' });
    m.part('turret', { parent: 'body', pivot: [-3, 0, 11] });
    G.casting(m, [[10.9, 5, 4.6, -3], [11.8, 5.6, 5.2, -3], [14, 4.8, 4.4, -3], [14.7, 3.4, 3.2, -3]], S.castArmour, { top: S.armour });
    G.hatch(m, -4, 0, 14.7, 2, { name: 'hatch0' });
    G.machineGun(m, -3, 0, 14.7, { l: 9, ring: 0 });
    m.part('body');
    m.point('tow', -21, 0, 5).point('smoke', 8, 3, 12).point('dust', -20, 8, 0).point('dust', -20, -8, 0).point('fire', 8, 3, 11).point('wound', 0, 0, 9);
}
```
