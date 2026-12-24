import { describe, expect, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { TestUnit, createProfile, createTraffic } from './trafficFixture';

const CRATER = 2000;
/** Traffic on the ground that really changes. */
function createField(terrainType = TerrainType.Dirt) {
    const field = createTraffic(24, () => ({ terrainType }));
    const terrain = new TerrainModule();
    field.system.add(terrain);
    field.run(0.1);
    let units = 0;
    /** Sends a unit along x and takes it away at the end. */
    const drive = (profile: UnitProfile, x: number, z: number, length: number, speed = 600) => {
        const unit = new TestUnit(++units, profile);
        Object.assign(unit.position, { x, z });
        field.traffic.follow(unit);
        field.run(0.1);
        field.run(length / speed, (dt) => { unit.position.x += speed * dt; });
        field.traffic.leave(unit.id);
    };
    return { ...field, terrain, drive };
}

describe('traffic on the real ground', () => {
    test('leaves grooves without gaps wherever it drives', () => {
        const { ctx, drive } = createField();
        const gauge = 60 * 0.72;
        for (const kind of [Drive.Wheels, Drive.Tracks]) {
            for (let lane = 0; lane < 8; lane++) {
                const z = 700 + lane * 203 + (kind === Drive.Tracks ? 2100 : 0);
                drive(createProfile(kind), 1000 + lane * 5, z, 1200);
                const depths: number[] = [];
                for (let x = 1150; x < 2050; x += 7) {
                    depths.push(-ctx.terrain.reliefAt(x, z + gauge));
                }
                expect(Math.min(...depths)).toBeGreaterThan(0.12);
                expect(ctx.terrain.reliefAt(1600, z)).toBe(0);
                if (kind === Drive.Tracks) {
                    expect(Math.max(...depths)).toBeGreaterThan(1.6 * Math.min(...depths));
                }
            }
        }
    });

    test('is deepest in mud, and no tank carves into a road', () => {
        const depthOn = (terrainType: TerrainType, wetness = 0) => {
            const { ctx, drive } = createField(terrainType);
            ctx.weather.wetness = wetness;
            drive(createProfile(Drive.Tracks), 1000, 1000, 1000);
            return Math.max(...Array.from({ length: 100 }, (_, i) => -ctx.terrain.reliefAt(1100 + i * 7, 1043)));
        };
        const dry = depthOn(TerrainType.Dirt);
        expect(depthOn(TerrainType.Dirt, 1)).toBeGreaterThan(2 * dry);
        expect(depthOn(TerrainType.Pavement)).toBeCloseTo(0, 5);
    });

    test('splashes come from the surface of the water in a crater and are as muddy as it', () => {
        const { ctx, kit, drive } = createField();
        ctx.terrain.dig(CRATER, 1000, 220, 60);
        ctx.terrain.spill(Fluid.Water, CRATER, 1000, 40);
        const floor = ctx.terrain.reliefAt(CRATER, 1000);
        const { y, puddle, waterRow } = { ...kit.footing.read(CRATER, 0, 1000) };
        expect(puddle).toBeGreaterThan(9);
        expect(y).toBeCloseTo(floor + puddle, 3);
        expect(waterRow).not.toBe(ctx.kit.surfaceRow(Surface.Water));
        const spawn = spyOn(ctx.particles, 'spawn');
        drive(createProfile(Drive.Tracks), CRATER - 400, 1000, 800);
        const sheets = spawn.mock.calls.filter(([type]) => type.sprite === ctx.sprites.get('traffic:sheet'));
        expect(sheets.length).toBeGreaterThan(0);
        for (const call of sheets) {
            expect(call[2]).toBeLessThan(0);
            expect(call[8]).toBe(waterRow);
        }
    });

    test('a crater below somebody does not make him fly', () => {
        const { ctx, count, drive, kit } = createField();
        ctx.terrain.dig(CRATER, 1000, 220, 80);
        expect(kit.footing.heightOf(CRATER, 0, 1000)).toBe(0);
        drive(createProfile(Drive.Jetpack), CRATER - 300, 1000, 600);
        expect(count('jet', 'fume')).toBe(0);
        expect(count('whiff')).toBeGreaterThan(0);
    });

    test('snow buries foot prints while it falls', () => {
        const { ctx, kit, drive, run } = createField();
        Object.assign(ctx.weather, { snow: 1 });
        drive(createProfile(Drive.Boots), 1000, 1000, 600, 300);
        const setCoverage = spyOn((kit.prints as any).batch, 'setCoverage');
        run(6);
        expect(setCoverage).not.toHaveBeenCalled();
        ctx.weather.snowfall = 1;
        run(20);
        const coverage = setCoverage.mock.calls.map(([, value]) => value as number);
        expect(Math.min(...coverage)).toBeLessThan(0.5);
    });
});
