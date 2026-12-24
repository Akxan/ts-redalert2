import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Signal } from '@/engine/vfx/core/Signal';
import { HeapPlan, SHOWN, type Stone } from '@/engine/vfx/breach/rubble/heapPlan';
import { findDelays, gritNow, NO_GRIT } from '@/engine/vfx/breach/rubble/GritPatch';
import { HeapWorld } from '@/engine/vfx/breach/rubble/HeapWorld';
import { RubbleField } from '@/engine/vfx/breach/rubble/RubbleField';
import { getStoneShapes, StoneSort } from '@/engine/vfx/breach/rubble/stoneShapes';
import { tumble } from '@/engine/vfx/breach/rubble/tumble';
import { Loose } from '@/game/breach/GroundPlan';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createCliff } from './brokenCliff';
const TILE = 256, FRAME = 1 / 60, HALF = 0.42 * TILE;
type Cliff = ReturnType<typeof createCliff>;
/** Everything that the plan lets lie on the whole map. */
function layAll({ ground, world, cuts }: Cliff, events: readonly TerrainBreachEvent[], isReversed = false): Stone[] {
    const land = new HeapWorld(ground, { map: world.map as any, breachTrait: { cuts } });
    events.forEach(({ cells }) => land.note(cells));
    const plan = new HeapPlan(land), cells = Array.from({ length: ground.width * ground.height }, (_, i) => i), stones: Stone[] = [];
    (isReversed ? cells.reverse() : cells).forEach((i) => stones.push(...plan.stonesOf(i % ground.width, Math.floor(i / ground.width))));
    cuts.forEach((cut) => stones.push(...plan.rollersOf(cut)));
    return stones.sort((a, b) => a.id - b.id);
}
describe('broken stones', () => {
    test('there are at least twelve different ones, each of size 1 and closed', () => {
        const shapes = getStoneShapes(), stones = shapes.filter(({ sort }) => sort === StoneSort.Block || sort === StoneSort.Slab || sort === StoneSort.Rock);
        expect(stones.length).toBeGreaterThanOrEqual(12);
        for (const { sort, positions, normals, corners, triangles } of shapes) {
            expect(positions.length).toBe(triangles * 9);
            for (let i = 0; i < corners.length; i += 3) {
                expect(Math.hypot(corners[i], corners[i + 2])).toBeLessThanOrEqual(1.001);
            }
            // The areas of a closed shape point into all directions alike.
            const sum = [0, 0, 0];
            for (let i = 0; i < positions.length; i += 9) {
                const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3().fromArray(positions, i + k)), area = b.sub(a).cross(c.sub(a));
                sum[0] += area.x;
                sum[1] += area.y;
                sum[2] += area.z;
                expect(area.dot(new THREE.Vector3().fromArray(normals, i))).toBeGreaterThanOrEqual(-1e-6);
            }
            // Nobody ever sees the lower side of pebbles.
            sort !== StoneSort.Heap && expect(Math.hypot(...sum)).toBeLessThan(0.02);
        }
    });
});
describe('gravel', () => {
    test('is there first where it lies high and last at its thin rim, and always comes to its end', () => {
        const lies = new Float32Array(25).map((_, i) => 24 - (i % 5) * 7), grit = { cx: 3, cz: 5, lies, delays: undefined as Float32Array | undefined, grown: 0 };
        grit.delays = findDelays(grit, lies);
        const shown = (corner: number, grown: number) => (gritNow({ ...grit, grown }, corner) - NO_GRIT) / (lies[corner] - NO_GRIT);
        for (let row = 0; row < 25; row += 5) {
            expect(shown(row, 0)).toBe(0);
            expect(shown(row, 0.4)).toBeGreaterThan(shown(row + 3, 0.4) + 0.2);
            expect(shown(row + 3, 0.3)).toBe(0);
            expect(shown(row + 3, 0.999)).toBeGreaterThan(0.99);
            expect(shown(row + 3, 1)).toBe(1);
        }
    });
});
describe('the plan of a heap', () => {
    test('is the same for everybody, in whatever order it is asked', () => {
        const [one, other] = [false, true].map((isReversed) => {
            const cliff = createCliff();
            return layAll(cliff, [cliff.fall(20)], isReversed);
        });
        expect(one.length).toBeGreaterThan(200);
        expect(one).toEqual(other);
    });
    test('can be worked out bit by bit, and is the same then', () => {
        const { world: { map }, ground, cuts, fall } = createCliff(), { cells, center: { rx, ry } } = fall(20), land = new HeapWorld(ground, { map: map as any, breachTrait: { cuts } });
        land.note(cells);
        const [whole, bits] = [0, 1].map(() => new HeapPlan(land));
        let count = 0;
        while (bits.prepare(rx, ry)) {
            count++;
        }
        // Everything within three cells, two cells and one.
        expect(count).toBeGreaterThan(40);
        expect(count).toBeLessThanOrEqual(49 + 25 + 9);
        expect(whole.stonesOf(rx, ry).length).toBeGreaterThan(0);
        expect(bits.stonesOf(rx, ry)).toEqual(whole.stonesOf(rx, ry));
    });
    test('is as good in all four directions', () => {
        const counts = ([[0, -1, (_, y) => y < 18, 17], [0, 1, (_, y) => y > 21, 22], [-1, 0, (x) => x < 18, 17], [1, 0, (x) => x > 21, 22]] as [number, number, (x: number, y: number) => boolean, number][]).map(([x, y, isHigh, last]) => {
            const cliff = createCliff(40, isHigh), event = cliff.fall(x ? last : 20, y ? last : 20, 1, { x, y } as any), stones = layAll(cliff, [event]);
            const rollers = stones.filter(({ id }) => id < 0);
            expect(rollers.length).toBeGreaterThan(0);
            // They lie in front of the cliff, some cells away from it.
            for (const roller of rollers) {
                expect(cliff.ground.mapY(roller.x, roller.z)).toBe(0);
                const before = -(x * roller.x + y * roller.z) / TILE - (x + y > 0 ? -22 : 18);
                expect(before).toBeGreaterThan(2);
                expect(before).toBeLessThan(7);
            }
            // Beside the way is more than on it.
            const beside = stones.filter((stone) => stone.top > 45).map((stone) => Math.abs((x ? stone.z : stone.x) / TILE - 20.5));
            expect(beside.filter((far) => far < 0.45).length).toBeLessThan(beside.length * 0.12);
            return stones.length;
        });
        expect(Math.min(...counts)).toBeGreaterThan(Math.max(...counts) * 0.7);
    });
    test('has piles in which blocks lie on others, and nothing rests on a stone that is not there', () => {
        for (const progress of [0, 1]) {
            const cliff = createCliff(), events = [cliff.fall(20)];
            progress && events.push(cliff.crush(cliff.cuts[0]));
            const stones = layAll(cliff, events), piled = stones.filter(({ on, size }) => on !== undefined && size > 28);
            expect(piled.length).toBeGreaterThan(progress ? 3 : 12);
            for (const tier of [EffectsQuality.Ultra, EffectsQuality.Medium, EffectsQuality.Minimal]) {
                const shown = new Map(stones.filter(({ sort, rank }) => rank < SHOWN[tier as keyof typeof SHOWN][sort]).map((stone) => [stone.id, stone]));
                for (const { on, x, z, rise = 0 } of shown.values()) {
                    if (!rise) {
                        continue;
                    }
                    const below = shown.get(on!)!;
                    expect(below).toBeDefined();
                    expect(Math.hypot(below.x - x, below.z - z)).toBeLessThan(below.reach);
                    expect(rise).toBeLessThanOrEqual(below.top);
                }
            }
        }
    });
    test('stays in its budget at every level of quality', () => {
        const cliff = createCliff(), stones = layAll(cliff, [cliff.fall(20)]);
        const shown = (tier: EffectsQuality) => stones.filter(({ sort, rank }) => rank < SHOWN[tier as keyof typeof SHOWN][sort]).length;
        expect(shown(EffectsQuality.Ultra)).toBeLessThan(290);
        expect(shown(EffectsQuality.Medium)).toBeLessThan(150);
        expect(shown(EffectsQuality.Minimal)).toBeLessThan(50);
        expect(shown(EffectsQuality.Minimal)).toBeGreaterThan(25);
    });
    test('leaves nothing above the knees in the way of a soldier', () => {
        const knees = { [Loose.None]: 24, [Loose.Rubble]: 32, [Loose.Gravel]: 24, [Loose.Cleared]: 14 };
        for (const progress of [0, 1, 2, 4]) {
            const cliff = createCliff(), events = [cliff.fall(20)], [cut] = cliff.cuts;
            for (let i = 0; i < progress; i++) {
                events.push(cliff.crush(cut));
            }
            for (const { x, z, top, sort, reach } of layAll(cliff, events)) {
                const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), loose = cliff.plan.changed.get(rx + ry * 40)?.loose ?? Loose.None;
                // The middle of the way, between the corners of its cells.
                const isOnWay = Math.abs(x / TILE - 20.5) < 0.42 && Math.abs(z - (ry + 0.5) * TILE) < HALF * 0.6 && sort !== StoneSort.Sod && loose !== Loose.None;
                isOnWay && expect(top).toBeLessThanOrEqual(knees[loose]);
                expect(top).toBeLessThan(200);
                expect(reach).toBeLessThan(120);
            }
        }
    });
    test('leaves the upper edge of a wall free, which has broken off in places', () => {
        const cliff = createCliff(), at = (x: number, z: number) => cliff.ground.mapY(x, z);
        for (const { x, z, sort } of layAll(cliff, [cliff.fall(20)])) {
            const drops = [[50, 0], [-50, 0], [0, 50], [0, -50]].some(([dx, dz]) => at(x, z) - at(x + dx, z + dz) > 200);
            expect(drops && sort !== StoneSort.Trunk && sort !== StoneSort.Plank).toBe(false);
        }
    });
    test('has less on the way after every stage, and never two alike side by side', () => {
        const cliff = createCliff(), events = [cliff.fall(20)], [cut] = cliff.cuts, big: number[] = [];
        for (let progress = 0; progress <= 2; progress++) {
            progress && events.push(cliff.crush(cut));
            const stones = layAll(cliff, events);
            big.push(stones.filter(({ size, sort, id, x, z }) => size > 30 && sort <= StoneSort.Slab && id >= 0 && Math.abs(x / TILE - 20.5) < 0.8 && z > 15 * TILE && z < 20 * TILE).length);
            const twins = stones.filter((a, i) => stones.some((b, j) => j > i && a.shape === b.shape && Math.hypot(a.x - b.x, a.z - b.z) < (a.reach + b.reach) * 1.2 && Math.abs(a.size - b.size) < 3
                && Math.abs(a.turn.reduce((sum, value, k) => sum + value * b.turn[k], 0)) > 0.985));
            expect(twins.length).toBe(0);
        }
        expect(big[1]).toBeLessThan(big[0]);
        expect(big[2]).toBeLessThanOrEqual(big[1]);
    });
});
test.each([0, 90])('a stone that falls ends exactly where it stays lying, and never jumps, though it swings by %d units', (veer) => {
    const trip = { x: 0, y: 420, z: 0, start: 0, seconds: 1.5, hop: 30, hops: 2, wayX: 0.6, wayZ: 0.8, angle: 5, veer, arc: 0, emerges: true, hasHit: false };
    const rest = { x: 300, lift: 12, z: 400, turn: [0.1, 0.2, 0.3, Math.sqrt(1 - 0.14)] as [number, number, number, number] }, spot = { x: 0, y: 0, z: 0, turn: [0, 0, 0, 1] as [number, number, number, number], size: 0 };
    let last: { x: number; y: number; z: number } | undefined;
    for (let share = 0; share <= 1; share += 0.002) {
        tumble(trip, share, rest, () => 0, spot);
        last && expect(Math.hypot(spot.x - last.x, spot.y - last.y, spot.z - last.z)).toBeLessThan(9);
        last = { x: spot.x, y: spot.y, z: spot.z };
    }
    tumble(trip, 1, rest, () => 0, spot);
    expect(spot.x).toBeCloseTo(300, 5);
    expect(spot.y).toBeCloseTo(12, 5);
    expect(spot.size).toBe(1);
    spot.turn.forEach((value, i) => expect(value).toBeCloseTo(rest.turn[i], 5));
});
describe('RubbleField', () => {
    let cliff: Cliff, field: RubbleField, time = 0, handlers: Map<EventType, (event: any) => void>, prints = 0, blast: Signal<any>, pipeline: any;
    const inside = () => field as any;
    const stones = (): any[] => [...inside().heaps.values()].flatMap((heap: any) => heap.stones);
    const wait = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds / FRAME); i++) {
            time += FRAME;
            field.update({ dt: FRAME, time });
        }
    };
    const breakIt = () => field.breach(cliff.fall(20));
    beforeEach(() => {
        cliff = createCliff();
        field = new RubbleField();
        handlers = new Map();
        blast = new Signal();
        time = prints = 0;
        pipeline = { uniforms: { uPixel3: { value: new THREE.Vector2(6, 6) }, uNearer: { value: 0.001 } }, solids: new THREE.Scene(), land: new THREE.Scene() };
        const kit = { dust: 1, chip: 2, burst: () => { }, surfaceRow: () => 0 };
        field.open({
            ground: cliff.ground, kit, palette: { row: () => 0 }, terrain: { press: () => void prints++ }, bodies: { heavies: new Set() }, signals: { blast }, view: { contains: () => true }, light: { version: 1, tintAt: () => 0x808080 },
            models: { source: undefined }, quality: { tier: EffectsQuality.Ultra }, amount: (count: number) => count,
        } as any);
        field.connect({ game: { map: cliff.world.map, breachTrait: { cuts: cliff.cuts } }, worldScene: { pipeline }, on: (type: EventType, handler: any) => void handlers.set(type, handler) } as any);
        wait(0.1);
    });
    afterEach(() => field.close());
    test('nothing is there before the first fall, and nothing is drawn', () => {
        expect(stones()).toHaveLength(0);
        expect(inside().batches.every(({ mesh }: any) => !mesh.visible)).toBe(true);
    });
    test('stones come down one after another and lie still in the end', () => {
        breakIt();
        const resting: number[] = [];
        for (let i = 0; i < 9; i++) {
            wait(0.35);
            resting.push(stones().filter(({ trip }) => !trip).length);
        }
        expect(resting[1]).toBeLessThan(40);
        expect(resting[3]).toBeGreaterThan(resting[1]);
        expect(resting[8]).toBeGreaterThan(resting[3]);
        wait(3);
        expect(stones().every(({ trip }) => !trip)).toBe(true);
        expect(inside().moving.size).toBe(0);
        expect(inside().unsettled.size).toBe(0);
        expect(prints).toBeGreaterThan(3);
        const { buffer } = inside().batches[0], { version } = buffer;
        wait(1);
        expect(buffer.version).toBe(version);
        // One draw call for each shape at most.
        expect(pipeline.solids.children.filter(({ visible }: any) => visible).length).toBeLessThanOrEqual(getStoneShapes().length);
    });
    test('gravel comes up out of the dust and is not there at once', () => {
        // aLie.x is the fourth number of every corner: below 0 nothing is drawn.
        const shown = (): number => pipeline.land.children.flatMap(({ geometry }: any) => {
            const { array, stride } = geometry.getAttribute('aLie').data;
            return Array.from({ length: array.length / stride }, (_, i) => (array[i * stride + 3] > 0 ? 1 : 0) as number);
        }).reduce((sum: number, one: number) => sum + one, 0);
        breakIt();
        const seen: number[] = [];
        for (let i = 0; i < 8; i++) {
            wait(0.4);
            seen.push(shown());
        }
        expect(seen[0]).toBe(0);
        seen.reduce((last, now) => (expect(now).toBeGreaterThanOrEqual(last), now));
        expect(seen[2]).toBeLessThan(seen[7] * 0.8);
        wait(3);
        expect(shown()).toBe(seen[7]);
        // What has been crushed does not go away for a moment either.
        field.breach(cliff.crush(cliff.cuts[0]));
        wait(0.2);
        expect(shown()).toBeGreaterThan(seen[7] * 0.5);
    });
    test('gravel is as clean and as dry as the weather has left it from its first picture on', () => {
        breakIt();
        for (let i = 0; i < 40; i++) {
            const seen = new Set([...inside().pieces.values()].filter(({ patch }: any) => patch));
            wait(FRAME);
            for (const piece of inside().pieces.values()) {
                piece.patch && !seen.has(piece) && expect(piece.patch.cover.value.toArray()).toEqual([0, 0, 0, 0]);
            }
        }
        expect([...inside().pieces.values()].some(({ patch }: any) => patch)).toBe(true);
    });
    test('what is still the same after another hit stays where it is', () => {
        breakIt();
        wait(6);
        const before = new Map(stones().map((lying) => [lying.stone.id, lying.stone]));
        field.breach(cliff.crush(cliff.cuts[0]));
        wait(6);
        const kept = stones().filter(({ stone }) => before.get(stone.id)?.shape === stone.shape);
        expect(kept.length).toBeGreaterThan(50);
        expect(stones().length).toBeLessThan(before.size);
        expect(new Set(stones().map(({ stone }) => stone.id)).size).toBe(stones().length);
    });
    test('a blast throws small stones away and breaks the ones beside it', () => {
        breakIt();
        wait(6);
        const at = { x: 20.5 * TILE, z: 18.5 * TILE }, near = () => stones().filter(({ x, z }) => Math.hypot(x - at.x, z - at.z) < 90).length, before = near();
        blast.emit({ ...at, y: 0, power: 3 });
        expect(inside().moving.size).toBeGreaterThan(10);
        wait(4);
        expect(inside().moving.size).toBe(0);
        expect(near()).toBeLessThan(before);
        stones().forEach(({ y, lift, x, z }) => expect(y - lift).toBeCloseTo(cliff.ground.groundY(x, z), 3));
    });
    test('a hundred shells in one place heap up a rim, not towers', () => {
        breakIt();
        wait(6);
        const grit = () => [...inside().heaps.values()].map(({ lies }: any) => [...lies] as number[]), before = grit();
        for (let hit = 0; hit < 100; hit++) {
            blast.emit({ x: 20.5 * TILE + (hit * 37) % 40 - 20, z: 18.5 * TILE + (hit * 53) % 40 - 20, y: 0, power: 1.5 });
            wait(0.2);
        }
        const grown = grit().flatMap((lies, heap) => lies.filter((lie, i) => lie > (before[heap]?.[i] ?? 0) + 0.01));
        expect(grown.length).toBeGreaterThan(20);
        expect(Math.max(...grown)).toBeLessThan(18);
    });
    test('a tank crushes the small ones and pushes the large ones out of its way', () => {
        breakIt();
        wait(6);
        const side = 60, isInWay = ({ x, z, stone, left }: any) => Math.abs(x - 20.5 * TILE) < side * 0.8 && z > 15 * TILE && z < 21 * TILE && stone.top * left > 16 && stone.sort !== StoneSort.Heap;
        const before = stones().filter(isInWay).length, count = stones().length;
        for (let z = 21.5 * TILE; z > 13.5 * TILE; z -= 6) {
            const x = 20.5 * TILE, y = cliff.ground.groundY(x, z);
            field.meet({ x, y, z, dirX: 0, dirZ: -1, vx: 0, vz: -200 } as any, { front: 70, rear: 70, side } as any, 20);
            wait(FRAME);
        }
        wait(1);
        expect(before).toBeGreaterThan(2);
        expect(stones().filter(isInWay).length).toBeLessThan(before / 2);
        expect(stones().length).toBeLessThan(count);
        expect(stones().length).toBeGreaterThan(count * 0.7);
        // Everybody is in the list of the cell that he lies on.
        stones().forEach(({ x, z, heap, stone }) => stone.id >= 0 && Math.hypot(x - stone.x, z - stone.z) > 1 && expect([heap.cx, heap.cz]).toEqual([Math.floor(x / TILE), Math.floor(z / TILE)]));
    });
    test('stones that come down where a tank stands land beside it, slowly enough to be followed, and then lie still', () => {
        const hull = { front: 95, rear: 95, side: 60 }, tanks = [[19.6, 17.6], [21.4, 18.4], [20.6, 19.6]].map(([x, z]) => ({ x: x * TILE, z: z * TILE }));
        const stand = () => tanks.forEach(({ x, z }) => field.meet({ x, y: cliff.ground.groundY(x, z), z, dirX: 0, dirZ: -1, vx: 0, vz: 0 } as any, hull as any, 20));
        const inHulls = () => stones().filter(({ x, z, stone, left, size, crushed }) => crushed === undefined && stone.top * left >= 15 && stone.sort !== StoneSort.Heap
            && tanks.some((tank) => Math.abs(x - tank.x) < hull.side + size * 0.2 && Math.abs(z - tank.z) < hull.front + size * 0.2)).length;
        breakIt();
        wait(0.4);
        expect(inHulls()).toBeGreaterThan(2);
        let last = new Map<number, any>(), fastest = 0;
        for (let i = 0; i < 6 / FRAME; i++) {
            stand();
            for (const { x, z, stone } of stones()) {
                const before = last.get(stone.id);
                fastest = Math.max(fastest, before ? Math.hypot(x - before.x, z - before.z) : 0);
            }
            last = new Map(stones().map(({ x, z, stone }) => [stone.id, { x, z }]));
            wait(FRAME);
        }
        expect(inHulls()).toBe(0);
        expect(fastest).toBeLessThan(8);
        const at = stones().map(({ x, z }) => x + z);
        stand();
        wait(FRAME);
        expect(stones().map(({ x, z }) => x + z)).toEqual(at);
        stones().forEach(({ x, z, heap, stone }) => stone.id >= 0 && Math.hypot(x - stone.x, z - stone.z) > 1 && expect([heap.cx, heap.cz]).toEqual([Math.floor(x / TILE), Math.floor(z / TILE)]));
    });
    test('a stone comes down when the one that it rests on has gone', () => {
        breakIt();
        wait(6);
        const top = stones().find(({ stone, rise }) => rise > 12 && stone.size > 28), below = stones().find(({ stone }) => stone.id === top.stone.on), { y, rise, x, z } = top;
        inside().crush(below);
        expect(top.trip).toBeDefined();
        wait(1);
        expect(top.trip).toBeUndefined();
        expect(top.y).toBeCloseTo(y - rise, 3);
        expect([top.x, top.z]).toEqual([x, z]);
        expect(stones()).not.toContain(below);
    });
    test('stones follow a ground that gets its hollows later', () => {
        breakIt();
        wait(6);
        cliff.ground.relief = (x, z) => 14 * Math.sin(x / 70) * Math.cos(z / 50);
        wait(2);
        stones().forEach(({ y, lift, x, z }) => expect(y - lift).toBeCloseTo(cliff.ground.groundY(x, z), 3));
        expect(inside().unsettled.size).toBe(0);
    });
    test('trees that stood there lie in the rubble, others do not', () => {
        const tree = (rx: number, ry: number) => ({ name: 'TREE07', isTerrain: () => true, isOverlay: () => false, tile: { rx, ry } });
        handlers.get(EventType.ObjectDestroy)!({ target: tree(20, 16) });
        handlers.get(EventType.ObjectDestroy)!({ target: tree(3, 3) });
        breakIt();
        wait(5);
        const trunks = stones().filter(({ stone }) => stone.sort === StoneSort.Trunk);
        expect(trunks).toHaveLength(1);
        expect(Math.hypot(trunks[0].x / TILE - 20.5, trunks[0].z / TILE - 16.5)).toBeLessThan(1.6);
    });
    test('a single rock leaves a small heap, also after the quality has changed', () => {
        const center = cliff.world.getTile(30, 30);
        field.breach(new TerrainBreachEvent(BreachCause.Rock, [], center as any, { x: 0, y: 0 }, undefined, 900, 0));
        wait(4);
        const count = stones().length;
        expect(count).toBeGreaterThan(8);
        stones().forEach(({ x, z }) => expect(Math.hypot(x / TILE - 30.5, z / TILE - 30.5)).toBeLessThan(3.6));
        field.changeQuality();
        wait(1);
        expect(stones().length).toBe(count);
    });
    test('a rock at the shore leaves nothing on the water', () => {
        const water = 30.7 * TILE;
        cliff.ground.isAwash = (x) => x > water;
        field.breach(new TerrainBreachEvent(BreachCause.Rock, [], cliff.world.getTile(30, 30) as any, { x: 0, y: 0 }, undefined, 900, 0));
        wait(4);
        expect(stones().length).toBeGreaterThan(4);
        stones().forEach(({ x }) => expect(x).toBeLessThanOrEqual(water));
        blast.emit({ x: 29.6 * TILE, y: 0, z: 30.5 * TILE, power: 3 });
        wait(3);
        stones().forEach(({ x }) => expect(x).toBeLessThanOrEqual(water));
    });
    test('a match that is joined later shows the same stones, at rest', () => {
        breakIt();
        wait(6);
        const seen = stones().map(({ stone }) => stone.id).sort((a, b) => a - b);
        inside().lieDown();
        wait(1);
        expect(stones().map(({ stone }) => stone.id).sort((a, b) => a - b)).toEqual(seen);
        expect(inside().moving.size).toBe(0);
    });
    test('another level of quality only lets small stones go and come: nothing else moves, and nothing vanishes at once', () => {
        const { quality } = inside().ctx, ids = () => stones().filter(({ crushed }) => crushed === undefined).map(({ stone: { id } }) => id).sort((a, b) => a - b);
        breakIt();
        wait(6);
        const all = ids(), before = new Map(stones().map((lying) => [lying.stone.id, { x: lying.x, y: lying.y, z: lying.z, turn: [...lying.turn], size: lying.size }]));
        // One of the smallest ones is run over: it must not come back.
        const pressed = stones().find(({ stone, rise }) => stone.rank > 0.95 && stone.sort === StoneSort.Rock && !rise);
        inside().crush(pressed);
        wait(1);
        quality.tier = EffectsQuality.Low;
        field.changeQuality();
        wait(FRAME);
        expect(stones().length).toBe(all.length - 1);
        expect(stones().every(({ size, stone }) => size > stone.size * 0.6)).toBe(true);
        wait(4);
        const few = stones();
        expect(few.length).toBeLessThan(all.length * 0.5);
        expect(few.length).toBeGreaterThan(20);
        const same = () => few.forEach(({ stone: { id } }) => {
            const now = stones().find(({ stone }) => stone.id === id), { x, y, z, turn, size } = now;
            expect({ x, y, z, turn: [...turn], size }).toEqual(before.get(id)!);
        });
        same();
        expect(inside().heaps.get(20 + 16 * 40).lies).toHaveLength(25);
        quality.tier = EffectsQuality.Ultra;
        field.changeQuality();
        wait(9);
        same();
        expect(ids()).toEqual(all.filter((id) => id !== pressed.stone.id));
        expect(inside().heaps.get(20 + 16 * 40).lies).toHaveLength(81);
        expect(inside().moving.size).toBe(0);
    });
    test('small ones go one by one while the player looks from further away, and what rests on another one never stays without it', () => {
        const drawn = () => inside().batches.reduce((sum: number, { mesh }: any) => sum + (mesh.visible ? mesh.geometry.instanceCount : 0), 0), unit = pipeline.uniforms.uPixel3.value;
        breakIt();
        wait(6);
        const counts: number[] = [];
        for (let size = 6; size < 16; size += 0.2) {
            unit.set(size, size);
            wait(FRAME);
            counts.push(drawn());
        }
        expect(counts[counts.length - 1]).toBeLessThan(counts[0] * 0.8);
        counts.reduce((last, now) => (expect(last - now).toBeGreaterThanOrEqual(0), expect(last - now).toBeLessThan(counts[0] * 0.09), now));
        const all = new Map(stones().map(({ stone }) => [stone.id, stone]));
        for (const { on, held = 0 } of all.values()) {
            const below = on === undefined ? undefined : all.get(on);
            below && below.size < 38 && expect(held).toBeGreaterThanOrEqual(below.rank);
        }
    });
    test('nothing comes back into a building when rock falls beside it', () => {
        breakIt();
        wait(6);
        const isOver = ({ cx, cz }: any) => cx === 20 && cz === 17;
        cliff.ground.hasRoof = (x: number, z: number) => isOver({ cx: Math.floor(x / TILE), cz: Math.floor(z / TILE) });
        inside().makeRoom();
        wait(1);
        const under = () => stones().filter(({ x, z }) => isOver({ cx: Math.floor(x / TILE), cz: Math.floor(z / TILE) }));
        expect(under()).toHaveLength(0);
        field.breach(cliff.crush(cliff.cuts[0]));
        wait(5);
        expect(under()).toHaveLength(0);
        expect(inside().heaps.get(20 + 17 * 40)?.hasGrit).toBeFalsy();
    });
    test('goes with the 3D view and gives back what it had', () => {
        breakIt();
        wait(4);
        field.close();
        expect(pipeline.solids.children).toHaveLength(0);
        expect(pipeline.land.children).toHaveLength(0);
    });
});
