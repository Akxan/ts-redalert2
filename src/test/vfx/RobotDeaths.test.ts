import { afterEach, describe, expect, test } from 'bun:test';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { SpeedType } from '@/game/type/SpeedType';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import type { MachineArt } from '@/engine/vfx/wreck/art/machineArt';
import { cutRobot } from '@/engine/vfx/wreck/art/robotArt';
import { getRobotChances, ROBOT_ACTS, type RobotFate } from '@/engine/vfx/wreck/death/machine/robotActs';
import type { Cause } from '@/engine/vfx/wreck/death/blow';
import { Variety } from '@/engine/vfx/wreck/death/Variety';
import { fromDirection, turnVector } from '@/engine/vfx/wreck/solid/rotation';
import { DOWN, NEAR, project, RIGHT } from '@/engine/vfx/wreck/solid/view';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const SIZE = 64;
const FACINGS = 8;
const LEGS = 6;
const CAUSES: Cause[] = ['shell', 'bomb', 'bullets', 'laser', 'tesla', 'fire', 'toxic', 'sonic', 'claws', 'nuke'];
const FATES = Object.keys(ROBOT_ACTS) as RobotFate[];
type Voxel = [front: number, left: number, up: number, color: number];
/** A ball on six thin legs with their knees above it. */
function createSpider(): Voxel[] {
    const voxels: Voxel[] = [];
    for (let i = 0; i < 9 ** 3 * 8; i++) {
        const [x, y, z] = [(i % 18) - 9, (Math.floor(i / 18) % 18) - 9, Math.floor(i / 324) - 9];
        if (Math.hypot(x, y, z) < 6.5) {
            voxels.push([x, y, z + 11, 60]);
        }
    }
    for (let leg = 0; leg < LEGS; leg++) {
        const angle = (leg / LEGS) * Math.PI * 2 + 0.2;
        const add = (out: number, up: number) => {
            for (const [dx, dy, dz] of [[0, 0, 0], [0.7, 0, 0], [0, 0.7, 0], [0, 0, 0.7], [0.7, 0.7, 0], [0.7, 0, 0.7]]) {
                voxels.push([Math.cos(angle) * out + dx, Math.sin(angle) * out + dy, up + dz, 100]);
            }
        };
        for (let step = 0; step <= 1; step += 0.05) {
            add(5 + step * 9, 13 + step * 6);
            add(14 + step * 7, 19 - step * 19);
        }
    }
    return voxels;
}
/** Two thick legs below a box, taller than wide. */
function createStrider(): Voxel[] {
    const voxels: Voxel[] = [];
    for (let up = 0; up < 40; up++) {
        for (let front = -4; front <= 4; front++) {
            for (let left = -9; left <= 9; left++) {
                if (up > 18 || Math.abs(left) > 2) {
                    voxels.push([front, left, up, 60 + (up % 3)]);
                }
            }
        }
    }
    return voxels;
}
/** Draws something from all around as the game stores it: the first picture is that of 45 degrees. */
function draw(voxels: readonly Voxel[]): ImageFile {
    const images = Array.from({ length: FACINGS }, (_, facing) => {
        const rotation = fromDirection(45 + (facing * 360) / FACINGS);
        const depths = new Float32Array(SIZE * SIZE).fill(-Infinity);
        const imageData = new Uint8Array(SIZE * SIZE);
        for (const [x, y, z, color] of voxels) {
            const at = Math.floor(SIZE / 2 + project(rotation, RIGHT, x, y, z)) + Math.floor(SIZE * 0.7 + project(rotation, DOWN, x, y, z)) * SIZE;
            const depth = project(rotation, NEAR, x, y, z);
            if (depth > depths[at]) {
                depths[at] = depth;
                imageData[at] = color;
            }
        }
        // The middle of the file is its place on the ground.
        return { x: 0, y: SIZE / 2 - Math.round(SIZE * 0.7), width: SIZE, height: SIZE, imageData };
    });
    return { width: SIZE, height: SIZE, numImages: FACINGS * 2, getImage: (index) => images[index % FACINGS] };
}
const FRAMES = Array.from({ length: FACINGS }, (_, i) => i);
function cut(file: ImageFile, shown = 0): MachineArt | undefined {
    const steps = cutRobot('robot', file, FRAMES, shown, (index) => index * 0x10101);
    for (;;) {
        const { done, value } = steps.next();
        if (done) {
            return value;
        }
    }
}
const createDrone = (rx = 12.5, ry = 12.5, extra: Record<string, unknown> = {}) => createObject('Vehicle', rx, ry, {
    name: 'DRON', rules: { strength: 100, speedType: SpeedType.Wheel },
    art: { imageName: 'spider', isVoxel: false, remapable: true, paletteType: 0, facings: FACINGS, startStandFrame: 0, standingFrames: 1 }, ...extra,
});
function createRobotScene(pictures: Record<string, ImageFile>, options: Parameters<typeof createWreckScene>[0] = {}) {
    const scene = createWreckScene({ ...options, match: { imageFinder: { tryFind: (name: string) => pictures[name] } } });
    return { ...scene, force: (fate: RobotFate) => (scene.module as any).vehicles.robotFates.choose = () => fate };
}
const countTaken = (tools: any) => [...tools.solids.palette.rows.values()].reduce((sum: number, row: any) => sum + row.users, 0);
const SPIDER = draw(createSpider());
const STRIDER = draw(createStrider());

describe('a robot that the game has only in pictures', () => {
    test('gets its shape and its legs back from any side', () => {
        for (let shown = 0; shown < FACINGS; shown++) {
            const { hull, legs } = cut(SPIDER, shown)!;
            expect(legs).toHaveLength(LEGS);
            expect(Math.hypot(hull.center.x, hull.center.y)).toBeLessThan(1);
            expect(hull.center.z).toBeGreaterThan(8);
            expect(hull.center.z).toBeLessThan(15);
            for (const { part: { center, solid }, joint } of legs) {
                const root = Math.hypot(center.x + joint.x, center.y + joint.y);
                expect(root).toBeGreaterThan(4);
                expect(root).toBeLessThan(Math.hypot(center.x, center.y));
                // It reaches down to the ground.
                expect(center.z - solid.half[2]).toBeLessThan(3);
            }
        }
    });

    test('looks as in its picture', () => {
        const { hull, legs } = cut(SPIDER, 3)!;
        const rotation = fromDirection(0);
        const { imageData } = SPIDER.getImage(3);
        const seen = new Set<number>();
        for (const { solid: { places, count }, center } of [hull, ...legs.map(({ part }) => part)]) {
            for (let i = 0; i < count; i++) {
                const [x, y, z] = [places[i * 3] + center.x, places[i * 3 + 1] + center.y, places[i * 3 + 2] + center.z];
                seen.add(Math.floor(SIZE / 2 + project(rotation, RIGHT, x, y, z)) + Math.floor(Math.round(SIZE * 0.7) + project(rotation, DOWN, x, y, z)) * SIZE);
            }
        }
        const filled = Array.from(imageData, (_, at) => at).filter((at) => imageData[at]);
        expect(filled.filter((at) => seen.has(at)).length / filled.length).toBeGreaterThan(0.85);
        expect([...seen].filter((at) => imageData[at]).length / seen.size).toBeGreaterThan(0.85);
    });

    test('has no legs of its own if it walks upright', () => {
        const { legs, max } = cut(STRIDER)!;
        expect(legs.length).toBeLessThan(3);
        expect(max[2]).toBeGreaterThan(34);
    });

    test('is left alone if its pictures do not fit together', () => {
        const empty = { ...SPIDER, getImage: () => ({ x: 0, y: 0, width: 0, height: 0, imageData: new Uint8Array(0) }) };
        expect(cut(empty)).toBeUndefined();
        const huge = { ...SPIDER, width: 400, height: 400, getImage: () => ({ x: 0, y: 0, width: 400, height: 400, imageData: new Uint8Array(160000).fill(9) }) };
        expect(cut(huge)).toBeUndefined();
    });
});

describe('the way a robot dies', () => {
    test('differs again and again for one weapon', () => {
        const variety = new Variety<RobotFate>(new VfxRandom(3));
        const seen = Array.from({ length: 10 }, () => variety.choose('DRON', getRobotChances('shell', LEGS))!);
        expect(new Set(seen).size).toBeGreaterThanOrEqual(5);
    });

    test('follows the weapon and its legs', () => {
        for (const cause of CAUSES) {
            expect(getRobotChances(cause, LEGS).keelOver).toBeUndefined();
            expect(getRobotChances(cause, 2).loseLegs).toBeUndefined();
            expect(getRobotChances(cause, 2).keelOver).toBeGreaterThan(0);
        }
        expect(getRobotChances('laser', LEGS).cut).toBeGreaterThan(50);
        expect(getRobotChances('shell', LEGS).cut).toBeUndefined();
    });

    test('is shown to its end and leaves nothing for ever', () => {
        for (const fate of FATES) {
            const { force, kill, run, tools, listen, ctx } = createRobotScene({ spider: SPIDER }, { hasTerrain: true, seed: 9 });
            const blasts = listen<Blast>(ctx.signals.blast);
            force(fate);
            kill(createDrone(12.5, 12.5, { direction: 130 }));
            kill(createDrone(10.5, 12.5));
            expect([fate, tools.solids.count >= 2]).toEqual([fate, true]);
            run(5);
            expectNoErrors();
            expect(blasts.length).toBeGreaterThan(1);
            for (const { body } of tools.solids.pieces) {
                expect([body.x, body.y, body.z, ...body.rotation].every(Number.isFinite)).toBe(true);
                expect(Math.abs(body.x - 11.5 * TILE)).toBeLessThan(6 * TILE);
            }
            run(50, 20);
            expect([fate, tools.solids.count, tools.schedule.count, countTaken(tools)]).toEqual([fate, 0, 0, 0]);
        }
    });

    test('can take one leg after the other', () => {
        const { force, kill, run, tools } = createRobotScene({ spider: SPIDER });
        force('loseLegs');
        kill(createDrone());
        const [body] = tools.solids.pieces;
        const counts = [body.members.length];
        for (let i = 0; i < 40; i++) {
            run(0.1);
            if (body.members.length !== counts[counts.length - 1]) {
                counts.push(body.members.length);
            }
        }
        expect(counts).toEqual([6, 5, 4, 3, 2, 1]);
        expect(tools.solids.count).toBe(1 + LEGS);
    });

    test('throws it on its back, where the legs kick and fold in', () => {
        const { force, kill, run, tools } = createRobotScene({ spider: SPIDER });
        force('onItsBack');
        kill(createDrone());
        const [{ body, members }] = tools.solids.pieces;
        const leg = members[1];
        const foot = () => [leg.x, leg.y, leg.z].join();
        run(1.2);
        // The top of the body points down.
        expect(turnVector(body.rotation, 0, 0, 1).y).toBeLessThan(0);
        const before = foot();
        run(0.2);
        expect(foot()).not.toBe(before);
        run(5);
        const folded = foot();
        run(1);
        expect(foot()).toBe(folded);
    });

    test('lets something upright tip over in the direction of the shot', () => {
        const { force, kill, run, tools } = createRobotScene({ spider: STRIDER });
        force('keelOver');
        const killer = createObject('Vehicle', 8, 12.5);
        kill(createDrone(), { obj: killer });
        const [piece] = tools.solids.pieces;
        const height = piece.body.y;
        run(0.3);
        expect(piece.body.y).toBeCloseTo(height, 0);
        run(3);
        expect(piece.body.y).toBeLessThan(height * 0.6);
        expect(piece.body.x).toBeGreaterThan(12.5 * TILE + 40);
    });

    test('is the old one without pictures and on weak devices', () => {
        for (const options of [{ pictures: {} }, { pictures: { spider: SPIDER }, tier: EffectsQuality.Minimal as const }]) {
            const { kill, run, tools, listen, ctx } = createRobotScene(options.pictures as Record<string, ImageFile>, { tier: options.tier });
            const blasts = listen<Blast>(ctx.signals.blast);
            kill(createDrone());
            expect(blasts).toHaveLength(1);
            expect(tools.solids.count).toBe(0);
            run(2);
        }
    });

    test('is prepared as soon as it is damaged, and only where it can be shown', () => {
        const countReads = (tier: QualityTier) => {
            let reads = 0;
            const file = { ...SPIDER, getImage: (index: number) => (reads++, SPIDER.getImage(index)) };
            const { kill, run, objects } = createRobotScene({ spider: file }, { tier });
            const drone = createDrone(12.5, 12.5, { healthTrait: { health: 60, level: HealthLevel.Yellow } });
            objects.push(drone);
            // The search of the match is repeated four times a second, the cutting takes its time between the frames.
            run(1.5);
            const before = reads;
            kill(drone);
            return [before, reads - before];
        };
        const [before, atTheEnd] = countReads(EffectsQuality.High);
        expect(before).toBeGreaterThanOrEqual(FACINGS);
        expect(atTheEnd).toBe(0);
        const [onWeakDevices, there] = countReads(EffectsQuality.Minimal);
        expect(onWeakDevices + there).toBeLessThan(FACINGS);
    });

    test('works whatever the rules say about its pictures', () => {
        const countPieces = (art: object) => {
            const { kill, tools } = createRobotScene({ spider: SPIDER });
            kill(createDrone(12.5, 12.5, { art: { imageName: 'spider', isVoxel: false, ...art } }));
            return tools.solids.count;
        };
        // Fewer pictures than there should be.
        expect(countPieces({ facings: 8, startStandFrame: 200 })).toBe(0);
        expect(countPieces({ facings: 0 })).toBe(0);
        expect(countPieces({})).toBeGreaterThan(0);
    });
});
