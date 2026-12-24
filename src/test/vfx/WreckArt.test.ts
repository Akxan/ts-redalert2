import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { Color } from '@/util/Color';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { ATLAS_WIDTH, SpriteBank, type SpriteRef } from '@/engine/vfx/core/SpriteBank';
import { INK, VfxPalette } from '@/engine/vfx/core/VfxPalette';
import { ArtCache, type Steps } from '@/engine/vfx/wreck/art/ArtCache';
import { AtlasShare } from '@/engine/vfx/wreck/art/AtlasShare';
import { GamePalettes } from '@/engine/vfx/wreck/art/GamePalettes';
import type { WreckArt } from '@/engine/vfx/wreck/art/WreckArt';
import { createWreckScene, expectNoErrors, palette, restoreQuality } from './wreckFixture';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => {
    warnings.mockClear();
    restoreQuality();
    expectNoErrors();
});

/** Work whose steps take one millisecond each on the clock of the test. */
function createCache(perSecond: number) {
    const clock = { time: 0 };
    const log: string[] = [];
    const cut = (name: string, steps: number) => () => (function* (): Steps<string> {
        log.push(name);
        for (let i = 1; i < steps; i++) {
            clock.time++;
            yield;
        }
        clock.time++;
        return name.toUpperCase();
    })();
    return { cache: new ArtCache(perSecond, () => clock.time), clock, log, cut };
}

describe('ArtCache', () => {
    test('cuts prepared types bit by bit between the frames', () => {
        const { cache, clock, cut, log } = createCache(3);
        cache.prepare('tank', cut('tank', 5));
        cache.prepare('tank', cut('tank', 5));
        expect(cache.peek('tank')).toBeUndefined();
        cache.update(0.016);
        expect(clock.time).toBe(2);
        cache.update(0.016);
        expect(cache.peek('tank')).toBeUndefined();
        cache.update(0.016);
        expect(cache.peek<string>('tank')).toBe('TANK');
        expect(log).toEqual(['tank']);
        cache.update(0.016);
        expect(clock.time).toBe(5);
    });

    test('cuts at once what is needed now, but only a few types per second', () => {
        const { cache, cut, log } = createCache(2);
        expect(['a', 'b', 'c'].map((name) => cache.get(name, cut(name, 3)))).toEqual(['A', 'B', undefined]);
        // What came too late is ready for the next time.
        cache.update(0.5);
        cache.update(0.01);
        expect(cache.get('c', cut('c', 3))).toBe('C');
        expect(cache.get('d', cut('d', 3))).toBe('D');
        expect(cache.get('e', cut('e', 3))).toBeUndefined();
        expect(cache.get('f', cut('f', 1), true)).toBe('F');
        // Nothing was started for the one that has to wait.
        expect(log).toEqual(['a', 'b', 'c', 'd', 'f']);
    });

    test('never stops a slow device', () => {
        const { cache, clock, cut } = createCache(0);
        expect(cache.get('tank', cut('tank', 40))).toBeUndefined();
        expect(clock.time).toBe(0);
        for (let i = 0; i < 20; i++) {
            const before = clock.time;
            cache.update(0.016);
            expect(clock.time - before).toBe(2);
        }
        expect(cache.get('tank', cut('tank', 40))).toBe('TANK');
    });

    test('holds a limited number of jobs', () => {
        const { cache, cut, log } = createCache(0);
        for (let i = 0; i < 100; i++) {
            cache.prepare('type' + i, cut('type' + i, 1));
        }
        for (let i = 0; i < 100; i++) {
            cache.update(1);
        }
        expect(log).toHaveLength(24);
    });

    test('does without the pieces of a broken file and does not try again', () => {
        const { cache } = createCache(5);
        let tries = 0;
        const broken = () => (function* (): Steps<string> {
            tries++;
            yield;
            throw new Error('broken file');
        })();
        expect(cache.get('tank', broken)).toBeUndefined();
        expect(cache.get('tank', broken)).toBeUndefined();
        expect(tries).toBe(1);
        expect(warnings).toHaveBeenCalledTimes(1);
    });
});

describe('shares of what all effects have in common', () => {
    test('pictures get a fixed part of the atlas', () => {
        const share = new AtlasShare(new SpriteBank(), 1000);
        const image = () => {
            const canvas = new IndexedCanvas(20, 20);
            canvas.rect(0, 0, 20, 20, 1);
            return canvas;
        };
        expect(share.store('a', [image(), image()])).toBeDefined();
        expect(share.store('b', [image()])).toBeUndefined();
        expect(share.store('c', [])).toBeUndefined();
    });

    test('palettes are shared where the player makes no difference, and they run out', () => {
        const palettes = new GamePalettes(new VfxPalette(), {
            getPalette: ({ paletteType }) => paletteType === 9 ? undefined : palette, getModel: () => undefined, getImage: () => undefined, getLayers: () => [],
        });
        const row = (color: number, look = {}) => palettes.getRow({ imageName: 'tank', remapable: true, ...look }, new Color(color, 0, 0));
        expect(row(1)).toBeDefined();
        expect(row(1)).toBe(row(1)!);
        expect(row(2)).not.toBe(row(1)!);
        expect(row(1, { remapable: false })).toBe(row(2, { remapable: false })!);
        const rows = new Set(Array.from({ length: 40 }, (_, i) => row(i)));
        expect(rows.has(undefined)).toBe(true);
        expect(rows.size).toBe(20);
        expect(palettes.getRow({ imageName: '', paletteType: 9 })).toBeUndefined();
        expect(palettes.getShades({ imageName: '', paletteType: 9 })).toBeUndefined();
    });
});

describe('soot', () => {
    test('darkens the paint of plates but keeps its hue', () => {
        const colors = new VfxPalette();
        const palettes = new GamePalettes(colors, { getPalette: () => undefined, getModel: () => undefined, getImage: () => undefined, getLayers: () => [] });
        const paint = colors.getColor(palettes.getPaintRow(new Color(0, 40, 220)), INK.team[3]);
        const [red, green, blue] = [paint >> 16, (paint >> 8) & 255, paint & 255];
        expect(blue).toBeLessThan(160);
        expect(blue).toBeGreaterThan(3 * Math.max(red, green));
        expect(palettes.getPaintRow()).toBe(-1);
    });

    test('leaves only patches of clean paint on what blew up', () => {
        const { tools, ctx } = createWreckScene();
        const { cold, turret } = (tools.art as WreckArt).getVehicle({ imageName: 'tank', isVoxel: true, turretName: 'tanktur' })!;
        // In the palette of the tests the index is the brightness, the model has 100 everywhere.
        const getClean = ({ x, y, w, h }: SpriteRef) => {
            const pixels = Array.from({ length: x.length }, (_, image) => Array.from({ length: w[image] * h[image] }, (_, i) =>
                ctx.sprites.data[x[image] + (i % w[image]) + (y[image] + Math.floor(i / w[image])) * ATLAS_WIDTH])).flat().filter(Boolean);
            return pixels.filter((color) => color >= 95).length / pixels.length;
        };
        expect(getClean(cold.sprite)).toBeGreaterThan(0);
        expect(getClean(cold.sprite)).toBeLessThan(0.05);
        expect(getClean(turret!.views)).toBeLessThan(0.05);
    });
});

describe('pictures of a match', () => {
    const TANK = { imageName: 'tank', isVoxel: true, remapable: true, turretName: 'tankTUR', barrelName: 'tankbarl' };
    const cutAll = (match?: Record<string, unknown>) => {
        const scene = createWreckScene({ match });
        const art: WreckArt = scene.tools.art;
        art.typesPerSecond = 50;
        scene.run(1);
        return {
            ...scene, tank: art.getVehicle(TANK), drone: art.getVehicle({ imageName: 'wall' }), gun: art.getGun(TANK),
            house: art.getBuilding({ imageName: 'house' }, false), wall: art.getBuilding({ imageName: 'wall' }, true),
            deck: art.getDeck({ imageName: 'bridge' }, 10), tree: art.getTree({ imageName: 'tree01' }),
        };
    };

    test('give chunks, turrets, slabs and trees', () => {
        const { tank, drone, gun, house, wall, deck, tree } = cutAll();
        expect(tank!.centers.length).toBeGreaterThan(5);
        expect(tank!.turretChunks).toBeLessThan(tank!.centers.length);
        expect(tank!.cold.sprite.variants).toBe(tank!.centers.length);
        expect(tank!.length).toBe(29);
        // The turret is drawn from all sides and sits above the hull.
        expect(tank!.turret!.views.frames).toBe(16);
        expect(gun!.views.frames).toBe(16);
        expect(drone!.centers.length).toBeGreaterThan(2);
        expect(house!.places).toHaveLength(house!.slabs!.variants);
        expect(house!.places.every(([right, down]) => Math.abs(right) <= 60 && Math.abs(down) <= 45)).toBe(true);
        expect(wall!.slabs).toBeUndefined();
        expect(wall!.fragments).toBeDefined();
        expect(deck!.places.length).toBeGreaterThan(5);
        expect(tree!.height).toBe(30);
    });

    test('burnt hulls are drawn between the frames, one for each side', () => {
        const { tools, run } = cutAll();
        const art: WreckArt = tools.art;
        const hull = (direction: number, hasTurret = true, look = TANK) => art.getHull(look, direction, hasTurret)?.name;
        expect(hull(100)).toBeUndefined();
        run(0.05);
        expect(hull(100)).toBeDefined();
        expect(hull(-260)).toBe(hull(100)!);
        expect([hull(200), hull(100, false)]).toEqual([undefined, undefined]);
        run(0.05);
        expect(new Set([hull(100), hull(200), hull(100, false)]).size).toBe(3);
        expect(art.getHull({ imageName: 'wall' }, 0, false)).toBeUndefined();
        expect(art.getHull({ imageName: 'unknown' }, 0, false)).toBeUndefined();
        run(0.05);
        expect(art.getHull({ imageName: 'wall' }, 0, false)).toBeUndefined();
    });

    test('can be missing or broken', () => {
        const fail = () => {
            throw new Error('broken file');
        };
        const broken = [
            { voxels: undefined, imageFinder: { tryFind: () => undefined } },
            { voxels: { has: () => true, get: () => undefined }, imageFinder: { tryFind: () => ({ width: 9, height: 9, numImages: 1, getImage: fail }) } },
            { voxels: { has: () => true, get: () => ({ sections: [] }) }, imageFinder: { tryFind: fail } },
            { theater: { getPalette: fail } },
            { voxels: { has: fail, get: fail }, imageFinder: { tryFind: () => ({ width: 9, height: 9, numImages: 0, getImage: () => undefined }) } },
        ];
        for (const match of broken) {
            const { tank, drone, gun, house, wall, deck, tree } = cutAll(match);
            expect([tank, drone, gun, house, wall, deck, tree].filter(Boolean)).toEqual([]);
        }
    });
});
