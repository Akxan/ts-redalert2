import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { buildModels } from '../../../scripts/models/build.mjs';
import { KIND_NAMES, bake } from '../../../scripts/models/lib/bake.mjs';
import { Bvh } from '../../../scripts/models/lib/bvh.mjs';
import { K, M, S } from '../../../scripts/models/lib/kit.mjs';
import { Model, circle, cutRect } from '../../../scripts/models/lib/Model.mjs';
import { paletteSource } from '../../../scripts/models/lib/palette.mjs';
import * as PARTS from '../../../scripts/models/lib/parts.mjs';
import { PERSON } from '../../../scripts/models/lib/rig.mjs';
import { findSides, normalOf, soup, windUp } from '../../../scripts/models/lib/sides.mjs';
import { parseModelPack } from '@/engine/view3d/model/ModelPack';

type Vector = [number, number, number];
const add = (a: Vector, b: Vector, k = 1): Vector => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Counts the faces of a closed body that look inwards: a ray from their front leaves the body after an odd number of walls. */
function lookingInwards(draw: (m: Model) => void): number {
    const model = new Model();
    draw(model);
    windUp(model);
    const { pos, from } = soup(model.faces);
    const bvh = new Bvh(pos);
    const crossings = (start: Vector, way: Vector) => {
        let count = 0;
        for (let at = start; ; count++) {
            const far = bvh.cast(...at, ...way, 1e4);
            if (bvh.hit < 0) {
                return count;
            }
            at = add(at, way, far + 1e-3);
        }
    };
    return from.filter(([face, k]: [any, number]) => {
        const [a, b, c]: Vector[] = face.tris[k].map((i: number) => face.pts[i]);
        const normal: Vector = normalOf(face, k);
        const middle = [0, 1, 2].map((i) => a[i] * 0.31 + b[i] * 0.32 + c[i] * 0.37) as Vector;
        const votes = [[0.11, 0.07, 0.05], [-0.06, 0.13, 0.09], [0.04, -0.08, 0.12]].filter((tilt) => crossings(add(middle, normal, 1e-3), add(normal, tilt as Vector)) % 2);
        return votes.length > 1;
    }).length;
}

const STEEL = S.steel;
const L_SHAPE = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
const backwards = <T>(list: T[]) => [...list].reverse();
const BODIES: Record<string, (m: Model) => void> = {
    'box': (m) => m.box(1, 2, 3, 9, 8, 7, STEEL),
    'box with bevel': (m) => m.box(1, 2, 3, 9, 8, 7, STEEL, { bevel: 1 }),
    'prism': (m) => m.prism(L_SHAPE, 0, 5, STEEL),
    'prism, outline backwards': (m) => m.prism(backwards(L_SHAPE), 0, 5, STEEL),
    'prism, tapered with bevel': (m) => m.prism(cutRect(0, 0, 10, 8, 2), 0, 5, STEEL, { taper: 0.7, bevel: 1 }),
    'prism, round': (m) => m.prism(circle(0, 0, 5, 12), 0, 5, STEEL, { crease: 40 }),
    'chamfer': (m) => m.chamfer(0, 0, 0, 10, 8, 6, 1, STEEL),
    'rounded': (m) => m.rounded(0, 0, 0, 10, 8, 6, 2, STEEL),
    'loft': (m) => m.loft([circle(0, 0, 4, 8).map(([x, y]) => [x, y, 0]), circle(1, 0, 3, 8).map(([x, y]) => [x, y, 6])], STEEL),
    'loft, rings backwards': (m) => m.loft([backwards(circle(0, 0, 4, 8)).map(([x, y]) => [x, y, 0]), backwards(circle(1, 0, 3, 8)).map(([x, y]) => [x, y, 6])], STEEL),
    'lathe': (m) => m.lathe(0, 0, [[3, 0], [5, 2], [2, 4], [2, 6]], STEEL),
    'dome': (m) => m.dome(0, 0, 0, 5, 4, STEEL),
    'ball': (m) => m.ball(0, 0, 0, 5, STEEL),
    'torus': (m) => m.torus(0, 0, 0, 6, 1.5, STEEL),
    'torus, piece': (m) => m.torus(0, 0, 0, 6, 1.5, STEEL, { from: 0, to: 2 }),
    'rod': (m) => m.rod([0, 0, 0], [4, 3, 7], 1, STEEL),
    'beam': (m) => m.beam([0, 0, 0], [4, 3, 7], 2, 1, STEEL),
    'pipe': (m) => m.pipe([[0, 0, 0], [0, 0, 8], [8, 0, 8], [8, 8, 8]], 1, STEEL),
    'pipe, bent back': (m) => m.pipe([[0, 0, 0], [0, 0, 8], [4, 0, 8], [4, 0, 1]], 1, STEEL),
    'cable': (m) => m.cable([0, 0, 9], [20, 0, 9], 3, 0.4, STEEL),
    'extrude x': (m) => m.extrude('x', L_SHAPE, 0, 6, STEEL),
    'extrude y': (m) => m.extrude('y', L_SHAPE, 0, 6, STEEL),
    'extrude z': (m) => m.extrude('z', L_SHAPE, 0, 6, STEEL),
    'extrude y, outline backwards': (m) => m.extrude('y', backwards(L_SHAPE), 0, 6, STEEL),
    'extrude x with bevel': (m) => m.extrude('x', L_SHAPE, 0, 6, STEEL, { bevel: 0.5 }),
    'extrude y, round': (m) => m.extrude('y', circle(0, 0, 4, 12), 0, 6, STEEL, { crease: 40 }),
    'hip': (m) => m.hip(0, 0, 20, 12, 5, 6, STEEL),
    'hip, the other way': (m) => m.hip(0, 0, 12, 20, 5, 6, STEEL),
};

const KIT: Record<string, (m: Model) => void> = {
    plinth: (m) => K.plinth(m, 0, 0, 30, 20),
    parapet: (m) => K.parapet(m, 0, 0, 30, 20, 0),
    facade: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL, { skip: '+x' }); K.facade(m, '+x', 30, 0, 20, 0, 14, STEEL, [{ a: 4, z: 4, w: 5, h: 6 }]); },
    window: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL); K.window(m, '-y', 4, 0, 4, 6, 7, { bars: [2, 2] }); },
    door: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL); K.door(m, '-x', 0, 4, 0, 5, 10); },
    shutter: (m) => { m.box(0, 0, 0, 30, 20, 18, STEEL); K.shutter(m, '+y', 4, 20, 0, 12, 12); },
    ribs: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL); K.ribs(m, '+y', 0, 20, 0, 30, 14); },
    ledge: (m) => K.ledge(m, 0, 0, 30, 20, 5, 1, 1),
    stairs: (m) => K.stairs(m, 0, 0, 0, 8, 6, '+x', STEEL, { rail: S.yellow }),
    ladder: (m) => { m.box(0, 0, 0, 30, 20, 34, STEEL); K.ladder(m, '+x', 30, 4, 0, 34); },
    rail: (m) => K.rail(m, [[0, 0], [20, 0], [20, 14]], 0, 4, S.yellow, { toe: true }),
    gutter: (m) => K.gutter(m, [0, 0, 10], [20, 0, 10]),
    downpipe: (m) => { m.box(0, 0, 0, 30, 20, 24, STEEL); K.downpipe(m, '+x', 30, 4, 0, 24); },
    aircon: (m) => K.aircon(m, 0, 0, 0, 10, 8, 5, { turn: 'cooler' }),
    fan: (m) => K.fan(m, undefined, 0, 0, 5, 5),
    vent: (m) => K.vent(m, 0, 0, 0),
    ventilator: (m) => K.ventilator(m, undefined, 0, 0, 0),
    skylight: (m) => K.skylight(m, 0, 0, 12, 8, 0),
    hatch: (m) => K.hatch(m, 0, 0, 0),
    duct: (m) => K.duct(m, [[0, 0, 4], [20, 0, 4], [20, 12, 4]]),
    chimney: (m) => K.chimney(m, 0, 0, 0, 50, 8, { ladder: '+x', lamps: true }),
    tank: (m) => K.tank(m, 0, 0, 0, 9, 20),
    run: (m) => K.run(m, [[0, 0, 4], [20, 0, 4], [20, 12, 4]], 1.4),
    valve: (m) => K.valve(m, 0, 0, 4),
    tray: (m) => K.tray(m, [[0, 0, 4], [20, 0, 4]]),
    bolts: (m) => K.bolts(m, [0, 0, 0], [10, 0, 0], 4),
    antenna: (m) => K.antenna(m, 0, 0, 0, 24, { guys: 9 }),
    dish: (m) => K.dish(m, 0, 0, 10, 8, 0.6, 0.5),
    lamp: (m) => K.lamp(m, 0, 0, 0, 18),
    spotlight: (m) => K.spotlight(m, 0, 0, 0),
    sign: (m) => K.sign(m, '+y', 0, 0, 0, 14, 7),
    emblem: (m) => K.emblem(m, 0, 0, 0, 8),
    crate: (m) => K.crate(m, 0, 0, 0, 8, 7, 6),
    drums: (m) => K.drums(m, 0, 0, 0, [[0, 0], [4, 1, S.house]]),
    jerrycan: (m) => K.jerrycan(m, 0, 0, 0),
    pallet: (m) => K.pallet(m, 0, 0, 0),
    sandbags: (m) => K.sandbags(m, [[0, 0], [16, 0], [22, 8]]),
    hydrant: (m) => K.hydrant(m, 0, 0, 0),
    bollard: (m) => K.bollard(m, 0, 0, 0),
    fusebox: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL); K.fusebox(m, '+y', 4, 20, 5); },
    tools: (m) => { m.box(0, 0, 0, 30, 20, 14, STEEL); K.tools(m, '+y', 4, 20, 2); },
    tracks: (m) => { m.part('body'); m.box(-20, -8, 3, 20, 8, 12, STEEL); K.tracks(m, { x0: -20, x1: 20, y: 11, w: 6, h: 9 }); },
    wheels: (m) => { m.part('body'); m.box(-20, -8, 3, 20, 8, 12, STEEL); K.wheels(m, [-14, 14], 9, 4, 3, { twin: true }); },
    headlamp: (m) => K.headlamp(m, 0, 0, 5),
    lid: (m) => K.lid(m, 0, 0, 0),
    aerial: (m) => K.aerial(m, 0, 0, 0, 12),
    hook: (m) => { m.box(-20, -8, 3, 0, 8, 12, STEEL); K.hook(m, 0, 0, 6); },
    links: (m) => K.links(m, 0, 0, 0),
    exhaust: (m) => K.exhaust(m, [[0, 0, 0], [0, 0, 6], [-4, 0, 8]]),
    barrel: (m) => K.barrel(m, 0, 24, 0, 5, 1.6),
};

// Crown and lattice are left out: one looks through them, so some of their inner sides are meant to be seen.
const LARGE: Record<string, [string, (m: Model) => void]> = {
    vault: ['building', (m) => PARTS.vault(m, 'x', 0, 20, 0, 30, 0, 9, STEEL)],
    onion: ['building', (m) => PARTS.onion(m, 0, 0, 0, 8, 20, STEEL)],
    star: ['building', (m) => PARTS.star(m, 0, 0, 10, 6)],
    pylon: ['building', (m) => PARTS.pylon(m, 0, 0, 0, 40, 10, 4)],
    crane: ['building', (m) => { m.group('base'); PARTS.crane(m, 0, 0, 0, 0.4, { name: 'arm' }); }],
    arcs: ['building', (m) => { m.group('base'); PARTS.arcs(m, 'spark', [0, 0, 0], [0, 0, 20]); }],
    hull: ['ship', (m) => PARTS.hull(m, [[-30, 7], [0, 9], [20, 7], [34, 0]], 0, 9, STEEL, S.wood)],
    fuselage: ['aircraft', (m) => PARTS.fuselage(m, [[-20, 0.5], [-10, 4], [10, 4], [20, 0.5]], STEEL)],
    wing: ['aircraft', (m) => PARTS.wing(m, [-6, 6, 4, 0], [-3, 1, 24, 2], 1, STEEL)],
    fin: ['aircraft', (m) => PARTS.fin(m, -20, -12, 0, 4, 14, 1, STEEL)],
    tube: ['animal', (m) => PARTS.tube(m, [[0, 0, 0, 2], [10, 0, 4, 1.6], [14, 0, 12, 1], [6, 0, 16, 0.6]], STEEL)],
    limbs: ['tree', (m) => PARTS.limbs(m, [0, 0, 0], [0, 0, 1], 30, 3, 2, S.wood)],
    conifer: ['tree', (m) => PARTS.conifer(m, 60, 16)],
    boulder: ['prop', (m) => PARTS.boulder(m, 0, 0, 0, 8)],
};
/** Triangles that only show their back: they were drawn the wrong way round. */
function turned(name: string, kind: string, draw: (m: Model) => void): number {
    const model = new Model(name);
    draw(model);
    windUp(model);
    const report = findSides(model, kind);
    expect(model.faces.some((face: any) => face.side.some(Boolean))).toBe(true);
    return report.turned;
}

describe('Model', () => {
    for (const [name, draw] of Object.entries(BODIES)) {
        test(`${name}: every face looks outwards, also when mirrored`, () => {
            expect(lookingInwards(draw)).toBe(0);
            expect(lookingInwards((m) => { m.scale(1, -1, 1).rotX(0.4); draw(m); })).toBe(0);
        });
    }

    test('an error names the model and the part', () => {
        const model = new Model('GAPOWR');
        model.part('roof', { pivot: [0, 0, 9] });
        expect(() => model.box(0, 0, 0, 1, 1, Number.NaN, STEEL)).toThrow('GAPOWR, part "roof": a corner is not a number');
        expect(() => model.box(0, 0, 0, 1, 1, 1, undefined)).toThrow('GAPOWR, part "roof": face without a material');
        expect(() => model.part('fan', { parent: 'tower' })).toThrow('GAPOWR: part "fan" hangs on "tower", which does not exist');
    });
});

describe('kit', () => {
    test('every part is listed here', () => {
        expect(Object.keys(K).filter((name) => !KIT[name])).toEqual([]);
    });

    for (const [name, draw] of Object.entries(KIT)) {
        test(`${name} draws, and nothing of it has to be turned round`, () => {
            expect(turned(name, 'building', draw)).toBe(0);
        });
    }

    for (const [name, [kind, draw]] of Object.entries(LARGE)) {
        test(`${name}, a large part, draws, and nothing of it has to be turned round`, () => {
            expect(turned(name, kind, draw)).toBe(0);
        });
    }
});

describe('surfaces', () => {
    /** Everything a surface puts on a wall of 40 x 30 units: names of ramps, or the index of a fixed colour. */
    function shownBy(material: any, broken = false): Set<string | number> {
        const found = new Set<string | number>();
        for (let t = 0.25; t < 30; t += 0.5) {
            for (let s = 0.25; s < 40; s += 0.5) {
                const spot = { ramp: null as { name: string } | null, tone: 0, index: -1, wear: 0, px: 0.5, broken };
                material.shade(spot, s, t, 40, 30, 7, s, t, 5);
                found.add(spot.index >= 0 ? spot.index : spot.ramp && !Number.isNaN(spot.tone) ? spot.ramp.name : 'nothing');
            }
        }
        expect(found.has('nothing')).toBe(false);
        return found;
    }

    for (const name of Object.keys(S)) {
        test(`${name} paints every spot, also when broken`, () => {
            shownBy(S[name]);
            shownBy(S[name], true);
        });
    }

    test('painted windows show their glass and frames on the wall', () => {
        expect([...shownBy(M.windows(S.brick, { glass: 'glass:3', frame: 'cream:5', lit: 0 }))].sort()).toEqual(['brick', 'cream', 'glass']);
    });

    test('a colour may be a ramp with a tone, a hex value or three numbers', () => {
        expect(M.color([140, 122, 85])).toEqual(M.color('#8c7a55'));
        expect(M.color('steel:4.5').tone).toBe(4.5);
        expect(() => M.color('iron:4')).toThrow('unknown colour "iron:4"');
        expect([...shownBy(M.brick('brick:4', { mortar: '#f0e6d0' }))]).toHaveLength(2);
    });

    test('a wrong name is reported where it is written', () => {
        expect(() => S.concret).toThrow('there is no surface S.concret');
    });

    test('a surface that paints nothing is reported with its model and part', () => {
        const model = new Model('GAPOWR');
        model.group('hall');
        model.box(0, 0, 0, 5, 5, 5, { shade: () => {} });
        expect(() => bake(model, 'building')).toThrow('GAPOWR, part "hall": a material painted nothing');
    });
});

describe('bake', () => {
    test('order of wear fills its 15 steps evenly', () => {
        const model = new Model('house');
        model.box(0, 0, 0, 40, 30, 20, STEEL, { top: S.roof });
        const { pictures } = bake(model, KIND_NAMES[0]);
        const steps = new Array<number>(16).fill(0);
        for (const picture of pictures) {
            picture.index.forEach((index: number, i: number) => {
                if (index) {
                    steps[picture.G[i] >> 4]++;
                }
            });
        }
        const total = steps.reduce((sum, n) => sum + n);
        for (const step of steps.slice(1)) {
            expect(Math.abs(step / total - 1 / 15)).toBeLessThan(0.02);
        }
    });

    test('a wall of several pieces in one plane has no light edges along the joints', () => {
        const model = new Model('wall');
        const piece = (x: number, z: number) => model.poly([[x, 0, z], [x + 10, 0, z], [x + 10, 0, z + 10], [x, 0, z + 10]], [0, -1, 0], M.flat('steel:4'));
        piece(0, 10);
        piece(10, 10);
        piece(0, 20);
        // The first piece seen from the front, its picture runs from right to left: joints on the first column and the last row.
        const [{ W, H, index }] = bake(model, 'building').pictures, tone = (x: number, y: number) => index[y * W + x], middle = tone(W >> 1, H >> 1);
        expect(tone(0, H >> 1)).toBe(middle);
        expect(tone(W >> 1, H - 1)).toBe(middle);
        expect(tone(W - 1, H >> 1)).not.toBe(middle);
    });

    test('the inner side of a hidden wall is left out, an open sheet is drawn twice', () => {
        const model = new Model('sheet');
        model.box(0, 0, 0, 10, 10, 10, STEEL);
        model.box(2, 2, 2, 8, 8, 8, STEEL);
        model.poly([[20, 0, 0], [30, 0, 0], [30, 0, 10], [20, 0, 10]], [0, 1, 0], STEEL);
        const { report } = bake(model, 'building');
        // Twelve triangles of the inner box and the bottom of the outer one.
        expect(report).toEqual({ hidden: 14, turned: 0, doubled: 2 });
    });
});

test('a movement of people holds a shift and a turn for every part', () => {
    const clip = PERSON.clip({ seconds: 1, poses: 4 }, (t: number) => ({ z: 11 + t }));
    expect(clip.frames.map((frame: number[]) => frame.length)).toEqual([0, 0, 0, 0].map(() => 3 + 4 * PERSON.parts.length));
    for (const frame of clip.frames) {
        for (let i = 3; i < frame.length; i += 4) {
            expect(Math.hypot(...frame.slice(i, i + 4))).toBeCloseTo(1, 2);
        }
    }
});

test('MasterPalette.ts is up to date', () => {
    expect(readFileSync(new URL('../../engine/view3d/model/MasterPalette.ts', import.meta.url), 'utf8')).toBe(paletteSource());
});

test('the example of the README builds, also damaged, and can be read back', async () => {
    const tools = new URL('../../../scripts/models/', import.meta.url);
    const example = /```js\n([\s\S]*?)```/.exec(readFileSync(new URL('README.md', tools), 'utf8'))![1];
    const folder = mkdtempSync(join(tmpdir(), 'readme-'));
    try {
        writeFileSync(join(folder, 'example.mjs'), example.replaceAll("from '../", `from '${tools.pathname}`));
        const { models, rigs } = await import(join(folder, 'example.mjs'));
        const { json, bin } = buildModels(models, rigs);
        const { index } = parseModelPack('readme', json, Uint8Array.from(bin).buffer);
        expect(Object.keys(index.models)).toEqual(['GAEXMP', 'TRAILER', 'WORKER']);
        expect(Object.keys(index.models.GAEXMP.states!)).toEqual(['damaged']);
        expect(Object.keys(index.rigs!.worker.clips)).toEqual(['Ready', 'Walk']);
    }
    finally {
        rmSync(folder, { recursive: true, force: true });
    }
});
