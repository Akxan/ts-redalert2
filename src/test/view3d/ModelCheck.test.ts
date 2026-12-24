import { describe, expect, test } from 'bun:test';
import { buildModels } from '../../../scripts/models/build.mjs';
import { check } from '../../../scripts/models/lib/check.mjs';
import { gapOf } from '../../../scripts/models/lib/inspect.mjs';
import { K, S } from '../../../scripts/models/lib/kit.mjs';
import type { Model } from '../../../scripts/models/lib/Model.mjs';
import { models as houses } from '../../../scripts/models/packs/_house.mjs';

/** What the check says about a model to the scale of life, without budgets: no test model has that many triangles. */
function faultsOf(kind: string, build: (m: Model) => void, more: Record<string, unknown> = {}): string[] {
    const built = buildModels({ THING: { kind, real: true, build, ...more } }, {}, { trace: true });
    return check(built, undefined, built).filter((line: string) => /^ {2}[!?]/.test(line) && !/triangles, (expected|allowed)/.test(line)).map((line: string) => line.trim());
}
/** A hull on two rows of wheels that is sound in every way. */
function cart(m: Model): void {
    m.part('body');
    m.box(-20, -8, 4, 20, 8, 12, S.house);
    m.both(() => { for (const x of [-14, 0, 14]) { m.box(x - 0.6, 7.9, 4.2, x + 0.6, 9, 5.4, S.steel); m.push().move(x, 9, 4).rotX(-Math.PI / 2).cyl(0, 0, 0, 3, 4, 4, S.black, { n: 14 }).pop(); } });
}
function hut(m: Model, { door = {}, way = 0 } = {}): void {
    const wall = (x0: number, y0: number, x1: number, y1: number) => m.box(x0, y0, 0, x1, y1, 26, S.concrete);
    m.group('base');
    m.box(3, 3, -2, 37, 37, 0.3, S.apron);
    m.group('hut', 0.2);
    // Walls 2.4 thick around a room, with a gap for the door at +x.
    wall(4, 4, 36, 6.4); wall(4, 33.6, 36, 36); wall(4, 6.4, 6.4, 33.6);
    wall(33.6, 6.4, 36, 16); wall(33.6, 23.6, 36, 33.6);
    m.box(33.6, 16, 17, 36, 23.6, 26, S.concrete);
    m.box(4, 4, 26, 36, 36, 28, S.roof);
    m.part('door0', { pivot: [35.4, 23.6, 0.3], open: { axis: [0, 0, 1], angle: -1.6 }, ...door });
    m.box(35, 16, 0.3, 35.4, 23.6, 17, S.wood);
    m.group('hut2', 0.3);
    m.point('door', 34.8, 19.8, 0.3);
    for (const [x, z] of [[46, 0], [38, 0.3], [34.8, 0.3], [21 + way, 0.3]]) {
        m.point('way0', x, 19.8, z);
    }
}

describe('what the check finds', () => {
    test('nothing in a sound vehicle and a sound house', () => {
        expect(faultsOf('vehicle', cart)).toEqual([]);
        expect(faultsOf('building', hut, { foundation: [1, 1] })).toEqual([]);
    });

    test('pieces that nothing holds, with their line', () => {
        const [fault, ...rest] = faultsOf('vehicle', (m) => {
            cart(m);
            m.box(-4, -2, 12.5, 4, 2, 14, S.gun);
        });
        expect(fault).toStartWith('! floating: a piece 8 x 4 x 1.5 units at 0, 0, 13.3 in part body');
        expect(fault).toEndWith('0.5 units from the next thing');
        expect(rest).toEqual([]);
        // A gap as wide as a finger does not count.
        expect(faultsOf('vehicle', (m) => { cart(m); m.box(-4, -2, 12.2, 4, 2, 14, S.gun); })).toEqual([]);
    });

    test('what overhangs lies on a wall, although nobody sees the face between them', () => {
        expect(faultsOf('building', (m) => {
            hut(m);
            m.group('chimney', 0.5);
            m.box(10, 10, 27, 14, 14, 40, S.concrete);
            m.box(9, 9, 40, 15, 15, 41, S.concrete);
            m.box(11, 11, 41, 13, 13, 43, S.concrete);
        }, { foundation: [1, 1] })).toEqual([]);
    });

    test('the rooms of the building kit show no holes through their panes', () => {
        const { build, foundation, budget } = houses.ROOFS;
        expect(faultsOf('building', build, { foundation, budget }).filter((fault) => fault.includes('open'))).toEqual([]);
    });

    test('what only the far levels show counts for the bounds', () => {
        expect(faultsOf('building', (m) => {
            hut(m);
            m.group('sign', 0.5);
            m.level(() => m.box(10, 10, 28, 20, 20, 34, S.concrete), () => m.box(10, 10, 28, 20, 20, 33, S.concrete));
        }, { foundation: [1, 1] })).toEqual([]);
    });

    test('a pole that ends in the air is a hint', () => {
        const hints = faultsOf('building', (m) => { hut(m); m.group('pole', 0.5); m.box(10, 36, 8, 10.6, 36.6, 25, S.steel); m.box(10, 35.9, 24, 10.6, 36.2, 24.4, S.steel); }, { foundation: [1, 1] });
        expect(hints).toEqual([]);
        const [hint] = faultsOf('building', (m) => { hut(m); m.group('pole', 0.5); m.box(10, 40, 8, 10.6, 40.6, 27.8, S.steel); m.box(10, 35.8, 27, 10.6, 40.2, 27.6, S.steel); }, { foundation: [1, 1] });
        expect(hint).toMatch(/^\? hangs, its lower end is free for 2\.\d\d m: 2\.\d\d m long/);
    });

    test('things below the ground, and a vehicle that hovers', () => {
        expect(faultsOf('vehicle', (m) => { m.move(0, 0, 0.5); cart(m); })).toEqual(['! its lowest point is 0.63 units above the ground']);
        expect(faultsOf('vehicle', (m) => { cart(m); m.box(-2, -2, -1, 2, 2, 5, S.steel); })[0]).toMatch(/^! 10 triangles lie below the ground, down to -1 units, e\.g\. at 0, 0, 2 in part body \(view3d\/ModelCheck\.test\.ts:\d+\)$/);
    });

    test('sizes that are not those of life', () => {
        const lines: string[] = check(buildModels({ GTNK: { kind: 'vehicle', real: true, build: cart } }, {}));
        expect(lines[0]).toStartWith('GTNK (vehicle): 5.00 x 3.00 x 1.48 m');
        expect(lines).toContain('  ! length 5.00 m, in life 6.30 m');
        expect(lines).toContain('  ! height 1.48 m, in life 2.40 m');
    });

    test('doors that hang wrong or lead nowhere', () => {
        const house = (options: Parameters<typeof hut>[1]) => faultsOf('building', (m) => hut(m, options), { foundation: [1, 1] });
        expect(house({ door: { pivot: [35.4, 19.8, 0.3] } })[0]).toBe('! the pivot of part door0 is not at its edge: 3.79 units of it lie behind the hinge, 3.83 before it');
        expect(house({ door: { open: undefined } })[0]).toStartWith('! part door0 does not say how it opens');
        expect(house({ way: 8 })).toEqual(['! way0 ends only 0.73 m behind the threshold, 1.6 m are needed']);
        expect(faultsOf('building', (m) => { hut(m); m.group('crate', 0.4); m.box(26, 16, 0.3, 30, 22, 9, S.wood); }, { foundation: [1, 1] })[0]).toStartWith('! way0 is blocked at 30, 19.8, 7.3');
        expect(faultsOf('building', (m) => { hut(m); m.part('door1', { pivot: [4, 10, 0.3], open: { axis: [0, 0, 1], angle: 1.6 } }); m.box(3.6, 10, 0.3, 4, 17.6, 17, S.wood); }, { foundation: [1, 1] })).toEqual([
            '! 2 doors, but 1 places in the point door', '! point way1 needs four places: outside on the ground, before the leaf, on the threshold, 1.6 m inside',
        ]);
    });

    test('ports without a pane, a view or a garrison', () => {
        const house = (draw: (m: Model) => void) => faultsOf('building', (m) => { hut(m); draw(m); }, { foundation: [1, 1] });
        const pane = (m: Model, i: number, y: number) => { m.part(`paneW${i}`, { parent: 'hut' }); m.box(3.9, y, 8, 4, y + 8, 18, S.glass); };
        expect(house((m) => { pane(m, 0, 10); m.point('portW', 3.9, 14, 11); })).toEqual(['! 1 ports, expected are 4 to 10', '! ports, but no part garrison (sandbags and boards that show when somebody is inside)']);
        expect(house((m) => m.point('portW', 3.9, 14, 11))[0]).toBe('! portW 0 at 3.9, 14, 11 has no pane: part paneW0');
        expect(house((m) => { pane(m, 0, 10); m.point('portW', 3.9, 24, 11); })[0]).toStartWith('! portW 0 at 3.9, 24, 11 does not lie in its window, paneW0 is at 3.9, 14, 13');
        expect(house((m) => { pane(m, 0, 10); m.point('portW', 3.9, 14, 11); m.group('wall', 0.6); m.box(-1, 8, 0, 0, 20, 20, S.concrete); })[0]).toStartWith('! portW 0 at 3.9, 14, 11 looks at something after 0.4');
    });

    test('a muzzle beside the bore, and a hatch without a lid', () => {
        const gun = (y: number, x = 40) => faultsOf('vehicle', (m) => {
            cart(m);
            m.part('turret', { pivot: [0, 0, 12] });
            m.box(-7, -5, 12, 7, 5, 17, S.house);
            m.part('barrel', { parent: 'turret', pivot: [6, 0, 14.5] });
            m.push().move(6, 0, 14.5).rotY(Math.PI / 2).cyl(0, 0, 0, 34, 0.8, 0.7, S.gun, { n: 12 }).pop();
            m.point('muzzle', x, y, 14.5);
        });
        expect(gun(0)).toEqual([]);
        expect(gun(0.7)).toEqual(['! point muzzle 0 is 0.7 units off the axis of the bore, which ends at 40, 0, 14.5']);
        expect(gun(0, 44)).toEqual(['! point muzzle 0 is 4 units before the end of the bore at 40, 0, 14.5']);
        const lid = (m: Model) => { m.part('hatch0', { pivot: [-3, 0, 12], open: { axis: [0, 1, 0], angle: -1.8 } }); m.box(-3, -2.4, 12, 2, 2.4, 12.4, S.house); };
        expect(faultsOf('vehicle', (m) => { cart(m); lid(m); })).toEqual(['! 1 hatches, but 0 places in the point hatch']);
        expect(faultsOf('vehicle', (m) => { cart(m); lid(m); m.point('hatch', 0, 0, 12); })).toEqual(['! there is no opening below the lid hatch0: only 0.07 m deep']);
    });

    test('a gun that sweeps through what stands on the hull', () => {
        const sweep = (box: (m: Model) => void) => faultsOf('vehicle', (m) => {
            cart(m);
            box(m);
            m.part('turret', { pivot: [0, 0, 12] });
            m.box(-5, -5, 12, 5, 5, 17, S.house);
            m.part('barrel', { parent: 'turret', pivot: [4, 0, 14.5] });
            m.push().move(4, 0, 14.5).rotY(Math.PI / 2).cyl(0, 0, 0, 22, 0.8, 0.7, S.gun, { n: 12 }).pop();
        });
        expect(sweep(() => {})).toEqual([]);
        const [fault] = sweep((m) => m.box(-18, -4, 12, -12, 4, 18, S.gun));
        expect(fault).toMatch(/^! turning, the gun( of turret)?( \(-4 degrees\))? runs into part body at .*, at 165, 180, 195 degrees$/);
    });

    test('a core with another outline, and surfaces in one plane', () => {
        const [fault] = faultsOf('building', (m) => { hut(m); m.group('tower', 0.5); m.detail(() => m.box(10, 10, 28, 24, 24, 60, S.concrete)); }, { foundation: [1, 1] });
        expect(fault).toMatch(/^! the outline of the core misses \d+ % of the whole model/);
        const [flicker] = faultsOf('building', (m) => { hut(m); m.group('sign', 0.5); m.box(10, 35, 10, 20, 36, 16, S.red); }, { foundation: [1, 1] });
        expect(flicker).toMatch(/^! two surfaces lie in one plane and will flicker: .* 60 square units, e\.g\. at/);
        expect(faultsOf('building', (m) => { hut(m); m.group('sign', 0.5); m.detail(() => K.bolts(m, [10, 36, 10], [20, 36, 10], 3, [0, 1, 0])); }, { foundation: [1, 1] })).toEqual([]);
    });
});

test('the gap between two triangles', () => {
    const flat = (z: number, x = 0) => [[x, 0, z], [x + 4, 0, z], [x, 4, z]];
    expect(gapOf(flat(0), flat(2)).far).toBeCloseTo(2);
    expect(gapOf(flat(0), flat(0, 7)).far).toBeCloseTo(3);
    expect(gapOf(flat(0), [[1, 1, -1], [1, 1, 1], [2, 1, 1]]).far).toBe(0);
    expect(gapOf(flat(0), [[1, 1, 0.5], [1, 1, 3], [9, 9, 3]]).far).toBeCloseTo(0.5);
});
