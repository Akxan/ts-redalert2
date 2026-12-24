import { afterEach, describe, expect, test } from 'bun:test';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { ArmorType } from '@/game/type/ArmorType';
import { Fluid } from '@/engine/vfx/core/Terrain';
import type { Signal } from '@/engine/vfx/core/Signal';
import { isFlat, MarkKind, Part, type HitMark } from '@/engine/vfx/hits/HitState';
import { HitSource } from '@/engine/vfx/hits/HitSource';
import type { HitParticles } from '@/engine/vfx/hits/HitParticles';
import { PowerFlicker } from '@/engine/vfx/life/PowerFlicker';
import { createHitScene, createHouse, createSoldier, createTank, createWall, PICTURES } from './hitFixture';
import { expectNoErrors, restoreQuality } from './wreckFixture';

afterEach(() => {
    expectNoErrors();
    restoreQuality();
});
type Scene = ReturnType<typeof createHitScene>;
const listen = <T>(signal: Signal<T>) => {
    const heard: T[] = [];
    signal.on((event) => void heard.push({ ...event }));
    return heard;
};
/** Everything that was thrown into the air during some seconds. */
const countThrown = ({ ctx, run }: Scene, seconds: number) => {
    let count = 0;
    const { spawn } = ctx.particles;
    ctx.particles.spawn = (...args: Parameters<typeof spawn>) => {
        count++;
        return spawn.apply(ctx.particles, args);
    };
    run(seconds);
    ctx.particles.spawn = spawn;
    return count;
};
const onHull = (kind: MarkKind): Omit<HitMark, 'born'> => ({ part: Part.Body, x: 0, y: 40, z: 40, nx: 0, ny: 0, nz: 1, kind, size: 1, turn: 0, heat: 0, seed: 3 });
const onWall = (kind: MarkKind): Omit<HitMark, 'born'> => ({ ...onHull(kind), x: 250, y: 150, z: 512 });

describe('a damaged vehicle', () => {
    test('shows nothing as long as it is healthy, and more and more the worse it gets', () => {
        const [fine, worn, dying] = [100, 60, 8].map((health) => {
            const tank = createTank(12, 12, { healthTrait: { health }, isMoving: true });
            return countThrown(createHitScene([tank]), 8);
        });
        expect(fine).toBe(0);
        expect(worn).toBeGreaterThan(3);
        expect(dying).toBeGreaterThan(worn);
    });

    test('groans only just before the end', () => {
        const [damaged, dying] = [40, 10].map((health) => {
            const scene = createHitScene([createTank(12, 12, { healthTrait: { health } })]);
            const heard = listen(scene.ctx.signals.creak);
            scene.run(30);
            return heard.length;
        });
        expect(damaged).toBe(0);
        expect(dying).toBeWithin(1, 20);
    });

    test('runs unevenly on its tracks, a ship lies deeper and over to one side', () => {
        const tank = createTank(12, 12, { healthTrait: { health: 20 }, isMoving: true });
        const ship = createTank(13, 13, { healthTrait: { health: 20 }, zone: ZoneType.Water, rules: { strength: 600, naval: true } });
        const { motion, run } = createHitScene([tank, ship]);
        const listed = new Map<object, { front: number; right: number; depth: number }[]>([[tank, []], [ship, []]]);
        motion.list = (unit, front, right, depth) => void listed.get(unit)!.push({ front, right, depth });
        run(2);
        const fronts = listed.get(tank)!.map(({ front }) => front);
        expect(Math.max(...fronts)).toBeGreaterThan(0.005);
        expect(Math.min(...fronts)).toBeLessThan(-0.005);
        const places = listed.get(ship)!;
        expect(places[0].depth).toBeGreaterThan(5);
        expect(Math.abs(places[0].right)).toBeGreaterThan(0.03);
        expect(places.every((place) => place.right === places[0].right)).toBe(true);
    });

    test('loses oil out of a torn tank for a while and leaves a puddle where it stands', () => {
        const tank = createTank();
        const { hits, ctx, run } = createHitScene([tank]);
        const spilled: Fluid[] = [];
        ctx.terrain.spill = (fluid) => void spilled.push(fluid);
        hits.state.mark(tank, onHull(MarkKind.Leak));
        run(20);
        const early = spilled.length;
        expect(early).toBeGreaterThan(0);
        expect(new Set(spilled)).toEqual(new Set([Fluid.Oil]));
        run(60);
        const late = spilled.length;
        run(20);
        expect(spilled.length).toBe(late);
    });
});

test('lightning lets the lamps at the front of a vehicle flicker for a while', () => {
    const tank = createTank();
    const { ctx, hits, strike, run } = createHitScene([tank]);
    strike(tank, HitSource.Tesla, 0.5);
    run(0.3);
    const lamp = ((hits as any).hulls.tools.types as HitParticles).star[0];
    const places: number[] = [];
    const { spawn } = ctx.particles;
    ctx.particles.spawn = (...args: Parameters<typeof spawn>) => {
        if (args[0] === lamp) {
            places.push(args[3] - tank.position.worldPosition.z);
        }
        return spawn.apply(ctx.particles, args);
    };
    run(1.5);
    expect(places.length).toBeGreaterThan(3);
    // Its nose points to -z.
    expect(Math.max(...places)).toBeLessThan(0);
    run(1);
    const count = places.length;
    run(2);
    expect(places).toHaveLength(count);
});

describe('a damaged building', () => {
    test('has loose ends at its breaches, but no curtains if it is made of steel', () => {
        const kinds = (more: Record<string, unknown>) => {
            const found = new Set<MarkKind>();
            for (let i = 0; i < 6; i++) {
                const house = createHouse(12, 12, { ...more, healthTrait: { health: 30 } });
                const { ctx, hits, run, strike, getMarks } = createHitScene([house]);
                (ctx.random as any).state = 77 + i;
                hits.state.open(house).health = 30;
                for (let n = 0; n < 8; n++) {
                    strike(house, HitSource.Rocket, 1);
                    run(0.05);
                }
                getMarks(house).filter((mark) => !isFlat(mark)).forEach(({ kind }) => found.add(kind));
            }
            return found;
        };
        expect(kinds({})).toEqual(new Set([MarkKind.Cable, MarkKind.Cloth, MarkKind.Leak]));
        expect(kinds({ rules: { strength: 750, armor: ArmorType.Steel } })).toEqual(new Set([MarkKind.Cable, MarkKind.Leak]));
    });

    test('burns, smokes and crumbles only when it is badly damaged', () => {
        const [fine, damaged, dying] = [90, 40, 10].map((health) => {
            const house = createHouse(12, 12, { healthTrait: { health } });
            const scene = createHitScene([house]);
            [1, 2, 3].forEach((seed) => scene.hits.state.mark(house, { ...onWall(MarkKind.Hole), seed }));
            return countThrown(scene, 10);
        });
        expect(fine).toBeLessThan(damaged);
        expect(damaged).toBeLessThan(dying);
    });

    test('loses parts of its roof only to a heavy blow, a wall has none', () => {
        const slide = (target: ReturnType<typeof createHouse>, push: number) => {
            const { ctx, hits } = createHitScene([target]);
            (hits as any).walls.shake(target, push);
            return ctx.bodies.count;
        };
        expect(slide(createHouse(), 0.6)).toBe(0);
        expect(slide(createHouse(), 1.6)).toBeWithin(1, 7);
        expect(slide(createWall(0, 100), 1.6)).toBe(0);
    });

    test('lets water run out of a burst pipe until it is shut off', () => {
        const house = createHouse();
        const scene = createHitScene([house]);
        const spilled: Fluid[] = [];
        scene.ctx.terrain.spill = (fluid) => void spilled.push(fluid);
        scene.hits.state.mark(house, onWall(MarkKind.Leak));
        expect(countThrown(scene, 5)).toBeGreaterThan(40);
        scene.run(40);
        expect(spilled.length).toBeGreaterThan(2);
        expect(countThrown(scene, 5)).toBe(0);
    });

    test('spills what it is full of', () => {
        const spill = (rules: Record<string, unknown>) => {
            const house = createHouse(12, 12, { rules: { strength: 750, ...rules } });
            const scene = createHitScene([house]);
            const spilled = new Set<Fluid>();
            scene.ctx.terrain.spill = (fluid) => void spilled.add(fluid);
            scene.hits.state.mark(house, onWall(MarkKind.Leak));
            scene.run(30);
            return [...spilled];
        };
        expect(spill({ produceCashAmount: 20 })).toEqual([Fluid.Oil]);
        expect(spill({})).toEqual([Fluid.Water]);
        expect(spill({ armor: ArmorType.Steel })).toEqual([]);
    });

    test('is mended step by step: dust, welding and a scaffold for a moment', () => {
        const house = createHouse(12, 12, { healthTrait: { health: 20 } });
        const scene = createHitScene([house]);
        const heard = listen(scene.ctx.signals.mend);
        const before = scene.getMarks(house).length;
        expect(before).toBeGreaterThan(3);
        house.healthTrait!.health = 60;
        scene.run(0.1);
        const state = scene.hits.state.find(house)!;
        expect(scene.getMarks(house).length).toBeWithin(1, before);
        expect(heard.length).toBeWithin(1, 3);
        expect(state.repair).toBeDefined();
        scene.run(2);
        expect(state.repair).toBeUndefined();
    });

    test('hit by lightning lets the lights around it flicker', () => {
        const house = createHouse();
        const { ctx, strike, run } = createHitScene([house]);
        const heard = listen(ctx.signals.surge);
        strike(house, HitSource.Tesla, 0.6);
        run(0.3);
        expect(heard.length).toBeGreaterThan(0);
        expect(heard[0].radius).toBeGreaterThan(500);
    });
});

test('current from outside makes a light stutter and leaves it on', () => {
    const light = new PowerFlicker();
    light.update(true, 0.02);
    expect(light.level).toBe(1);
    light.shock(1);
    const levels = Array.from({ length: 50 }, () => {
        light.update(true, 0.02);
        return light.level;
    });
    expect(Math.min(...levels)).toBeLessThan(0.5);
    expect(Math.max(...levels)).toBeGreaterThan(0.5);
    light.update(true, 0.5);
    light.update(true, 0.02);
    expect(light.level).toBe(1);
});

describe('wounds of a soldier', () => {
    test('stay on him, a few at most, and only with gore', () => {
        const soldier = createSoldier(12, 12, { healthTrait: { health: 60 } });
        const { hits, strike, run, getMarks, countDots, system } = createHitScene([soldier]);
        hits.state.open(soldier).health = 60;
        for (let i = 0; i < 9; i++) {
            strike(soldier, HitSource.Rifle, 0.6, { dx: -1, dz: 0 });
            run(1.5);
        }
        expect(getMarks(soldier).length).toBeWithin(1, 5);
        expect(countDots()).toBeGreaterThan(0);
        system.ctx.source.settings.gore.value = false;
        run(0.1);
        expect(countDots()).toBe(0);
    });

    test('come from one hard hit or from many light ones', () => {
        const [shot, grazed] = [createSoldier(), createSoldier(13, 12)];
        const { strike, getMarks } = createHitScene([shot, grazed]);
        strike(shot, HitSource.Sniper, 0.9);
        expect(getMarks(shot)).toHaveLength(1);
        const counts = [91, 82, 73, 64, 55].map((health) => {
            const before = grazed.healthTrait!.health;
            grazed.healthTrait!.health = health;
            strike(grazed, HitSource.Rifle, 0.3, { before });
            return getMarks(grazed).length;
        });
        expect(counts).toEqual([0, 0, 1, 1, 2]);
    });

    test('are there as well if nobody has seen how he got them, but not on a machine', () => {
        const hurt = createSoldier(12, 12, { healthTrait: { health: 30 } });
        const robot = createSoldier(13, 13, { healthTrait: { health: 30 }, rules: { strength: 125, ini: { getBool: (key: string) => key === 'Cyborg' } } });
        const { getMarks } = createHitScene([hurt, robot]);
        expect(getMarks(hurt).length).toBeGreaterThan(0);
        expect(getMarks(robot)).toHaveLength(0);
    });
});

describe('blood', () => {
    const count = (marks: readonly HitMark[]) => marks.filter(({ kind }) => kind === MarkKind.Blood).length;
    /** Somebody south of a house who is hit from the front and from the side, comrades and a tank around him. */
    const createCrowd = () => {
        const house = createHouse(12, 12);
        const hurt = createSoldier(12.3, 13.4, { healthTrait: { health: 90 } });
        const [behind, before, tank] = [createSoldier(11.7, 13.4), createSoldier(12.9, 13.4), createTank(12.3, 14.4)];
        return { house, hurt, behind, before, tank, ...createHitScene([house, hurt, behind, before, tank]) };
    };
    test('of a soldier lands on what stands behind him along the shot, and only there', () => {
        const { house, hurt, behind, before, tank, strike, getMarks } = createCrowd();
        strike(hurt, HitSource.Autocannon, 0.8, { dx: 0, dz: -1 });
        expect([house, behind, before, tank].map((one) => count(getMarks(one)))).toEqual([1, 0, 0, 0]);
        strike(hurt, HitSource.Autocannon, 0.8, { dx: -1, dz: 0 });
        expect([house, behind, before, tank].map((one) => count(getMarks(one)))).toEqual([1, 1, 0, 0]);
        strike(hurt, HitSource.Autocannon, 0.8, { dx: 0, dz: 1 });
        expect(count(getMarks(tank))).toBe(1);
        strike(hurt, HitSource.Rifle, 0.2, { dx: 0, dz: 1 });
        expect(count(getMarks(tank))).toBe(1);
    });

    test('also flies if the hit has killed him, dries up after a while and is gone without gore', () => {
        const { house, hurt, strike, run, getMarks, system } = createCrowd();
        const { gore } = system.ctx.source.settings;
        strike(hurt, HitSource.MachineGun, 1, { health: 0 });
        expect(count(getMarks(house))).toBe(1);
        run(80);
        expect(count(getMarks(house))).toBe(0);
        strike(hurt, HitSource.MachineGun, 1);
        expect(count(getMarks(house))).toBe(1);
        gore.value = false;
        expect(count(getMarks(house))).toBe(0);
        strike(hurt, HitSource.MachineGun, 1);
        expect(count(getMarks(house))).toBe(0);
    });

    test('stays on the front of a vehicle that has run over somebody', () => {
        const tank = createTank(12, 12, { direction: 180 });
        const { hits, getMarks } = createHitScene([tank]);
        hits.smear(tank);
        const marks = getMarks(tank);
        expect(count(marks)).toBeGreaterThan(1);
        expect(marks.every(({ nx }) => nx >= 0)).toBe(true);
    });
});

describe('a wall that a player has built', () => {
    test('keeps its marks although it is slim and low', () => {
        const wall = createWall(0, 100);
        const { strike, run, getMarks } = createHitScene([wall]);
        const ways = [[0, -1], [-1, 0], [0, 1], [1, 0]];
        ways.forEach(([dx, dz]) => {
            strike(wall, HitSource.Shell, 0.5, { dx, dz });
            run(0.1);
        });
        const marks = getMarks(wall);
        expect(marks.length).toBeGreaterThanOrEqual(ways.length);
        expect(marks.every(({ y }) => y > 0)).toBe(true);
    });

    test('is read from the picture for the way in which it is joined, whole or damaged', () => {
        const { read } = PICTURES.wall;
        for (const [wall, picture] of [[createWall(5, 100), 5], [createWall(5, 40), 21]] as const) {
            read.length = 0;
            const { strike, run } = createHitScene([wall]);
            strike(wall, HitSource.Shell, 0.5);
            run(0.1);
            expect(new Set(read)).toEqual(new Set([picture]));
        }
    });
});

describe('a hit that does nothing', () => {
    test('looks like what has hit: bullets fly on, a flame leaves nothing, lightning runs off', () => {
        const count = (source: HitSource) => {
            const tank = createTank();
            const { ctx, hits, strike, run, getMarks } = createHitScene([tank]);
            const { ricochet, crackle } = (hits as any).hulls.tools.types as HitParticles;
            const thrown = { ricochet: 0, crackle: 0, all: 0 };
            const { spawn } = ctx.particles;
            ctx.particles.spawn = (type, ...args) => {
                thrown.ricochet += type === ricochet ? 1 : 0;
                thrown.crackle += type === crackle ? 1 : 0;
                thrown.all++;
                return spawn.call(ctx.particles, type, ...args);
            };
            strike(tank, source, 0.5, { isBlocked: true });
            run(0.03);
            expect(getMarks(tank)).toHaveLength(0);
            return thrown;
        };
        expect(count(HitSource.Shell).ricochet).toBe(2);
        expect(count(HitSource.Rifle).ricochet).toBeGreaterThan(0);
        expect(count(HitSource.Rocket)).toMatchObject({ ricochet: 0, crackle: 0 });
        expect(count(HitSource.Tesla)).toMatchObject({ ricochet: 0 });
        expect(count(HitSource.Tesla).crackle).toBeGreaterThan(0);
        expect(count(HitSource.Flame).all).toBe(0);
    });
});

describe('walls, fences and bridges of the map', () => {
    const createFence = (more: Record<string, unknown> = {}) => Object.assign(createHouse(12, 12), {
        isBuilding: () => false, isOverlay: () => true, art: { imageName: 'wall', isVoxel: false }, rules: { strength: 300, wall: true }, ...more,
    });
    test('lose pieces, more of them for a heavy hit, and none if the weapon can do nothing', () => {
        const [blocked, graze, heavy] = [{ force: 0.6, isBlocked: true }, { force: 0.1 }, { force: 1 }].map(({ force, ...more }) => {
            const wall = createFence();
            const { ctx, strike, run } = createHitScene([wall]);
            const heard = listen(ctx.signals.strike);
            strike(wall, HitSource.Shell, force, more);
            run(0.05);
            expect(heard).toHaveLength(1);
            return ctx.bodies.count;
        });
        expect(blocked).toBe(0);
        expect(graze).toBe(0);
        expect(heavy).toBeGreaterThan(1);
    });

    test('are not remembered, the match changes their picture itself', () => {
        const wall = createFence();
        const { hits, strike } = createHitScene([wall]);
        strike(wall, HitSource.Shell, 1);
        expect(hits.state.size).toBe(0);
    });
});

test('creatures without a model bleed, machines spark', () => {
    const [squid, mech] = [true, false].map((organic) => createTank(12, 12, { art: { imageName: 'squid', isVoxel: false }, rules: { strength: 200, organic } }));
    for (const [unit, material] of [[squid, 'flesh'], [mech, 'metal']] as const) {
        const { ctx, strike, run } = createHitScene([unit]);
        const heard = listen(ctx.signals.strike);
        const before = ctx.particles.count;
        strike(unit, HitSource.Shell, 0.8);
        run(0.05);
        expect(heard.map((event) => event.material)).toEqual([material]);
        expect(ctx.particles.count).toBeGreaterThan(before);
    }
});
