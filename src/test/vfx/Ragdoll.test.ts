import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { BodyAir } from '@/engine/vfx/gore/doll/BodyAir';
import { Ragdoll } from '@/engine/vfx/gore/doll/Ragdoll';
import { FRAME, getSkeleton } from '@/engine/vfx/gore/doll/Skeleton';
import { setAxisAngle } from '@/engine/vfx/gore/doll/turns';
import { findPersonScale, GRAVITY } from '@/engine/view3d/things/proportions';
import { getModel, hasPeople } from './dollFixture';
import { createMap } from './fixture';

const MIDDLE = 1152;
/** A bowl in the ground, `depth` deep, that begins 110 units around its middle. */
const bowl = (x: number, z: number, depth: number, middle = MIDDLE) => {
    const way = Math.hypot(x - middle, z - MIDDLE) / 110;
    return way < 1 ? -depth * (1 - way * way) : 0;
};
function createWorld(kind: string): GroundModel {
    const spec = kind === 'slope' ? (rx: number) => rx === 4 ? { z: 0, rampType: 3 } : { z: rx < 4 ? 1 : 0 } : kind === 'water' ? () => ({ terrainType: TerrainType.Water }) : undefined;
    const ground = new GroundModel(createMap(9, spec as any).map as any, TheaterType.Temperate);
    if (kind === 'crater') {
        ground.relief = (x, z) => bowl(x, z, 55);
    }
    if (kind === 'crater wall') {
        ground.relief = (x, z) => bowl(x, z, 60, MIDDLE + 85);
    }
    if (kind === 'pool') {
        ground.relief = (x, z) => bowl(x, z, 55);
        ground.pool = (x, z) => Math.max(0, 40 - 55 - bowl(x, z, 55) + 15);
    }
    if (kind === 'step') {
        ground.floorY = (x) => x > MIDDLE + 60 ? 24 : 0;
        ground.slope = (_x, _z, target) => {
            target.x = target.y = 0;
        };
    }
    if (kind === 'wall') {
        ground.floorY = (x) => x > MIDDLE + 70 ? 209 : 0;
        ground.slope = (_x, _z, target) => {
            target.x = target.y = 0;
        };
    }
    if (kind === 'edge') {
        ground.floorY = (x) => x > MIDDLE + 20 ? -209 : 0;
        ground.slope = (_x, _z, target) => {
            target.x = target.y = 0;
        };
    }
    return ground;
}
const WORLDS = ['flat', 'slope', 'crater', 'crater wall', 'pool', 'step', 'wall', 'edge', 'water'];

/** Somebody who stands there, and from now on nothing holds him. */
function drop(world: string, model = 'GI', { angle = 0, lift = 0, missing = [] as string[] } = {}) {
    const skeleton = getSkeleton(getModel(model)), ground = createWorld(world), scale = findPersonScale(getModel(model));
    const at = { x: MIDDLE, y: ground.floorY(MIDDLE, MIDDLE, 0) + lift, z: MIDDLE };
    const bearing = skeleton.createBearing(), frames = skeleton.createFrames(), root = [0, 0, 0, 1], isMissing = new Uint8Array(skeleton.count);
    skeleton.read(skeleton.clip('Ready')!, 0, bearing);
    setAxisAngle(root, 0, 0, 1, 0, angle);
    skeleton.place(bearing, root, [0, 0, 0], [0, 0, 0], frames);
    missing.forEach((name) => isMissing[skeleton.find(name)] = 1);
    const doll = new Ragdoll(skeleton, { frames, isMissing, scale, ...at }, ground), out = skeleton.createFrames();
    let gap = 0, depth = 0, lying = 0, fastest = 0, last: number[][] | undefined, rest = 0;
    return {
        doll, at, ground, skeleton,
        /** Pushes him over. @returns Seconds until he lies still, 0 = never */
        fall(seconds = 12, rate = 60) {
            for (let i = 0; i < seconds * rate && !rest; i++) {
                rest = doll.update(1 / rate) ? 0 : (i + 1) / rate;
                const strain = doll.strain, places = this.look();
                gap = Math.max(gap, strain.gap);
                depth = i > rate / 2 ? Math.max(depth, strain.depth) : 0;
                lying = strain.depth;
                places.forEach((place, part) => last && (fastest = Math.max(fastest, Math.hypot(...place.map((v, axis) => v - last![part][axis])) * rate)));
                last = places;
            }
            return rest;
        },
        /** Where all parts are in the world. */
        look(): number[][] {
            doll.write(at, scale, out);
            return skeleton.names.map((_, part) => [0, 1, 2].map((axis) => out[part * FRAME + axis] * scale + [at.x, at.y, at.z][axis]));
        },
        get strain() {
            return { gap, depth, lying, fastest };
        },
    };
}
type Dropped = ReturnType<typeof drop>;
const push = ({ doll, at }: Dropped, random: VfxRandom, strength: number) => {
    const way = random.next() * Math.PI * 2, x = Math.cos(way), z = Math.sin(way);
    doll.twirl(z * strength, 0, -x * strength, at);
    doll.steer(x * strength * 60, z * strength * 60);
};

describe.skipIf(!hasPeople)('a body that nothing holds', () => {
    test('falls, stays in one piece, does not go into the ground and comes to rest everywhere', () => {
        for (const world of WORLDS) {
            for (const model of ['GI', 'DOG']) {
                for (let seed = 1; seed <= 12; seed++) {
                    const body = drop(world, model, { angle: seed }), what = `${model} ${world} ${seed}`;
                    push(body, new VfxRandom(seed), 0.5 + seed / 5);
                    const rest = body.fall(), { gap, depth, lying, fastest } = body.strain, { middle, floor, isAfloat } = body.doll;
                    const isSteep = world === 'edge' || world === 'step' || world === 'wall';
                    expect([what, rest > 0.8 && rest < 12]).toEqual([what, true]);
                    // World units: no joint stretches, and nothing sinks in where one would see it. A foot may stick in an upright wall. The hand of one who tumbles over an edge gets fastest: about 20 m/s.
                    expect([what, gap < 2.5, isSteep || isAfloat || depth < 14, isSteep || isAfloat || lying < 1.5, fastest < 1100]).toEqual([what, true, true, true, true]);
                    expect([what, middle.y - floor < 34 || isAfloat]).toEqual([what, true]);
                }
            }
        }
    });

    test('falls as fast as things do in this world, however many pictures there are', () => {
        for (const rate of [30, 60, 144]) {
            const { doll } = drop('flat', 'GI', { lift: 300 }), from = doll.middle.y;
            for (let i = 0; i < rate / 2; i++) {
                doll.update(1 / rate);
            }
            expect((from - doll.middle.y) / (GRAVITY * 0.125)).toBeGreaterThan(0.94);
            expect((from - doll.middle.y) / (GRAVITY * 0.125)).toBeLessThan(1.02);
        }
        const rests = [30, 60, 144].map((rate) => {
            const body = drop('flat');
            push(body, new VfxRandom(5), 2);
            return body.fall(12, rate);
        });
        expect(Math.min(...rests)).toBeGreaterThan(1);
        expect(Math.max(...rests)).toBeLessThan(9);
    });

    test('falls the way it is pushed', () => {
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const body = drop('flat'), { doll, at } = body;
            doll.twirl(z * 2.5, 0, -x * 2.5, at);
            doll.steer(x * 120, z * 120);
            body.fall();
            expect((doll.middle.x - at.x) * x + (doll.middle.z - at.z) * z).toBeGreaterThan(30);
        }
    });

    test('slides down into a crater, floats on the water in it, and lies at the foot of a wall', () => {
        const slide = (world: string, seed: number) => {
            const body = drop(world, 'GI', { angle: seed });
            body.doll.twirl(0, 0, -2, body.at);
            body.doll.steer(200, 0);
            body.fall();
            return body.doll;
        };
        for (let seed = 0; seed < 5; seed++) {
            // Its middle is 85 units further on.
            expect(slide('crater wall', seed).middle.y).toBeLessThan(-8);
            expect(slide('wall', seed).middle.x).toBeLessThan(MIDDLE + 75);
            const { middle, floor, isAfloat } = slide('pool', seed);
            expect(middle.y - floor > -12 || !isAfloat).toBe(true);
        }
        const { middle } = slide('edge', 3);
        expect(middle.y).toBeLessThan(-180);
    });

    test('goes on without a head, without legs, and as two legs', () => {
        for (const missing of [['head'], ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'], ['chest', 'gear', 'head', 'armL', 'foreL', 'armR', 'foreR', 'weapon'], ['hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']]) {
            const body = drop('flat', 'GI', { missing });
            push(body, new VfxRandom(3), 2);
            expect(body.fall()).toBeGreaterThan(0.5);
            expect(body.strain.gap).toBeLessThan(2.5);
        }
    });

    test('is thrown by an explosion, the pieces close to it first', () => {
        const body = drop('flat'), { doll, at } = body;
        body.fall();
        const lies = body.look();
        doll.takeOff();
        doll.burst({ x: at.x - 60, y: -40, z: at.z }, 500, 190, 0.3);
        doll.steer(150, 0, 260);
        let highest = 0;
        for (let i = 0; i < 40; i++) {
            doll.update(1 / 60);
            highest = Math.max(highest, doll.middle.y);
        }
        // As high as the speed carries him in this world.
        expect(highest).toBeGreaterThan(260 * 260 / 2 / GRAVITY * 0.7);
        expect(body.look().some(([x], part) => x > lies[part][0] + 60)).toBe(true);
        while (doll.update(1 / 60)) {
            expect(doll.age).toBeLessThan(20);
        }
    });

    test('is pushed out of the way of a car, and blown away by a storm but not by a breeze', () => {
        const lie = () => {
            const body = drop('flat', 'GI', { angle: 1 });
            push(body, new VfxRandom(2), 2);
            body.fall();
            return body.doll;
        };
        const size = { front: 80, rear: 80, side: 45, top: 70 }, doll = lie(), { x, z } = doll.middle;
        let place = x - 220;
        for (let i = 0; i < 120; i++) {
            place += 300 / 60;
            doll.meet({ x: place, y: 0, z, dirX: 1, dirZ: 0, vx: 300, vz: 0 }, size);
            doll.update(1 / 60);
        }
        // It has passed where he lay.
        expect(place).toBeGreaterThan(x + 150);
        const { middle } = doll, isBeside = Math.abs(middle.z - z) > 30, isAhead = middle.x > place + 40;
        expect(isBeside || isAhead).toBe(true);
        const ways = [0, 300, 2600].map((speed) => {
            const body = lie(), from = body.middle.x, air = new BodyAir((_x, _y, _z, flow) => Object.assign(flow, { x: speed, y: 0, z: 0 }));
            for (let i = 0; i < 90; i++) {
                air.advance(1 / 60);
                body.breathe(air, 1 / 60);
                body.update(1 / 60);
            }
            return body.middle.x - from;
        });
        // Whoever is woken settles a little, also without any wind.
        expect(Math.abs(ways[0])).toBeLessThan(6);
        expect(Math.abs(ways[1] - ways[0])).toBeLessThan(1);
        expect(ways[2]).toBeGreaterThan(20);
    });

    test('what he has let go of is not moved along with him', () => {
        const { doll, skeleton } = drop('flat'), weapon = skeleton.find('weapon');
        doll.loosen(weapon);
        const speed = (doll as any).speed as Float64Array, bone = (doll as any).solid.bones.findIndex(({ part }: { part: number }) => part === weapon);
        doll.push(500, 0, 0);
        doll.twirl(5, 5, 5, { x: 0, y: 0, z: 0 });
        expect([...speed.subarray(bone * 3, bone * 3 + 3)]).toEqual([0, 0, 0]);
        expect(speed[0]).not.toBe(0);
    });

    test('something that goes wrong ends it, and he stays as he was', () => {
        const body = drop('flat'), before = body.look();
        body.doll.push(NaN, 0, 0);
        expect(body.doll.update(1 / 60)).toBe(false);
        expect(body.doll.isBroken).toBe(true);
        expect(body.look()).toEqual(before);
    });
});
