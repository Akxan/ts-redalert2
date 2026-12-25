import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { shade } from '@/engine/gfx/lighting/shade';
import { readLean, sway, SWAY_CELL, SWAY_CELLS, TREE_GIVE } from '@/engine/gfx/sway/sway';
import { weathering } from '@/engine/gfx/weathering/weathering';
import { TerrainType } from '@/engine/type/TerrainType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { WeatherState } from '@/engine/vfx/core/VfxSignals';
import { BuildingLooks, BuildingState } from '@/engine/vfx/life/BuildingLooks';
import { Pictures } from '@/engine/vfx/life/Pictures';
import { ChimneySmoke } from '@/engine/vfx/outdoors/houses/ChimneySmoke';
import { readHouse } from '@/engine/vfx/outdoors/houses/HouseShape';
import { LocalAir, toGale } from '@/engine/vfx/outdoors/LocalAir';
import { describeLoose } from '@/engine/vfx/outdoors/loose/looseKinds';
import { OutdoorsTypes } from '@/engine/vfx/outdoors/OutdoorsTypes';
import { getTinder } from '@/engine/vfx/weather/tinder';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createPalette } from '../gfx/weatheringFixture';
import { createFile, createHouse } from './lifeFixture';
import { drawHouse, mapOf, MIDDLE, startOutdoors } from './outdoorsFixture';
import { boxCorners, createModel, FakeModels, findBottom } from './pieceFixture';

const TILE = 256;
const errors = spyOn(console, 'error').mockImplementation(() => { });
const started: { dispose(): void }[] = [];
const start = (options?: Parameters<typeof startOutdoors>[0]) => {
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
    weathering.flow.value.set(0, 0, 0, 0);
    expect(errors.mock.calls).toEqual([]);
});

describe('Air at a place', () => {
    test('a gust arrives at one place after the other', () => {
        const { ctx, wind, weather } = start();
        const air = new LocalAir(ctx);
        Object.assign(wind, { x: 600, z: 0 });
        weather.kind = WeatherKind.Gale;
        air.update();
        expect(air.at(0, 0)).toEqual({ x: 600, z: 0 });
        weather.gustAt = (x) => (x > MIDDLE * TILE + 500 ? 1 : 0.2);
        air.update();
        expect(air.at(MIDDLE * TILE, 0).x).toBeCloseTo(600);
        expect(air.at(MIDDLE * TILE + 900, 0).x).toBeGreaterThan(700);
        expect(air.galeOver(MIDDLE * TILE + 900, 0)).toBeGreaterThan(air.galeAt(MIDDLE * TILE, 0));
    });
    test('the front of a gust is where the next moment brings more wind', () => {
        const { ctx, wind, weather } = start();
        const air = new LocalAir(ctx), edge = MIDDLE * TILE;
        Object.assign(wind, { x: 900, z: 0 });
        weather.kind = WeatherKind.Gale;
        air.update();
        expect(air.frontAt(edge, 0)).toBe(0);
        weather.gustAt = (x) => (x < edge ? 0.8 : 0);
        air.update();
        expect(air.frontAt(edge + 300, 0)).toBe(1);
        expect(air.frontAt(edge - 300, 0)).toBe(0);
        expect(air.frontAt(edge + 3000, 0)).toBe(0);
    });
    test('a tornado turns it, draws it in and lifts it', () => {
        const { ctx, wind, weather } = start();
        const air = new LocalAir(ctx);
        Object.assign(wind, { x: 0, z: 0 });
        weather.whirl = { x: 0, z: 0, radius: 2000, strength: 1 };
        air.update();
        const { x, z } = air.at(700, 0);
        expect(x).toBeLessThan(-200);
        expect(Math.abs(z)).toBeGreaterThan(500);
        expect(air.riseAt(100, 40, 0)).toBeGreaterThan(1000);
        expect(air.pullAt(2100, 0)).toBe(0);
        expect(Math.hypot(...Object.values(air.at(2100, 0)))).toBe(0);
    });
    test('nothing flies in a breeze', () => {
        expect(toGale(200)).toBe(0);
        expect(toGale(2000)).toBe(1);
    });
});

describe('Trees and signs in the wind', () => {
    const leanAt = (rx: number, ry: number) => {
        const cell = (value: number) => Math.floor((value * TILE) / SWAY_CELL) & (SWAY_CELLS - 1);
        const at = (cell(rx) + cell(ry) * SWAY_CELLS) * 4;
        const data = sway.field.value.image.data as Uint8Array;
        return { right: data[at] - 128, down: data[at + 1] - 128, flutter: data[at + 2], shake: data[at + 3] };
    };
    test('lean with the wind and stand up again when the match is over', () => {
        const { run, wind, system } = start();
        Object.assign(wind, { x: 600, z: -600 });
        run(4);
        const { right, down, flutter, shake } = leanAt(MIDDLE, MIDDLE);
        expect(right).toBeGreaterThan(50);
        expect(Math.abs(down)).toBeLessThan(6);
        expect(flutter).toBeGreaterThan(150);
        expect(shake).toBeGreaterThan(100);
        system.dispose();
        expect(leanAt(MIDDLE, MIDDLE)).toEqual({ right: 0, down: 0, flutter: 0, shake: 0 });
    });
    test('the effects can ask how far the top of a tree has moved', () => {
        const { run, wind } = start();
        const lean = { right: 0, down: 0 };
        const read = () => readLean(MIDDLE * TILE, MIDDLE * TILE, lean);
        Object.assign(wind, { x: 0, z: 0 });
        run(1);
        read();
        expect(Math.abs(lean.right)).toBeLessThan(0.02);
        Object.assign(wind, { x: -900, z: 900 });
        run(5);
        read();
        expect(lean.right).toBeWithin(-1.25 * TREE_GIVE - 0.01, -0.5 * TREE_GIVE);
        expect(Math.abs(lean.down)).toBeLessThan(0.03);
    });
    test('lean the same everywhere, however short the frames are', () => {
        const { run, wind } = start();
        Object.assign(wind, { x: 600, z: -600 });
        run(5, 120);
        const leans = [0, 1.5, 3].map((far) => leanAt(MIDDLE, MIDDLE + far).right);
        expect(Math.min(...leans)).toBeGreaterThan(50);
        expect(Math.max(...leans) - Math.min(...leans)).toBeLessThan(4);
    });
    test('bend further in a gust, however strong the gale is', () => {
        const { run, wind } = start();
        const lean = (speed: number) => {
            Object.assign(wind, { x: speed / 2, z: -speed / 2 });
            run(6);
            return leanAt(MIDDLE, MIDDLE).right;
        };
        const breeze = lean(150), lull = lean(1100), gust = lean(2000);
        expect(breeze).toBeLessThan(12);
        expect(lull).toBeGreaterThan(40);
        expect(gust).toBeGreaterThan(lull * 1.3);
    });
    test('flags wave faster in a gale than in a breeze', () => {
        const { run, wind } = start();
        Object.assign(wind, { x: 60, z: 0 });
        run(0.2);
        const { breeze } = sway;
        Object.assign(wind, { x: 900, z: 0 });
        run(0.2);
        expect(sway.breeze).toBeGreaterThan(breeze * 3);
    });
});

describe('Shape of a house', () => {
    test('edges, roofs and windows are found in the picture', () => {
        const image = drawHouse(), pictures = new Pictures();
        pictures.open({ imageFinder: { tryFind: () => createFile([image]) } } as any);
        const facade = new BuildingLooks(pictures).getFacade(createHouse({}), BuildingState.Intact);
        const palette = createPalette();
        const shape = readHouse(image, mapOf(image), facade, (index) => palette.getColorAsHex(index), new VfxRandom(3));
        const columns = shape.eaves.reduce((sum, { rows }) => sum + rows.length, 0);
        expect(columns).toBeGreaterThan(80);
        shape.eaves.forEach(({ rows, falls }) => falls.forEach((fall, i) => expect(fall).toBeLessThanOrEqual(image.y + image.height - rows[i])));
        expect(shape.roof.length).toBeGreaterThan(80);
        shape.roof.forEach(({ x, y }) => expect(y).toBeLessThan(image.y + 60 - Math.abs(x - 120) / 2 + 6));
        expect(shape.windows.length).toBeGreaterThan(6);
        expect(shape.windows.some(({ isLit }) => isLit)).toBe(true);
        expect(shape.windows.some(({ isLit }) => !isLit)).toBe(true);
    });
});

describe('Loose things', () => {
    const above = { x: MIDDLE * TILE + 900, y: 500, z: MIDDLE * TILE + 900 };
    test('a sheet flies with the wind, clatters and lies down', () => {
        const { outdoors: { flyers }, ctx, run, wind, noises } = start();
        const kinds = describeLoose(new OutdoorsTypes(ctx));
        Object.assign(wind, { x: 700, z: 0 });
        flyers.launch(kinds.sheet, above);
        const [sheet] = (flyers as any).flyers;
        run(3);
        expect(sheet.x).toBeGreaterThan(above.x + 400);
        Object.assign(wind, { x: 0, z: 0 });
        run(3);
        expect(sheet.isLying).toBe(true);
        expect(sheet.y).toBeLessThan(2);
        expect(noises.some(({ material }) => material === 'metal')).toBe(true);
        run(30);
        expect(flyers.count).toBe(0);
    });
    test('it shakes before it breaks away', () => {
        const { outdoors: { flyers }, ctx, run, wind } = start();
        Object.assign(wind, { x: 700, z: 0 });
        flyers.launch(describeLoose(new OutdoorsTypes(ctx)).tile, above, 1);
        const [tile] = (flyers as any).flyers;
        run(0.8);
        expect(tile.x).toBe(above.x);
        run(0.6);
        expect(tile.x).toBeGreaterThan(above.x);
    });
    test('in the 3D view it is a model that turns over in the air and lies flat on the ground', () => {
        const { outdoors: { flyers }, ctx, run, wind, system } = start(), kinds = describeLoose(new OutdoorsTypes(ctx));
        const plate = boxCorners({ half: [50, 1, 26] }), source = new FakeModels({ PC_SHEET: createModel('PC_SHEET', plate), PC_SHEET_RIBBED: createModel('PC_SHEET_RIBBED', plate) });
        ctx.models.source = source;
        run(0.05);
        Object.assign(wind, { x: 700, z: 0 });
        flyers.launch(kinds.sheet, above);
        run(0.1);
        const [figure] = source.figures, before = figure.turn.clone();
        let turned = 0;
        for (let i = 0; i < 6; i++) {
            run(0.1);
            turned += figure.turn.angleTo(before);
            before.copy(figure.turn);
        }
        expect(turned).toBeGreaterThan(0.3);
        Object.assign(wind, { x: 0, z: 0 });
        run(7);
        expect(findBottom(figure)).toBeLessThan(1);
        expect(Math.abs(figure.place.y)).toBeLessThan(3);
        run(30);
        expect(source.figures.size).toBe(0);
        flyers.launch(kinds.sheet, above);
        run(0.1);
        expect(source.figures.size).toBe(1);
        // The classic view goes on with a picture.
        ctx.models.source = undefined;
        run(0.1);
        expect((flyers as any).flyers[0].piece).toBeUndefined();
        system.dispose();
    });
    test('water swallows it', () => {
        const { outdoors: { flyers }, ctx, run } = start({ terrainType: TerrainType.Water });
        flyers.launch(describeLoose(new OutdoorsTypes(ctx)).board, above);
        run(3);
        expect(flyers.count).toBe(0);
    });
    test('there are never more of them than the device can take', () => {
        const { outdoors: { flyers }, ctx } = start();
        const { greenLeaf } = describeLoose(new OutdoorsTypes(ctx));
        for (let i = 0; i < 1000; i++) {
            flyers.launch(greenLeaf, above);
        }
        expect(flyers.count).toBeLessThanOrEqual(150);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        expect(flyers.load).toBeGreaterThan(1);
    });
});

describe('Houses in weather', () => {
    const houseOf = ({ outdoors, house }: ReturnType<typeof start>) => outdoors.houses.get(house)!;
    test('are found with their shape', () => {
        const stage = start();
        expect(stage.outdoors.houses.list).toHaveLength(1);
        expect(houseOf(stage).shape!.eaves.length).toBeGreaterThan(0);
    });
    test('a ruin loses much more than a sound house', () => {
        const count = (health: number) => {
            const stage = start({ health });
            Object.assign(stage.wind, { x: 900, z: 100 });
            stage.run(25);
            return houseOf(stage).memory.lost;
        };
        const sound = count(100);
        expect(sound).toBeLessThan(4);
        expect(count(10)).toBeGreaterThan(sound + 2);
    });
    test('snow hangs over the edges and comes down with a hit', () => {
        const stage = start(), { weather, run, house } = stage;
        Object.assign(weather, { snow: 1, snowfall: 1 });
        run(40);
        const sum = () => houseOf(stage).memory.overhang.reduce((all, size) => all + size, 0);
        const before = sum();
        expect(before).toBeGreaterThan(3);
        house.healthTrait.health = 60;
        run(1);
        expect(sum()).toBeLessThan(before * 0.3);
        expect(houseOf(stage).shaken).toBeGreaterThan(0.2);
    });
    test('where there is too much of it the smaller cornices are left out', () => {
        const stage = start(), { weather, run, outdoors } = stage;
        Object.assign(weather, { snow: 1, snowfall: 1 });
        run(90);
        const { overhang } = houseOf(stage).memory;
        const list = houseOf(stage), many = Array.from({ length: 12 }, () => list);
        const { snow } = outdoors as any;
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        for (let i = 0; i < 100; i++) {
            snow.update(0.04, many);
        }
        expect(overhang.length * many.length).toBeGreaterThan(180);
        expect(snow.drawn).toBeGreaterThan(20);
        expect(snow.drawn).toBeLessThanOrEqual(90 + many.length);
        for (let i = 0; i < 100; i++) {
            snow.update(0.04, [list]);
        }
        expect(snow.drawn).toBeGreaterThan(overhang.length * 0.6);
    });
    test('an explosion shakes only what is near', () => {
        const stage = start(), { weather, run, ctx } = stage;
        Object.assign(weather, { snow: 1, snowfall: 1 });
        run(30);
        const { shaken } = houseOf(stage);
        ctx.signals.blast.emit({ x: 0, y: 0, z: 0, power: 1, kind: 'shell' });
        expect(houseOf(stage).shaken).toBe(shaken);
        ctx.signals.blast.emit({ x: (MIDDLE + 1) * TILE, y: 0, z: MIDDLE * TILE, power: 1, kind: 'shell' });
        expect(houseOf(stage).shaken).toBeGreaterThan(shaken);
    });
    test('icicles grow with the ice and fall in the thaw', () => {
        const { weather, run, noises, system } = start();
        const frost = weathering.frost.value;
        weather.ice = 0.8;
        run(60);
        expect(frost.x).toBe(0.8);
        expect(frost.y).toBeGreaterThan(0.5);
        for (let i = 0; i < 60; i++) {
            weather.ice -= 0.01;
            run(0.5);
        }
        expect(frost.y).toBeLessThan(0.2);
        expect(noises.some(({ material }) => material === 'glass')).toBe(true);
        system.dispose();
        expect(frost.toArray()).toEqual([0, 0, 0, 0]);
    });
    test('windows burst next to a tornado and stay broken', () => {
        const stage = start(), { weather, run, noises } = stage;
        weather.whirl = { x: (MIDDLE + 1) * TILE, z: MIDDLE * TILE, radius: 2000, strength: 1 };
        run(12);
        const { broken } = houseOf(stage).memory;
        expect(broken.size).toBeGreaterThan(2);
        expect(noises.some(({ material }) => material === 'glass')).toBe(true);
        weather.whirl = undefined;
        const { size } = broken;
        run(3);
        expect(broken.size).toBe(size);
        // The picture of the damaged house has fewer windows, the panes stay where they broke.
        const count = houseOf(stage).shape!.windows.length;
        stage.house.healthTrait.level = HealthLevel.Red;
        const put = spyOn((stage.outdoors as any).stage, 'put');
        run(1);
        expect(houseOf(stage).shape!.windows.length).toBeLessThan(count / 2);
        const { pane } = (stage.outdoors as any).windows.types.house;
        expect(put.mock.calls.filter(([sprite]) => sprite === pane).length).toBeGreaterThanOrEqual(size * 24);
    });
    test('gutters run over in heavy rain and fill puddles', () => {
        const { weather, run, ctx, outdoors } = start();
        const spill = spyOn(ctx.terrain, 'spill');
        run(1);
        const { solid } = (outdoors as any).stage;
        const before = solid.count;
        Object.assign(weather, { rain: 1, wetness: 1 });
        weathering.flow.value.x = 1;
        run(2);
        expect(solid.count).toBeGreaterThan(before + 4);
        expect(spill).toHaveBeenCalled();
    });
});

describe('Shadows', () => {
    test('fade below closed clouds and are blue on snow', () => {
        const { weather, run, system } = start();
        expect(shade.value.toArray()).toEqual([0, 0, 0, 1]);
        weather.kind = WeatherKind.Blizzard;
        run(3);
        expect(shade.value.w).toBeWithin(0.5, 0.95);
        weather.snow = 1;
        run(40);
        expect(shade.value.w).toBeWithin(0.2, 0.5);
        expect(shade.value.z).toBeGreaterThan(shade.value.x * 2);
        Object.assign(weather, { kind: WeatherKind.Clear, snow: 0 });
        run(60);
        expect(shade.value.w).toBeCloseTo(1, 2);
        weather.kind = WeatherKind.Storm;
        run(20);
        system.dispose();
        expect(shade.value.toArray()).toEqual([0, 0, 0, 1]);
    });
});

describe('Damaged and heated roofs', () => {
    const houseOf = ({ outdoors, house }: ReturnType<typeof start>) => outdoors.houses.get(house)!;
    const spriteOf = ({ outdoors }: ReturnType<typeof start>, pick: (types: OutdoorsTypes) => unknown) => {
        const put = spyOn((outdoors as any).stage, 'put'), sprite = pick((outdoors as any).tarps.types);
        return () => put.mock.calls.filter(([drawn]) => drawn === sprite).length;
    };
    test('a tarpaulin covers the holes until a gale takes it', () => {
        const sound = start(), countSound = spriteOf(sound, ({ cloth }) => cloth.tarp);
        sound.run(1);
        expect(countSound()).toBe(0);
        const stage = start({ health: 40 }), { wind, run, outdoors } = stage, count = spriteOf(stage, ({ cloth }) => cloth.tarp);
        // Not everybody has one.
        Object.defineProperty(houseOf(stage), 'chance', { value: 0.4 });
        run(1);
        expect(count()).toBeGreaterThan(20);
        Object.assign(wind, { x: 1100, z: 0 });
        const launch = spyOn(outdoors.flyers, 'launch'), { memory } = houseOf(stage);
        for (let i = 0; i < 60 && !memory.uncovered; i++) {
            run(10);
        }
        const { cloth } = describeLoose((outdoors as any).tarps.types);
        expect(launch.mock.calls.some(([kind]) => kind.sprite === cloth.sprite)).toBe(true);
        expect(memory.uncovered).toBeGreaterThan(0);
    });
    test('a power plant melts its roof free while it runs', () => {
        const melt = (isOn: boolean) => {
            weathering.clock.value.z = 0;
            const stage = start({ rules: { power: 200, aiBasePlanningSide: 1 } });
            stage.house.poweredTrait = { isPoweredOn: () => isOn };
            weathering.clock.value.z = 1;
            Object.assign(stage.weather, { snow: 1, snowfall: 1 });
            stage.run(30);
            return { free: houseOf(stage).wear.y, hanging: houseOf(stage).memory.overhang.reduce((sum, size) => sum + size, 0) };
        };
        const warm = melt(true), cold = melt(false);
        expect(warm.free).toBeGreaterThan(0.4);
        expect(cold.free).toBe(0);
        expect(warm.hanging).toBeLessThan(cold.hanging * 0.8);
    });
    test('a dish throws its ice off while it turns', () => {
        const count = (radar: boolean) => {
            const { weather, run, outdoors } = start({ rules: { radar } });
            const crumble = spyOn(outdoors.ice as any, 'crumble');
            weather.ice = 1;
            run(20);
            return crumble.mock.calls.length;
        };
        expect(count(true)).toBeGreaterThan(8);
        expect(count(false)).toBe(0);
    });
});

describe('Smoke that the game draws', () => {
    const PLANT = { x: 0, z: 0 }, names = ['PLANT_A'];
    function createSmoke(gale: number) {
        const air = { gale, galeOver: () => air.gale };
        const smoke = new ChimneySmoke(air as any, { findSmokeAnimations: () => names } as any);
        const [plume, flag] = [{ setOpacity: mock((_: number) => { }) }, { setOpacity: mock((_: number) => { }) }];
        const animate = (name: string) => ({ props: { getArt: () => ({ name }) } });
        smoke.connect({ renderableManager: { getRenderableByGameObject: () => ({ animations: new Map([[plume, animate('PLANT_AD')], [flag, animate('FLAG')]]) }) } } as any);
        const building = createHouse({}, { rules: { power: 200, aiBasePlanningSide: 0 }, position: { worldPosition: PLANT } });
        const house = { building, facade: { outline: { findOpenings: () => [] } } } as any;
        return { air, smoke, plume, flag, building, run: (seconds: number) => {
            for (let i = 0; i < seconds * 25; i++) {
                smoke.update(0.04, [house]);
            }
        } };
    }
    test('fades in a gale and comes back, everything else stays', () => {
        const { air, plume, flag, run } = createSmoke(0);
        run(1);
        expect(plume.setOpacity).not.toHaveBeenCalled();
        air.gale = 0.8;
        run(1);
        expect(plume.setOpacity).toHaveBeenLastCalledWith(0);
        air.gale = 0;
        run(1);
        expect(plume.setOpacity).toHaveBeenLastCalledWith(1);
        expect(flag.setOpacity).not.toHaveBeenCalled();
    });
    test('is only half there anyway while a chrono weapon holds the building', () => {
        const { plume, run, air, building } = createSmoke(0.8);
        run(1);
        building.warpedOutTrait = { isActive: () => true };
        air.gale = 0;
        run(1);
        expect(plume.setOpacity).toHaveBeenLastCalledWith(0.5);
    });
    test('is shown again when the module goes', () => {
        const { smoke, plume, run } = createSmoke(0.8);
        run(1);
        smoke.restore();
        expect(plume.setOpacity).toHaveBeenLastCalledWith(1);
        const { length } = plume.setOpacity.mock.calls;
        smoke.restore();
        expect(plume.setOpacity.mock.calls).toHaveLength(length);
    });
});

describe('Dry things near a fire', () => {
    const dry: WeatherState = { kind: WeatherKind.Clear, intensity: 1, rain: 0, snowfall: 0, wetness: 0, snow: 0, hail: 0, ice: 0, heat: 0, gale: 0, whirl: undefined } as any;
    test('heat and wind help the flames, whatever is wet or frozen does not burn', () => {
        expect(getTinder(dry)).toBe(1);
        expect(getTinder({ ...dry, heat: 1, gale: 1 })).toBeCloseTo(2.5);
        for (const damp of [{ rain: 0.5 }, { wetness: 0.8 }, { snow: 1 }, { ice: 0.6 }, { snowfall: 0.5 }, { hail: 0.7 }]) {
            expect(getTinder({ ...dry, heat: 1, ...damp })).toBe(0);
        }
    });
    test('they smoke before they burn, but only in great heat', () => {
        const count = (heat: number) => {
            const { ctx, weather, run, outdoors } = start();
            const spawn = spyOn(ctx.particles, 'spawn');
            weather.heat = heat;
            ctx.signals.fire.emit({ x: (MIDDLE + 4) * TILE, y: 0, z: (MIDDLE + 4) * TILE, size: 1, seconds: 4 } as any);
            const countWisps = () => spawn.mock.calls.filter(([type]) => type === (outdoors as any).smoulder.wisp).length;
            run(4);
            const wisps = countWisps();
            // The fire is out after four seconds.
            run(4);
            expect(countWisps()).toBe(wisps);
            return wisps;
        };
        expect(count(0)).toBe(0);
        expect(count(1)).toBeGreaterThan(5);
    });
});

describe('Behind a house', () => {
    test('the wind sweeps the snow from the side that it does not reach', () => {
        const sweep = (x: number, z: number) => {
            const { ctx, wind, weather, run, house } = start();
            const press = spyOn(ctx.terrain, 'press').mockImplementation(() => { });
            spyOn(ctx.terrain, 'snowAt').mockImplementation(() => 1);
            Object.assign(weather, { snow: 1, gale: 0.8 });
            Object.assign(wind, { x, z });
            run(2);
            const { worldPosition } = house.position;
            return press.mock.calls.map(([placeX, placeZ]) => [placeX - worldPosition.x, placeZ - worldPosition.z]);
        };
        // The front walls face +x and +z.
        const right = sweep(900, 0), left = sweep(0, 900);
        expect(right.length).toBeGreaterThan(20);
        right.forEach(([x]) => expect(x).toBeGreaterThan(200));
        expect(left.length).toBeGreaterThan(20);
        left.forEach(([, z]) => expect(z).toBeGreaterThan(200));
        expect(sweep(-900, 0)).toHaveLength(0);
    });
});

describe('Drifts', () => {
    test('a gale piles the snow up much faster than calm air, and there is no drift without snow', () => {
        const pile = (gale: number, snow = 1) => {
            const { weather, run, outdoors } = start();
            Object.assign(weather, { snow, snowfall: 1, gale });
            run(15);
            return outdoors.drifts.pile;
        };
        expect(pile(1)).toBeGreaterThan(pile(0) * 3);
        expect(pile(1, 0.1)).toBe(0);
    });
});

describe('The whole module', () => {
    const everything: [WeatherKind, object][] = [
        [WeatherKind.Storm, { rain: 1, wetness: 1, gale: 0.4 }], [WeatherKind.Gale, { gale: 1 }], [WeatherKind.Hail, { hail: 1, wetness: 0.5 }],
        [WeatherKind.Blizzard, { snowfall: 1, snow: 1, gale: 0.9 }], [WeatherKind.FreezingRain, { rain: 0.4, ice: 1 }], [WeatherKind.Heat, { heat: 1 }],
        [WeatherKind.SunShower, { rain: 0.3, wetness: 0.8 }], [WeatherKind.Aurora, { intensity: 1 }],
        [WeatherKind.Tornado, { gale: 0.6, whirl: { x: MIDDLE * TILE, z: MIDDLE * TILE, radius: 2000, strength: 1 } }],
    ];
    for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Ultra] as const) {
        test(`survives every kind of weather at quality ${tier}`, () => {
            getVisualQuality().setDeviceTier(tier);
            const { weather, wind, run, system, outdoors } = start({ health: 30 });
            for (const [kind, state] of everything) {
                Object.assign(weather, { rain: 0, snowfall: 0, wetness: 0, snow: 0, hail: 0, ice: 0, heat: 0, gale: 0, whirl: undefined, intensity: 1 }, { kind }, state);
                Object.assign(wind, { x: -700 * weather.gale - 60, z: 500 * weather.gale });
                run(4);
            }
            expect((system as any).slots.every(({ failed }: { failed: boolean }) => !failed)).toBe(true);
            if (tier === EffectsQuality.Minimal) {
                expect(outdoors.houses.list).toHaveLength(0);
                expect(outdoors.flyers.count).toBe(0);
            }
        });
    }
});
