import { afterEach, describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import { Film } from '@/engine/vfx/core/OpenWater';
import { GoreModule } from '@/engine/vfx/gore/GoreModule';
import { Fate } from '@/engine/vfx/sea/Flotsam';
import { getThickness } from '@/engine/vfx/sea/Slicks';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createSoldier } from './goreFixture';
import { createSea, createSwimmer, getSpread, SEA, TILE } from './seaFixture';

afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));
const isOnWater = ({ x }: { x: number }) => x < SEA * TILE;

describe('things that swim', () => {
    test('drift farther and farther apart', () => {
        const { drop, pieces, run } = createSea();
        drop('plank', 60);
        const spreads = [5, 30, 90].map((_, i) => {
            run([5, 25, 60][i]);
            return getSpread(pieces);
        });
        expect(spreads[0]).toBeGreaterThan(20);
        expect(spreads[1]).toBeGreaterThan(spreads[0] * 2.5);
        expect(spreads[2]).toBeGreaterThan(spreads[1] * 1.4);
    });
    test('go their own ways instead of all to one side', () => {
        const { drop, pieces, run } = createSea();
        drop('plank', 60);
        const { x, z } = pieces[0];
        run(60);
        const middle = Math.hypot(pieces.reduce((sum, p) => sum + p.x - x, 0), pieces.reduce((sum, p) => sum + p.z - z, 0)) / pieces.length;
        const angles = new Set(pieces.map((p) => Math.floor(((Math.atan2(p.z - z, p.x - x) + Math.PI) / (Math.PI * 2)) * 8) % 8));
        expect(middle).toBeLessThan(getSpread(pieces) * 2.5);
        expect(angles.size).toBeGreaterThan(3);
    });
    test('spread the same way at every frame rate', () => {
        const [slow, fast] = [15, 60].map((fps) => {
            const { drop, pieces, run } = createSea();
            drop('plank', 90);
            run(40, undefined, fps);
            return getSpread(pieces);
        });
        expect(slow / fast).toBeGreaterThan(0.75);
        expect(slow / fast).toBeLessThan(1.33);
    });
    test('come to rest after a push', () => {
        const { drop, pieces, run } = createSea();
        drop('crate', 1, 12, 20, 600);
        run(8);
        expect(pieces[0].x - 12 * TILE).toBeGreaterThan(300);
        expect(Math.hypot(pieces[0].vx, pieces[0].vz)).toBeLessThan(1);
    });
    test('are pushed away by explosions and by ships', () => {
        const { ctx, drop, objects, pieces, run } = createSea();
        drop('plank', 1, 12, 20);
        ctx.signals.blast.emit({ x: 11.6 * TILE, y: 0, z: 20 * TILE, power: 1, kind: 'shell' });
        expect(pieces[0].vx).toBeGreaterThan(100);
        drop('plank', 1, 20, 21);
        const still = pieces[1].z;
        const ship = createSwimmer('DEST', 16, 20.7, { rules: { naval: true, locomotor: LocomotorType.Ship, strength: 600 }, art: { imageName: 'dest', isVoxel: true } });
        objects.push(ship);
        run(4, () => {
            ship.position.worldPosition.x += 9;
        });
        expect(pieces[1].z - still).toBeGreaterThan(25);
    });
    test('are carried away from a place where water comes up', () => {
        const { ctx, drop, pieces, run } = createSea();
        const start = [[-0.2, 0], [0.2, 0], [0, 0.2], [0, -0.2]];
        const getDistance = () => pieces.reduce((sum, { x, z }) => sum + Math.hypot(x - 12 * TILE, z - 20 * TILE), 0) / pieces.length;
        start.forEach(([x, z]) => drop('plank', 10, 12 + x, 20 + z));
        ctx.water.well(12 * TILE, 20 * TILE, 70, 20);
        run(8);
        expect(getDistance()).toBeGreaterThan(130);
    });
    test('swim where a beach is under water, and lie where it is dry', () => {
        const { ctx, coast, pieces, run } = createSea({ flooded: 1 });
        const plank = new BodyType({ sprite: ctx.sprites.get('sea.plank')!, palette: 0, radius: 20, floats: true });
        [0.5, 2.5].forEach((rx) => ctx.bodies.spawn(plank, (SEA + rx) * TILE, 300, 20 * TILE, 0, 0, 0));
        run(3);
        expect(pieces.length).toBe(1);
        expect(coast.isWater(pieces[0].x, pieces[0].z)).toBe(true);
        expect(ctx.bodies.count + ctx.decals.count).toBe(1);
    });
    test('a soldier who falls in the wet part of a beach is carried away, one on the sand stays', () => {
        const { hasFailed, kill, pieces, run } = createSea({ flooded: 1, others: [new GoreModule()] });
        const bodies = () => pieces.filter(({ isFlesh, sprite, image }) => isFlesh && sprite.w[image] > 8);
        kill(createSoldier(SEA + 3.5, 20, { zone: ZoneType.Water, infDeathType: InfDeathType.None }));
        run(6);
        expect(bodies().length).toBe(0);
        kill(createSoldier(SEA + 0.5, 20, { zone: ZoneType.Water, infDeathType: InfDeathType.None }));
        run(6);
        expect(bodies().length).toBe(1);
        expect(hasFailed()).toBe(false);
    });
    test('never swim over land', () => {
        const { ctx, coast, drop, pieces, run } = createSea({ land: TerrainType.Rock1 });
        drop('plank', 40, SEA - 0.4, 20);
        run(60, () => {
            ctx.wind.x = 300;
            for (const piece of pieces) {
                expect(piece.fate).not.toBe(Fate.Ashore);
                expect(coast.isWater(piece.x, piece.z)).toBe(true);
            }
        });
        expect(pieces.length).toBe(40);
    });
    test('are left on a beach by the waves, for a while', () => {
        const { ctx, drop, pieces, run } = createSea();
        drop('crate', 20, SEA - 0.3, 20);
        const isBlowing = () => {
            ctx.wind.x = 300;
        };
        run(40, isBlowing);
        const ashore = pieces.filter(({ fate }) => fate === Fate.Ashore);
        expect(ashore.length).toBeGreaterThan(5);
        for (const piece of ashore) {
            expect(isOnWater(piece)).toBe(false);
            expect(piece.x - SEA * TILE).toBeLessThan(80);
        }
        run(260, isBlowing);
        expect(pieces.length).toBe(0);
    });
    test('make room for new ones, the oldest first', () => {
        const { drop, pieces, run, module } = createSea();
        const limit = (module as any).flotsam.limit;
        drop('plank', limit);
        const old = pieces.slice(0, 20);
        drop('crate', 20);
        run(5);
        expect(pieces.length).toBe(limit);
        expect(pieces.some((piece) => old.includes(piece))).toBe(false);
    });
    test('are gone in the end, the heavy ones first', () => {
        const { drop, pieces, run } = createSea();
        drop('plate', 5);
        drop('plank', 5);
        run(40);
        expect(new Set(pieces.map(({ sprite }) => sprite.name))).toEqual(new Set(['sea.plank']));
        run(220);
        expect(pieces.length).toBe(0);
    });
    test('are fewer on weak devices', () => {
        const { drop, pieces, run } = createSea();
        drop('plank', 90);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        drop('plank', 1);
        run(6);
        expect(pieces.length).toBeLessThanOrEqual(12);
    });
});
describe('liquid on the water', () => {
    test('spreads, gets thinner and is gone', () => {
        const { ctx, run, slicks } = createSea();
        expect(ctx.water.spill(Film.Blood, 12 * TILE, 20 * TILE, 1)).toBe(true);
        run(1);
        const seen: number[][] = [];
        for (const seconds of [0, 10, 25]) {
            run(seconds);
            seen.push([slicks[0].reach, getThickness(slicks[0])]);
        }
        expect(seen[1][0]).toBeGreaterThan(seen[0][0] * 1.8);
        expect(seen[2][0]).toBeGreaterThan(seen[1][0]);
        expect(seen[1][1]).toBeLessThan(seen[0][1] * 0.7);
        expect(seen[2][1]).toBeLessThan(seen[1][1]);
        run(65);
        expect(slicks.length).toBe(0);
    });
    test('goes faster in the rain', () => {
        const [dry, wet] = [0, 1].map((rain) => {
            const { ctx, run, slicks } = createSea();
            ctx.water.spill(Film.Blood, 12 * TILE, 20 * TILE, 1);
            run(42, () => {
                ctx.weather.rain = rain;
            });
            return slicks.length;
        });
        expect(dry).toBeGreaterThan(3);
        expect(wet).toBe(0);
    });
    test('melts into one patch while it runs out slowly', () => {
        const { ctx, run, slicks } = createSea();
        for (let i = 0; i < 20; i++) {
            ctx.water.spill(Film.Blood, 12 * TILE, 20 * TILE, 0.1);
            run(0.1);
        }
        expect(slicks.length).toBeLessThan(5);
    });
    test('runs from a beach into the water, and stays on dry land', () => {
        const { ctx, run, slicks } = createSea();
        expect(ctx.water.spill(Film.Blood, (SEA + 0.3) * TILE, 20 * TILE, 1)).toBe(false);
        expect(ctx.water.spill(Film.Blood, (SEA + 4) * TILE, 20 * TILE, 1)).toBe(false);
        run(3);
        expect(slicks.length).toBeGreaterThan(0);
        expect(slicks.every(isOnWater)).toBe(true);
        run(10);
        expect(slicks.every(({ z }) => Math.abs(z - 20 * TILE) < TILE * 1.5)).toBe(true);
    });
    test('oil stays although much blood comes later', () => {
        const { ctx, module, run, slicks } = createSea();
        ctx.water.spill(Film.Oil, 5 * TILE, 30 * TILE, 2);
        const count = () => slicks.filter(({ film }) => film === Film.Oil).length;
        const oil = count();
        for (let i = 0; i < (module as any).slicks.limit; i++) {
            ctx.water.spill(Film.Blood, (3 + (i % 20)) * TILE, (5 + Math.floor(i / 20)) * TILE, 0.4);
        }
        run(5);
        expect(count()).toBe(oil);
        expect(slicks.length).toBeLessThanOrEqual((module as any).slicks.limit);
    });
    test('has a limit', () => {
        const { ctx, module, run, slicks } = createSea();
        for (let i = 0; i < 80; i++) {
            ctx.water.spill(Film.Oil, (3 + (i % 20)) * TILE, (5 + Math.floor(i / 20) * 5) * TILE, 1);
        }
        const { limit } = (module as any).slicks;
        expect(slicks.length).toBeLessThanOrEqual(Math.ceil(limit * 1.25));
        run(4);
        expect(slicks.length).toBeLessThanOrEqual(limit);
    });
});
