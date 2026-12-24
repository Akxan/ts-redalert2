import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { dugGround } from '@/engine/gfx/material/dugGround';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { PAGE_SIZE } from '@/engine/vfx/terrain/TerrainPage';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { GameEventBus } from '@/game/GameEventBus';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createBuilding, createLighting, createMap, createScene } from './fixture';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => warnings.mockClear());

interface FakeSmudge {
    tile: { rx: number; ry: number };
    rules: { crater: boolean; burn: boolean };
    isSmudge(): boolean;
    getFoundation(): { width: number; height: number };
}
function createSmudge(rx: number, ry: number, burn = false, size = 1): FakeSmudge {
    return {
        tile: { rx, ry }, rules: { crater: !burn, burn }, isSmudge: () => true, getFoundation: () => ({ width: size, height: size }),
    };
}
/** Middle of a tile in world units. */
const at = (n: number) => (n + 0.5) * 256;

function createMatch(smudges: FakeSmudge[] = []) {
    const world = createMap(48);
    const lighting = createLighting();
    const scene = createScene();
    const spawned = new EventDispatcher<any, any>();
    const removed = new EventDispatcher<any, any>();
    const visible = new Map<FakeSmudge, boolean>();
    const module = new TerrainModule();
    const speed = { value: 2 };
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: lighting.source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    system.add(module);
    system.connect({
        game: {
            events: new GameEventBus(), map: world.map,
            getWorld: () => ({ getAllObjects: () => smudges, onObjectSpawned: spawned.asEvent(), onObjectRemoved: removed.asEvent() }),
        },
        theater: {},
        renderableManager: {
            getRenderableByGameObject: (smudge: FakeSmudge) => ({ setVisible: (value: boolean) => visible.set(smudge, value) }),
        },
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 20; i++) {
            system.update((time += 50));
        }
    };
    return { ...world, system, module, speed, spawned, removed, visible, run, grid: module.grid };
}

describe('craters of the match', () => {
    test('a new one becomes a hole and its image goes, removed it leaves none', () => {
        const { grid, spawned, removed, visible, run, system } = createMatch();
        const crater = createSmudge(10, 10);
        const replaced = createSmudge(20, 20);
        spawned.dispatch(undefined, crater);
        spawned.dispatch(undefined, replaced);
        run(0.1);
        expect(visible.get(crater)).toBe(false);
        expect(grid.reliefAt(at(10), at(10))).toBe(0);
        // A building is put on it before the hole is dug.
        removed.dispatch(undefined, replaced);
        run(1);
        expect(grid.reliefAt(at(10), at(10))).toBeLessThan(-20);
        expect(grid.reliefAt(at(20), at(20))).toBe(0);
        system.dispose();
        expect(visible.get(crater)).toBe(true);
    });

    test('one that an explosion dug already does not get deeper', () => {
        const { grid, spawned, run } = createMatch();
        grid.dig(at(10), at(10), 105, 31.5);
        const depth = grid.reliefAt(at(10), at(10));
        spawned.dispatch(undefined, createSmudge(10, 10));
        run(1);
        expect(grid.reliefAt(at(10), at(10))).toBeCloseTo(depth, 0);
    });

    test('that appear and disappear while the page sleeps leave nothing behind', () => {
        const { grid, spawned, removed, visible, run } = createMatch();
        for (let i = 0; i < 500; i++) {
            const smudge = createSmudge(i % 40, 5);
            spawned.dispatch(undefined, smudge);
            removed.dispatch(undefined, smudge);
        }
        run(1);
        expect(grid.pages.size).toBe(0);
        expect(visible.size).toBe(0);
    });

    test('get their image back when their page has to make room', () => {
        const { grid, spawned, visible, run } = createMatch();
        const smudge = createSmudge(2, 2, true);
        spawned.dispatch(undefined, smudge);
        run(1);
        expect(visible.get(smudge)).toBe(false);
        const page = [...grid.pages.values()][0];
        expect(page).toBeDefined();
        const craters = (grid as unknown as { onPage(page: unknown, exists: boolean): void });
        craters.onPage(page, false);
        expect(visible.get(smudge)).toBe(true);
    });
});

test('a line of sight goes on into the crater of the next page', () => {
    const { grid, system, run } = createMatch();
    const border = PAGE_SIZE * 2;
    for (let i = 0; i < 8; i++) {
        grid.dig(border - 140, PAGE_SIZE * 2.5, 128, 45);
        run(0.7);
    }
    const { pages, pagesWide } = (system as unknown as { slots: { module: TerrainModule }[] }).slots[0].module.picture as unknown as
        { pages: { image: { data: Uint8Array } }; pagesWide: number };
    const [slot, depth, rim] = pages.image.data.slice((2 + 2 * pagesWide) * 8);
    const [left, right] = [1, 2].map((px) => [...grid.pages.values()].find((page) => page.px === px && page.pz === 2)!);
    const own = -Math.min(...right.relief);
    expect(slot).toBe(right.slot + 1);
    expect(rim).toBeGreaterThan(5);
    expect(own).toBeLessThan(80);
    expect(depth).toBe(Math.ceil(-Math.min(...left.relief)));
});

describe('buildings', () => {
    test('make the ground below them even', () => {
        const { grid, place } = createMatch();
        grid.dig(at(12), at(12), 128, 40);
        expect(grid.reliefAt(at(12), at(12))).toBeLessThan(-30);
        place(createBuilding(2), [[12, 12], [13, 12], [12, 13], [13, 13]], true);
        expect(grid.reliefAt(at(12), at(12))).toBe(0);
        expect(grid.reliefAt(at(12) - PAGE_SIZE, at(12))).toBe(0);
    });

    test('leave the crater of their own explosion', () => {
        const { grid, place } = createMatch();
        const house = createBuilding(2);
        place(house, [[12, 12], [13, 12]], true);
        place(house, [[12, 12]], false);
        grid.dig(at(12), at(12), 128, 40);
        const depth = grid.reliefAt(at(12), at(12));
        expect(depth).toBeLessThan(-30);
        place(house, [[12, 12], [13, 12]], false);
        expect(grid.reliefAt(at(12), at(12))).toBe(depth);
    });
});

describe('weather', () => {
    test('rain fills a crater, frost turns it to ice, thaw to water', () => {
        const { grid, system, run } = createMatch();
        const { weather } = system.ctx;
        grid.dig(at(12), at(12), 128, 40);
        Object.assign(weather, { rain: 1, wetness: 1 });
        run(60);
        const depth = grid.waterAt(at(12), at(12));
        expect(depth).toBeGreaterThan(8);
        Object.assign(weather, { rain: 0, wetness: 0, snow: 1 });
        run(5);
        // Ice carries: the relief is its surface.
        expect(grid.reliefAt(at(12), at(12))).toBeGreaterThan(-40 + depth * 0.6);
        Object.assign(weather, { snow: 0, wetness: 0.5 });
        run(5);
        expect(grid.reliefAt(at(12), at(12))).toBeLessThan(-30);
        expect(grid.waterAt(at(12), at(12))).toBeGreaterThan(depth * 0.5);
    });

    test('long rain turns the ground of the whole map to mud, and it dries within minutes', () => {
        const { grid, module, system, speed, run } = createMatch();
        const { weather } = system.ctx;
        const mud = () => grid.mudAt(at(12), at(12));
        run(1);
        Object.assign(weather, { rain: 1, wetness: 1 });
        run(30);
        expect(mud()).toBe(0);
        run(210);
        expect(mud()).toBeGreaterThan(0.6);
        // Paused.
        speed.value = Number.EPSILON;
        const before = mud();
        Object.assign(weather, { rain: 0, wetness: 0 });
        run(60);
        expect(mud()).toBe(before);
        speed.value = 2;
        run(430);
        expect(mud()).toBe(0);
        module.soak(1);
        run(0.1);
        expect(mud()).toBeGreaterThan(0.6);
    });
});

test('shows its craters to what lies on the ground until the match ends', () => {
    const { system, grid, run } = createMatch();
    grid.dig(at(6), at(6), 128, 42);
    run(1);
    const { dugPages, dugLevels, dugFormat } = dugGround;
    const [pageSize, cell, stride, untouched] = dugFormat.value.toArray();
    const pages = dugPages.value!.image as { data: Uint8Array; width: number };
    const page = Math.floor(at(6) / pageSize);
    const layer = pages.data[(page * 2 + page * pages.width) * 4] - 1;
    const place = Math.floor((at(6) - page * pageSize) / cell) + 1;
    const level = (dugLevels.value!.image.data as Uint8Array)[(layer * stride * stride + place + place * stride) * 4] - untouched;
    expect(level).toBeCloseTo(grid.reliefAt(at(6), at(6)), -1);
    expect(level).toBeLessThan(-20);
    system.dispose();
    expect([dugPages.value, dugLevels.value]).toEqual([null, null]);
});

test('without readable tile pictures the match goes on', () => {
    const { system, run } = createMatch();
    run(0.2);
    expect(system.get3DObject().visible).toBe(true);
    expect((system as unknown as { slots: { failed: boolean }[] }).slots.every((slot) => !slot.failed)).toBe(true);
    system.dispose();
});
