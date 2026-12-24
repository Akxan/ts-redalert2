import { afterEach, describe, expect, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { TerrainType } from '@/engine/type/TerrainType';
import type { Blast, Splash } from '@/engine/vfx/core/VfxSignals';
import { encodeDirection } from '@/engine/vfx/wreck/solid/directions';
import { Shading, SNOW, SNOW_TONES } from '@/engine/vfx/wreck/solid/paints';
import { createPart, range, type Solid } from '@/engine/vfx/wreck/solid/Solid';
import { fromDirection, turnVector } from '@/engine/vfx/wreck/solid/rotation';
import { RigidBody } from '@/engine/vfx/wreck/solid/RigidBody';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import type { SmallDeath } from '@/engine/vfx/wreck/death/SmallBreak';
import { GRAVITY } from '@/engine/view3d/things/proportions';
import { createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const countTaken = (tools: any) => [...tools.solids.palette.rows.values()].reduce((sum: number, row: any) => sum + row.users, 0);

describe('a rigid body', () => {
    const drop = (framesPerSecond: number) => {
        const body = new RigidBody({
            support: Float32Array.from([1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].flatMap((z) => [90 * x, 50 * y, 25 * z])))),
            inertia: [1050, 2900, 3500], radius: 106,
        }, fromDirection(30));
        Object.assign(body, { y: 500, vx: 200, wx: 2.5, wz: 1 });
        const lowest = () => {
            const { support, rotation, y } = body;
            return Math.min(...Array.from({ length: support.length / 3 }, (_, i) => y + turnVector(rotation, support[i * 3], support[i * 3 + 1], support[i * 3 + 2]).y));
        };
        let seconds = 0;
        let hardest = 0;
        while (!body.isAsleep && seconds < 15) {
            body.move(1 / framesPerSecond, () => 0);
            hardest = Math.max(hardest, body.impact);
            expect(lowest()).toBeGreaterThan(-60);
            seconds += 1 / framesPerSecond;
        }
        return { body, seconds, hardest, lowest: lowest() };
    };
    test('falls, tumbles and comes to rest on the ground at any frame rate', () => {
        for (const rate of [20, 30, 60, 144]) {
            const { body, seconds, hardest, lowest } = drop(rate);
            expect(body.isAsleep).toBe(true);
            expect(seconds).toBeLessThan(5);
            expect(Math.abs(lowest)).toBeLessThan(6);
            // It fell from the height of a house, tumbling corners hit harder.
            expect(hardest).toBeGreaterThan(900);
            expect(hardest).toBeLessThan(2100);
            expect(body.x).toBeGreaterThan(60);
            expect(body.x).toBeLessThan(700);
            // Still a rotation: its axes have the length 1 and stand upright on each other.
            const [a, b] = [turnVector(body.rotation, 1, 0, 0), turnVector(body.rotation, 0, 1, 0)];
            expect(Math.hypot(a.x, a.y, a.z)).toBeCloseTo(1, 3);
            expect(a.x * b.x + a.y * b.y + a.z * b.z).toBeCloseTo(0, 3);
        }
    });

    test('lands at the same moment at any frame rate', () => {
        const land = (rate: number) => {
            const body = new RigidBody({ support: Float32Array.of(0, 0, -20, 0, 0, 20), inertia: [400, 400, 400], radius: 20 }, fromDirection(0));
            body.y = 800;
            let time = 0;
            while (!body.impact && time < 5) {
                body.move(1 / rate, () => 0);
                time += 1 / rate;
            }
            return time;
        };
        const times = [30, 60, 144].map(land);
        expect(Math.max(...times) - Math.min(...times)).toBeLessThan(0.06);
        expect(times[1]).toBeCloseTo(Math.sqrt((2 * 780) / GRAVITY), 1);
    });
});

/** A box of voxels as a piece of a machine, in voxels. */
function createBox(length: number, width: number, height: number): Solid {
    const places: number[] = [];
    for (let i = 0; i < length * width * height; i++) {
        places.push(i % length, Math.floor(i / length) % width, Math.floor(i / (length * width)));
    }
    const count = places.length / 3;
    const zeros = new Uint8Array(count);
    const set = { colors: [100], tones: zeros, charred: new Uint8Array(256), darker: new Uint8Array(256), shading: 0, steps: 6, core: 'metal' as const };
    return createPart({ places, facings: zeros, paints: zeros, grain: zeros, glow: zeros, set }, range(count)).solid;
}

describe('water', () => {
    const throwIn = (solid: Solid, options = {}, tier?: QualityTier) => {
        const scene = createWreckScene({ spec: () => ({ terrainType: TerrainType.Water }), tier });
        const { solids } = scene.tools;
        const splashes = scene.listen<Splash>(scene.ctx.signals.splash);
        const row = solids.palette.take('box', solid.set, () => 0x808080);
        const piece = solids.add({
            members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(20), x: 12 * TILE, y: 100, z: 12 * TILE, vx: 90, ...options,
        });
        return { ...scene, piece, splashes };
    };
    test('lets large pieces float for a moment and go under with one end first', () => {
        const { piece, splashes, run, tools } = throwIn(createBox(34, 14, 8), { burn: 5, heat: 1 });
        run(1);
        expect(splashes.length).toBeGreaterThan(0);
        expect(piece.isGone).toBe(false);
        expect(piece.descent).toBeDefined();
        // Whatever is below the surface is not drawn.
        expect(piece.floor).toBe(piece.descent.level);
        const level = Math.abs(turnVector(piece.body.rotation, 1, 0, 0).y);
        run(1.4);
        expect(Math.abs(turnVector(piece.body.rotation, 1, 0, 0).y)).toBeGreaterThan(level + 0.2);
        const before = splashes.length;
        run(5);
        expect(piece.isGone).toBe(true);
        expect(tools.solids.count).toBe(0);
        expect(countTaken(tools)).toBe(0);
        // Its last air.
        expect(splashes.length).toBeGreaterThan(before);
        run(14, 20);
        expect(tools.fires.count).toBe(0);
    });

    test('swallows small and thin pieces at once', () => {
        for (const solid of [createBox(6, 5, 4), createBox(40, 3, 1)]) {
            const { piece, splashes, run } = throwIn(solid);
            run(1);
            expect(splashes.length).toBeGreaterThan(0);
            expect(piece.isGone).toBe(true);
        }
    });

    test('is the same at any frame rate and on every device', () => {
        for (const [rate, tier] of [[20, EffectsQuality.Low], [30, EffectsQuality.Medium], [144, EffectsQuality.Ultra]] as [number, QualityTier][]) {
            const { piece, run, tools } = throwIn(createBox(34, 14, 8), {}, tier);
            run(1, rate);
            expect(piece.isGone).toBe(false);
            run(7, rate);
            expect(tools.solids.count).toBe(0);
        }
    });
});

describe('the weather', () => {
    /** A plate of a wall on the ground, `up` is the direction in which its front looks. */
    const lay = (weather: Record<string, number>, seconds: number, up = 1) => {
        const scene = createWreckScene();
        Object.assign(scene.ctx.weather, weather);
        const { count, places, paints, grain, glow, set } = createBox(30, 20, 1);
        const facings = new Uint8Array(count).fill(encodeDirection(0, 0, up));
        const { solid } = createPart({ places, facings, paints, grain, glow, set: { ...set, shading: Shading.Picture } }, range(count));
        const { solids } = scene.tools;
        const row = solids.palette.take('plate', solid.set, () => 0x808080);
        const piece = solids.add({ members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: fromDirection(20), x: 12 * TILE, y: 20, z: 12 * TILE, heat: 1, keep: 90 });
        scene.run(seconds, 30);
        const { x: [left], y: [top], width, height } = piece.slot;
        const pixels = Array.from({ length: width * height }, (_, i) => solids.atlas.data[left + (i % width) + (top + Math.floor(i / width)) * solids.atlas.width]);
        const drawn = pixels.filter((color) => color);
        return { ...scene, piece, snowy: drawn.filter((color) => color >= SNOW && color < SNOW + SNOW_TONES).length / drawn.length };
    };
    test('covers what lies on the ground with snow, whichever side is up', () => {
        for (const up of [1, -1]) {
            expect(lay({ snowfall: 1, snow: 1 }, 40, up).snowy).toBeGreaterThan(0.5);
            expect(lay({}, 40, up).snowy).toBe(0);
        }
    });

    test('lets hot things cool faster in rain, with steam', () => {
        const dry = lay({}, 1.5);
        const wet = lay({ rain: 1, wetness: 1 }, 1.5);
        expect(wet.piece.wear.heat).toBeLessThan(dry.piece.wear.heat * 0.5);
        expect(dry.count().particles).toBe(0);
        expect(wet.count().particles).toBeGreaterThan(0);
        wet.run(8);
        expect(wet.count().particles).toBe(0);
    });
});

/** Every pixel of the tile up to the height of a wall, one picture for each combination of neighbours. */
const WALLS: ImageFile = {
    width: 80, height: 70, numImages: 64,
    getImage: (index) => {
        const width = 60;
        const height = 40;
        const imageData = new Uint8Array(width * height);
        const isPost = index % 16 === 0;
        for (let i = 0; i < imageData.length; i++) {
            const aside = Math.abs((i % width) + 0.5 - width / 2);
            const isFilled = isPost ? aside < 8 : aside < 26;
            imageData[i] = index < 32 && isFilled ? 60 + (i % 3) : 0;
        }
        return { x: 10, y: 10, width, height, imageData };
    },
};
const createWall = (extra: Partial<SmallDeath> = {}): SmallDeath => ({
    x: 12 * TILE, y: 0, z: 12 * TILE, width: TILE, depth: TILE, levels: 1, look: { imageName: 'fence' }, fabric: 'concrete', links: 5, ...extra,
});
const createWallScene = (tier?: QualityTier) => createWreckScene({ tier, match: { imageFinder: { tryFind: (name: string) => name === 'fence' ? WALLS : undefined } } });

describe('walls', () => {
    test('break into pieces that fall in the direction of the shot', () => {
        for (const [dirX, dirZ] of [[1, 0], [0, -1], [-0.6, 0.8]]) {
            const { module, tools, run } = createWallScene();
            module.crumble(createWall(), dirX, dirZ);
            expect(tools.solids.count).toBeGreaterThanOrEqual(4);
            const starts = tools.solids.pieces.map(({ body: { x, z } }: any) => [x, z]);
            run(2);
            const ways = tools.solids.pieces.map(({ body }: any, i: number) => (body.x - starts[i][0]) * dirX + (body.z - starts[i][1]) * dirZ);
            expect(ways.reduce((sum: number, way: number) => sum + way, 0) / ways.length).toBeGreaterThan(20);
        }
    });

    test('fly farther the harder they are hit', () => {
        const reach = (cause: SmallDeath['cause']) => {
            const { module, tools, run } = createWallScene();
            module.crumble(createWall({ cause }), 1, 0);
            run(2);
            return Math.max(...tools.solids.pieces.map(({ body }: any) => body.x));
        };
        expect(reach('bomb')).toBeGreaterThan(reach('bullets') + 60);
        expect(reach('nuke')).toBeGreaterThan(reach('fire') + 100);
    });

    test('of all shapes share one row of colours and leave nothing for ever', () => {
        const { module, tools, run } = createWallScene();
        for (let links = 0; links < 16; links++) {
            module.crumble(createWall({ links, x: (6 + (links % 8) * 1.5) * TILE, z: (11 + (links >> 3) * 2) * TILE }), 0, 1);
        }
        expect(tools.solids.count).toBeGreaterThan(30);
        expect(tools.solids.palette.rows.size).toBe(1);
        run(30, 20);
        expect([tools.solids.count, countTaken(tools)]).toEqual([0, 0]);
    });

    test('glow where a beam cut them and burn if they are made of wood', () => {
        const { module, tools, run } = createWallScene();
        module.crumble(createWall({ cause: 'laser' }), 1, 0);
        expect(tools.solids.pieces.some(({ members, wear }: any) => wear.heat > 200 && members[0].solid.glow.some((glow: number) => glow > 100))).toBe(true);
        run(4);
        expect(tools.solids.pieces.every(({ wear }: any) => wear.heat < 60)).toBe(true);
        module.crumble(createWall({ cause: 'fire', fabric: 'wood' }), 1, 0);
        expect(tools.solids.pieces.some(({ burn }: any) => burn > 0)).toBe(true);
    });

    test('keep to the limits', () => {
        const { module, tools, run } = createWallScene(EffectsQuality.Medium);
        for (let i = 0; i < 60; i++) {
            module.crumble(createWall({ x: (9 + (i % 6)) * TILE, z: (9 + (i % 7)) * TILE }), 1, 0);
            run(0.05);
            expect(tools.solids.count).toBeLessThanOrEqual(60);
        }
    });

    test('fall in the old way on weak devices and without a picture', () => {
        for (const [tier, look] of [[EffectsQuality.Low, { imageName: 'fence' }], [EffectsQuality.High, { imageName: 'lost' }], [EffectsQuality.High, undefined]] as const) {
            const { module, tools, count, run } = createWallScene(tier);
            module.crumble(createWall({ look }), 1, 0);
            expect(tools.solids.count).toBe(0);
            expect(count().bodies).toBeGreaterThan(0);
            run(1);
        }
    });

    test('of the match tell who their neighbours are and whether they were run over', () => {
        const { module, kill } = createWallScene();
        const deaths: SmallDeath[] = [];
        module.crumble = (death) => deaths.push(death);
        const wall = (extra = {}) => createObject('Building', 12.5, 12.5, { art: { imageName: 'fence', foundation: { width: 1, height: 1 } }, rules: { wall: true, strength: 100 }, wallTrait: { wallType: 9 }, ...extra });
        kill(wall(), { weapon: { rules: { isLaser: true } } });
        kill(wall({ deathType: DeathType.Crush }), { obj: createObject('Vehicle', 11, 12.5) });
        kill(wall({ wallTrait: undefined }));
        expect(deaths.map(({ links, cause }) => [links, cause])).toEqual([[9, 'laser'], [9, 'crush'], [undefined, 'shell']]);
    });
});

describe('bridges', () => {
    const drop = (terrainType: TerrainType, tier?: QualityTier, isHigh = true) => {
        const scene = createWreckScene({ spec: () => ({ terrainType }), tier });
        const splashes = scene.listen<Splash>(scene.ctx.signals.splash);
        const blasts = scene.listen<Blast>(scene.ctx.signals.blast);
        scene.module.dropDeck({
            x: 12 * TILE, y: isHigh ? 418 : 0, z: 11 * TILE, width: TILE, depth: 3 * TILE, look: { imageName: 'bridge' }, fabric: 'concrete', isHigh, isAlongX: true,
        });
        return { ...scene, splashes, blasts };
    };
    test('fall in plates that let go one after the other', () => {
        const { tools, run, blasts } = drop(TerrainType.Clear);
        expect(blasts).toHaveLength(1);
        const { pieces } = tools.solids;
        expect(pieces.length).toBeGreaterThan(4);
        expect(pieces.every(({ isHeld }: any) => isHeld)).toBe(true);
        run(0.25);
        const held = pieces.filter(({ isHeld }: any) => isHeld).length;
        expect(held).toBeGreaterThan(0);
        expect(held).toBeLessThan(pieces.length);
        run(3);
        expect(pieces.every(({ body }: any) => body.y < 150)).toBe(true);
        run(45, 20);
        expect([tools.solids.count, countTaken(tools)]).toEqual([0, 0]);
    });

    test('go under if there is water below', () => {
        for (const isHigh of [true, false]) {
            const { tools, run, splashes, count } = drop(TerrainType.Water, EffectsQuality.High, isHigh);
            run(2.5);
            expect(splashes.length).toBeGreaterThan(3);
            run(8);
            expect(tools.solids.count).toBe(0);
            expect(count().decals).toBe(0);
        }
    });
});
