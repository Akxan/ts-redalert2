// Show room of the kit for structures to the scale of life (lib/house.mjs), see BUILDINGS.md: every part once, to look at and to measure.
import { H, M, MAT, TEAM } from '../lib/house.mjs';
const show = (w, h, build, more = {}) => H.structure(w, h, build, { garrison: false, budget: 'house', ...more });
export const models = {
    // Walls, windows, doors, rooms, pitched and flat roof, breaches, garrison.
    ROOFS: show(3, 2, (m) => {
        H.breach(m, 40, 58, 56, 14); H.breach(m, 112, 58, 34, 11);
        m.group('house');
        const a = H.storeys(m, [6, 12, 62, 58], 4.1, [24, 24], MAT.white, { S: ['w w d w', 'w w w w'], E: ['w w', 'w w'], N: ['w w', 'w w w'], W: ['w', 'w w'] }, { window: { shutters: H.slats('teal:3.4') }, corner: MAT.light, ports: { S: 2, N: 2, W: 2 } });
        const r = H.gable(m, a.rect, a.top, { axis: 'x', window: [6.4, 7.2, 4] });
        H.chimney(m, 24, 40, a.top + 4, r.ridge + 7, { roof: r.ridge - 6 });
        H.roofWindow(m, r.slopes['+y'], 42, 12);
        const c = H.storeys(m, [74, 14, 114, 62], 4.1, [28], H.brick('brick:4.2'), { S: ['w D w'], E: ['W . w'], N: ['w w'], W: ['.'] }, { inside: 'office', door: { kind: 'steel', mat: TEAM, canopy: 'slab' } });
        H.flatRoof(m, c.rect, c.top, { mat: H.brick('brick:4.2'), lining: MAT.white, drains: [['E', 20], ['S', 78]], hatch: [84, 26] });
        H.skylight(m, 98, 40, c.top, 14, 9);
    }, { garrison: true }),
    STEEL: show(4, 3, (m) => {
        H.breach(m, 60, 60, 20, 13);
        m.group('hall');
        H.hall(m, [6, 6, 86, 60], 1.2, 34, { holes: { S: [{ a: 20, z: 1.2, w: 30, h: 26 }, { a: 60, z: 12, w: 16, h: 8 }], E: [{ a: 20, z: 1.2, w: 8.88, h: 17.44 }] } });
        H.on(m, 'S', 60, 20, 1.2, () => H.gateIn(m, 30, 26, { t: 1.2, floor: 1.2 }));
        H.on(m, 'S', 60, 60, 12, () => H.windowIn(m, 16, 8, { bars: [4, 2], mat: MAT.steelDark }));
        H.on(m, 'E', 86, 20, 1.2, () => H.doorIn(m, { kind: 'steel', mat: TEAM, floor: 1.2, stoop: false, t: 1.2 }));
        H.platform(m, [108, 20, 140, 44], 30, { gaps: [{ side: 'S', a: 110, w: 8.4 }] });
        H.stairsUp(m, 'S', 44, 114.2, 0, 30);
        H.ladder(m, 'N', 20, 124, 0, 30);
        H.truss(m, [100, 8, 36], [156, 8, 36]); H.column(m, 100, 8, 0, 31, { foot: 2 }); H.column(m, 156, 8, 0, 31, { foot: 2, kind: 'pipe' });
        H.girder(m, [100, 14, 20], [156, 14, 20]); H.column(m, 100, 14, 0, 18.8); H.column(m, 156, 14, 0, 18.8);
        H.vent(m, 30, 20, 41.2, { kind: 'turbine', part: 'fan' }); m.anim('_SPIN', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.5 });
    }),
    SERVICES: show(4, 3, (m) => {
        m.group('things');
        H.yard(m, [2, 2, 158, 118], 1.2);
        H.pipe(m, [[10, 12, 6], [60, 12, 6], [60, 12, 20], [90, 12, 20]], 1.6, { ground: 1.2, valve: 0.2, saddles: 16, flanges: 16 });
        H.duct(m, [[10, 24, 6], [44, 24, 6], [44, 40, 6]], 4, 3.2, { ground: 1.2 });
        H.aircon(m, 60, 30, 1.2, { part: 'fan' }); H.aircon(m, 76, 30, 1.2, { kind: 'front', w: 8 }); H.aircon(m, 92, 30, 1.2, { w: 16, part: 'fanB' });
        ['cowl', 'pipe', 'mushroom', 'louvre'].forEach((kind, i) => H.vent(m, 110 + i * 10, 26, 1.2, { kind })); H.vent(m, 150, 26, 1.2, { kind: 'turbine' }); H.vent(m, 150, 12, 1.2, { kind: 'stack', h: 36 });
        H.transformer(m, 20, 56, 1.2); H.generator(m, 50, 56, 1.2); H.tank(m, 80, 56, 1.2, { r: 7, h: 20 }); H.tank(m, 108, 56, 1.2, { r: 5, l: 22 }); H.tank(m, 138, 56, 1.2, { r: 6, h: 14, legs: 8 });
        m.box(4, 80, 1.2, 60, 82, 20, MAT.white); H.on(m, 'S', 82, 12, 1.2, () => { H.switchbox(m, 0, 6, { to: 0 }); H.meter(m, 10); H.extinguisher(m, 18); H.sign(m, 24, 12, 36, 16, 'DANGER', { ink: 'gold:4.8', ground: 'ink:3' }); H.wallLamp(m, 42, 14); });
        H.tray(m, [[4, 90, 6], [60, 90, 6]], { ground: 1.2 });
        H.streetLamp(m, 70, 86, { z: 1.2 }); H.floodlight(m, 78, 86, 1.2); H.antenna(m, 86, 86, 1.2, { kind: 'yagi' }); H.antenna(m, 94, 86, 1.2, { kind: 'panel', h: 30, beacon: true }); H.antenna(m, 112, 90, 1.2, { kind: 'mast', h: 56, beacon: true, guys: true }); H.antenna(m, 102, 84, 1.2); H.dish(m, 134, 90, 1.2); H.dish(m, 148, 90, 1.2, { r: 6, h: 8, turn: 1, part: 'dish' });
    }),
    YARD: show(4, 3, (m) => {
        m.group('things');
        H.sandbags(m, [[8, 20], [36, 20], [44, 10]], 0, { rows: 6 }); H.barbedWire(m, [[8, 28], [46, 28]], 0);
        H.crate(m, 60, 14, 0, { text: 'AMMO' }); H.crate(m, 60, 14, 6.75, { w: 8, turn: 0.1 }); H.pallet(m, 74, 14); H.drum(m, 72, 14, 1.12); H.drum(m, 77, 14.5, 1.12, { c: 'team:4' }); H.drum(m, 86, 14, 0, { lying: true }); H.jerrycan(m, 92, 12); H.jerrycan(m, 92, 14.4); for (const x of [98, 100.2, 102.4]) H.gasBottle(m, x, 12, 0, { c: 'team:4' });
        H.flagpole(m, 112, 14, 0); H.awning(m, [8, 40, 40, 62], 0); H.mess(m, 20, 51, 0); H.kitchen(m, 58, 50, 0);
        H.fence(m, [[76, 40], [100, 40], [100, 56]]); H.fence(m, [[106, 40], [136, 40]], { kind: 'mesh' }); H.fence(m, [[106, 52], [136, 52]], { kind: 'bars' }); H.fence(m, [[106, 62], [136, 62]], { kind: 'boards' }); H.gate(m, 78, 56);
        H.hedge(m, [8, 76], [40, 76]); H.bush(m, 50, 76, { flowers: 'blossom:5' }); H.bush(m, 60, 76); H.tree(m, 140, 84); H.bed(m, [70, 70, 96, 84]);
        H.bench(m, 14, 90); H.bin(m, 28, 90); H.letterBox(m, 36, 90); H.hydrant(m, 42, 90); H.washLine(m, [52, 92], [84, 92]); H.barrel(m, 92, 92); H.logs(m, 104, 92); H.signpost(m, 118, 92, 'KEEP OUT'); H.path(m, [[8, 104], [60, 104]]); H.manhole(m, 70, 104, 0); H.gully(m, 80, 104, 0);
        H.rubble(m, 100, 108); m.push().move(16, 114, 0); m.pop();
    }),
    // Every furnished room, without walls.
    ROOMS: show(4, 3, (m) => {
        m.group('things'); m.box(0, 0, -2, 160, 120, 0, MAT.parquet);
        'living kitchen dining study bed child bath bunks mess office arms store desks files meeting'.split(' ').forEach((name, i) => { const x = (i % 5) * 32 + 1, y = [2, 24, 54][Math.floor(i / 5)], w = [30, 22, 26][i % 3], h = [18, 24, 32][Math.floor(i / 5)]; m.box(x, y, 0, x + w, y + h, 0.3, MAT.parquet); H.room(m, name, [x, y, x + w, y + h], 0.3, 'S'); });
        for (const [i, name] of 'stove radiator toilet coats basin'.split(' ').entries()) { m.box(4 + i * 12, 112, 0, 12 + i * 12, 112.4, 16, MAT.white); H.stand(m, 8 + i * 12, 112.4, 0, 0, () => H.FURNITURE[name](m)); }
        H.flight(m, 90, 92, 0.3, 12);
    }),
    // The compact example of BUILDINGS.md.
    SAMPLE: H.structure(2, 2, (m) => {
        H.breach(m, 66, 52, 36, 15);
        m.group('base', 0); H.yard(m, [1, 1, 79, 79]);
        m.group('house', 0.1);
        const a = H.storeys(m, [8, 8, 66, 52], 4.9, [24, 24], MAT.white, { S: ['w D w', 'w w w w'], E: ['w w', 'w w'], N: ['w . w', 'w w w'], W: [[['d', 18, { stoop: { side: '+' } }], ['w', 40]], 'w o'] }, { inside: 'barracks', band: MAT.light, door: { kind: 'steel', mat: TEAM, canopy: 'slab' }, ports: { S: 3, E: 2, N: 2, W: 1 } });
        m.group('roof', 0.6);
        H.flatRoof(m, a.rect, a.top, { drains: [['E', 16], ['W', 44]], hatch: [18, 20] });
        H.aircon(m, 48, 20, a.top, { part: 'fan' }); m.anim('_SPIN', { kind: 'spin', part: 'fan', axis: [0, 0, 1], turnsPerSecond: 0.8 });
        H.vent(m, 34, 16, a.top); H.antenna(m, 58, 42, a.top, { h: 20 });
        m.group('yard', 0.8);
        H.flagpole(m, 56, 70, 0.8); H.sandbags(m, [[8, 70], [24, 70]], 0.8, { rows: 5 }); H.crate(m, 14, 62, 0.8); H.drum(m, 73, 30, 0.8);
    }, { budget: 'house' }),
};
