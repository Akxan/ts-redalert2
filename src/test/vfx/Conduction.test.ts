import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { STEP_SECONDS } from '@/engine/vfx/core/currentPace';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { ConductionModule } from '@/engine/vfx/energy/conduction/ConductionModule';
import { Current } from '@/engine/vfx/energy/conduction/Current';
import { CurrentTree, Goals, MOST_NODES, type Bed } from '@/engine/vfx/energy/conduction/CurrentTree';
import { DeadFish } from '@/engine/vfx/energy/conduction/DeadFish';
import { Sputter } from '@/engine/vfx/energy/conduction/Sputter';
import { Wetland } from '@/engine/vfx/energy/conduction/Wetland';
import { Creep } from '@/engine/vfx/energy/electricity';
import { ConductionEvent, Liquid, type ConductionStep, type ConductionVictim } from '@/game/event/ConductionEvent';
import { BuildStatus } from '@/game/gameobject/Building';
import { GameEventBus } from '@/game/GameEventBus';
import { ShroudType } from '@/game/map/MapShroud';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

const TILE = 256;
const GROWTH = { leaders: 6, most: 500, twigs: 0.12 };
const LAKE: Bed = { carry: () => 1 };
/** Goals all over a square of cells around the middle. */
function scatter(random: VfxRandom, count: number, reach: number, bed: Bed): Goals {
    const goals = new Goals();
    for (let look = 0; goals.count < count && look < 2000; look++) {
        const x = random.spread(reach), z = random.spread(reach);
        if (bed.carry(x, z) > 0.4) {
            goals.add(x, z);
        }
    }
    return goals;
}
function grow(bed: Bed, seed = 7, reach = 4.5 * TILE, count = 60) {
    const random = new VfxRandom(seed), goals = scatter(random, count, reach, bed), tree = new CurrentTree();
    tree.grow(random, 0, 0, goals, bed, GROWTH);
    return { tree, goals, reached: Array.from(goals.node.subarray(0, goals.count)).filter((node) => node >= 0).length / goals.count };
}

describe('the ways of a current', () => {
    test('branch from the place of the shot outwards, and every bit comes after the one it hangs on', () => {
        const { tree: { count, parent, time, weight, x, z }, reached } = grow(LAKE);
        expect(count).toBeGreaterThan(200);
        expect(count).toBeLessThanOrEqual(GROWTH.most);
        expect(reached).toBeGreaterThan(0.7);
        let forks = 0;
        const children = new Map<number, number>();
        for (let node = 1; node < count; node++) {
            const from = parent[node];
            expect(from).toBeGreaterThanOrEqual(0);
            expect(from).toBeLessThan(node);
            expect(time[node]).toBeGreaterThan(time[from]);
            // It gets thinner on its way.
            expect(weight[node]).toBeLessThanOrEqual(weight[from] + 1e-6);
            children.set(from, (children.get(from) ?? 0) + 1);
        }
        children.forEach((number) => forks += number > 1 ? 1 : 0);
        expect(forks).toBeGreaterThan(20);
        expect(Math.max(...Array.from({ length: count }, (_, node) => Math.max(Math.abs(x[node]), Math.abs(z[node]))))).toBeGreaterThan(3.5 * TILE);
    });
    test('reach the farthest cell when the match says so: 40 ms for every step', () => {
        const { tree } = grow(LAKE, 11);
        for (let node = 0; node < tree.count; node++) {
            const steps = Math.max(Math.abs(tree.x[node]), Math.abs(tree.z[node])) / TILE;
            if (steps > 1.5) {
                expect(tree.time[node]).toBeGreaterThan(steps * STEP_SECONDS * 0.6);
                expect(tree.time[node]).toBeLessThan((steps + 1.5) * STEP_SECONDS * 2.2);
            }
        }
    });
    test('are never the same twice', () => {
        const first = grow(LAKE, 1).tree, second = grow(LAKE, 2).tree, again = grow(LAKE, 1).tree;
        const places = ({ x, count }: CurrentTree) => Array.from(x.subarray(0, count));
        expect(places(second)).not.toEqual(places(first));
        expect(places(again)).toEqual(places(first));
    });
    test('always run to whoever is hurt', () => {
        for (let seed = 1; seed < 30; seed++) {
            const random = new VfxRandom(seed), goals = new Goals(), tree = new CurrentTree();
            for (const [x, z] of [[4, 0], [-3, 2], [1, -4]]) {
                goals.add(x * TILE, z * TILE);
            }
            goals.firm = goals.count;
            for (let left = 40; left > 0; left--) {
                goals.add(random.spread(4.5 * TILE), random.spread(4.5 * TILE));
            }
            tree.grow(random, 0, 0, goals, LAKE, { ...GROWTH, most: 230 });
            for (let victim = 0; victim < goals.firm; victim++) {
                expect(goals.node[victim]).toBeGreaterThan(0);
                expect(tree.time[goals.node[victim]]).toBeLessThan(0.3);
            }
        }
    });
    test('get as far when people stand in their way', () => {
        const cover = (men: number, most: number, goals = 1) => {
            let reached = 0;
            for (let seed = 1; seed <= 12; seed++) {
                const random = new VfxRandom(seed), current = new Current(), path = createPath(0, 0, 4), tree = new CurrentTree(), cells = new Set<string>();
                const hurt = [[1, 1], [-1, 1], [1, -1], [2, 2], [0, 2]].slice(0, men).map(([x, z]) => ({
                    obj: { isSpawned: true, position: { worldPosition: { x: (x + 0.5) * TILE, y: 0, z: (z + 0.5) * TILE } } }, damage: 50, step: 1,
                }));
                current.begin({ source: {}, position: { x: TILE / 2, y: 0, z: TILE / 2 }, power: 200, path, hurt }, random, 1);
                current.aim(random, LAKE as Wetland, goals);
                tree.grow(random, current.x, current.z, current.goals, LAKE, { ...GROWTH, most });
                for (let node = 0; node < tree.count; node++) {
                    cells.add(`${Math.floor(tree.x[node] / TILE)},${Math.floor(tree.z[node] / TILE)}`);
                }
                reached += path.filter(({ tile: { rx, ry }, steps }) => steps > 2 && cells.has(`${rx},${ry}`)).length;
            }
            return reached;
        };
        expect(cover(5, 560)).toBeGreaterThan(cover(0, 560) * 0.85);
        // The classic view has fewer kinks and fewer goals.
        expect(cover(5, 336, 0.6)).toBeGreaterThan(cover(0, 336, 0.6) * 0.75);
    });
    test('end at the bank', () => {
        const bed = { carry: (_x: number, z: number) => (z < 300 ? 1 : 0) }, { tree, reached } = grow(bed);
        for (let node = 0; node < tree.count; node++) {
            expect(tree.z[node]).toBeLessThan(300);
        }
        expect(reached).toBeGreaterThan(0.8);
    });
    test('leap from puddle to puddle, and stay on the ground where there is one', () => {
        const pools = [[0, 0, 100], [200, 0, 60], [330, 60, 70], [-190, 40, 70]];
        const bed = { carry: (x: number, z: number) => (pools.some(([atX, atZ, size]) => Math.hypot(x - atX, z - atZ) < size) ? 0.95 : 0) }, { tree, goals } = grow(bed, 5, 420, 30);
        let leaps = 0;
        for (let node = 1; node < tree.count; node++) {
            if (tree.lift[node] > 0) {
                leaps++;
            }
            else {
                expect(bed.carry(tree.x[node], tree.z[node])).toBeGreaterThan(0);
            }
        }
        // Two kinks in the air for every leap.
        expect(leaps).toBeGreaterThanOrEqual(2);
        // The farthest pool is only reached by way of the one before.
        expect(Array.from(goals.node.subarray(0, goals.count)).some((node, goal) => node >= 0 && goals.x[goal] > 270)).toBe(true);
    });
    test('do not go on where nothing carries them, and climb up on somebody without a limit of their own', () => {
        const { tree } = grow({ carry: () => 0 }, 3, 400, 0);
        expect(tree.count).toBe(1);
        let node = 0;
        for (let step = 1; step < 6; step++) {
            node = tree.climb(node, 0, step * 10, 0, 0.5);
        }
        expect(node).toBe(5);
        for (let left = MOST_NODES * 2; left > 0; left--) {
            tree.climb(0, 1, 1, 1, 0.1);
        }
        expect(tree.count).toBe(MOST_NODES);
        expect(tree.climb(0, 1, 1, 1, 0.1)).toBe(-1);
    });
});

/** Steps of a square of open water around a cell, from the middle outwards. */
function createPath(rx: number, ry: number, reach: number, liquid = Liquid.Water): ConductionStep[] {
    const path: ConductionStep[] = [];
    for (let steps = 0; steps <= reach; steps++) {
        for (let dy = -steps; dy <= steps; dy++) {
            for (let dx = -steps; dx <= steps; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) === steps) {
                    path.push({ tile: { rx: rx + dx, ry: ry + dy } as any, from: steps - 1, steps, share: 1 - steps * 0.18, liquid });
                }
            }
        }
    }
    return path;
}

describe('one current', () => {
    const position = new THREE.Vector3(0, 0, 0), path = createPath(0, 0, 4);
    test('flickers some times, loses its light and ends', () => {
        for (let seed = 1; seed < 20; seed++) {
            const current = new Current();
            current.begin({ source: {}, position, power: 200, path, hurt: [] }, new VfxRandom(seed), 1);
            let strikes = 0, seconds = 0, last = 0;
            while (!current.isOver && seconds < 3) {
                strikes += current.advance(1 / 60, true) ? 1 : 0;
                seconds += 1 / 60;
                expect(current.light).toBeGreaterThanOrEqual(0);
                expect(current.light).toBeLessThanOrEqual(1);
                last = current.light;
            }
            expect(strikes).toBeGreaterThanOrEqual(3);
            expect(strikes).toBeLessThanOrEqual(7);
            expect(seconds).toBeGreaterThan(0.4);
            expect(seconds).toBeLessThan(1);
            expect(last).toBeLessThan(0.4);
        }
    });
    test('gets to the near ones before the far ones', () => {
        const place = (x: number) => ({ position: { worldPosition: new THREE.Vector3(x, 0, 0) } }) as any;
        const current = new Current(), at = (steps: number) => path.findIndex((step) => step.steps === steps);
        current.begin({ source: {}, position, power: 200, path, hurt: [{ obj: place(0), damage: 90, step: 0 }, { obj: place(900), damage: 40, step: at(3) }] }, new VfxRandom(1), 1);
        expect(current.victims[0].time).toBe(0);
        expect(current.victims[1].time).toBeCloseTo(3 * STEP_SECONDS);
        expect(current.victims[1].force).toBeLessThan(current.victims[0].force);
    });
});

const SIZE = 24;
const CENTER = (SIZE / 2) * TILE;
/** A match on open water in the classic view. */
function createMatch({ isHidden = false, terrain = TerrainType.Water } = {}) {
    const { map } = createMap(SIZE, () => ({ terrainType: terrain })), scene = createScene(), events = new GameEventBus();
    scene.camera.position.set(CENTER, 0, CENTER);
    const system = new VfxSystem({
        map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const conduction = new ConductionModule(), renderableManager = { getRenderableByGameObject: (obj: any) => obj.drawn };
    system.add(conduction);
    system.connect({
        localPlayer: { isObserver: false }, imageFinder: { tryFind: () => undefined }, renderableManager,
        game: {
            events, map, getWorld: () => ({ getAllObjects: () => [] }),
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => isHidden ? ShroudType.Unexplored : ShroudType.Explored }) },
        },
    } as unknown as MatchView);
    let time = 1000;
    const flat = (conduction as any).flat, frame = () => system.update(time += 1000 / 60);
    /** Plays on, and returns the highest numbers of lines on the ground and of particles. */
    const run = (seconds: number) => {
        const most = { strokes: 0, particles: 0 };
        for (let left = seconds * 60; left > 0; left--) {
            frame();
            most.strokes = Math.max(most.strokes, flat.floor.count + flat.front.count);
            most.particles = Math.max(most.particles, system.ctx.particles.count);
        }
        return most;
    };
    const shoot = (hurt: ConductionVictim[] = [], source: any = {}, rx = SIZE / 2) =>
        events.dispatch(new ConductionEvent(source, new THREE.Vector3(CENTER, 0, CENTER) as any, 200, createPath(rx, SIZE / 2, 4), hurt));
    run(0.1);
    return { system, conduction, run, frame, shoot, flat };
}
function createSoldier(x: number, z: number): any {
    const poseObj = new THREE.Object3D();
    return {
        isSpawned: true, isInfantry: () => true, isBuilding: () => false, rules: { isHuman: true }, zone: 0, position: { worldPosition: new THREE.Vector3(x, 0, z) },
        drawn: { poseObj, movement: undefined, getPosition: () => new THREE.Vector3(x, 0, z) },
    };
}

describe('current in a match', () => {
    test('is seen for a moment and nothing of it stays', () => {
        const { system, run, shoot, flat } = createMatch();
        shoot();
        const most = run(0.4);
        expect(most.strokes).toBeGreaterThan(60);
        expect(most.particles).toBeGreaterThan(5);
        run(2);
        expect(flat.floor.count + flat.front.count).toBe(0);
        expect(errors).not.toHaveBeenCalled();
        system.dispose();
    });
    test('gives nothing away in the shroud', () => {
        const { system, run, shoot } = createMatch({ isHidden: true });
        shoot();
        expect(run(1)).toEqual({ strokes: 0, particles: 0 });
        system.dispose();
    });
    test('takes no more than its room when many shots come at once', () => {
        const { system, run, shoot } = createMatch();
        for (let shots = 0; shots < 40; shots++) {
            shoot([], shots & 1 ? undefined : {});
        }
        expect(run(1.5).strokes).toBeGreaterThan(100);
        expect(errors).not.toHaveBeenCalled();
        system.dispose();
    });
    test('people cramp when it gets to them and not before', () => {
        const { system, frame, shoot } = createMatch(), near = createSoldier(CENTER, CENTER), far = createSoldier(CENTER + 4 * TILE, CENTER);
        const path = createPath(SIZE / 2, SIZE / 2, 4);
        shoot([{ obj: near, damage: 60, step: 0 }, { obj: far, damage: 20, step: path.findIndex(({ steps }) => steps === 4) }]);
        frame();
        // In a match the module for movements puts it back before every picture.
        near.drawn.poseObj.position.set(0, 0, 0);
        frame();
        expect(near.drawn.poseObj.position.length()).toBeGreaterThan(0);
        expect(near.drawn.movement).toBeDefined();
        expect(far.drawn.poseObj.position.length()).toBe(0);
        // What the hit has made him do already has to wait.
        far.drawn.movement = { clip: 'Die4', share: 0.1 };
        frame();
        expect(far.drawn.movement).toBeUndefined();
        let moved = 0;
        for (let left = 16; left > 0; left--) {
            frame();
            moved = Math.max(moved, far.drawn.poseObj.position.length());
        }
        expect(moved).toBeGreaterThan(0);
        system.dispose();
    });
    test('two shots of the same moment side by side share the light evenly', () => {
        const { system, conduction, run, shoot } = createMatch(), currents: Current[] = (conduction as any).currents;
        shoot([]);
        run(0.2);
        const alone = currents.filter((current) => !current.isOver).map(({ room }) => room);
        run(1.5);
        shoot([]);
        shoot([], {}, SIZE / 2 + 1);
        run(0.2);
        const both = currents.filter((current) => !current.isOver).map(({ room }) => room);
        expect(alone).toEqual([1]);
        expect(both).toHaveLength(2);
        expect(both[0]).toBeCloseTo(both[1], 5);
        expect(both[0] + both[1]).toBeLessThan(1.25);
        system.dispose();
    });
    test('coils that hit one cell at the same moment are one mightier current that holds everybody they hurt', () => {
        const { system, conduction, run, shoot } = createMatch(), currents: Current[] = (conduction as any).currents;
        const men = [0, 1, 2].map((step) => ({ obj: createSoldier(CENTER + step * TILE, CENTER), damage: 60, step: 0 }));
        shoot(men.slice(0, 1));
        shoot(men.slice(0, 2));
        shoot(men.slice(1));
        run(0.05);
        const [current, ...more] = currents.filter((one) => !one.isOver);
        expect(more).toHaveLength(0);
        expect(current.room).toBe(1);
        expect(current.size).toBeGreaterThan(1.1);
        expect(current.victims.map(({ obj }) => obj)).toEqual(men.map(({ obj }) => obj));
        // The next one comes too late for that, and a bolt from the sky is something else.
        shoot([]);
        shoot([], null);
        run(0.05);
        expect(currents.filter((one) => !one.isOver)).toHaveLength(3);
        system.dispose();
    });
    test('follows somebody who goes on, and nothing of it stays when the view changes', () => {
        const { system, conduction, run, frame, shoot, flat } = createMatch(), ship = createSoldier(CENTER, CENTER), currents: Current[] = (conduction as any).currents;
        shoot([{ obj: ship, damage: 60, step: 0 }]);
        run(0.1);
        ship.position.worldPosition.x += 150;
        run(0.35);
        const current = currents.find(({ isOver }) => !isOver)!;
        expect(current.strike).toBeGreaterThan(1);
        expect(current.victims[0].x).toBe(CENTER + 150);
        (conduction as any).isSolid = true;
        frame();
        expect(current.isOver).toBe(true);
        frame();
        expect(flat.floor.count + flat.front.count).toBe(0);
        system.dispose();
    });
    test('many of them in one place share the light, and whoever stands there trembles as under one', () => {
        const { system, conduction, run, frame, shoot } = createMatch(), man = createSoldier(CENTER, CENTER), currents: Current[] = (conduction as any).currents;
        for (let shots = 0; shots < 6; shots++) {
            shoot([{ obj: man, damage: 60, step: 0 }]);
            run(0.05);
        }
        const running = currents.filter((current) => !current.isOver).sort((a, b) => a.age - b.age), rooms = running.map(({ room }) => room);
        expect(running.length).toBeGreaterThan(3);
        expect(rooms[0]).toBeGreaterThan(0.5);
        expect(rooms.reduce((sum, room) => sum + room, 0)).toBeLessThan(2.5);
        rooms.reduce((newer, older) => {
            expect(older).toBeLessThanOrEqual(newer + 0.001);
            return older;
        });
        let most = 0;
        for (let left = 12; left > 0; left--) {
            man.drawn.poseObj.position.set(0, 0, 0);
            frame();
            most = Math.max(most, Math.abs(man.drawn.poseObj.position.x));
        }
        expect(most).toBeGreaterThan(0);
        expect(most).toBeLessThan(6);
        run(1.5);
        expect(currents.every(({ isOver, victims }) => isOver && !victims.length)).toBe(true);
        system.dispose();
    });
    test('shows the pool that a shot has hit when the match knows nothing about it, and leaves no trace behind', () => {
        const { system, run } = createMatch();
        expect(Creep.standIn?.({ x: CENTER, y: 0, z: CENTER }, 300)).toBe(true);
        expect(run(0.3).strokes).toBeGreaterThan(10);
        system.dispose();
        expect(Creep.standIn).toBeUndefined();
    });
});

/** What the parts of the current need of a match, on a coast: water where x is below 1000. */
function createCoast({ rain = 0, wetness = 0 } = {}) {
    const width = 64, step = 64, data = new Uint16Array(width * width * 4), heard: any[] = [], floated: any[] = [], signal = (list: any[]) => ({ emit: (value: any) => list.push(value) });
    for (let i = 0; i < width * width; i++) {
        data[i * 4] = THREE.DataUtils.toHalfFloat(1000 - ((i % width) + 0.5) * step);
    }
    const ctx: any = {
        random: new VfxRandom(3), amount: (count: number) => Math.round(count), models: { find: () => undefined, get: () => undefined }, weather: { rain, wetness }, palette: { row: () => 0 }, particles: { spawn: () => true },
        water: { shore: { texture: { image: { data, width, height: width } }, area: { x: 0, y: 0, z: width * step, w: width * step } }, float: (thing: any) => floated.push(thing) > 0 },
        terrain: { waterAt: (x: number) => (x > 1300 && x < 1500 ? 4 : 0), bloodAt: () => 0, mudAt: () => 0 }, ground: { floorY: () => 0, poolDepth: () => 0, isWater: (x: number) => x < 1000, mapY: () => 0 },
        sprites: { define: () => ({}) }, kit: { flash() { }, burst() { }, sprites: {} }, signals: { sputter: signal(heard) },
    };
    return { ctx, heard, floated };
}

describe('what a current runs over', () => {
    test('water up to its bank and puddles behind it, but only the cells that the match names', () => {
        const { ctx } = createCoast(), land = new Wetland(ctx);
        land.enclose(createPath(3, 3, 2), 0);
        expect(land.carry(700, 900)).toBe(1);
        // The same water, but farther away than the current gets.
        expect(land.carry(100, 900)).toBe(0);
        // The dry land in a cell of water.
        expect(land.carry(1120, 900)).toBe(0);
        expect(land.carry(1400, 900)).toBeGreaterThan(0.9);
        expect(land.bankAt(600, 900)).toBeCloseTo(400, 0);
    });
    test('ground on which one sees no water carries it badly, but it does', () => {
        const { ctx } = createCoast({ wetness: 0.8 }), land = new Wetland(ctx);
        land.enclose(createPath(7, 7, 2, Liquid.Wet), 0);
        expect(land.carry(7.5 * TILE, 7.5 * TILE)).toBeGreaterThan(0.3);
        expect(land.carry(7.5 * TILE, 7.5 * TILE)).toBeLessThan(0.7);
    });
});

describe('what comes with it', () => {
    test('fish float up in deep water only, and never too many', () => {
        const { ctx, floated } = createCoast(), land = new Wetland(ctx), fish = new DeadFish(ctx);
        const shoot = (x: number) => {
            for (let shots = 0; shots < 60; shots++) {
                fish.kill({ x, z: 1500, isBolt: true, power: 1 } as Current, land);
            }
            for (let left = 5 * 60; left > 0; left--) {
                fish.update(1 / 60);
            }
        };
        // They come up around the place of the shot, so this one is too near to the bank.
        shoot(1050);
        expect(floated.length).toBe(0);
        shoot(300);
        expect(floated.length).toBeGreaterThan(2);
        expect(floated.length).toBeLessThan(10);
        floated.forEach(({ x, isFlesh }) => {
            expect(x).toBeLessThan(700);
            expect(isFlesh).toBe(true);
        });
    });
    test('coils at rest crackle in the rain, seldom, and never when it is dry or when they have no power', () => {
        const createCoil = (isOn: boolean) => ({
            isSpawned: true, isBuilding: () => true, buildStatus: BuildStatus.Ready, primaryWeapon: { rules: { isElectricBolt: true } }, poweredTrait: { isPoweredOn: () => isOn },
            position: { worldPosition: new THREE.Vector3(1200, 0, 1200) }, art: { height: 3, foundation: { width: 1, height: 1 }, primaryFireFlh: { forward: 0, lateral: 0, vertical: 200 } }, rules: {},
        });
        const listen = (rain: number, isOn: boolean) => {
            const { ctx, heard } = createCoast({ rain }), coil = createCoil(isOn), world: any = { scan: { buildings: [coil], vehicles: [] }, renderableManager: { getRenderableByGameObject: () => undefined } };
            const sputter = new Sputter(ctx, world);
            let most = 0;
            for (let left = 60 * 60; left > 0; left--) {
                sputter.update(1 / 60);
                most = Math.max(most, sputter.sparks.length);
            }
            expect(most).toBeLessThanOrEqual(3);
            return heard.length;
        };
        expect(listen(0, true)).toBe(0);
        expect(listen(1, false)).toBe(0);
        const often = listen(1, true);
        expect(often).toBeGreaterThan(5);
        expect(often).toBeLessThan(30);
        expect(listen(0.2, true)).toBeLessThan(often);
    });
});
