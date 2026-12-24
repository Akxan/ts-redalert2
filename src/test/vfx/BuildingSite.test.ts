import { describe, expect, test } from 'bun:test';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import type { Plot } from '@/engine/view3d/ground/SiteGround';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { Construction } from '@/engine/view3d/things/site/Construction';
import { Site } from '@/engine/view3d/things/site/Site';
import { continuePlan, createPlan, createWallPlan, type SitePlan } from '@/engine/view3d/things/site/SitePlan';
import { BuildStatus } from '@/game/gameobject/Building';
import { createFigure, createGunModel, createHouseModel, createModel, createSites, createUnit, PAINT, PieceList } from './siteFixture';

const PLOT: Plot = { rx: 10, ry: 12, width: 3, height: 3 };
const shares = Array.from({ length: 101 }, (_, i) => i / 100);
/** Numbers per part in the block that the graphics card gets. */
const NUMBERS = 12;

function complete(plan: SitePlan): SitePlan {
    while (!continuePlan(plan, 5, () => performance.now()));
    return plan;
}
function open(model: LoadedModel, isLeaving = false, isAfloat = false) {
    const figure = createFigure(model), pieces = new PieceList(), plan = complete(createPlan(model, 'allied', isAfloat));
    const site = new Site(figure, plan, pieces, { hasScaffold: true, hasBlocks: true }, PLOT, isLeaving);
    /** The place of a part in the finished model, for a moment of the work. Undefined = it is not there yet. */
    const look = (share: number) => {
        site.advance(share);
        figure.pose.reset();
        site.pose();
        figure.pose.compute();
        site.show();
        return { pieces: pieces.take(), isThere: plan.parts.map((part, i) => figure.work!.values[i * NUMBERS] >= part.first), isComplete: plan.parts.map((part, i) => figure.work!.values[i * NUMBERS] >= part.last), heights: plan.parts.map((_, i) => figure.pose.matrices[i * 12 + 7]) };
    };
    return { figure, plan, site, look };
}
const roleOf = (plan: SitePlan, model: LoadedModel) => Object.fromEntries(model.def.parts.map(({ name }, i) => [name, plan.parts[i].role]));

describe('plan of a building site', () => {
    test('tells from the shape and the names what everything is', () => {
        const model = createHouseModel(), plan = complete(createPlan(model, 'allied'));
        expect(roleOf(plan, model)).toEqual({ base: 'slab', hall: 'wall', door: 'fit', chimney: 'set', dish: 'set', flag: 'flag' });
        expect(plan.floor).toBeCloseTo(16, 0);
        expect(plan.isSmall).toBe(false);
        expect(plan.crane).toBeDefined();
    });

    test('goes from the floor over the frame and the walls to what stands on the roof', () => {
        const model = createHouseModel(), { parts, frame, scaffold } = complete(createPlan(model, 'allied')), [base, hall, door, chimney, dish, flag] = parts;
        expect(frame.length).toBeGreaterThan(8);
        expect(scaffold.length).toBeGreaterThan(8);
        expect(base.begin).toBeLessThan(Math.min(...frame.map(({ begin }) => begin)));
        // The frame is ahead of the walls, and is taken away behind them.
        expect(Math.min(...frame.map(({ land }) => land))).toBeLessThan(hall.begin + 0.02);
        expect(Math.max(...frame.map(({ land }) => land))).toBeLessThan(hall.end);
        for (const part of [door, chimney, dish, flag]) {
            expect(part.begin).toBeGreaterThan(hall.begin);
            expect(part.end).toBeLessThanOrEqual(0.97);
        }
        expect(chimney.lift).toBeGreaterThan(50);
        expect(chimney.end).toBeGreaterThanOrEqual(hall.end);
        expect(dish.end).toBeGreaterThanOrEqual(hall.end);
        expect(flag.begin).toBeGreaterThanOrEqual(Math.max(chimney.end, dish.end) - 0.1);
        expect(Math.max(...scaffold.map(({ gone }) => gone))).toBeLessThanOrEqual(1);
    });

    test('small guns have neither frame nor scaffold, but fill the whole time', () => {
        const model = createGunModel(), { parts, frame, scaffold, isSmall, loads } = complete(createPlan(model, 'soviet'));
        expect(isSmall).toBe(true);
        expect(frame.length + scaffold.length).toBe(0);
        expect(loads).toEqual([2]);
        expect(parts[2].end).toBeGreaterThan(0.8);
    });

    test('comes bit by bit, so that no picture waits for it', () => {
        const plan = createPlan(createHouseModel(), 'allied');
        let time = 0, steps = 0;
        while (!continuePlan(plan, 0.5, () => (time += 0.3))) {
            steps++;
        }
        expect(steps).toBeGreaterThan(2);
        expect(plan.falls.map(({ part }) => part)).toEqual([0, 1]);
        expect(plan.scaffold.length).toBeGreaterThan(0);
    });

    test('puts the blocks into the colour of the model, just below its surface', () => {
        const { falls, box } = complete(createPlan(createHouseModel(), 'allied'));
        for (const { blocks } of falls) {
            for (const { paint, x, y, z } of blocks) {
                expect(paint).toBe(PAINT);
                expect(x).toBeWithin(box.x0 - 1, box.x1 + 1);
                expect(y).toBeWithin(box.y0 - 1, box.y1 + 1);
                expect(z).toBeWithin(box.z0 - 1, box.z1 + 1);
            }
        }
    });

    test('a shipyard gets pontoons and no holes in the water', () => {
        const { sites } = createSites(), plots: Plot[] = [];
        expect(open(createHouseModel('GAYARD'), false, true).plan.floats.length).toBeGreaterThan(3);
        for (const kind of ['harbour', 'house'] as const) {
            sites.begin(createFigure(createHouseModel()), { owner: 'allied', plot: { ...PLOT }, isLeaving: false, kind }).advance(0.5);
            sites.forEachPlot((plot) => plots.push(plot));
            expect(plots.length).toBe(kind === 'house' ? 1 : 0);
        }
    });
});

describe('building site', () => {
    test('begins with nothing and ends with everything in its place', () => {
        for (const model of [createHouseModel(), createGunModel()]) {
            const { look, plan, figure } = open(model), nothing = look(0), all = look(1);
            expect(nothing.isThere.some(Boolean)).toBe(false);
            plan.parts.forEach(({ role }, i) => role !== 'late' && expect(all.isComplete[i]).toBe(true));
            expect(all.pieces.length).toBe(0);
            const { heights } = all;
            figure.pose.reset();
            figure.pose.compute();
            heights.forEach((height, i) => expect(height).toBeCloseTo(figure.pose.matrices[i * 12 + 7], 3));
        }
    });

    test('nothing that is there goes away again, and nothing jumps', () => {
        const { look, plan } = open(createHouseModel());
        let before = look(0);
        for (const share of shares) {
            const now = look(share);
            before.isThere.forEach((was, i) => was && expect(now.isThere[i]).toBe(true));
            plan.parts.forEach(({ role }, i) => role === 'set' && before.isThere[i] && expect(before.heights[i] - now.heights[i]).toBeWithin(-0.01, 45));
            before = now;
        }
    });

    test('what is set on the roof hangs above it until the wall below stands', () => {
        const { look, plan: { parts } } = open(createHouseModel()), rest = look(1).heights;
        for (const share of shares) {
            const { isThere, isComplete, heights } = look(share);
            for (const i of [3, 4]) {
                if (isThere[i] && heights[i] - rest[i] < 1) {
                    expect(isComplete[1] || share >= parts[1].end - 0.03).toBe(true);
                }
            }
        }
    });

    test('is the same in both directions, and stands still when the time does', () => {
        const up = open(createHouseModel()), down = open(createHouseModel(), true);
        for (const share of [0.9, 0.62, 0.4, 0.2]) {
            const a = up.look(share), b = down.look(share), again = down.look(share);
            expect(b.heights).toEqual(a.heights);
            expect(b.isThere).toEqual(a.isThere);
            expect(b.pieces).toEqual(a.pieces);
            expect(again.pieces).toEqual(b.pieces);
        }
    });

    test('opens the earth first, then lays the floor from the middle outwards', () => {
        const { site } = open(createHouseModel());
        let floor = 0, dug = 0;
        for (const share of shares) {
            site.advance(share);
            expect(site.dug).toBeGreaterThanOrEqual(site.floor);
            expect(site.dugAt(11, 13)).toBeGreaterThanOrEqual(site.dugAt(10, 12));
            expect(site.floor).toBeGreaterThanOrEqual(floor);
            expect(site.dug).toBeGreaterThanOrEqual(dug);
            ({ floor, dug } = site);
        }
        expect(floor).toBe(1);
        expect(dug).toBe(1);
        expect(site.dugAt(10, 12)).toBe(1);
    });

    test('tells once when something has been set down', () => {
        const { site, plan } = open(createHouseModel());
        shares.forEach((share) => site.advance(share));
        expect([...site.landings].sort()).toEqual([...plan.loads].sort());
    });

    test('a wall has its post before its arms', () => {
        const model = createModel('NAWALL', [{ name: 'wall', size: [256, 90, 40], at: [0, 0, 0] }]), figure = createFigure(model);
        const plan = complete(createWallPlan(model, 'soviet')), { blocks } = plan.falls[0];
        const site = new Site(figure, plan, new PieceList(), { hasScaffold: true, hasBlocks: true }, { ...PLOT, width: 1, height: 1 });
        site.advance(0.5);
        const front = figure.work!.values[0], there = blocks.filter(({ moment }) => moment <= front);
        expect(there.length).toBeGreaterThan(3);
        const reach = (list: typeof blocks) => Math.max(...list.map(({ x }) => Math.abs(x)));
        expect(reach(there)).toBeLessThan(reach(blocks));
    });
});

describe('work on a building', () => {
    const moment = (tick: number, progress = 0, dt = 0.05) => ({ time: tick / 15, dt, tick, progress });
    function begin(options: Record<string, unknown> = {}, isBeginning = false) {
        const world = createSites(), unit = createUnit(options), model = unit.wallTrait ? createModel('GAWALL', [{ name: 'wall', size: [256, 90, 40], at: [0, 0, 0] }]) : createHouseModel();
        const drawn = { currentAnimType: AnimationType.BUILDUP, animObjects: new Map([[AnimationType.BUILDUP, ['make']]]), animations: new Map([['make', { props: { start: 0, end: 24 }, getCurrentFrame: () => 12 }]]) };
        world.wardrobe.isBeginning = isBeginning;
        const work = new Construction(world.wardrobe, unit, drawn), figure = createFigure(model);
        const see = (tick: number, isSeen = true) => {
            work.read(moment(tick));
            return isSeen ? work.update(figure, 0.05, false) : NaN;
        };
        return { ...world, unit, work, figure, see };
    }

    test('follows the ticks of the match from the placement until it is ready', () => {
        const { see, work, unit, released, figure } = begin();
        expect(see(100)).toBe(0);
        expect(work.site).toBeDefined();
        expect(see(127)).toBeCloseTo(0.5, 5);
        expect(see(127)).toBeCloseTo(0.5, 5);
        expect(see(154)).toBe(1);
        unit.buildStatus = BuildStatus.Ready;
        expect(see(155)).toBe(1);
        expect(work.site).toBeUndefined();
        expect(released).toEqual([figure]);
    });

    test('goes on while nobody sees it', () => {
        const { see } = begin();
        for (let tick = 100; tick < 127; tick++) {
            see(tick, false);
        }
        expect(see(127)).toBeCloseTo(0.5, 5);
    });

    test('what stands on the map from the start is not built again', () => {
        expect(begin({ buildStatus: BuildStatus.Ready }, true).see(0)).toBe(1);
        const { see, work } = begin({}, true);
        expect(see(0)).toBe(1);
        expect(work.site).toBeUndefined();
    });

    test('in the middle of a match the pictures of the classic view tell how far it is', () => {
        expect(begin({}, true).see(400)).toBeCloseTo(0.5, 5);
    });

    test('runs backwards when it is sold', () => {
        const { see, unit, work } = begin({ buildStatus: BuildStatus.Ready });
        expect(see(100)).toBe(1);
        unit.buildStatus = BuildStatus.BuildDown;
        expect(see(101)).toBe(1);
        expect(see(128)).toBeCloseTo(0.5, 5);
        expect(work.site?.isLeaving).toBe(true);
        expect(see(155)).toBe(0);
    });

    test('lamps flicker on when it is finished, and machines get up to speed', () => {
        const { see, unit, work, figure } = begin();
        expect(begin({ buildStatus: BuildStatus.Ready }).work.isLit).toBe(true);
        see(100);
        expect(work.isLit).toBe(false);
        unit.buildStatus = BuildStatus.Ready;
        see(154);
        const lit: boolean[] = [], times = [work.findTime(9)];
        for (let i = 0; i < 60; i++) {
            work.read(moment(155 + i));
            work.update(figure, 0.05, false);
            lit.push(work.isLit);
            times.push(work.findTime(9));
        }
        expect(lit.slice(0, 14)).toContain(true);
        expect(lit.slice(0, 14)).toContain(false);
        expect(lit.slice(16).every(Boolean)).toBe(true);
        expect(times[2] - times[1]).toBeLessThan(0.01);
        expect(times[60] - times[59]).toBeCloseTo(0.05, 5);
    });

    test('a wall is up soon, and reaches out when a neighbour comes', () => {
        const wallTrait = { wallType: 0 }, { see, work } = begin({ wallTrait, buildStatus: BuildStatus.Ready });
        expect(see(100)).toBe(0);
        expect(see(104)).toBeCloseTo(0.5, 5);
        expect(see(108)).toBe(1);
        expect(work.site).toBeUndefined();
        wallTrait.wallType = 2;
        expect(see(200)).toBeCloseTo(0.5, 5);
        expect(see(204)).toBe(1);
        // A neighbour that is gone takes nothing away from it.
        wallTrait.wallType = 0;
        expect(see(300)).toBe(1);
    });

    test('ends with what is destroyed, and leaves a heap', () => {
        const { see, unit, work, sites } = begin();
        for (let tick = 100; tick < 130; tick++) {
            see(tick);
            sites.endFrame(0.05);
        }
        work.pose();
        const list = new PieceList();
        (sites as any).pieces.add = list.add.bind(list);
        unit.isDestroyed = true;
        work.dispose();
        sites.startFrame();
        sites.endFrame(0.1);
        expect(list.take().length).toBeGreaterThan(100);
        for (let i = 0; i < 20; i++) {
            sites.endFrame(0.1);
        }
        list.take();
        sites.endFrame(0.1);
        expect(list.take().length).toBe(0);
    });

    test('bare earth stays where a house has stood, also when nobody worked on it', () => {
        const { see, unit, work, sites } = begin({ buildStatus: BuildStatus.Ready }), seen: [Plot, number, number, boolean][] = [];
        see(100);
        sites.forEachPlot((...plot) => seen.push(plot));
        expect(seen.length).toBe(0);
        unit.isDestroyed = true;
        work.dispose();
        sites.forEachPlot((...plot) => seen.push(plot));
        sites.forEachPlot((...plot) => seen.push(plot));
        expect(seen).toEqual([[PLOT, 0, 1, true]]);
    });

    test('a vehicle that unfolds is drawn until the yard hides it, and is removed then', () => {
        const { see, work, removed } = begin();
        const vehicle: Figure = createFigure(createModel('AMCV', [{ name: 'body', size: [300, 130, 140], at: [0, 20, 0] }, { name: 'wheels', size: [280, 40, 150], at: [0, 0, 0] }]));
        work.unfoldFrom(vehicle);
        for (let tick = 100; tick < 154; tick++) {
            see(tick);
            work.pose();
            work.show();
            const share = (tick - 100) / 54;
            if (share < 0.3) {
                expect(vehicle.isVisible).toBe(true);
                expect(removed).toEqual([]);
            }
            else if (share > 0.35) {
                expect(removed).toEqual([vehicle]);
            }
        }
    });
});
