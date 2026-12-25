import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import { BuildStatus } from '@/game/gameobject/Building';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { MarkKind, Part, Reaction } from '@/engine/vfx/hits/HitState';
import { HitSource } from '@/engine/vfx/hits/HitSource';
import { setHeight } from '@/engine/vfx/motion/Motion';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createHitScene, createHouse, createSoldier, createTank } from './hitFixture';
import { expectNoErrors, restoreQuality } from './wreckFixture';

afterEach(() => {
    expectNoErrors();
    restoreQuality();
});
const SOURCES = Object.values(HitSource).filter((source): source is HitSource => typeof source === 'number');

describe('hits on vehicles', () => {
    test('leave a mark on the side that was hit and turn with the hull', () => {
        const tank = createTank();
        const { hits, strike, run, getMarks, countDots, drawn } = createHitScene([tank]);
        // Its nose points to -z, the shot flies to +x: it comes from the left.
        strike(tank, HitSource.Shell, 0.9, { dx: 1, dz: 0 });
        run(0.2);
        const hole = getMarks(tank).find(({ kind }) => kind >= MarkKind.Hole)!;
        expect(hole.nz).toBeLessThanOrEqual(0);
        expect(hole.z).toBeLessThan(0);
        expect(countDots()).toBeGreaterThan(3);
        const { surfaces } = hits as any;
        const side = () => Math.sign(surfaces.show(tank, { ...hole, part: Part.Body }).x - tank.position.worldPosition.x);
        expect(side()).toBe(-1);
        drawn.get(tank).poseObj.rotation.y = Math.PI;
        expect(side()).toBe(1);
    });

    test('of every kind and strength run without an error and stay below the limits', () => {
        const units = [createTank(), createTank(13, 12, { zone: ZoneType.Water, rules: { strength: 600, naval: true } }), createHouse(10, 10), createSoldier(11, 13)];
        const { hits, strike, run } = createHitScene(units);
        for (const source of SOURCES) {
            for (const force of [0.1, 0.5, 1]) {
                units.forEach((unit) => strike(unit, source, force, { fromAbove: source === HitSource.Bomb, isBlocked: force === 0.1 }));
                run(0.1);
            }
        }
        run(1);
        for (const unit of units) {
            expect(hits.state.find(unit)!.marks.length).toBeLessThanOrEqual(22);
        }
        expect(hits.state.markCount).toBeGreaterThan(20);
    });

    test('that do nothing leave nothing but a ricochet', () => {
        const tank = createTank();
        const { ctx, strike, run, getMarks } = createHitScene([tank]);
        const before = ctx.particles.count;
        strike(tank, HitSource.Rifle, 0.02, { isBlocked: true });
        run(0.05);
        expect(ctx.particles.count).toBeGreaterThan(before);
        expect(getMarks(tank)).toHaveLength(0);
    });

    test('bend the hull for good, repairs straighten it and take the marks away', () => {
        const tank = createTank(12, 12, { healthTrait: { health: 40 } });
        const { hits, strike, run, getMarks } = createHitScene([tank]);
        for (let i = 0; i < 5; i++) {
            strike(tank, HitSource.Rocket, 0.9, { dx: 1, dz: 0 });
            run(0.2);
        }
        const state = hits.state.find(tank)!;
        const count = getMarks(tank).length;
        expect(count).toBeGreaterThan(4);
        // Hit from the left, it leans to the left.
        expect(state.listRight).toBeLessThan(-0.02);
        tank.healthTrait!.health = 70;
        run(0.1);
        expect(getMarks(tank).length).toBeWithin(1, count);
        tank.healthTrait!.health = 100;
        run(0.1);
        expect(getMarks(tank)).toHaveLength(0);
        expect(state.listRight).toBeCloseTo(0);
    });

    test('count once, although the match lowers the health before it reports them', () => {
        const tank = createTank();
        const { strike, getMarks } = createHitScene([tank]);
        tank.healthTrait!.health = 60;
        strike(tank, HitSource.Sniper, 0.2, { before: 100 });
        expect(getMarks(tank)).toHaveLength(1);
    });

    test('nobody has seen show as well', () => {
        const tank = createTank();
        const { run, getMarks } = createHitScene([tank]);
        tank.healthTrait!.health = 40;
        run(0.1);
        expect(getMarks(tank).length).toBeWithin(3, 9);
    });

    test('are forgotten when the target is gone, and nothing is hit out of sight', () => {
        const [tank, far] = [createTank(), createTank(1, 23)];
        const { hits, events, strike, run } = createHitScene([tank, far]);
        strike(tank, HitSource.Shell, 1);
        strike(far, HitSource.Shell, 1);
        run(0.1);
        expect(hits.state.size).toBe(1);
        events.dispatch({ type: EventType.ObjectDestroy, target: tank } as any);
        expect([hits.state.size, hits.state.markCount]).toEqual([0, 0]);
    });
});

test('a tank that poses as a tree shows neither marks nor sparks, but it has them when it drives on', () => {
    const tank = createTank();
    const { ctx, drawn, strike, run, getMarks, countDots } = createHitScene([tank]);
    strike(tank, HitSource.Shell, 0.9);
    run(0.1);
    expect(countDots()).toBeGreaterThan(0);
    drawn.get(tank).mainObj.visible = false;
    run(3);
    const before = ctx.particles.count + ctx.bodies.count;
    tank.healthTrait!.health = 55;
    strike(tank, HitSource.Shell, 0.9, { before: 100 });
    run(0.05);
    expect(ctx.particles.count + ctx.bodies.count).toBeLessThanOrEqual(before);
    expect(countDots()).toBe(0);
    const count = getMarks(tank).length;
    drawn.get(tank).mainObj.visible = true;
    run(0.05);
    expect(countDots()).toBeGreaterThan(0);
    expect(count).toBeGreaterThan(3);
});

test('marks on a building are not drawn while it goes up or is taken down', () => {
    const house = createHouse();
    const { strike, run, countDots } = createHitScene([house]);
    strike(house, HitSource.Shell, 0.9);
    const counts = [BuildStatus.BuildUp, BuildStatus.Ready, BuildStatus.BuildDown].map((buildStatus) => {
        (house as { buildStatus?: BuildStatus }).buildStatus = buildStatus;
        run(0.05);
        return countDots();
    });
    expect(counts).toEqual([0, expect.any(Number), 0]);
    expect(counts[1]).toBeGreaterThan(0);
});

test('a mark is where the shot is seen to hit, also some steps of the match later', () => {
    const [tank, house] = [createTank(), createHouse(9, 9)];
    const { hits, game } = createHitScene([tank, house]);
    const { surfaces } = hits as any;
    const onScreen = ({ x, y, z }: { x: number; y: number; z: number }) => [((x - z) * 30) / 256, ((x + z) * 15) / 256 - y / 6.967];
    for (const target of [tank, house]) {
        const way = { dx: 0, dz: -1, fromAbove: false };
        const seen = surfaces.find(target, way);
        const shot = {};
        surfaces.remember(shot, seen);
        game.currentTick += 5;
        const [right, down] = onScreen(surfaces.find(target, { ...way, shot }));
        const [seenRight, seenDown] = onScreen(seen);
        expect(Math.hypot(right - seenRight, down - seenDown)).toBeLessThan(1.5);
        // The other holes of a burst are around it.
        const [asideRight] = onScreen(surfaces.find(target, { ...way, shot }, 1, 26));
        expect(Math.abs(asideRight - seenRight)).toBeWithin(1, 5);
    }
});

describe('hits on buildings', () => {
    test('break holes into the wall that faces the shot, never into the ground plate', () => {
        const house = createHouse();
        const { strike, run, getMarks } = createHitScene([house]);
        for (let i = 0; i < 6; i++) {
            strike(house, HitSource.Shell, 0.9);
            run(0.1);
        }
        const marks = getMarks(house);
        expect(marks.length).toBeGreaterThan(5);
        for (const { nz, nx, y } of marks) {
            expect([nx, nz]).toEqual([0, 1]);
            expect(y).toBeGreaterThan(20);
        }
    });

    test('throw out pieces and dust, more of them for a heavy hit', () => {
        const thrown = [0.2, 1].map((force) => {
            const house = createHouse();
            const { ctx, strike, run } = createHitScene([house]);
            const before = ctx.particles.count + ctx.bodies.count;
            strike(house, HitSource.Shell, force);
            run(0.1);
            return ctx.particles.count + ctx.bodies.count - before;
        });
        expect(thrown[0]).toBeGreaterThan(0);
        expect(thrown[1]).toBeGreaterThan(thrown[0] * 2);
    });

    test('nobody has seen are more on a large building, soot lies under its holes', () => {
        const art = { imageName: 'house', isVoxel: false, height: 3, foundation: { width: 4, height: 4 } };
        const [house, yard] = [createHouse(7, 7), createHouse(12, 12, { art })];
        const { run, getMarks } = createHitScene([house, yard], { tier: EffectsQuality.Ultra });
        for (const building of [house, yard]) {
            building.healthTrait!.health = 60;
        }
        run(0.1);
        expect(getMarks(house).length).toBeWithin(1, 5);
        expect(getMarks(yard).length).toBeWithin(9, 18);
        const kinds = getMarks(yard).map(({ kind }) => kind);
        expect(kinds).toContain(MarkKind.Hole);
        expect(kinds.filter((kind, i) => kind === MarkKind.Hole && kinds[i - 1] !== MarkKind.Scorch)).toEqual([]);
    });
});

describe('hits on soldiers', () => {
    test('show for a moment and leave the place of the match alone', () => {
        const soldier = createSoldier();
        const place = { ...soldier.position.worldPosition };
        const { hits, strike, run, drawn } = createHitScene([soldier]);
        const { frames, poseObj } = drawn.get(soldier);
        strike(soldier, HitSource.Shell, 0.9);
        expect(hits.state.find(soldier)!.reaction!.kind).toBe(Reaction.Fall);
        run(0.3);
        expect(frames[frames.length - 1]).toBeWithin(134, 149);
        expect(poseObj.position.length()).toBeGreaterThan(30);
        run(4);
        expect(poseObj.position.length()).toBe(0);
        expect({ ...soldier.position.worldPosition }).toEqual(place);
    });

    test('are none if the shot has only come close: they duck, the ones farther away do not', () => {
        const [near, far] = [createSoldier(12, 12), createSoldier(14, 12)];
        const { hits, run } = createHitScene([near, far]);
        const { x, y, z } = near.position.worldPosition;
        for (let i = 0; i < 12; i++) {
            hits.arrive({ x: x + 60, y, z, source: HitSource.Rifle, damage: 10, dx: 0, dz: 1, hurt: new Set() });
        }
        run(0.05);
        expect(hits.state.find(near)!.reaction!.kind).toBe(Reaction.Duck);
        expect(hits.state.find(far)).toBeUndefined();
    });

    test('do not move whoever hangs on a parachute, sits behind sandbags or flies', () => {
        for (const more of [{ stance: StanceType.Paradrop }, { stance: StanceType.Deployed }, { zone: ZoneType.Air }]) {
            const soldier = createSoldier(12, 12, more);
            const { strike, run, drawn } = createHitScene([soldier]);
            strike(soldier, HitSource.Rocket, 0.9);
            run(0.3);
            expect(drawn.get(soldier).frames).toHaveLength(0);
        }
    });

    test('throw over who is nearly dead, a fresh soldier stays on his feet', () => {
        const [fresh, tired] = [100, 20].map((health) => {
            const soldier = createSoldier(12, 12, { healthTrait: { health } });
            const { hits, strike } = createHitScene([soldier]);
            strike(soldier, HitSource.Autocannon, 0.45);
            return hits.state.find(soldier)!.reaction!;
        });
        expect(fresh.kind).toBe(Reaction.Stagger);
        expect(tired.kind).toBe(Reaction.Fall);
        expect(tired.force).toBeGreaterThan(fresh.force);
    });

    test('throw his helmet, blood and earth from where he is, also in a crater', () => {
        const [level, crater] = [0, -90].map((relief) => {
            const soldier = createSoldier(12, 12, { healthTrait: { health: 20 } });
            const { ctx, hits, strike, drawn } = createHitScene([soldier]);
            ctx.ground.relief = () => relief;
            const { poseObj } = drawn.get(soldier);
            setHeight(poseObj.position, relief, 0);
            poseObj.updateMatrix();
            const { x, y, z } = soldier.position.worldPosition;
            const places = { helmets: [], earth: [], blood: [] } as Record<string, number[][]>;
            const note = (list: number[][]) => (_type: unknown, ...[x, y, z]: number[]) => void list.push([x, y, z].map(Math.round)) as any;
            spyOn(ctx.bodies, 'spawn').mockImplementation(note(places.helmets));
            spyOn(ctx.particles, 'spawn').mockImplementation(note(places.earth));
            ctx.signals.strike.on((event) => note(places.blood)(event, event.x, event.y, event.z));
            for (let i = 0; i < 12; i++) {
                strike(soldier, HitSource.Shell, 0.9);
                hits.arrive({ x: x + 60, y, z, source: HitSource.Shell, damage: 90, dx: 0, dz: 1, hurt: new Set() });
            }
            return places;
        });
        for (const [kind, places] of Object.entries(level)) {
            expect(places.length).toBeGreaterThan(0);
            expect(crater[kind]).toEqual(places.map(([x, y, z]) => [x, y - 90, z]));
        }
    });

    test('make civilians cower', () => {
        const farmer = createSoldier(12, 12, { rules: { strength: 50, isHuman: true, civilian: true } });
        const { hits, strike } = createHitScene([farmer]);
        strike(farmer, HitSource.Rifle, 0.1);
        expect(hits.state.find(farmer)!.reaction!.kind).toBe(Reaction.Cower);
    });
});

test('without effects nothing is remembered', () => {
    const [tank, soldier] = [createTank(), createSoldier()];
    const { hits, strike, run } = createHitScene([tank, soldier], { tier: EffectsQuality.Minimal });
    strike(tank, HitSource.Shell, 1);
    strike(soldier, HitSource.Shell, 1);
    hits.arrive({ x: soldier.position.worldPosition.x, y: 0, z: soldier.position.worldPosition.z, source: HitSource.Shell, damage: 90, dx: 0, dz: 1, hurt: new Set() });
    run(0.2);
    expect(hits.state.size).toBe(0);
});

test('200 hits per second stay cheap', () => {
    const units = [...Array.from({ length: 12 }, (_, i) => createTank(8 + (i % 6), 9 + Math.floor(i / 6) * 5)), ...Array.from({ length: 8 }, (_, i) => createSoldier(8 + i, 12))];
    const { hits, strike, run } = createHitScene(units, { tier: EffectsQuality.Ultra });
    const start = performance.now();
    for (let i = 0; i < 400; i++) {
        strike(units[i % units.length], SOURCES[i % SOURCES.length], (i % 10) / 10);
        if (i % 4 === 0) {
            run(1 / 60);
        }
    }
    expect(performance.now() - start).toBeLessThan(4000);
    expect(hits.state.markCount).toBeLessThanOrEqual(1200);
});
