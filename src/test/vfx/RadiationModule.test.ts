import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { getPoisonRamps, mixPoison, readRadColor } from '@/engine/vfx/core/poisonColors';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { Contamination } from '@/engine/vfx/radiation/Contamination';
import { RadiationModule } from '@/engine/vfx/radiation/RadiationModule';
import { Sufferers, taintOf } from '@/engine/vfx/radiation/Sufferers';
import { Fallout } from '@/engine/vfx/sound/Fallout';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { Figure } from '@/engine/view3d/model/Figure';
import { packSickness } from '@/engine/view3d/model/sicknessShader';
import { Coords } from '@/game/Coords';
import { GameEventBus } from '@/game/GameEventBus';
import { ShroudType } from '@/game/map/MapShroud';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

const SIZE = 40;
const MIDDLE = SIZE / 2;
const CENTER = (MIDDLE + 0.5) * 256;
const FULL = 500;

/** Level of a site at a tile, the way the match counts it. */
const falloff = (rx: number, ry: number, radius: number) => Math.max(0, 1 - Math.hypot(rx - MIDDLE, ry - MIDDLE) / radius);
function createLand() {
    const land = new Contamination(SIZE, SIZE, new THREE.Texture());
    const cells = () => new Map([...Array(SIZE * SIZE).keys()].map((i) => [`${i % SIZE},${Math.floor(i / SIZE)}`, i]));
    const poison = (radius: number, level = 1) => {
        for (const key of cells().keys()) {
            const [rx, ry] = key.split(',').map(Number);
            land.set(rx, ry, level * falloff(rx, ry, radius));
        }
    };
    const run = (seconds: number) => {
        for (let time = 0; time < seconds; time += 1 / 30) {
            land.update(1 / 30 + 1e-6);
        }
    };
    const at = (dx: number) => ({ glow: landPoison.glowAt(CENTER + dx * 256, CENTER), dead: landPoison.deadAt(CENTER + dx * 256, CENTER) });
    return { land, poison, run, at };
}

describe('contaminated land', () => {
    test('the poison runs out from the middle, and the land dies behind it', () => {
        const { land, poison, run, at } = createLand();
        poison(9);
        run(0.4);
        expect(at(0).glow).toBeGreaterThan(0.1);
        expect(at(7).glow).toBe(0);
        run(3);
        expect(at(0).glow).toBeGreaterThan(0.9);
        expect(at(7).glow).toBeGreaterThan(0.1);
        expect(at(0).dead).toBeGreaterThan(at(7).dead);
        run(8);
        expect(at(0).dead).toBe(1);
        land.dispose();
    });

    test('the light goes out bit by bit, the dead land stays and grows back after a long time', () => {
        const { land, poison, run, at } = createLand();
        poison(9);
        run(6);
        poison(9, 0);
        let last = at(0).glow;
        for (let i = 0; i < 40; i++) {
            run(0.25);
            expect(last - at(0).glow).toBeLessThan(0.12);
            last = at(0).glow;
        }
        run(20);
        expect(land.hot).toHaveLength(0);
        expect(at(0)).toEqual({ glow: 0, dead: 1 });
        run(120);
        expect(at(0).dead).toBe(1);
        run(200);
        expect(at(0).dead).toBeWithin(0.1, 0.95);
        run(200);
        expect(at(0).dead).toBe(0);
        expect(land.isClean).toBe(true);
        expect(landPoison.isPoisoned).toBe(false);
        land.dispose();
    });

    test('around it the land falls ill in a belt, but does not die and does not glow', () => {
        const { land, poison, run, at } = createLand();
        poison(6);
        run(20);
        expect(at(5).glow).toBeGreaterThan(0);
        expect(at(6).glow).toBe(0);
        expect(at(6).dead).toBeWithin(0.1, 0.5);
        expect(at(7).dead).toBeLessThan(at(6).dead);
        expect(at(9).dead).toBe(0);
        poison(6, 0);
        run(600);
        expect(at(6).dead).toBe(0);
        expect(land.isClean).toBe(true);
        land.dispose();
    });

    test('is nowhere outside of the map', () => {
        const { land, run } = createLand();
        [[-1, 3], [3, -1], [SIZE, 3], [3, SIZE]].forEach(([rx, ry]) => land.set(rx, ry, 1));
        run(1);
        expect(land.isClean).toBe(true);
        expect(landPoison.glowAt(-300, 100)).toBe(0);
        land.dispose();
        expect(landPoison.glowAt(CENTER, CENTER)).toBe(0);
    });

    test('the painters only look for it in the box around it', () => {
        const { land, run } = createLand(), box = () => landPoison.uniforms.uPoisonReach.value.toArray();
        land.set(10, 12, 1);
        // What a cell shows reaches further than the cell.
        expect(box()[0]).toBeLessThan(10 * 256 - 600);
        expect(box()[3]).toBeGreaterThan(13 * 256 + 600);
        land.set(30, 5, 1);
        const [x, z, endX, endZ] = box();
        expect([x < 10 * 256, z < 5 * 256, endX > 31 * 256, endZ > 13 * 256]).toEqual([true, true, true, true]);
        run(1);
        land.clear();
        land.set(35, 35, 1);
        expect(box()[0]).toBeGreaterThan(30 * 256);
        land.dispose();
    });
});

describe('what withers', () => {
    test('keeps its share, whoever counts its rust', () => {
        const tree = new Figure({ def: { parts: [] } } as any, 1, 0);
        tree.rust = 0.3;
        expect(tree.withered).toBe(0);
        tree.isPlant = true;
        for (let i = 0; i < 10; i++) {
            tree.rust = 0.3;
            tree.withered += 0.05;
        }
        // The shader finds the share where the rust would be.
        expect(tree.rust).toBeCloseTo(0.5, 5);
        expect(packSickness(tree) * 64).toBe(16);
        tree.withered = 0;
        expect(tree.rust).toBe(0.3);
        expect(packSickness(tree)).toBe(0);
    });

    test('what stands still takes as much as lies around it', () => {
        const wall = new Figure({ def: { parts: [] } } as any, 1, 0);
        wall.taint = -1;
        expect(packSickness(wall) * 64).toBe(24);
        wall.taint = 2;
        expect(packSickness(wall) * 64).toBe(7);
    });
});

describe('its colour', () => {
    test('the green of the usual rules turns into an acid yellow that no meadow has', () => {
        const { body, core } = mixPoison(0x00ff00);
        expect(body.r).toBeGreaterThan(0.7);
        expect(body.b).toBeLessThan(0.1);
        expect(Math.min(core.r, core.g)).toBeGreaterThan(0.9);
    });

    test('any other colour of a mod keeps its hue', () => {
        const red = mixPoison(0xff2000).body, blue = mixPoison(0x2040ff);
        expect(red.r).toBeGreaterThan(3 * red.g);
        expect(blue.body.b).toBeGreaterThan(2 * blue.body.r);
        // The cold shimmer has to be another colour than the rest.
        expect(blue.cold.g).toBeGreaterThan(blue.cold.r);
        expect(readRadColor({ radiation: { radColor: [255, 32, 0] } })).toBe(0xff2000);
        expect(readRadColor(undefined)).toBe(0x00ff00);
        Object.values(getPoisonRamps(0xff2000)).flat().forEach((color) => expect(color).toBeWithin(0, 0x1000000));
    });
});

function createMatch({ isHidden = false, infantry = [] as any[] } = {}) {
    const { map } = createMap(SIZE);
    const scene = createScene();
    scene.camera.position.set(CENTER, 0, CENTER);
    const speed = { value: 2 }, radiation = new EventDispatcher<any, any>(), levels = new Map<any, number>();
    const system = new VfxSystem({
        map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const children = system.get3DObject().children.length, module = new RadiationModule();
    system.add(module);
    system.connect({
        localPlayer: { isObserver: false }, palettes: new Map(), imageFinder: { tryFind: () => undefined },
        game: {
            events: new GameEventBus(), map, rules: { radiation: { radLevelMax: FULL, radColor: [0, 255, 0] } },
            getWorld: () => ({ getAllObjects: () => infantry, onObjectSpawned: new EventDispatcher<any, any>() }),
            mapRadiationTrait: { onChange: radiation, getRadLevel: (tile: any) => levels.get(tile) },
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => isHidden ? ShroudType.Unexplored : ShroudType.Explored }) },
        },
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number) => {
        let most = 0;
        for (let frame = 0; frame < seconds * 60; frame++) {
            system.update(time += 1000 / 60);
            most = Math.max(most, system.ctx.particles.count);
        }
        return most;
    };
    /** The match tells of every tile whose level has changed. */
    const poison = (radius: number, level = FULL) => {
        const tiles = map.tiles.getAll().filter(({ rx, ry }) => falloff(rx, ry, radius) > 0);
        tiles.forEach((tile) => level ? levels.set(tile, level * falloff(tile.rx, tile.ry, radius)) : levels.delete(tile));
        radiation.dispatch(undefined, new Set(tiles));
        return tiles.length;
    };
    run(0.1);
    return { system, module, speed, radiation, children, run, poison };
}

describe('radiation of a match', () => {
    test('a strike over the whole view keeps to a limit, and nothing of it is left in the end', () => {
        const { system, module, radiation, children, run, poison } = createMatch();
        expect(poison(18)).toBeGreaterThan(900);
        expect(run(4)).toBeWithin(20, 1200);
        expect(module.land.hot.length).toBeGreaterThan(900);
        poison(18, 0);
        run(45);
        expect(module.land.hot).toHaveLength(0);
        expect(system.ctx.particles.count).toBe(0);
        expect(errors.mock.calls).toEqual([]);
        system.dispose();
        expect(radiation['listeners'].size).toBe(0);
        expect(landPoison.isPoisoned).toBe(false);
        expect(system.get3DObject().children.length).toBeLessThanOrEqual(children);
    });

    test('only the classic view lays a sheet over the dead land', () => {
        const { system, module, run, poison } = createMatch(), wasSolid = viewFrame.isSolid;
        const { sheet } = module as unknown as { sheet: { count: number } };
        viewFrame.isSolid = false;
        run(0.1);
        expect(sheet.count).toBe(0);
        const tiles = poison(9);
        run(1);
        expect(sheet.count).toBeWithin(tiles, tiles * 2);
        viewFrame.isSolid = true;
        run(0.1);
        expect(sheet.count).toBe(0);
        viewFrame.isSolid = wasSolid;
        expect(errors.mock.calls).toEqual([]);
        system.dispose();
    });

    test('nothing goes on while the match is paused', () => {
        const { system, module, speed, run, poison } = createMatch();
        poison(8);
        run(2);
        speed.value = Number.EPSILON;
        run(0.1);
        const { total } = module.land;
        run(3);
        expect(module.land.total).toBeCloseTo(total, 3);
        system.dispose();
    });

    test('somebody without a figure, a weapon or a place is no reason to end the effects', () => {
        const place = { worldPosition: new THREE.Vector3(CENTER, 0, CENTER) };
        const is = (kind: string) => Object.fromEntries(['Infantry', 'Vehicle', 'Aircraft', 'Building', 'Projectile'].map((other) => [`is${other}`, () => other === kind]));
        const soldier = { ...is('Infantry'), isTechno: () => true, id: 1, isSpawned: true, position: place, rules: {} };
        const deso = { ...is('Infantry'), isTechno: () => true, id: 2, isSpawned: true, position: place, rules: { immuneToRadiation: true }, stance: 2, primaryWeapon: { rules: { isRadBeam: true } } };
        const { system, run, poison } = createMatch({ infantry: [soldier, deso] });
        poison(8);
        run(6);
        expect(errors.mock.calls).toEqual([]);
        system.dispose();
        expect(taintOf(soldier)).toBe(0);
    });
});

describe('who stands in it', () => {
    test('gets covered slowly, but is covered already when the picture comes to him later', () => {
        const { land, poison, run } = createLand();
        const place = { worldPosition: new THREE.Vector3(CENTER, 0, CENTER) }, late = { ...place };
        const create = (position: object) => ({ isInfantry: () => false, isSpawned: true, position, rules: {} });
        const near = create(place), far = create(late), scan = { infantry: [], vehicles: [near] as object[] };
        const ctx = { ground: { floorY: () => 0, isWater: () => false }, weather: { rain: 0 }, quality: { tier: EffectsQuality.High }, view: { contains: () => false } };
        const sufferers = new Sufferers(ctx as any, {} as any);
        const watch = (seconds: number) => {
            for (let i = 0; i < seconds * 30; i++) {
                run(1 / 30);
                sufferers.update(1 / 30, scan as any, land.hot.length > 0);
            }
        };
        watch(1);
        poison(9);
        watch(0.6);
        const first = taintOf(near);
        expect(first).toBeGreaterThan(0);
        expect(first).toBeLessThan(0.6);
        watch(6);
        expect(taintOf(near)).toBeGreaterThan(0.9);
        scan.vehicles.push(far);
        watch(0.4);
        expect(taintOf(far)).toBeGreaterThan(0.9);
        sufferers.clear();
        expect(taintOf(near) + taintOf(far)).toBe(0);
        land.dispose();
    });
});

describe('what the counter hears', () => {
    const COUNTERS = ['geigerSlow', 'geigerFast', 'geigerWild'] as const;
    function listen(dx: number, isRevealed = true) {
        const { land, poison, run } = createLand();
        poison(9);
        run(5);
        const quality = { tier: EffectsQuality.High }, random = { chance: () => false, range: (from: number) => from, spread: () => 0 };
        const view = { zoom: 1, centerX: 0, centerY: 0, halfWidth: 700, halfHeight: 400 }, ground = { groundY: () => 0 };
        const fallout = new Fallout({
            ctx: { view, quality, random, ground, weather: { rain: 0 } }, listener: { getPan: () => 0, isRevealed: () => isRevealed }, voices: { play: () => { } },
        } as any);
        const heard: Record<string, number> = {};
        for (const [name, loop] of Object.entries({ ...fallout['counters'], hum: fallout['hum'], brew: fallout['brew'] })) {
            loop.update = (_seconds: number, target: number) => void (heard[name] = target);
        }
        // So many tiles beside the middle of the site.
        const x = CENTER + dx * 256, perUnit = Coords.ISO_TILE_SIZE / Coords.LEPTONS_PER_TILE;
        Object.assign(view, { centerX: (x - CENTER) * perUnit, centerY: (x + CENTER) / 2 * perUnit });
        for (let i = 0; i < 240; i++) {
            fallout.update(1 / 30);
        }
        land.dispose();
        return heard;
    }

    test('clicks come faster the closer it is, and nothing is heard far away', () => {
        const close = listen(0), near = listen(8), far = listen(30);
        expect(close.geigerWild).toBeGreaterThan(0.8);
        expect(close.geigerSlow).toBeLessThan(0.1);
        expect(near.geigerWild).toBeLessThan(0.1);
        expect(near.geigerSlow + near.geigerFast).toBeGreaterThan(0.5);
        COUNTERS.forEach((name) => expect(far[name] ?? 0).toBe(0));
    });

    test('keeps the secrets of the shroud', () => {
        const hidden = listen(0, false);
        COUNTERS.forEach((name) => expect(hidden[name] ?? 0).toBe(0));
    });
});
