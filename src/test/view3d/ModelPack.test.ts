import { beforeAll, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { findRange, KIND_MASK, type Level, type ModelPack, type PackIndex, POSITION_STEP, Surface, SURFACE_SHIFT, VERTEX_BYTES, VertexOffset, parseModelPack } from '@/engine/view3d/model/ModelPack';
import { Pose } from '@/engine/view3d/model/Pose';
import { buildModels } from '../../../scripts/models/build.mjs';
import { K, S } from '../../../scripts/models/lib/kit.mjs';
import type { Model } from '../../../scripts/models/lib/Model.mjs';
import { models as PROBE } from '../../../scripts/models/packs/_probe.mjs';

/** A small tank with a turret, as the build script would pack it. */
function tank(m: Model): void {
    m.part('body');
    m.box(-12, -8, 2, 12, 8, 8, S.cream);
    m.detail(() => K.bolts(m, [-10, 8, 6], [10, 8, 6], 3, [0, 1, 0]));
    m.part('turret', { pivot: [-2, 0, 8] });
    m.box(-8, -5, 8, 4, 5, 13, S.house);
    m.part('barrel', { parent: 'turret', pivot: [4, 0, 10] });
    K.barrel(m, 4, 20, 0, 10, 1);
    m.anim('spin', { kind: 'spin', part: 'turret', axis: [0, 0, 1], turnsPerSecond: 0.5 });
}
const build = () => buildModels({ TANK: { kind: 'vehicle', build: tank } });
const bufferOf = (bytes: Uint8Array): ArrayBuffer => Uint8Array.from(bytes).buffer;

describe('ModelPack', () => {
    let json: string;
    let bin: ArrayBuffer;
    let read: ModelPack;

    beforeAll(() => {
        const built = build();
        json = built.json;
        bin = bufferOf(built.bin);
        read = parseModelPack('test', json, bin);
    });

    /** The same pack with something wrong in its index. */
    const broken = (change: (index: PackIndex) => void) => () => {
        const index = JSON.parse(json) as PackIndex;
        change(index);
        parseModelPack('test', JSON.stringify(index), bin);
    };

    test('holds the model as it was drawn, in world units with y up', () => {
        const model = read.index.models.TANK;
        expect(model.kind).toBe('vehicle');
        expect(model.parts.map(({ name, parent, pivot }) => [name, parent, pivot])).toEqual([
            ['body', -1, [0, 0, 0]],
            ['turret', 0, [-12.8, 51.2, 0]],
            ['barrel', 1, [38.4, 12.8, 0]],
        ]);
        expect(model.bounds.map(Math.round)).toEqual([-77, 13, -51, 128, 83, 54]);
        expect(model.points).toEqual({ muzzle: { part: 2, at: [[102.4, 0, 0]] } });
        // The axes ry and height change places, which turns the direction of every rotation round.
        expect(model.anims).toEqual({ spin: { kind: 'spin', part: 1, axis: [0, -1, 0], turnsPerSecond: 0.5 } });
        const { core, detail, fine } = model.levels!;
        expect(core[1]).toBeGreaterThan(0);
        expect(core[1]).toBeLessThan(detail[1]);
        expect(detail).toEqual(model.range);
        expect(fine).toBeUndefined();
    });

    test('triangles run counter-clockwise around their normals', () => {
        const { vertices, indices } = read;
        const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
        const [first, count] = read.index.models.TANK.range;
        const position = (i: number) => [0, 2, 4].map((o) => view.getInt16(indices[i] * VERTEX_BYTES + VertexOffset.Position + o, true) * POSITION_STEP);
        const normal = (i: number) => [0, 1, 2].map((o) => view.getInt8(indices[i] * VERTEX_BYTES + VertexOffset.Normal + o));
        for (let i = first; i < first + count; i += 3) {
            const [a, b, c] = [position(i), position(i + 1), position(i + 2)];
            const u = b.map((v, k) => v - a[k]);
            const w = c.map((v, k) => v - a[k]);
            const n = normal(i);
            expect((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2]).toBeGreaterThan(0);
        }
    });

    test('the same source gives the same bytes', () => {
        const again = build();
        expect(again.json).toBe(json);
        expect(new Uint8Array(bufferOf(again.bin))).toEqual(new Uint8Array(bin));
    });

    test('says what is wrong with a pack', () => {
        expect(() => parseModelPack('test', '{', bin)).toThrow('Model pack test: the .json cannot be read');
        expect(() => parseModelPack('test', json, bin.slice(4))).toThrow('Model pack test: the .bin has');
        expect(broken((index) => { (index as { version: number }).version = 2; })).toThrow('version 2 is unknown, expected 1');
        expect(broken((index) => { index.models.TANK.range[1] += 3e6; })).toThrow('model TANK: range');
        expect(broken((index) => { index.models.TANK.core = 4; })).toThrow('core (4) must be a number of whole triangles');
        expect(broken((index) => { index.models.TANK.states = { damaged: [3, 1e6] }; })).toThrow('state damaged');
        expect(broken((index) => { index.models.TANK.parts.pop(); })).toThrow('uses part 2 of 2');
        expect(broken((index) => { index.models.TANK.parts[1].parent = 1; })).toThrow('part turret must come after its parent (1)');
        expect(broken((index) => { index.models.TANK.anims = { spin: { kind: 'spin', part: 9, axis: [0, 1, 0], turnsPerSecond: 1 } }; })).toThrow('animation spin moves parts that do not exist');
        expect(broken((index) => { index.models.TANK.rig = 'person'; })).toThrow('rig person does not exist');
        expect(broken((index) => { index.models.TANK.clips = { Walk: { seconds: 1, loop: true, frames: [[0, 0, 0]] } }; })).toThrow('movement Walk needs a length and poses of 15 numbers');
        expect(broken((index) => { index.atlas = [8, 8]; })).toThrow('outside of 8 x 8');
    });
});

describe('a model to the scale of life', () => {
    let read: ModelPack;
    const cart = () => read.index.models.CART;
    /** Corners of the triangles of a level as text, to compare them. */
    const triangles = (name: string, level: Level, state = '') => {
        const { vertices, indices } = read, [first, count] = findRange(read.index.models[name], state, level), out: string[] = [];
        for (let i = first; i < first + count; i += 3) {
            out.push([0, 1, 2].map((k) => vertices.subarray(indices[i + k] * VERTEX_BYTES, (indices[i + k] + 1) * VERTEX_BYTES).join()).sort().join(' '));
        }
        return out.sort();
    };

    beforeAll(() => {
        const { json, bin } = buildModels(PROBE);
        read = parseModelPack('probe', json, bufferOf(bin));
    });

    test('has a level for near and one for weak devices, which share their vertices', () => {
        const [core, detail, fine] = (['core', 'detail', 'fine'] as const).map((level) => new Set(triangles('CART', level)));
        expect(core.size).toBeLessThan(detail.size);
        expect(detail.size).toBeLessThan(fine.size);
        // The lid of the pipe has fewer corners from afar: another drawing, not more of the same one.
        expect([...detail].filter((one) => !fine.has(one)).length).toBeGreaterThan(8);
        expect([...fine].filter((one) => detail.has(one)).length).toBeGreaterThan(1500);
        // Nobody looks at a wreck from so near.
        expect(triangles('CART', 'fine', 'damaged')).toEqual(triangles('CART', 'detail', 'damaged'));
        expect(Object.keys(cart().states!.damaged)).toEqual(['detail', 'core']);
    });

    test('tells what its surfaces are made of', () => {
        const { vertices, indices } = read, found = (name: string) => {
            const [first, count] = findRange(read.index.models[name], '', 'fine');
            return new Set(Array.from(indices.subarray(first, first + count), (i) => Surface[vertices[i * VERTEX_BYTES + VertexOffset.Kind] >> SURFACE_SHIFT]));
        };
        expect([...found('CART')].sort()).toEqual(['Canvas', 'Cast', 'Plate', 'Tread']);
        expect(found('HUT')).toContain('Brick');
        expect(vertices.every((byte, i) => i % VERTEX_BYTES !== VertexOffset.Kind || (byte & KIND_MASK) <= 4)).toBe(true);
        expect(cart()).toMatchObject({ real: true, texels: 5 });
    });

    test('a lid opens around its hinge, up and not into the hull', () => {
        const lid = cart().parts.find(({ name }) => name === 'hatch0')!, pose = new Pose(cart()), number = cart().parts.indexOf(lid);
        const { axis, angle } = lid.open as { axis: [number, number, number]; angle: number };
        const edge = { x: 0, y: 0, z: 0 };
        pose.turn(number, ...axis, angle);
        pose.compute();
        // The edge across the hinge.
        pose.locate(number, [0, 0, -4 * 6.4], edge);
        expect(edge.y - 11.1 * 6.4).toBeCloseTo(4 * 6.4 * Math.sin(Math.abs(angle)), 0);
    });

    test('places of one name may lie on several parts', () => {
        const { hatch } = cart().points!, names = hatch.parts!.map((part) => cart().parts[part].name);
        expect(names).toEqual(['body', 'hatch0']);
        const library = new ModelLibrary();
        library.add('probe', read, { width: 64, height: 64, levels: [new Uint8Array(8192)] });
        const figure = new Figure(library.get('CART')!, 1, 0), at = new THREE.Vector3();
        expect(figure.count('hatch')).toBe(2);
        expect(figure.locate('hatch', at, 0)!.toArray().map(Math.round)).toEqual([38, 70, 0]);
        figure.pose.shift(hatch.parts![1], 0, 100, 0);
        figure.pose.compute();
        expect(figure.locate('hatch', at, 1)!.toArray().map(Math.round)).toEqual([38, 172, 0]);
        expect(figure.locate('hatch', at, 2)!.toArray().map(Math.round)).toEqual([38, 70, 0]);
    });

    test('the links of a belt move on to the place of the next one, and then all is as before', () => {
        const belt = cart().anims!.tracksL, pose = new Pose(cart());
        if (belt.kind !== 'belt') {
            throw new Error('no belt');
        }
        const whereIs = (part: number) => {
            const at = { x: 0, y: 0, z: 0 };
            pose.locate(part, [0, 0, 0], at);
            return [at.x, at.y, at.z];
        };
        const drive = (way: number) => {
            pose.animate({ time: 0, way: 0, wayLeft: way, wayRight: 0 });
            pose.compute();
            return belt.parts.map(whereIs);
        };
        const rest = drive(0), almost = drive(belt.way * 0.9999), round = drive(belt.way * 7), back = drive(-belt.way * 0.0001);
        rest.forEach((_, i) => {
            const next = rest[(i + 1) % rest.length];
            next.forEach((value, axis) => {
                // Pivots are stored in steps of a sixteenth of a unit.
                expect(Math.abs(almost[i][axis] - value)).toBeLessThan(0.5);
                expect(Math.abs(back[i][axis] - value)).toBeLessThan(0.5);
            });
        });
        expect(round).toEqual(rest);
        // The other side stands still.
        const other = cart().anims!.tracksR as typeof belt;
        expect(other.parts.map(whereIs).every(([x, y], i) => Math.abs(x - rest[i][0]) < 0.1 && Math.abs(y - rest[i][1]) < 0.1)).toBe(true);
    });

    test('says what is wrong with it', () => {
        const { json, bin } = buildModels({ CART: PROBE.CART });
        const broken = (change: (index: PackIndex) => void) => () => {
            const index = JSON.parse(json) as PackIndex;
            change(index);
            parseModelPack('test', index, bufferOf(bin));
        };
        expect(broken(() => {})).not.toThrow();
        expect(broken((index) => { (index.models.CART.anims!.tracksL as { moves: number[][] }).moves.pop(); })).toThrow('animation tracksL needs a way and for each of its 68 parts a move of four numbers');
        expect(broken((index) => { index.models.CART.points!.hatch.parts = [0]; })).toThrow('point hatch has 2 places and needs an existing part for each');
        expect(broken((index) => { index.models.CART.levels!.fine![1] = 1e7; })).toThrow('levels, fine [');
        expect(broken((index) => { index.models.CART.parts[1].open = { way: [0, 1] } as never; })).toThrow('part hatch0 opens around an axis by an angle, or along a way');
    });
});
