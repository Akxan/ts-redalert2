import { afterEach, describe, expect, test } from 'bun:test';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { SpeedType } from '@/game/type/SpeedType';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { findCause, type Cause } from '@/engine/vfx/wreck/death/blow';
import { ACTS, type Fate } from '@/engine/vfx/wreck/death/machine/acts';
import { getChances, type Build, type Load } from '@/engine/vfx/wreck/death/machine/fates';
import { Variety } from '@/engine/vfx/wreck/death/Variety';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const CAUSES: Cause[] = ['shell', 'bomb', 'bullets', 'laser', 'tesla', 'fire', 'toxic', 'sonic', 'claws', 'nuke'];
const FATES = Object.keys(ACTS) as Fate[];
const createTank = (rx = 12.5, ry = 12.5, extra: Record<string, unknown> = {}) => createObject('Vehicle', rx, ry, {
    name: 'HTNK', turretTrait: { facing: 40 }, rules: { strength: 400, speedType: SpeedType.Track }, armedTrait: { primaryWeapon: { rules: {} } }, ...extra,
});
/** Lets the next deaths end in this way. */
const force = (module: any, fate: Fate) => module.vehicles.fates.choose = () => fate;
const countTaken = (tools: any) => [...tools.solids.palette.rows.values()].reduce((sum: number, row: any) => sum + row.users, 0);

describe('the way to die', () => {
    test('differs again and again for one type and one weapon', () => {
        for (const cause of CAUSES) {
            for (let seed = 1; seed < 40; seed++) {
                const variety = new Variety<Fate>(new VfxRandom(seed));
                const seen = Array.from({ length: 10 }, () => variety.choose('HTNK', getChances(cause, 'tank', 'ammunition'))!);
                expect(new Set(seen).size).toBeGreaterThanOrEqual(5);
                expect(seen.some((fate, i) => i > 0 && fate === seen[i - 1])).toBe(false);
            }
        }
    });

    test('is one of those that are possible', () => {
        const variety = new Variety<'a' | 'b' | 'c'>(new VfxRandom(5));
        for (let i = 0; i < 40; i++) {
            expect(['a', 'c']).toContain(variety.choose('x', { a: 1, b: 0, c: 0.01 })!);
        }
        expect(variety.choose('x', {})).toBeUndefined();
        expect(variety.choose('x', { b: 1 })).toBe('b');
    });

    test('follows the weapon, the vehicle and its load', () => {
        const share = (fate: Fate, cause: Cause, build: Build = 'tank', load: Load = 'none') => {
            const chances = getChances(cause, build, load);
            return (chances[fate] ?? 0) / Object.values(chances).reduce((sum, value) => sum + value, 0);
        };
        expect(share('cut', 'laser')).toBeGreaterThan(0.4);
        expect(share('cut', 'shell')).toBe(0);
        expect(share('shortCircuit', 'tesla')).toBeGreaterThan(0.4);
        expect(share('melt', 'toxic')).toBeGreaterThan(0.4);
        expect(share('loseTrack', 'shell', 'truck')).toBe(0);
        expect(share('loseWheels', 'shell', 'truck')).toBeGreaterThan(0.1);
        expect(share('turnOver', 'shell', 'car')).toBeGreaterThan(share('turnOver', 'shell'));
        for (const cause of CAUSES) {
            expect(share('loseWheels', cause, 'hover') + share('loseTrack', cause, 'hover')).toBe(0);
        }
        expect(share('fireball', 'shell', 'truck', 'fuel')).toBeGreaterThan(0.4);
        expect(share('shortCircuit', 'shell', 'tank', 'charge')).toBeGreaterThan(0.1);
    });

    test('remembers a limited number of types', () => {
        const variety = new Variety<'a' | 'b'>(new VfxRandom(5));
        for (let i = 0; i < 500; i++) {
            variety.choose('type' + i, { a: 1, b: 1 });
        }
        expect((variety as any).last.size).toBeLessThanOrEqual(80);
    });
});

describe('the cause', () => {
    test('is read from the weapon', () => {
        const cause = (rules: object, warhead: object = {}, isFromAbove = false) => findCause({ rules, warhead: { rules: warhead } }, isFromAbove);
        expect(cause({ isLaser: true, damage: 100 })).toBe('laser');
        expect(cause({ isElectricBolt: true })).toBe('tesla');
        expect(cause({}, { infDeath: InfDeathType.Electro })).toBe('tesla');
        expect(cause({ isRadBeam: true })).toBe('toxic');
        expect(cause({ isSonic: true })).toBe('sonic');
        expect(cause({}, { parasite: true })).toBe('claws');
        expect(cause({ damage: 30 }, { infDeath: InfDeathType.Fire })).toBe('fire');
        expect(cause({ damage: 90 })).toBe('shell');
        expect(cause({ damage: 15 }, { bullets: true })).toBe('bullets');
        expect(cause({ damage: 250 })).toBe('bomb');
        expect(cause({ damage: 60 }, {}, true)).toBe('bomb');
        expect(cause({ damage: 600 }, { infDeath: InfDeathType.Nuke })).toBe('nuke');
        expect(findCause(undefined, false)).toBe('shell');
    });
});

describe('every way to die', () => {
    test('works for all vehicles and leaves nothing for ever', () => {
        const vehicles = [
            { turretTrait: { facing: 200 } }, { turretTrait: undefined }, { rules: { strength: 80, speedType: SpeedType.Wheel }, turretTrait: undefined },
            { moveTrait: { velocity: { x: 8, y: 0, z: -5 } }, harvesterTrait: { ore: 20, gems: 0 }, rules: { strength: 1000, storage: 20, speedType: SpeedType.Track } },
        ];
        for (const fate of FATES) {
            const { module, kill, run, tools, count } = createWreckScene({ hasTerrain: true, seed: 77 });
            force(module, fate);
            vehicles.forEach((extra, i) => kill(createTank(9 + i * 2, 12, { direction: 70 * i, ...extra })));
            expect(tools.solids.count).toBeGreaterThanOrEqual(4);
            run(4);
            expectNoErrors();
            expect(tools.solids.count).toBeGreaterThan(0);
            for (const { body } of tools.solids.pieces) {
                expect([body.x, body.y, body.z, ...body.rotation].every(Number.isFinite)).toBe(true);
                expect(Math.abs(body.x - 12 * TILE)).toBeLessThan(8 * TILE);
            }
            run(56, 20);
            expect([fate, tools.solids.count, tools.ribbons.count, tools.crew.count, tools.schedule.count, countTaken(tools)]).toEqual([fate, 0, 0, 0, 0, 0]);
            expect(count().bodies).toBe(0);
        }
    });

    test('blows up near the vehicle, but not twice for one that explodes by itself', () => {
        for (const fate of FATES) {
            const { module, kill, listen, ctx, run } = createWreckScene();
            const blasts = listen<Blast>(ctx.signals.blast);
            force(module, fate);
            kill(createTank(12.5, 12.5, { explodes: true, rules: { strength: 300, deathWeapon: 'Demobomb', speedType: SpeedType.Wheel } }));
            expect(blasts).toEqual([]);
            kill(createTank());
            run(4);
            expect([fate, blasts.length > 0]).toEqual([fate, true]);
            expect(blasts.every(({ x, z }) => Math.hypot(x - 12.5 * TILE, z - 12.5 * TILE) < 1.6 * TILE)).toBe(true);
        }
    });

    test('comes to an end on slopes, beside water and next to houses', () => {
        for (const fate of FATES) {
            const { module, kill, run, tools } = createWreckScene({
                spec: (rx, ry) => ({ rampType: rx === 12 ? 1 : 0, terrainType: ry > 13 ? TerrainType.Water : TerrainType.Clear }),
            });
            force(module, fate);
            kill(createTank(12.5, 13.5));
            kill(createTank(12.5, 11.5, { direction: 200 }));
            run(60, 20);
            expect([fate, tools.solids.count, countTaken(tools)]).toEqual([fate, 0, 0]);
        }
    });
});

describe('what comes off', () => {
    test('are tracks of tanks and wheels of trucks, but not twice and nothing of what hovers', () => {
        // The hull of the test touches the ground along its whole length.
        const lose = (rules: object, extra = {}) => {
            const { module, kill, run, tools } = createWreckScene();
            const seen = { ribbons: 0, wheels: 0 };
            for (let i = 0; i < 6; i++) {
                force(module, 'burst');
                kill(createTank(9 + i, 12, { rules: { strength: 400, ...rules }, ...extra }));
                seen.ribbons += tools.ribbons.count;
                seen.wheels += tools.wheels.count;
                run(0.1);
            }
            return [seen.ribbons > 0, seen.wheels > 0];
        };
        expect(lose({ speedType: SpeedType.Track })).toEqual([true, true]);
        expect(lose({ speedType: SpeedType.Wheel })).toEqual([false, true]);
        expect(lose({ speedType: SpeedType.Wheel, debrisTypes: ['TIRE'], maxDebris: 4 })).toEqual([false, false]);
        expect(lose({ speedType: SpeedType.Hover })).toEqual([false, false]);
    });

    test('is ore where the harvester goes, but not in water', () => {
        const spill = (ore: number, terrainType = TerrainType.Clear, gems = 0) => {
            const { module, kill, run, ctx, tools } = createWreckScene({ spec: (rx) => ({ terrainType: rx > 13 ? terrainType : TerrainType.Clear }) });
            const places: number[] = [];
            const { add } = ctx.decals;
            ctx.decals.add = (mark: any) => {
                if (mark.sprite === (gems ? tools.machine.gems : tools.machine.ore)) {
                    places.push(mark.x);
                }
                return add.call(ctx.decals, mark);
            };
            force(module, 'burnOut');
            // It drives to the east.
            kill(createTank(12.5, 12.5, { direction: 270, moveTrait: { velocity: { x: 14, y: 0, z: 0 } }, harvesterTrait: { ore, gems }, rules: { strength: 1000, storage: 20, speedType: SpeedType.Track } }));
            run(3);
            return places;
        };
        const places = spill(20);
        expect(places.length).toBeGreaterThan(5);
        expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(TILE);
        expect(spill(4).length).toBeLessThan(places.length);
        expect(spill(0)).toEqual([]);
        expect(spill(0, TerrainType.Clear, 20).length).toBeGreaterThan(5);
        expect(Math.max(...spill(20, TerrainType.Water))).toBeLessThan(14 * TILE);
    });
});

describe('limits of the wrecks', () => {
    test('hold for each quality level', () => {
        for (const [tier, limit] of [[EffectsQuality.Low, 18], [EffectsQuality.Medium, 60], [EffectsQuality.High, 130]] as [QualityTier, number][]) {
            const { kill, run, tools, system } = createWreckScene({ tier });
            for (let i = 0; i < 80; i++) {
                kill(createTank(9 + (i % 7), 9 + (i % 5)));
                run(0.05);
                expect(tools.solids.count).toBeLessThanOrEqual(limit);
            }
            run(3);
            system.dispose();
            expect(countTaken(tools)).toBe(0);
        }
    });

    test('weak devices blow vehicles up in one go', () => {
        const { kill, listen, ctx, tools } = createWreckScene({ tier: EffectsQuality.Minimal });
        const blasts = listen<Blast>(ctx.signals.blast);
        kill(createTank());
        expect(tools.solids.count).toBe(0);
        expect(blasts).toHaveLength(1);
    });

    test('nobody gets out in flames when that is switched off', () => {
        for (const isOn of [true, false]) {
            const { ctx, kill, module, run, tools } = createWreckScene();
            ctx.source.settings.gore.value = isOn;
            force(module, 'burnOut');
            let most = 0;
            for (let i = 0; i < 6; i++) {
                kill(createTank(9 + i, 12));
            }
            for (let i = 0; i < 20; i++) {
                run(0.1);
                most = Math.max(most, tools.crew.count);
            }
            expect(most > 0).toBe(isOn);
        }
    });
});
