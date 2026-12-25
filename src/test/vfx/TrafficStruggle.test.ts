import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import type { ParticleType } from '@/engine/vfx/core/ParticlePool';
import type { Jolt, Rolling } from '@/engine/vfx/core/Underfoot';
import { MOST_SLIDE } from '@/engine/vfx/traction/Traction';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { Coords } from '@/game/Coords';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { EAST, TestUnit, createProfile, createTraffic } from './trafficFixture';

const TILE = 256;
const LANE = 1500;
const CRATER = 2300;
const RADIUS = 230;
/** Half the width of the water at its bottom. */
const POOL = 150;
/** The bowl of a shell with its rim, `x` world units from its middle. */
const bowl = (depth: number, x: number) => {
    const r = Math.abs(x) / RADIUS;
    return (r < 1 ? -depth * (1 - r ** 2.4) : 0) + (r > 1.7 ? 0 : 0.27 * depth * Math.exp(-(((r - 1.1) / 0.2) ** 2)));
};
const EARTH = ['clod', 'dust', 'dustCloud', 'whiff'];
const EXHAUST = ['soot', 'belch'];
const WATER = ['splash:veil', 'splash:strand', 'splash:bead', 'splash:gush'];
const tank = createProfile(Drive.Tracks);
interface Passage {
    /** Depth of the crater. */
    depth?: number;
    water?: number;
    blood?: number;
    mud?: number;
    speed?: number;
    load?: number;
    /** World units that it drives above the map. */
    height?: number;
    prepare?: (traffic: ReturnType<typeof createTraffic>) => void;
}

/** Sends a unit through a crater and notes what happens between its two rims. */
function cross(profile: UnitProfile, { depth = 85, water = 0, blood = 0, mud = 0, speed = 640, load = 0, height = 0, prepare }: Passage = {}) {
    const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
    const { ctx, ground } = traffic;
    const isInside = (x: number) => Math.abs(x - CRATER) < RADIUS * 1.5;
    ground.relief = (x) => bowl(depth, x - CRATER);
    ground.water = (x) => (Math.abs(x - CRATER) < POOL ? water : 0);
    ground.blood = (x) => (isInside(x) ? blood : 0);
    ground.mud = () => mud;
    const jolts: Jolt[] = [];
    const rolls: Rolling[] = [];
    ctx.signals.jolt.on((jolt) => jolts.push({ ...jolt }));
    ctx.signals.roll.on((roll) => rolls.push({ ...roll }));
    prepare?.(traffic);
    const unit = Object.assign(new TestUnit(1, profile), { load });
    Object.assign(unit.position, { x: CRATER - 5 * TILE, y: height, z: LANE });
    traffic.traffic.follow(unit);
    let furthest = 0;
    traffic.run((10 * TILE) / speed, (dt) => {
        unit.position.x += speed * dt;
        furthest = Math.max(furthest, Math.abs(ctx.traction.get(1)?.slide ?? 0));
    });
    const inCrater = rolls.filter(({ x }) => isInside(x));
    return { ...traffic, unit, jolts, rolls, inCrater, outside: rolls.filter(({ x }) => !isInside(x)), furthest };
}

describe('a vehicle in a crater', () => {
    test('labours, and everybody can hear how much', () => {
        const { inCrater, outside } = cross(tank);
        expect(Math.max(...inCrater.map(({ effort }) => effort))).toBeGreaterThan(0.9);
        expect(Math.max(...inCrater.map(({ slip }) => slip))).toBeGreaterThan(0.3);
        const { effort, slip } = outside.at(-1)!;
        expect(effort).toBeLessThan(0.3);
        expect(slip).toBeCloseTo(0, 6);
        for (const roll of inCrater) {
            expect(roll.effort).toBeWithin(0, 1.001);
            expect(roll.slip).toBeWithin(0, 1.001);
        }
    });

    test('tells of every edge that breaks, of the bottom and of tracks that find hold again', () => {
        const { jolts } = cross(tank);
        expect(new Set(jolts.map(({ what }) => what))).toEqual(new Set(['edge', 'bottom', 'grip']));
        for (const { id, x, on, heft, force } of jolts) {
            expect({ id, on, heft }).toEqual({ id: 1, on: 'earth', heft: 1 });
            expect(Math.abs(x - CRATER)).toBeLessThan(RADIUS * 2);
            expect(force).toBeGreaterThan(0);
            expect(force).toBeLessThanOrEqual(1);
        }
        const [first, second] = jolts.filter(({ what }) => what === 'edge');
        expect(first.x).toBeLessThan(CRATER);
        expect(second.x).toBeGreaterThan(CRATER);
        expect(cross(tank, { depth: 0 }).jolts).toEqual([]);
    });

    test('throws more earth than on level ground, blows black smoke and breaks crumbs off the edge', () => {
        const [level, crater] = [cross(tank, { depth: 0 }), cross(tank)];
        expect(crater.count(...EARTH)).toBeGreaterThan(2 * level.count(...EARTH));
        expect(crater.count(...EXHAUST)).toBeGreaterThan(level.count(...EXHAUST) + 10);
        expect(crater.ctx.bodies.count).toBeGreaterThan(3);
        expect(level.ctx.bodies.count).toBe(0);
    });

    test('splashes two to four times as much as in the same puddle on level ground', () => {
        const [level, crater] = [0, 85].map((depth) => cross(tank, { depth, water: 30 }).count(...WATER));
        expect(crater / level).toBeWithin(2, 4.5);
    });

    test('has a harder time with a load, and a light one less than a heavy one in mud', () => {
        const strain = (profile: UnitProfile, changes: Passage) => {
            const { inCrater } = cross(profile, { speed: 500, ...changes });
            return inCrater.reduce((sum, { effort }) => sum + effort, 0) / inCrater.length;
        };
        expect(strain(tank, { load: 1 })).toBeGreaterThan(strain(tank, {}));
        expect(strain(tank, { mud: 1 })).toBeGreaterThan(strain(tank, {}));
    });

    test('has less hold on clean ground as long as snow fills its treads', () => {
        const { ctx, ground, traffic, run } = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        ctx.weather.snow = 1;
        ground.snow = (x) => (x < CRATER ? 1 : 0);
        const unit = new TestUnit(1, tank);
        Object.assign(unit.position, { x: CRATER - 2 * TILE, z: LANE });
        traffic.follow(unit);
        const grips: number[] = [];
        run(3, (dt) => {
            unit.position.x += 640 * dt;
            if (unit.position.x > CRATER + 100) {
                grips.push(ctx.traction.get(1)!.bed.grip);
            }
        });
        expect(grips).toEqual([...grips].sort((a, b) => a - b));
        expect(grips[0]).toBeLessThan(0.75 * grips.at(-1)!);
    });

    test('never slides further than a quarter of a tile, and is back in its place behind it', () => {
        for (const profile of [tank, createProfile(Drive.Wheels, { heft: 0.2 }), createProfile(Drive.Legs, { heft: 0.8 })]) {
            const { furthest, ctx } = cross(profile, { mud: 1 });
            expect(furthest).toBeWithin(20, MOST_SLIDE);
            expect(Math.abs(ctx.traction.get(1)!.slide)).toBeLessThan(1);
        }
    });

    test('is known to everybody as long as it is there', () => {
        const { ctx, traffic, unit, run, system } = cross(tank, { depth: 0 });
        expect([...ctx.traction.keys()]).toEqual([1]);
        Object.assign(unit, { silent: true });
        run(0.1);
        expect(ctx.traction.size).toBe(0);
        Object.assign(unit, { silent: false });
        run(0.1);
        expect(ctx.traction.size).toBe(1);
        traffic.leave(1);
        run(0.1);
        expect(ctx.traction.size).toBe(0);
        system.dispose();
    });
});

describe('a vehicle on ice', () => {
    const FULL = 700;
    const SIXTH_OF_A_TILE = TILE / 6;
    /** It starts, drives round a corner and stops, as fast as in a match. */
    const tour = (heft: number, drive: Drive, ice: number, seconds = 5) => {
        const { ctx, traffic, run, count } = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        ctx.weather.ice = ice;
        const unit = new TestUnit(1, createProfile(drive, { heft }));
        traffic.follow(unit);
        const seen = { ahead: 0, behind: 0, aside: 0, spinning: 0 };
        let speed = 0;
        let time = 0;
        run(seconds, (dt) => {
            time += dt;
            speed = time < 2 ? Math.min(FULL, speed + FULL * dt) : Math.max(0, speed - FULL * 2.5 * dt);
            unit.direction += time > 1.2 && unit.direction < EAST + 90 ? 360 * dt : 0;
            const angle = (unit.direction * Math.PI) / 180;
            unit.position.x -= Math.sin(angle) * speed * dt;
            unit.position.z -= Math.cos(angle) * speed * dt;
            const { slide = 0, drift = 0, slip = 0 } = ctx.traction.get(1) ?? {};
            seen.ahead = Math.max(seen.ahead, slide);
            seen.behind = Math.max(seen.behind, -slide);
            seen.aside = Math.max(seen.aside, Math.abs(drift));
            seen.spinning += slip > 0.12 ? dt : 0;
        });
        const { slide, drift } = ctx.traction.get(1)!;
        return { ...seen, rest: Math.hypot(slide, drift), crumbs: count('clod', 'dustCloud') };
    };

    test('spins its tracks at the start, slides outwards in curves and over its stop, but never far', () => {
        for (const [heft, drive] of [[1, Drive.Tracks], [0.35, Drive.Wheels]] as const) {
            const { ahead, behind, aside, spinning, rest } = tour(heft, drive, 1);
            expect(spinning).toBeWithin(0.3, 2.5);
            expect(aside).toBeWithin(8, SIXTH_OF_A_TILE);
            expect(ahead).toBeWithin(1, SIXTH_OF_A_TILE);
            expect(behind).toBeWithin(10, SIXTH_OF_A_TILE);
            expect(rest).toBeLessThan(0.5);
        }
    });

    test('has none of that on dry ground', () => {
        const { ahead, behind, spinning, crumbs } = tour(1, Drive.Tracks, 0);
        expect(Math.max(ahead, behind)).toBeLessThan(5);
        expect(spinning).toBe(0);
        expect(crumbs).toBeLessThan(tour(1, Drive.Tracks, 1).crumbs);
    });
});

describe('what spinning tracks throw back', () => {
    /** Where between the rims a tank throws up particles with this picture, seen from the middle of the crater. */
    const findThrown = (sprite: string, { prepare, ...passage }: Passage) => {
        let calls: unknown[][] = [];
        const { ctx } = cross(tank, {
            ...passage,
            prepare: (traffic) => {
                prepare?.(traffic);
                calls = spyOn(traffic.ctx.particles, 'spawn').mock.calls;
            },
        });
        return calls.filter(([type]) => (type as ParticleType).sprite === ctx.sprites.get(sprite))
            .map(([, x]) => (x as number) - CRATER).filter((x) => Math.abs(x) < RADIUS);
    };
    /** A tank climbs out of a crater, another one waits `behind` it at the bottom. */
    const follow = (behind: number, water: number) => cross(tank, {
        water,
        prepare: ({ traffic }) => {
            const second = new TestUnit(2, tank);
            Object.assign(second.position, { x: CRATER + behind, z: LANE });
            traffic.follow(second);
        },
    }).count('splash:burst');

    test('hits who comes behind', () => {
        expect(follow(-60, 45)).toBeGreaterThan(0);
        expect(follow(-60, 0)).toBe(0);
        expect(follow(-1100, 45)).toBe(0);
    });

    test('is the snow that they have brought along', () => {
        const findSnow = (depth: number) => findThrown('splash:slab', {
            prepare: ({ ctx, ground }) => {
                ground.snow = (x) => (Math.abs(x - CRATER) < RADIUS ? 0 : depth);
                ctx.weather.snow = depth;
            },
        });
        expect(findSnow(1).length).toBeGreaterThan(5);
        expect(findSnow(0)).toEqual([]);
    });

    test('is the mud that they have brought along', () => {
        const findMud = (mud: number) => findThrown('splash:thickBead', {
            prepare: ({ ground }) => { ground.mud = (x) => (Math.abs(x - CRATER) < RADIUS ? 0 : mud); },
        });
        expect(findMud(1).length).toBeGreaterThan(5);
        expect(findMud(0)).toEqual([]);
    });

    test('is the water from the bottom, far up on the wall', () => {
        const countDrops = (depth: number) => findThrown('splash:bead', { depth, water: 30 }).filter((x) => x > POOL).length;
        expect(countDrops(85)).toBeGreaterThan(3 * countDrops(0));
    });

    test('is water instead of dust when the ground is wet', () => {
        const [dry, wet] = [0, 1].map((wetness) => {
            const { count } = cross(tank, { prepare: ({ ctx: { weather } }) => { weather.wetness = wetness; } });
            return { dust: count('dust', 'dustCloud'), drops: count('splash:bead') };
        });
        expect(dry.dust).toBeGreaterThan(20);
        expect(dry.drops).toBe(0);
        expect(wet.dust).toBe(0);
        expect(wet.drops).toBeGreaterThan(20);
    });

    test('has pieces of flesh in it where somebody has died', () => {
        const countFlesh = (blood: number) => {
            let calls: unknown[][] = [];
            const { ctx, kit } = cross(tank, { blood, prepare: ({ ctx: { particles } }) => { calls = spyOn(particles, 'spawn').mock.calls; } });
            return calls.filter(([type, , , , , , , , palette]) => type === kit.lump && palette === ctx.palette.row('blood')).length;
        };
        expect(countFlesh(0.9)).toBeGreaterThan(2);
        expect(countFlesh(0)).toBe(0);
    });
});

describe('other units', () => {
    test('ships and hover craft never slip, but their engines work', () => {
        for (const kind of [Drive.Hover, Drive.Ship]) {
            const { rolls, jolts } = cross(createProfile(kind));
            expect(rolls.length).toBeGreaterThan(5);
            expect(rolls.every(({ slip }) => slip === 0)).toBe(true);
            expect(Math.max(...rolls.map(({ effort }) => effort))).toBeGreaterThan(0.1);
            expect(jolts.filter(({ what }) => what === 'grip')).toEqual([]);
        }
    });

    test('soldiers fall behind only a little', () => {
        const { furthest, count } = cross(createProfile(Drive.Boots, { front: 15, rear: 15, side: 15, heft: 0.2 }), { mud: 1, speed: 300 });
        expect(furthest).toBeWithin(5, 24);
        expect(count('clod')).toBeGreaterThan(0);
    });

    test('what flies feels nothing of the ground', () => {
        for (const kind of [Drive.Rotor, Drive.Wings, Drive.Jet]) {
            const { ctx, jolts } = cross(createProfile(kind));
            expect(jolts).toEqual([]);
            expect(ctx.traction.get(1)).toMatchObject({ slide: 0, effort: 0, slip: 0 });
        }
    });

    test('a crater below a bridge is not felt on it', () => {
        const bridge = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true,
            rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4,
        };
        const deck = Array.from({ length: 24 * 3 }, (_, i): [number, number] => [i % 24, 4 + Math.floor(i / 24)]);
        const pass = (height: number) => cross(tank, { height, prepare: ({ place }) => place(bridge, deck, true) });
        expect(pass(0).jolts.length).toBeGreaterThan(2);
        const { jolts, furthest } = pass(Coords.tileHeightToWorld(4));
        expect(jolts).toEqual([]);
        expect(furthest).toBeLessThan(5);
    });
});

describe('limits', () => {
    afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

    test('nothing slides where nobody would move the picture, but the engine still labours', () => {
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        const { furthest, inCrater, ctx } = cross(tank);
        expect(furthest).toBe(0);
        expect(Math.max(...inCrater.map(({ effort }) => effort))).toBeGreaterThan(0.8);
        expect(ctx.bodies.count).toBe(0);
    });

    test('thirty tanks in thirty craters leave room for the battle on every device', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra] as const) {
            getVisualQuality().setDeviceTier(tier);
            const { ctx, ground, traffic, run } = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
            ground.relief = (x) => bowl(85, ((x + TILE) % (4 * TILE)) - 2 * TILE);
            ctx.weather.wetness = 0.7;
            const units = Array.from({ length: 30 }, (_, i) => new TestUnit(i + 1, tank));
            units.forEach((unit, i) => {
                Object.assign(unit.position, { x: 400 + (i % 5) * 60, z: 300 + i * 170 });
                traffic.follow(unit);
            });
            let most = 0;
            let bodies = 0;
            run(3, (dt) => {
                units.forEach(({ position }) => { position.x += 640 * dt; });
                most = Math.max(most, ctx.particles.count / ctx.quality.maxParticles);
                bodies = Math.max(bodies, ctx.bodies.count / ctx.quality.maxBodies);
            });
            expect(most).toBeLessThan(0.8);
            expect(bodies).toBeLessThan(0.3);
        }
    });
});
