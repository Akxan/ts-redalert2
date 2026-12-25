import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { getCraterRadius, NUKE_POWER } from '@/engine/vfx/combat/blastClass';
import { Trail } from '@/engine/vfx/combat/FlightFx';
import { AT_REST, getBite } from '@/engine/vfx/combat/ground/arrival';
import { HitMaterial } from '@/engine/vfx/combat/ImpactFx';
import type { ExplosionView, GroundView, MatchDetonation } from '@/engine/vfx/combat/matchTypes';
import type { Point } from '@/engine/vfx/combat/Shot';
import { WeaponClass } from '@/engine/vfx/combat/weaponClass';
import { SIGHT_WAY, type GroundObject } from '@/engine/vfx/core/GroundModel';
import { RAZING_POWER } from '@/engine/vfx/core/GroundZeros';
import { NEUTRAL_TINT } from '@/engine/vfx/core/LightGrid';
import type { BlastKind } from '@/engine/vfx/core/VfxSignals';
import { EventType } from '@/game/event/EventType';
import { ObjectDestroyEvent } from '@/game/event/ObjectDestroyEvent';
import { WarheadDetonateEvent } from '@/game/event/WarheadDetonateEvent';
import { ArmorType } from '@/game/type/ArmorType';
import { ShroudType } from '@/game/map/MapShroud';
import { WeaponType } from '@/game/WeaponType';
import { EffectsQuality, getQualityProfile } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { createCombat, createObject, createWeapon, loadRules } from './combatFixture';
import { createBuilding } from './fixture';
import { createPictureFile, createTower, toScreen, TOWER } from './towerFixture';

const rules = loadRules();
const PLACE = { x: 1100, y: 0, z: 1100 };
const FAR = { x: 1100, y: 0, z: 1900 };
const errors = spyOn(console, 'error');

afterEach(() => {
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});

describe('traces of explosions', () => {
    test('a shell digs a crater and burns the ground around it', () => {
        const { combat, terrain } = createCombat();
        combat.explode(PLACE.x, PLACE.y, PLACE.z, 1, 'shell');
        expect(terrain.craters).toEqual([{ x: PLACE.x, z: PLACE.z, radius: getCraterRadius(1, 'shell') * getBite(AT_REST, 1).wide, depth: expect.any(Number) }]);
        expect(terrain.scorches).toHaveLength(1);
        expect(terrain.scorches[0].radius).toBeGreaterThan(terrain.craters[0].radius);
    });

    test('napalm only burns the ground', () => {
        const { combat, terrain } = createCombat();
        combat.explode(PLACE.x, PLACE.y, PLACE.z, 2, 'fire');
        expect(terrain.craters).toEqual([]);
        expect(terrain.scorches.length).toBeGreaterThan(1);
        expect(combat.fires.count).toBeGreaterThan(3);
    });

    test('nothing is dug on roofs, walls, bridges, water, armour and in the air', () => {
        const deck: GroundObject = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true, rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4,
        };
        const { combat, terrain, place, ctx } = createCombat((rx) => rx === 6 ? { terrainType: TerrainType.Water } : {});
        place(createBuilding(4), [[4, 4]], true);
        place(deck, [[5, 4]], true);
        combat.explode(1100, ctx.ground.roofY(1100, 1100), 1100, 1, 'shell');
        combat.explode(1360, ctx.ground.floorY(1360, 1100, 1000), 1100, 1, 'shell');
        combat.explode(1600, 0, 1100, 1, 'shell');
        combat.explode(600, 60, 1100, 0.5, 'shell', HitMaterial.Stone);
        combat.explode(600, 700, 1100, 1, 'shell');
        combat.explode(600, 40, 1100, 0.5, 'shell', HitMaterial.Metal);
        expect(terrain.craters).toEqual([]);
        combat.explode(600, 0, 1100, 1, 'shell');
        expect(terrain.craters).toHaveLength(1);
    });

    test('throws up the water of a lake, and digs deeper where rain water fills a crater', () => {
        const { combat, terrain, ctx } = createCombat((rx) => rx === 6 ? { terrainType: TerrainType.Water } : {});
        const levels: number[] = [];
        ctx.signals.splash.on(({ y }) => void levels.push(y));
        combat.explode(PLACE.x, PLACE.y, PLACE.z, 1, 'shell');
        expect(levels).toEqual([]);
        expect(terrain.craters).toHaveLength(1);
        combat.explode(1600, 0, 1100, 1, 'shell');
        expect(levels).toEqual([0]);
        expect(terrain.craters).toHaveLength(1);
        terrain.water = 20;
        combat.explode(PLACE.x, PLACE.y, PLACE.z, 1, 'shell');
        expect(levels).toEqual([0, 20]);
        expect(terrain.craters).toHaveLength(2);
    });

    test.each([
        ['a bullet', ({ combat }, x) => combat.impact(x, 0, PLACE.z, HitMaterial.Ground, 1, 0)],
        ['a shell', ({ combat }, x) => combat.explode(x, 0, PLACE.z, 1, 'shell')],
        ['a splinter', ({ ctx }, x) => ctx.kit.splash(x, 0, PLACE.z, 1)],
    ] as [string, (match: ReturnType<typeof createCombat>, x: number) => void][])('%s throws up the water that is there: clear in a lake, brown in a crater, red where somebody bled', (_name, hit) => {
        const match = createCombat((rx) => rx === 6 ? { terrainType: TerrainType.Water } : {}), { ctx, terrain, combat } = match;
        const { kit, palette, source: { settings: { gore } } } = ctx, spawn = spyOn(ctx.particles, 'spawn');
        const wet = [kit.splashCrown, kit.droplet, ...combat['blasts']['types'].column];
        const findRows = (x: number, water: number, blood = 0) => {
            Object.assign(terrain, { water, blood });
            spawn.mockClear();
            hit(match, x);
            return [...new Set(spawn.mock.calls.filter(([type]) => wet.includes(type)).map(([, , , , , , , , row = -1]) => row))];
        };
        expect(findRows(1600, 0)).toEqual([-1]);
        expect(findRows(PLACE.x, 20)).toEqual([palette.row('murky')]);
        expect(findRows(PLACE.x, 20, 1)).toEqual([palette.row('bloody')]);
        gore.value = false;
        expect(findRows(PLACE.x, 20, 1)).toEqual([palette.row('murky')]);
    });

    describe('in mud', () => {
        const blow = (mud: number, water = 0, spec?: Parameters<typeof createCombat>[0]) => {
            const { ctx, terrain, combat, advance } = createCombat(spec);
            Object.assign(terrain, { mud, water });
            const [bodies, particles, marks] = [spyOn(ctx.bodies, 'spawn'), spyOn(ctx.particles, 'spawn'), spyOn(ctx.decals, 'add')];
            const types = combat['blasts']['types'];
            const count = (kind: object) => particles.mock.calls.filter(([type]) => type === kind).length;
            combat.explode(PLACE.x, PLACE.y, PLACE.z, 1, 'shell');
            const steam = count(ctx.kit.steam);
            advance(6);
            return {
                steam, dust: count(types.rollingDust), column: count(types.column[1]),
                clods: bodies.mock.calls.filter(([type]) => type === types.clod || type === types.mudClod).length,
                splats: marks.mock.calls.filter(([{ sprite }]) => sprite === types.sprites.splat).length,
            };
        };

        test('throws up a brown fountain with lumps that stick where they land, instead of dust', () => {
            const [dry, wet, liquid] = [0, 0.7, 1].map((mud) => blow(mud));
            expect(dry).toMatchObject({ splats: 0, column: 0 });
            expect(dry.dust).toBeGreaterThan(3);
            expect(wet).toMatchObject({ dust: 0, column: 1 });
            expect(wet.clods).toBeGreaterThan(dry.clods * 1.4);
            expect(wet.splats).toBeGreaterThan(4);
            expect(wet.splats).toBeLessThanOrEqual(wet.clods);
            // In mud as soft as themselves they only sink in.
            expect(liquid).toMatchObject({ splats: 0, column: 1 });
        });

        test('throws brown water out of a flooded crater, without a cloud of steam', () => {
            const [clear, brown] = [0, 1].map((mud) => blow(mud, 20));
            expect(brown.column).toBeGreaterThan(0);
            expect(clear.steam).toBeGreaterThan(2);
            expect(brown.steam).toBe(0);
        });

        test('changes nothing on a road, whatever the ground next to it is like', () => {
            const { splats, column } = blow(1, 0, () => ({ terrainType: TerrainType.Pavement }));
            expect({ splats, column }).toEqual({ splats: 0, column: 0 });
        });

        test('never fills the ground with splats', () => {
            const { ctx, terrain, combat, advance } = createCombat();
            terrain.mud = 0.7;
            for (let i = 0; i < 60; i++) {
                combat.explode(PLACE.x + (i % 8) * 40, 0, PLACE.z + (i % 5) * 40, 1, 'shell');
                advance(0.2);
            }
            expect(ctx.decals.count).toBeLessThanOrEqual(ctx.quality.maxDecals * 0.1);
        });
    });

    test('a crater is no reason to take a hit on the ground for one in the air', () => {
        const { combat, terrain, ctx, connect, fire, detonate, advance } = createCombat();
        connect();
        terrain.relief = -96;
        ctx.ground.groundY = ctx.ground.floorY = () => -96;
        combat.explode(PLACE.x, 30, PLACE.z, 1, 'shell');
        expect(terrain.craters).toHaveLength(1);
        advance(20);
        expect(ctx.particles.count).toBe(0);
        const soldier = createObject('infantry', [FAR.x, 0, FAR.z]);
        detonate(fire(createWeapon(rules, 'M60'), createObject('infantry', [-90000, 0, -90000]), FAR, soldier), FAR);
        advance(0.2);
        expect(ctx.particles.count).toBeGreaterThan(0);
    });

    test('explosions of other modules look and work the same', () => {
        const { ctx, terrain } = createCombat();
        const push = spyOn(ctx.bodies, 'blast');
        ctx.signals.blast.emit({ ...PLACE, power: 1, kind: 'building' });
        expect(terrain.craters).toHaveLength(1);
        expect(ctx.particles.count).toBeGreaterThan(20);
        expect(push).toHaveBeenCalledTimes(1);
    });

    test('soil flies downhill', () => {
        // Goes up along x.
        const { combat, ctx } = createCombat((rx) => ({ z: rx > 4 ? 1 : 0, rampType: rx === 4 ? 1 : 0 }));
        const slope = { x: 0, y: 0 };
        ctx.ground.slope(PLACE.x, PLACE.z, slope);
        expect(Math.abs(slope.x) + Math.abs(slope.y)).toBeGreaterThan(0.2);
        const spawn = spyOn(ctx.bodies, 'spawn');
        for (let i = 0; i < 40; i++) {
            combat.explode(PLACE.x, ctx.ground.groundY(PLACE.x, PLACE.z), PLACE.z, 1, 'shell');
        }
        const uphill = spawn.mock.calls.map(([, , , , vx, , vz]) => vx * slope.x + vz * slope.y);
        expect(uphill.length).toBeGreaterThan(20);
        expect(uphill.reduce((sum, speed) => sum + speed, 0) / uphill.length).toBeLessThan(-30);
    });

    test('radiation colours the dust on the ground, but not the cloud high above it', () => {
        const { combat, ctx, advance } = createCombat();
        const glow = 0x40ff40;
        ctx.light.tintAt = (x, z) => (Math.hypot(x - PLACE.x, z - PLACE.z) < 2560 ? glow : NEUTRAL_TINT);
        combat.explode(PLACE.x, PLACE.y, PLACE.z, 12, 'nuke');
        advance(2.5);
        const drawn = spyOn(combat['nuke']['batch'], 'add');
        advance(0.05);
        const glowing = drawn.mock.calls.filter((call) => call[9] === glow).map((call) => call[4]);
        expect(glowing.length).toBeGreaterThan(20);
        expect(Math.max(...glowing)).toBeLessThan(150);
        expect(drawn.mock.calls.some((call) => call[4] > 1000)).toBe(true);
    });

    test('there are never more than three mushroom clouds', () => {
        const { combat, ctx, advance } = createCombat();
        for (let i = 0; i < 12; i++) {
            combat.explode(PLACE.x + i * 40, PLACE.y, PLACE.z, 12, 'nuke');
        }
        advance(0.1);
        expect(combat['nuke']['clouds']).toHaveLength(3);
        expect(ctx.particles.count).toBeLessThanOrEqual(5000);
        advance(30);
        expect(combat['nuke']['clouds']).toHaveLength(0);
    });

    test('the melt of a strike that later ones have pushed out of memory goes dark as well', () => {
        const { combat, ctx, advance } = createCombat();
        for (let i = 0; i < 9; i++) {
            ctx.zeros.strike({ x: PLACE.x + i * 40, y: PLACE.y, z: PLACE.z }, 12, 200);
        }
        advance(0.1);
        expect(combat['aftermath']['shining'].size).toBe(ctx.zeros.all.length);
        ctx.zeros.all.forEach((zero) => (zero.age = 47));
        advance(0.1);
        expect(combat['aftermath']['shining'].size).toBe(0);
    });
});

describe('fire on the ground', () => {
    /** Seconds until the last flame is gone. */
    function burn({ combat, ctx, advance }: ReturnType<typeof createCombat>, weather: Partial<typeof ctx.weather> = {}): number {
        Object.assign(ctx.weather, { rain: 0, wetness: 0 }, weather);
        combat.ignite(PLACE.x, PLACE.y, PLACE.z, 100, 8);
        let seconds = 0;
        while (combat.fires.count && seconds < 60) {
            advance(0.25);
            seconds += 0.25;
        }
        return seconds;
    }

    test('dies sooner in rain and at once in standing water', () => {
        const meadow = createCombat();
        const dry = burn(meadow);
        const wet = burn(meadow, { wetness: 1 });
        expect(dry).toBeGreaterThan(4);
        expect(dry).toBeLessThan(40);
        expect(wet).toBeLessThan(dry);
        expect(burn(meadow, { rain: 1, wetness: 1 })).toBeLessThan(wet * 0.7);
        meadow.terrain.water = 20;
        expect(burn(meadow)).toBe(0);
        expect(burn(createCombat(() => ({ terrainType: TerrainType.Water })))).toBe(0);
    });

    test('lives longer on grass than on a road or snow', () => {
        const grass = burn(createCombat());
        expect(burn(createCombat(() => ({ terrainType: TerrainType.Pavement })))).toBeLessThan(grass);
        expect(burn(createCombat(undefined, TheaterType.Snow))).toBeLessThan(grass);
    });

    test('tells the others when it jumps on over dry grass', () => {
        const run = (createMatch: () => ReturnType<typeof createCombat>, weather = {}) => {
            const { combat, ctx, advance } = createMatch();
            const jumps: { x: number; z: number; seconds: number; size: number }[] = [];
            ctx.signals.fire.on((fire) => jumps.push(fire));
            Object.assign(ctx.weather, weather);
            combat.ignite(PLACE.x, PLACE.y, PLACE.z, 200, 25);
            expect(jumps).toEqual([]);
            advance(6);
            return jumps;
        };
        const jumps = run(() => createCombat());
        expect(jumps.length).toBeGreaterThan(0);
        for (const { x, z, seconds, size } of jumps) {
            expect(Math.hypot(x - PLACE.x, z - PLACE.z)).toBeLessThan(600);
            expect(seconds).toBeGreaterThan(0);
            expect(size).toBeLessThan(0.5);
        }
        expect(run(() => createCombat(), { rain: 1, wetness: 1 })).toEqual([]);
        expect(run(() => createCombat(() => ({ terrainType: TerrainType.Pavement })))).toEqual([]);
    });

    test('has a limit for every device', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.High] as const) {
            getVisualQuality().setDeviceTier(tier);
            const { combat } = createCombat();
            for (let i = 0; i < 20; i++) {
                combat.ignite(PLACE.x, PLACE.y, PLACE.z, 400, 30);
            }
            expect(combat.fires.count).toBeLessThanOrEqual(tier === EffectsQuality.Minimal ? 6 : 44);
        }
    });
});

describe('limits', () => {
    test('a carpet of explosions stays within the pools on every device', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.High] as const) {
            getVisualQuality().setDeviceTier(tier);
            const { combat, ctx, advance } = createCombat();
            const kinds: BlastKind[] = ['shell', 'fire', 'building', 'electric', 'toxic', 'nuke'];
            for (let i = 0; i < 300; i++) {
                combat.explode(900 + (i % 20) * 20, 0, 900 + (i % 17) * 20, 1 + (i % 5), kinds[i % kinds.length]);
            }
            const profile = getQualityProfile(tier);
            for (let i = 0; i < 10; i++) {
                advance(0.1);
                expect(ctx.particles.count).toBeLessThanOrEqual(profile.maxParticles);
                expect(ctx.bodies.count).toBeLessThanOrEqual(profile.maxBodies);
            }
        }
    });

    test('everything is over some seconds after the last shot, and some minutes after the strongest explosions', () => {
        for (const [power, seconds] of [[RAZING_POWER - 0.1, 40], [NUKE_POWER, 110]]) {
            const { combat, ctx, advance } = createCombat();
            combat.explode(PLACE.x, PLACE.y, PLACE.z, power, 'nuke');
            combat.explode(PLACE.x, PLACE.y, PLACE.z, 3, 'fire');
            combat.explode(PLACE.x, PLACE.y, PLACE.z, 3, 'building');
            advance(seconds);
            expect([power, combat.fires.count, ctx.particles.count, ctx.bodies.count]).toEqual([power, 0, 0, 0]);
        }
    }, 20000);

    test('a long fight does not push the corpses and wrecks of other modules off the ground', () => {
        const { combat, ctx, advance } = createCombat(() => ({ terrainType: TerrainType.Pavement }));
        const marks = spyOn(ctx.decals, 'add');
        for (let second = 0; second < 40; second++) {
            combat.fireAndReload({}, { weapon: WeaponClass.TankGun, byHand: false, ...PLACE, y: 60, dx: 1, dy: 0, dz: 0 }, 20, true);
            combat.explode(PLACE.x, PLACE.y, PLACE.z, 0.5, 'shell');
            for (let i = 0; i < 20; i++) {
                combat.impact(PLACE.x + i * 20, PLACE.y, PLACE.z, HitMaterial.Ground, 1, 0);
            }
            advance(1);
        }
        expect(marks.mock.calls.length).toBeGreaterThan(20);
        expect(marks.mock.calls.length).toBeLessThanOrEqual(ctx.quality.maxDecals * 0.1);
    });

    test('forgets projectiles that are gone', () => {
        const { combat, advance } = createCombat();
        let flying = true;
        for (let i = 0; i < 500; i++) {
            combat.flight.follow(Trail.Rocket, (target) => {
                Object.assign(target, PLACE);
                return flying;
            });
        }
        expect(combat.flight.count).toBeLessThanOrEqual(96);
        advance(0.1);
        expect(combat.flight.count).toBeGreaterThan(0);
        flying = false;
        advance(0.1);
        expect(combat.flight.count).toBe(0);
    });
});

describe('shots of a match', () => {
    const tankGun = createWeapon(rules, '105mm');
    const rifle = createWeapon(rules, 'M60');

    test('a tank shell flashes at the muzzle, explodes once and leaves one crater', () => {
        const { connect, fire, detonate, advance, blasts, terrain, ctx, combat } = createCombat();
        connect();
        const shell = fire(tankGun, createObject('vehicle', [1100, 0, 1100]), FAR);
        expect(ctx.particles.count).toBeGreaterThan(5);
        expect(combat.flight.count).toBe(1);
        advance(0.2);
        detonate(shell, FAR);
        expect(blasts).toEqual([expect.objectContaining({ ...FAR, kind: 'shell' })]);
        expect(terrain.craters).toHaveLength(1);
        advance(0.1);
        expect(combat.flight.count).toBe(0);
    });

    test('a shell that lost its height explodes on the ground', () => {
        const { connect, fire, detonate, blasts } = createCombat();
        connect();
        const shell = fire(tankGun, createObject('vehicle', [FAR.x, FAR.y, FAR.z]), FAR);
        detonate(shell, { ...FAR, y: NaN });
        expect(blasts).toEqual([expect.objectContaining(FAR)]);
    });

    test('the tank is loaded again shortly before its next shot, as long as it is there', () => {
        for (const survives of [true, false]) {
            const { connect, fire, advance, ctx } = createCombat();
            const reloads: boolean[] = [];
            ctx.signals.reload.on(({ heavy }) => reloads.push(heavy));
            connect();
            const tank = createObject('vehicle', [1100, 0, 1100]);
            fire(tankGun, tank, FAR);
            advance((tankGun.getCooldownTicks() / 30) * 0.7);
            expect(reloads).toEqual([]);
            tank.isSpawned = survives;
            advance((tankGun.getCooldownTicks() / 30) * 0.3);
            expect(reloads).toEqual(survives ? [true] : []);
        }
    });

    test('a rifleman throws brass and changes the magazine after eight shots', () => {
        const { connect, fire, advance, ctx } = createCombat();
        const reloads: boolean[] = [];
        ctx.signals.reload.on(({ heavy }) => reloads.push(heavy));
        connect();
        const soldier = createObject('infantry', [1100, 0, 1100]);
        fire(rifle, soldier, FAR);
        advance(0.2);
        expect(ctx.bodies.count).toBeGreaterThan(0);
        for (let i = 0; i < 7; i++) {
            fire(rifle, soldier, FAR);
        }
        advance(rifle.getCooldownTicks() / 30);
        expect(reloads).toEqual([false]);
    });

    test('bullets hit the ground without an explosion', () => {
        const { connect, fire, detonate, advance, blasts, terrain, ctx } = createCombat();
        connect();
        const bullet = fire(rifle, createObject('infantry', [1100, 0, 1100]), FAR);
        detonate(bullet, FAR);
        advance(0.3);
        expect(blasts).toEqual([]);
        expect(terrain.craters).toEqual([]);
        expect(terrain.scorches).toEqual([]);
        expect(ctx.particles.count).toBeGreaterThan(0);
    });

    test('a shot without any distance to fly explodes on the ground', () => {
        const { connect, fire, detonate, blasts, terrain } = createCombat();
        connect();
        detonate(fire(tankGun, createObject('vehicle', [FAR.x, 0, FAR.z]), FAR), { ...FAR, y: NaN });
        expect(blasts).toHaveLength(1);
        expect(blasts[0].y).toBe(0);
        expect(terrain.craters).toHaveLength(1);
    });

    test('a hit on a tank is seen on the side of the shooter and digs nothing', () => {
        const { connect, fire, detonate, blasts, terrain } = createCombat();
        connect();
        const victim = createObject('vehicle', [FAR.x, FAR.y, FAR.z]);
        detonate(fire(tankGun, createObject('vehicle', [1100, 0, 1100]), FAR, victim), FAR);
        expect(blasts).toHaveLength(1);
        expect(blasts[0].z).toBeLessThan(FAR.z);
        expect(blasts[0].y).toBeGreaterThan(FAR.y);
        expect(terrain.craters).toEqual([]);
    });

    test('a hit on a building is seen on its wall', () => {
        const { connect, fire, detonate, blasts, terrain, place, ctx } = createCombat();
        const house = createObject('building', [1408, 0, 1408], { rules: { armor: ArmorType.Steel, techLevel: 2 }, art: { height: 4 } } as object);
        place(house as unknown as GroundObject, [[5, 5]], true);
        connect();
        const centre = { x: 1408, y: 0, z: 1408 };
        detonate(fire(tankGun, createObject('vehicle', [1408, 0, 2400]), centre, house), centre);
        expect(blasts).toHaveLength(1);
        expect(ctx.ground.hasRoof(blasts[0].x, blasts[0].z)).toBe(false);
        expect(blasts[0].z).toBeGreaterThan(1408);
        expect(blasts[0].y).toBeGreaterThan(20);
        expect(terrain.craters).toEqual([]);
    });

    test('a garrison fires through the wall on the side of its target, or out of a window if the building is a model', () => {
        const house = createObject('building', [1408, 0, 1408], { garrisonTrait: {}, art: { height: 4 } } as object);
        const shoot = (goal: Point, locateMuzzle?: (shooter: object, muzzle: Point) => boolean) => {
            const { connect, fire, place, combat } = createCombat();
            const fired = spyOn(combat, 'fire');
            place(house as unknown as GroundObject, [[5, 5]], true);
            connect({ renderableManager: { getRenderableByGameObject: () => undefined, locateMuzzle } } as object);
            fire(rifle, house, goal);
            const [{ x, y, z, dx, dz }] = fired.mock.calls[0];
            return { x, y, z, dx, dz };
        };
        const wall = shoot({ x: 1408, y: 0, z: 2400 });
        expect(wall).toMatchObject({ x: 1408, dx: 0 });
        expect(wall.z).toBeWithin(1408 + 127, 1408 + 170);
        expect(wall.y).toBeGreaterThan(20);
        expect(shoot({ x: 400, y: 0, z: 1408 }).x).toBeWithin(1408 - 170, 1408 - 127);
        const seen: object[] = [];
        const window = shoot({ x: 1408, y: 0, z: 2400 }, (shooter, muzzle) => {
            seen.push(shooter);
            return !!Object.assign(muzzle, { x: 1380, y: 150, z: 1500 });
        });
        expect(window).toMatchObject({ x: 1380, y: 150, z: 1500 });
        expect(new Set(seen)).toEqual(new Set([house]));
    });

    test('the shot that brings a building down is seen on its wall as well, and so are those right after it', () => {
        const { connect, fire, detonate, advance, events, blasts, terrain, place } = createCombat();
        const centre = { x: 1408, y: 0, z: 1408 };
        const house = createObject('building', [1408, 0, 1408], { art: { height: 4 } } as object);
        const shoot = () => detonate(fire(tankGun, createObject('vehicle', [1408, 0, 2400]), centre, house), centre);
        place(house as unknown as GroundObject, [[5, 5]], true);
        connect();
        events.dispatch(new ObjectDestroyEvent(house as any, undefined, false));
        place(house as unknown as GroundObject, [[5, 5]], false);
        shoot();
        advance(0.2);
        shoot();
        expect(blasts.map(({ y, z }) => y > 20 && z > 1408 + 127)).toEqual([true, true]);
        expect(terrain.craters).toEqual([]);
        advance(0.4);
        shoot();
        expect(blasts[2]).toMatchObject(centre);
        expect(terrain.craters).toHaveLength(1);
    });

    describe('a rocket that comes down on a building like a plane', () => {
        const centre = { x: 1408, y: 0, z: 1408 };
        function land(weapon: ReturnType<typeof createWeapon>, isGameFirst: boolean) {
            const { connect, events, blasts, combat, place, ctx, advance } = createCombat();
            place(createObject('building', [1408, 0, 1408], { art: { height: 4 } } as object) as unknown as GroundObject, [[5, 5]], true);
            const explosions: ExplosionView = {};
            const shown: (Readonly<Point> | undefined)[] = [];
            const show = (event: MatchDetonation) => void shown.push(explosions.locate!(event));
            if (isGameFirst) {
                events.subscribe(EventType.WarheadDetonate, show);
            }
            connect({ explosions });
            if (!isGameFirst) {
                events.subscribe(EventType.WarheadDetonate, show);
            }
            events.dispatch(new WarheadDetonateEvent(weapon.warhead, centre as any, 'ANY', false) as any);
            expect(blasts).toHaveLength(1);
            const { x, y, z } = blasts[0];
            expect(shown).toMatchObject([{ x, y, z }]);
            const watchCloud = (seconds: number) => {
                const drawn = spyOn(combat['nuke']['batch'], 'add');
                drawn.mockClear();
                advance(seconds);
                return drawn.mock.calls;
            };
            return { height: y, roof: ctx.ground.roofY(1408, 1408), clouds: combat['nuke']['clouds'].map((cloud) => cloud['y']), watchCloud };
        }

        test('goes off on the roof, and so does the picture of the game, whoever hears of it first', () => {
            for (const isGameFirst of [true, false]) {
                const { height, roof } = land(tankGun, isGameFirst);
                expect(roof).toBeGreaterThan(100);
                expect(height).toBe(roof);
            }
        });

        test('a small mushroom cloud stands on the roof, that of a missile outlasts the building and stands on the ground', () => {
            const small = land(createWeapon(rules, 'TerrorBomb'), true);
            expect(small.clouds).toEqual([small.roof]);
            // Nothing is left of the house below these.
            for (const name of ['Demobomb', 'NukePayload']) {
                const large = land(createWeapon(rules, name), true);
                expect([name, large.height, large.clouds]).toEqual([name, 0, [0]]);
            }
        });

        test('the pressure wave of a small cloud begins on the roof and pours down to the ground', () => {
            const { roof, watchCloud } = land(createWeapon(rules, 'TerrorBomb'), true);
            const lowest = (seconds: number) => Math.min(...watchCloud(seconds).map(([, , , , y]) => y));
            // It has poured over the edge for one frame.
            expect(lowest(0.01)).toBeGreaterThan(roof - 45);
            expect(lowest(1)).toBeLessThan(60);
        });
    });

    describe('at a slim tower on a wide foundation', () => {
        const rocket = createWeapon(rules, 'Hellfire');
        const centre = TOWER.position;
        /** @returns Where the smoke ends, where it explodes and where the game shows its own explosion */
        function hitTower(weapon: ReturnType<typeof createWeapon>, height: number, isGameFirst: boolean) {
            const { connect, fire, detonate, advance, blasts, combat, events, place, ctx } = createCombat();
            const tower = createTower();
            place(tower as unknown as GroundObject, [[5, 5], [6, 5], [5, 6], [6, 6]], true);
            const explosions: ExplosionView = {};
            const shown: (Readonly<Point> | undefined)[] = [];
            const show = (event: MatchDetonation) => void shown.push(explosions.locate!(event));
            if (isGameFirst) {
                events.subscribe(EventType.WarheadDetonate, show);
            }
            connect({ explosions, imageFinder: { tryFind: () => createPictureFile() } });
            if (!isGameFirst) {
                events.subscribe(EventType.WarheadDetonate, show);
            }
            const shooter = createObject('vehicle', [centre.x + 1400, 0, centre.z]);
            const projectile = fire(weapon, shooter, centre, tower);
            for (let i = 1; i <= 14; i++) {
                const { worldPosition } = projectile.position;
                Object.assign(worldPosition, { x: centre.x + 1400 - 100 * i, y: height });
                advance(0.03);
            }
            const way = combat.flight.getWay(projectile);
            detonate(projectile, centre, undefined, 'XGRYMED1');
            advance(0.1);
            return { way, blasts, shown, ctx };
        }

        test('smoke, explosion and the picture of the game are in one place on the tower', () => {
            for (const isGameFirst of [true, false]) {
                const { way, blasts, shown } = hitTower(rocket, 420, isGameFirst);
                expect(way).toBeDefined();
                expect(blasts).toHaveLength(1);
                expect(shown).toHaveLength(1);
                const { x, y, z } = blasts[0];
                expect(shown[0]).toMatchObject({ x, y, z });
                const at = toScreen({ x, y, z });
                expect(Math.abs(at.x)).toBeLessThanOrEqual(TOWER.halfWidth);
                // The smoke came level from the right: the explosion is where it goes into the picture.
                const middle = toScreen({ ...centre, y: 420 });
                expect(Math.abs(at.y - (middle.y + at.x / 2))).toBeLessThan(2);
            }
        });

        test('a tank shell hits the tower too, and every shell another place', () => {
            const places = Array.from({ length: 5 }, () => hitTower(tankGun, 60, true).blasts[0]);
            for (const place of places) {
                const at = toScreen(place);
                expect(Math.abs(at.x)).toBeLessThanOrEqual(TOWER.halfWidth);
                expect(at.y).toBeGreaterThanOrEqual(TOWER.top);
                expect(at.y).toBeLessThanOrEqual(TOWER.bottom);
            }
        });
    });

    describe('in a crater', () => {
        const DEPTH = 90;
        /** @returns Where it explodes, and where the game shows its own explosion */
        function hit(weapon: ReturnType<typeof createWeapon>, { water = 0, height = 0, victim = undefined as ReturnType<typeof createObject> | undefined } = {}) {
            const { connect, fire, detonate, blasts, events, ctx } = createCombat();
            const explosions: ExplosionView = {};
            const shown: Readonly<Point>[] = [];
            connect({ explosions });
            events.subscribe(EventType.WarheadDetonate, (event: any) => void shown.push(explosions.locate!(event)!));
            ctx.ground.relief = () => -DEPTH;
            ctx.ground.pool = () => water;
            const at = { ...FAR, y: height };
            detonate(fire(weapon, createObject('vehicle', [1100, 0, 1100]), at, victim), at, undefined, 'XGRYMED1');
            return { blast: blasts[0], shown: shown[0] };
        }
        /** The same place on the screen, but in front of the pictures of the flat map. */
        const toFront = ({ x, z }: Point, depth: number) => ({ x: x + depth * SIGHT_WAY, y: 0, z: z + depth * SIGHT_WAY });

        test('a shell goes off at the bottom or on the water there, and the picture of the game is in the same place on the screen', () => {
            for (const victim of [undefined, createObject('infantry', [FAR.x, 0, FAR.z])]) {
                for (const [water, depth] of [[0, DEPTH], [40, DEPTH - 40]]) {
                    const { blast, shown } = hit(tankGun, { water, victim });
                    expect(blast).toMatchObject({ x: FAR.x, y: -depth, z: FAR.z });
                    expect(shown).toMatchObject(toFront(FAR, depth));
                }
            }
        });

        test('a tank is hit in the middle of its hull, also by the shell that destroys it', () => {
            const { blast, shown } = hit(tankGun, { victim: createObject('vehicle', [FAR.x, 0, FAR.z]) });
            expect(blast.y).toBe(34 - DEPTH);
            expect(shown).toMatchObject(toFront(blast as Point, DEPTH - 34));
        });

        test('the entities find out where the ground is seen, as long as the match goes on', () => {
            const { connect, ctx, system } = createCombat();
            const drawings: GroundView = {};
            connect({ renderableManager: drawings });
            expect(drawings.locateGround!(FAR)).toEqual(FAR);
            ctx.ground.relief = () => -DEPTH;
            expect(drawings.locateGround!(FAR)).toMatchObject(toFront(FAR, DEPTH));
            // On a bridge or in the air.
            const above = { ...FAR, y: 400 };
            expect(drawings.locateGround!(above)).toEqual(above);
            system.dispose();
            expect(drawings.locateGround).toBeUndefined();
        });

        test('a unit that blows itself up does it there too', () => {
            const { blast, shown } = hit(createWeapon(rules, 'Demobomb', WeaponType.DeathWeapon));
            expect(blast.y).toBe(-DEPTH);
            expect(shown).toMatchObject(toFront(FAR, DEPTH));
        });

        test('so does whatever nobody has fired, like the rocket of a V3 or burning debris', () => {
            const { connect, events, blasts, ctx } = createCombat();
            const explosions: ExplosionView = {};
            connect({ explosions });
            ctx.ground.relief = () => -DEPTH;
            const event: any = new WarheadDetonateEvent(tankGun.warhead, { ...FAR }, 'ANY', false);
            events.dispatch(event);
            expect(blasts[0]).toMatchObject({ ...FAR, y: -DEPTH });
            expect(explosions.locate!(event)).toMatchObject(toFront(FAR, DEPTH));
        });

        test('bullets strike the ground there, each in another place', () => {
            const places = Array.from({ length: 8 }, () => hit(rifle).shown);
            const middle = toFront(FAR, DEPTH);
            for (const { x, y, z } of places) {
                expect(y).toBe(0);
                expect(Math.max(Math.abs(x - middle.x), Math.abs(z - middle.z))).toBeLessThanOrEqual(32);
            }
            expect(new Set(places.map(({ x }) => x)).size).toBe(8);
        });

        test('what bursts in the air above it stays there', () => {
            const { blast, shown } = hit(tankGun, { height: 400 });
            expect(blast.y).toBe(400);
            expect(shown).toMatchObject({ ...FAR, y: 400 });
        });
    });

    test('energy weapons, tricks and bites are left to others', () => {
        const { connect, fire, detonate, blasts, ctx, combat } = createCombat();
        connect();
        const before = ctx.particles.count;
        for (const name of ['PrismShot', 'ElectricBolt', 'SonicZap', 'RadBeamWeapon', 'NeutronRifle', 'BadTeeth', 'SquidPunch', 'MindControl']) {
            detonate(fire(createWeapon(rules, name), createObject('vehicle', [1100, 0, 1100]), FAR), FAR);
        }
        expect(blasts).toEqual([]);
        expect(ctx.particles.count).toBe(before);
        expect(combat.flight.count).toBe(0);
    });

    test('knows which weapon caused which of several explosions inside each other', () => {
        const { connect, fire, events, blasts } = createCombat();
        connect();
        const shell = fire(createWeapon(rules, 'GrandCannonWeapon'), createObject('building', [1100, 0, 1100]), FAR);
        // Its damage blows up a truck next to the place of the hit, whose bomb is reported before the shell.
        const truck = createObject('vehicle', [1200, 0, 1900]);
        const bomb = createObject('projectile', [1200, 0, 1900], { fromWeapon: createWeapon(rules, 'Demobomb', WeaponType.DeathWeapon), fromObject: truck });
        Object.assign(shell, { isSpawned: false, position: { worldPosition: { ...FAR } } });
        for (const projectile of [shell, bomb]) {
            events.dispatch(new ObjectDestroyEvent(projectile, undefined, false));
        }
        for (const projectile of [bomb, shell]) {
            events.dispatch(new WarheadDetonateEvent(projectile.fromWeapon!.warhead, { ...projectile.position.worldPosition }, 'ANY', false));
        }
        expect(blasts.map(({ kind, x }) => [kind, x])).toEqual([['nuke', 1200], ['shell', FAR.x]]);
        expect(blasts[1].power).toBeCloseTo(1.2, 1);
    });

    test('does not mistake an explosion without a projectile for the one of a shell', () => {
        const cannon = createWeapon(rules, 'GrandCannonWeapon');
        const cases = [
            { at: PLACE, warhead: cannon.warhead },
            { at: FAR, warhead: tankGun.warhead },
        ];
        for (const { at, warhead } of cases) {
            const { connect, fire, events, blasts } = createCombat();
            connect();
            const shell = fire(cannon, createObject('building', [1100, 0, 1100]), FAR);
            Object.assign(shell, { isSpawned: false, position: { worldPosition: { ...FAR } } });
            events.dispatch(new ObjectDestroyEvent(shell, undefined, false));
            events.dispatch(new WarheadDetonateEvent(warhead, { ...at }, 'UNKNOWN', false));
            events.dispatch(new WarheadDetonateEvent(cannon.warhead, { ...FAR }, 'UNKNOWN', false));
            expect(blasts).toHaveLength(2);
            expect(blasts[0].power).not.toBeCloseTo(1.2, 1);
            expect(blasts[1].power).toBeCloseTo(1.2, 1);
        }
    });

    test('a bolt of the lightning storm is electric', () => {
        const { connect, events, blasts, terrain } = createCombat();
        connect();
        events.dispatch(new WarheadDetonateEvent(undefined, { ...PLACE }, undefined, true));
        expect(blasts).toEqual([expect.objectContaining({ kind: 'electric' })]);
        expect(terrain.craters).toEqual([]);
        expect(terrain.scorches).toHaveLength(1);
    });

    test('shows nothing in the shroud, but the ground remembers', () => {
        const { connect, fire, detonate, advance, blasts, terrain, ctx, shroud } = createCombat();
        connect();
        shroud.type = ShroudType.Unexplored;
        const tank = createObject('vehicle', [1100, 0, 1100]);
        const shell = fire(tankGun, tank, FAR);
        shell.position = { worldPosition: { x: 1100, y: 60, z: 1400 } };
        advance(0.2);
        detonate(shell, FAR);
        detonate(fire(rifle, createObject('infantry', [1100, 0, 1100]), FAR), FAR);
        advance(0.2);
        expect(blasts).toEqual([]);
        expect(ctx.particles.count).toBe(0);
        expect(ctx.bodies.count).toBe(0);
        expect(terrain.craters).toHaveLength(1);
    });

    test('does not give away cloaked and submerged shooters', () => {
        const { connect, fire, ctx } = createCombat();
        connect();
        fire(tankGun, createObject('vehicle', [1100, 0, 1100], { cloakableTrait: { isCloaked: () => true } }), FAR);
        fire(tankGun, createObject('vehicle', [1100, 0, 1100], { submergibleTrait: { isSubmerged: () => true } }), FAR);
        expect(ctx.particles.count).toBe(0);
    });

    test('nothing piles up while the browser does not draw the match', () => {
        const { connect, fire, detonate, blasts, terrain, ctx, game } = createCombat();
        connect();
        const tank = createObject('vehicle', [1100, 0, 1100]);
        game.currentTick += 100;
        for (let i = 0; i < 500; i++) {
            game.currentTick++;
            detonate(fire(tankGun, tank, FAR), FAR);
        }
        expect(blasts).toEqual([]);
        expect(ctx.particles.count).toBe(0);
        expect(terrain.craters).toHaveLength(500);
    });

    test('gets along with objects and weapons that lack almost everything', () => {
        const { connect, fire, detonate, events, advance } = createCombat();
        connect();
        const bare = { rules: {}, getCooldownTicks: () => 0, hasBurstsLeft: () => false } as any;
        const shooter = createObject('vehicle', [1100, 0, 1100], { rules: undefined });
        detonate(fire(bare, shooter, FAR), FAR);
        detonate(fire(bare, shooter, { x: -5000, y: 0, z: 90000 }), { x: -5000, y: 0, z: 90000 }, { rules: { animList: [] } });
        detonate(fire(tankGun, shooter, FAR, createObject('building', [FAR.x, 0, FAR.z], { rules: undefined })), FAR);
        events.dispatch({ type: EventType.WeaponFire, weapon: bare, gameObject: shooter });
        events.dispatch(new WarheadDetonateEvent(undefined, { ...FAR }, undefined, false));
        events.dispatch(new WarheadDetonateEvent({ rules: {} }, { ...FAR }, 'UNKNOWN', false));
        advance(1);
    });

    test('is silent after the end of the match', () => {
        const { connect, fire, detonate, system, terrain, ctx, events } = createCombat();
        connect();
        const shell = fire(tankGun, createObject('vehicle', [1100, 0, 1100]), FAR);
        system.dispose();
        const { count } = ctx.particles;
        detonate(shell, FAR);
        fire(tankGun, createObject('vehicle', [1100, 0, 1100]), FAR);
        events.dispatch(new WarheadDetonateEvent(undefined, { ...PLACE }, undefined, true));
        expect(ctx.particles.count).toBe(count);
        expect(terrain.craters).toEqual([]);
    });

    test('is silent after it was switched off, while the other modules go on', () => {
        const { combat, ctx, terrain } = createCombat();
        combat.dispose();
        ctx.signals.blast.emit({ ...PLACE, power: 1, kind: 'shell' });
        expect(ctx.particles.count).toBe(0);
        expect(terrain.craters).toEqual([]);
    });
});
