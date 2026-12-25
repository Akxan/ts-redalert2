import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { weathering } from '@/engine/gfx/weathering/weathering';
import { TerrainType } from '@/engine/type/TerrainType';
import { findBulbs } from '@/engine/vfx/outdoors/landmarks/findBulbs';
import { getLandmarkKind, LandmarkKind } from '@/engine/vfx/outdoors/landmarks/Landmarks';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EventType } from '@/game/event/EventType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createPalette } from '../gfx/weatheringFixture';
import { createThing, MIDDLE, PICTURES, startOutdoors } from './outdoorsFixture';
import { createModel, FakeModels } from './pieceFixture';

const TILE = 256;
const errors = spyOn(console, 'error').mockImplementation(() => { });
const started: { dispose(): void }[] = [];
const begin = (options?: Parameters<typeof startOutdoors>[0]) => {
    const stage = startOutdoors(options);
    started.push(stage.system);
    return stage;
};
beforeEach(() => {
    errors.mockClear();
    getVisualQuality().setDeviceTier(EffectsQuality.High);
});
afterEach(() => {
    started.splice(0).forEach((system) => system.dispose());
    weathering.atlas.clear();
    weathering.clock.value.set(0, 0, 0, 0);
    expect(errors.mock.calls).toEqual([]);
});

describe('Things that stand on the map', () => {
    test('are told apart by their names', () => {
        const kinds: [string, LandmarkKind | undefined][] = [
            ['TREE12', LandmarkKind.Tree], ['POLE02', LandmarkKind.Mast], ['CAPOL01E', LandmarkKind.Mast], ['LT_EUR01', LandmarkKind.Lamp], ['LT_SGN01', LandmarkKind.Pole],
            ['SIGN03', LandmarkKind.Pole], ['WCRATE', LandmarkKind.Crate], ['CAPOLICE', undefined], ['GAPOWR', undefined], ['CAHSE01', undefined],
        ];
        for (const [name, kind] of kinds) {
            expect([name, getLandmarkKind(name)]).toEqual([name, kind]);
        }
    });
    test('the glass of a lamp is found at the upper end of its picture', () => {
        const palette = createPalette(), color = (index: number) => palette.getColorAsHex(index);
        const [bulb, ...others] = findBulbs(PICTURES.LT_GEN01, color);
        expect(others).toHaveLength(0);
        expect(Math.abs(bulb.x - 120)).toBeLessThanOrEqual(1);
        expect(Math.abs(bulb.y - 77)).toBeLessThanOrEqual(1);
        expect(findBulbs(PICTURES.POLE01, color)).toHaveLength(0);
    });
});

describe('Leaves', () => {
    /** Leaves that leave the trees within so many seconds of a gale. */
    const blow = (seconds: number, { gustAt, trees = 0 }: { gustAt?: (x: number, z: number) => number; trees?: number } = {}) => {
        const things = Array.from({ length: trees }, (_, i) => createThing('TREE01', MIDDLE - 6 + (i % 8), MIDDLE - 6 + Math.floor(i / 8)));
        const { run, ctx, wind, weather, outdoors: { trees: { types } } } = begin({ things }) as any;
        Object.assign(weather, { kind: WeatherKind.Gale, intensity: 1, gustAt });
        Object.assign(wind, { x: 700, z: -400 });
        const spawn = spyOn(ctx.particles, 'spawn');
        run(seconds);
        return spawn.mock.calls.filter(([type]: any) => types.leaves.includes(type)).length;
    };
    test('most of them go when a gust arrives', () => {
        const steady = blow(4), front = blow(4, { gustAt: (x) => (x < (MIDDLE + 2) * TILE ? 1 : 0) });
        expect(steady).toBeGreaterThan(2);
        expect(front).toBeGreaterThan(steady * 2);
    });
    test('a wood does not lose more than some single trees', () => {
        const few = blow(4, { trees: 12 }), many = blow(4, { trees: 48 });
        // Trees take the wind from each other.
        expect(few).toBeGreaterThan(15);
        expect(many).toBeLessThan(few * 1.6);
    });
});

describe('A tank that poses as a tree', () => {
    const start = (isMine: boolean) => {
        const stage = begin(), { localPlayer, events, outdoors: { landmarks } } = stage;
        const look = { rules: { name: 'TREE01' } };
        const tank: any = { owner: isMine ? localPlayer : {}, tile: { rx: MIDDLE - 3, ry: MIDDLE - 1 }, disguiseTrait: { getDisguise: () => look, hasTerrainDisguise: () => tank.isPosing } };
        const pose = (isPosing: boolean) => {
            tank.isPosing = isPosing;
            events.dispatch({ type: EventType.ObjectDisguiseChange, target: tank } as any);
            stage.run(0.3);
            return landmarks.visible.filter(({ kind }) => kind === LandmarkKind.Tree).length - 2;
        };
        return { ...stage, tank, pose };
    };
    test('loses leaves like the real ones, until it is one no longer', () => {
        const { pose, remove, objects, tank, run, outdoors: { landmarks } } = start(false);
        expect(pose(true)).toBe(1);
        expect(landmarks.visible.find(({ x }) => x === (MIDDLE - 2.5) * TILE)!.figure).toBeDefined();
        expect(pose(true)).toBe(1);
        expect(pose(false)).toBe(0);
        pose(true);
        objects.push(tank);
        remove(tank);
        run(0.3);
        expect(landmarks.visible.filter(({ kind }) => kind === LandmarkKind.Tree)).toHaveLength(2);
    });
    test('stays a tank for its owner', () => {
        expect(start(true).pose(true)).toBe(0);
    });
});

describe('Wires', () => {
    const row = (...columns: number[]) => columns.map((rx) => createThing('POLE01', rx, MIDDLE + 5));
    const spansOf = ({ outdoors: { wires } }: ReturnType<typeof begin>) => (wires as any).spans as { swing: number; snow: number; wires: { from: { y: number }; to: { y: number } }[] }[];
    test('hang between masts that belong together', () => {
        const stage = begin({ things: row(MIDDLE - 6, MIDDLE - 1, MIDDLE + 4) });
        expect(spansOf(stage)).toHaveLength(2);
        expect(spansOf(stage)[0].wires).toHaveLength(2);
        expect(spansOf(stage)[0].wires[0].from.y).toBeGreaterThan(300);
        expect(spansOf(begin({ things: row(MIDDLE - 9, MIDDLE + 4) }))).toHaveLength(0);
        expect(spansOf(begin({ things: row(MIDDLE - 1, MIDDLE) }))).toHaveLength(0);
    });
    test('do not lead through a house', () => {
        const stage = begin({ things: [createThing('POLE01', MIDDLE - 3, MIDDLE), createThing('POLE01', MIDDLE + 4, MIDDLE)] });
        expect(spansOf(stage)).toHaveLength(1);
        const { place, run, objects, remove, outdoors } = stage;
        place({ isBuilding: () => true, isOverlay: () => false, rules: {}, art: { height: 4 } }, [0, 1].map((rx) => [MIDDLE + rx, MIDDLE] as [number, number]), true);
        // Another mast lets them all be hung up again.
        remove(objects.find(({ rules }) => rules.name === 'POLE01'));
        run(12);
        expect(outdoors.wires.count).toBe(0);
    });
    test('swing out in a gale and hang still in calm air', () => {
        const stage = begin({ things: row(MIDDLE - 1, MIDDLE + 4) }), { wind, run } = stage;
        Object.assign(wind, { x: 0, z: 0 });
        run(3);
        expect(Math.abs(spansOf(stage)[0].swing)).toBeLessThan(0.01);
        Object.assign(wind, { x: 0, z: 900 });
        run(3);
        expect(Math.abs(spansOf(stage)[0].swing)).toBeGreaterThan(0.4);
    });
    test('carry snow until an explosion shakes them', () => {
        const stage = begin({ things: row(MIDDLE - 1, MIDDLE + 4) }), { weather, wind, run, ctx } = stage;
        Object.assign(wind, { x: 40, z: 0 });
        Object.assign(weather, { snow: 0.8, snowfall: 1 });
        run(30);
        expect(spansOf(stage)[0].snow).toBe(1);
        ctx.signals.blast.emit({ x: (MIDDLE + 1.5) * TILE, y: 0, z: (MIDDLE + 5) * TILE, power: 2, kind: 'shell' });
        run(0.2);
        expect(spansOf(stage)[0].snow).toBeLessThan(0.3);
    });
    test('fall down with their mast and are gone after a while', () => {
        const stage = begin({ things: row(MIDDLE - 6, MIDDLE - 1, MIDDLE + 4) }), { run, objects, remove, noises } = stage;
        const masts = objects.filter(({ rules }) => rules.name === 'POLE01');
        remove(masts[1]);
        run(3);
        // They hang from the masts that still stand.
        expect(spansOf(stage)).toHaveLength(2);
        expect(spansOf(stage).map(({ wires: [{ from, to }] }) => [from.y, to.y].filter((y) => y < 20).length)).toEqual([1, 1]);
        expect(noises.some(({ material }) => material === 'metal')).toBe(true);
        run(10);
        expect(spansOf(stage)).toHaveLength(0);
    });
    test('old devices draw few of them, the weakest none', () => {
        const things = [-5, -2, 1, 4].flatMap((rx) => [2, 4, 6].map((ry) => createThing('POLE01', MIDDLE + rx, MIDDLE + ry)));
        const stage = begin({ things }), { run, outdoors } = stage;
        const count = (tier: QualityTier) => {
            getVisualQuality().setDeviceTier(tier);
            const draw = spyOn(outdoors.wires as any, 'move');
            run(0.04);
            const { length } = draw.mock.calls;
            draw.mockRestore();
            return length;
        };
        const most = count(EffectsQuality.High);
        expect(most).toBeGreaterThan(8);
        expect(count(EffectsQuality.Low)).toBeLessThan(most);
        expect(count(EffectsQuality.Minimal)).toBe(0);
    });
});

describe('Street lamps', () => {
    const lamp = createThing('LT_GEN01', MIDDLE - 3, MIDDLE + 3);
    const stageOf = ({ outdoors }: ReturnType<typeof begin>) => (outdoors as any).stage as { glow: { count: number }; lights: { count: number } };
    test('go on below dark clouds and off again', () => {
        const stage = begin({ things: [lamp] }), { weather, run } = stage;
        run(4);
        expect(stageOf(stage).lights.count).toBe(0);
        Object.assign(weather, { kind: WeatherKind.Storm, intensity: 1 });
        run(4);
        expect(stageOf(stage).lights.count).toBe(1);
        expect(stageOf(stage).glow.count).toBeGreaterThanOrEqual(2);
        weather.kind = WeatherKind.Clear;
        run(4);
        expect(stageOf(stage).glow.count).toBe(0);
    });
    test('shine out of the lantern of their model in the 3D view', () => {
        const stage = begin({ things: [lamp] }), { weather, run, outdoors, system: { ctx } } = stage;
        const model = createModel('LT_GEN01', [0, 0, 0, 16, 0, 0, 0, 280, 0]);
        model.def.points = { lamp: { part: 0, at: [[93, 272, 0]] } };
        const models = new FakeModels({ LT_GEN01: model }), figure = models.show(model);
        const x = (MIDDLE - 2.5) * TILE, z = (MIDDLE + 3.5) * TILE;
        figure.place.set(x, 0, z);
        const add = spyOn((outdoors as any).stage.glow, 'add');
        const readGlows = () => add.mock.calls.filter(([sprite]) => sprite === ctx.kit.sprites.glow[0]).map(([, , , glowX, y, glowZ]) => Math.hypot(glowX - x - 93, y - 272, glowZ - z));
        Object.assign(weather, { kind: WeatherKind.Storm, intensity: 1 });
        run(4);
        // The classic view keeps to the picture.
        expect(Math.min(...readGlows())).toBeGreaterThan(50);
        add.mockClear();
        models.placed.set(lamp, figure);
        ctx.models.source = models;
        run(1);
        expect(readGlows().length).toBeGreaterThan(10);
        expect(Math.max(...readGlows())).toBeLessThan(15);
    });
    test('only wet roads mirror them', () => {
        const count = (terrainType: TerrainType, wetness: number) => {
            const stage = begin({ things: [lamp], terrainType });
            Object.assign(stage.weather, { kind: WeatherKind.Storm, intensity: 1, wetness });
            stage.run(4);
            return stageOf(stage).glow.count;
        };
        const dry = count(TerrainType.Pavement, 0);
        expect(count(TerrainType.Pavement, 1)).toBeGreaterThan(dry);
        expect(count(TerrainType.Clear, 1)).toBe(dry);
    });
    test('fail next to a tornado', () => {
        const stage = begin({ things: [lamp] }), { weather, run } = stage;
        Object.assign(weather, { kind: WeatherKind.Tornado, intensity: 1 });
        weather.kind = WeatherKind.Storm;
        run(4);
        weather.whirl = { x: (MIDDLE - 2) * TILE, z: (MIDDLE + 3) * TILE, radius: 2000, strength: 1 };
        let dark = 0;
        for (let i = 0; i < 40; i++) {
            run(0.25);
            dark += Number(!stageOf(stage).lights.count);
        }
        expect(dark).toBeGreaterThan(8);
    });
});

describe('Crates', () => {
    test('their straps flutter only in strong wind', () => {
        const stage = begin({ things: [createThing('CRATE', MIDDLE - 2, MIDDLE + 4)] }), { wind, run, outdoors } = stage;
        const put = spyOn((outdoors as any).stage, 'put');
        const { strap } = (outdoors as any).straps.types.cloth;
        const count = () => put.mock.calls.filter(([sprite]) => sprite === strap).length;
        Object.assign(wind, { x: 100, z: 0 });
        run(1);
        expect(count()).toBe(0);
        Object.assign(wind, { x: 800, z: 0 });
        run(1);
        expect(count()).toBeGreaterThan(20);
    });
});
