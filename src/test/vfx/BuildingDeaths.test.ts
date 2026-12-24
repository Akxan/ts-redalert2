import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { NEARER_PER_DEPTH, PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Blast, Clatter } from '@/engine/vfx/core/VfxSignals';
import { cutShell, OPENING_GLOW, type PlacedImage, type ShellArt } from '@/engine/vfx/wreck/art/shellArt';
import type { Cause } from '@/engine/vfx/wreck/death/blow';
import { COLLAPSES, type Collapse } from '@/engine/vfx/wreck/death/building/acts';
import { getCollapses, type Purpose } from '@/engine/vfx/wreck/death/building/fates';
import { Variety } from '@/engine/vfx/wreck/death/Variety';
import { cutSolid } from '@/engine/vfx/wreck/solid/carve';
import { createFrame } from '@/engine/vfx/wreck/solid/frame';
import { createFloor, createRooms } from '@/engine/vfx/wreck/solid/rooms';
import { Silhouette } from '@/engine/vfx/wreck/solid/Silhouette';
import type { Part } from '@/engine/vfx/wreck/solid/Solid';
import { getColumn, getRow } from '@/engine/vfx/wreck/solid/view';
import { VOXEL } from '@/engine/vfx/wreck/units';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import { createHouse, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const CAUSES: Cause[] = ['shell', 'bomb', 'bullets', 'laser', 'tesla', 'fire', 'toxic', 'sonic', 'claws', 'nuke'];
const PURPOSES: Purpose[] = ['house', 'hall', 'power', 'reactor', 'tanks', 'coil'];
const WAYS = Object.keys(COLLAPSES) as Collapse[];
/** Pixels that a roof is behind the walls while it caves in. */
const ROOF_BEHIND = 40;
const BUILDINGS = {
    house: { imageName: 'house', height: 3, foundation: { width: 2, height: 2 } },
    tower: { imageName: 'tower', height: 5, foundation: { width: 1, height: 1 } },
    palace: { imageName: 'palace', height: 6, foundation: { width: 4, height: 4 } },
    needle: { imageName: 'needle', height: 14, foundation: { width: 1, height: 1 } },
};
const createBuilding = (kind: keyof typeof BUILDINGS, rx = 12, ry = 12, extra = {}) =>
    createHouse(rx, ry, { name: kind, art: { ...BUILDINGS[kind], isVoxel: false, remapable: true }, ...extra });
/** Lets the next buildings come down in this way. */
const force = (module: any, way: Collapse) => module.buildings.fates.choose = () => way;
const countTaken = (tools: any) => [...tools.solids.palette.rows.values()].reduce((sum: number, row: any) => sum + row.users, 0);

/** A picture of a house with a window in its left wall, as the game would place it on two by two tiles. */
function createShell(width = 120, height = 100, tiles = 2): { shell: ShellArt; image: PlacedImage } {
    const imageData = new Uint8Array(width * height).fill(120);
    for (let y = 74; y < 80; y++) {
        imageData.fill(5, 20 + y * width, 26 + y * width);
    }
    const image = { width, height, imageData, right: -width / 2, down: tiles * 15 - height };
    const footprint = { x: 0, y: 0, z: 0, width: tiles * TILE, depth: tiles * TILE, levels: 3 };
    const steps = cutShell('test', image, footprint, 'stone', (index) => index * 0x010101);
    for (let step = steps.next(); ; step = steps.next()) {
        if (step.done) {
            return { shell: step.value!, image };
        }
    }
}
function* placesOf({ solid, center }: Part): Generator<[number, number, number, number]> {
    for (let i = 0; i < solid.count; i++) {
        yield [solid.places[i * 3] + center.x, solid.places[i * 3 + 1] + center.y, solid.places[i * 3 + 2] + center.z, i];
    }
}

describe('the way to collapse', () => {
    test('differs again and again for one type and one weapon', () => {
        for (const cause of CAUSES) {
            for (const purpose of PURPOSES) {
                for (const isTower of [false, true]) {
                    for (let seed = 1; seed < 12; seed++) {
                        const variety = new Variety<Collapse>(new VfxRandom(seed));
                        const seen = Array.from({ length: 10 }, () => variety.choose('GAPOWR', getCollapses(cause, purpose, isTower))!);
                        expect([cause, purpose, isTower, new Set(seen).size >= 4]).toEqual([cause, purpose, isTower, true]);
                        expect(seen.some((way, i) => i > 0 && way === seen[i - 1])).toBe(false);
                    }
                }
            }
        }
    });

    test('follows the weapon, the shape and what the building is for', () => {
        const share = (way: Collapse, cause: Cause, purpose: Purpose = 'hall', isTower = false) => {
            const chances = getCollapses(cause, purpose, isTower);
            return (chances[way] ?? 0) / Object.values(chances).reduce((sum, value) => sum + value, 0);
        };
        expect(share('slice', 'laser')).toBeGreaterThan(0.4);
        expect(share('slice', 'shell')).toBe(0);
        expect(share('topple', 'shell')).toBe(0);
        expect(share('topple', 'shell', 'hall', true)).toBeGreaterThan(0.2);
        expect(share('lean', 'shell', 'hall', true)).toBe(0);
        expect(share('meltdown', 'shell', 'reactor')).toBeGreaterThan(0.4);
        expect(share('meltdown', 'shell', 'power')).toBe(0);
        expect(share('discharge', 'bullets', 'coil', true)).toBeGreaterThan(0.35);
        expect(share('fireball', 'fire', 'tanks')).toBeGreaterThan(0.4);
    });
});

describe('every collapse', () => {
    test('works for houses, towers and large buildings and leaves nothing for ever', () => {
        for (const [i, way] of WAYS.entries()) {
            const { module, kill, run, tools, count } = createWreckScene({ hasTerrain: true, seed: 99, tier: EffectsQuality.Ultra });
            force(module, way);
            kill(createBuilding('tower', 15, 9));
            // Large ones take most of the time.
            kill(i % 4 ? createBuilding('house', 9, 9) : createBuilding('palace', 12, 14));
            run(0.1);
            expect([way, tools.solids.count >= 4]).toEqual([way, true]);
            run(9);
            expectNoErrors();
            for (const { body, isHeld } of tools.solids.pieces) {
                expect([body.x, body.y, body.z, ...body.rotation].every(Number.isFinite)).toBe(true);
                expect(isHeld).toBe(false);
                expect(body.y).toBeLessThan(5 * TILE);
            }
            run(100, 20);
            expect([way, tools.solids.count, tools.schedule.count, tools.dust.count, countTaken(tools)]).toEqual([way, 0, 0, 0, 0]);
            expect(count().bodies).toBe(0);
        }
    });

    test('works for a tower that is higher than any picture of a piece', () => {
        for (const way of WAYS) {
            const { module, kill, run, tools } = createWreckScene();
            force(module, way);
            kill(createBuilding('needle'));
            run(0.1);
            const { pieces } = tools.solids;
            expect([way, pieces.length > 1, pieces.every((piece: any) => piece.reach < 130)]).toEqual([way, true, true]);
            run(6);
            expectNoErrors();
        }
    });

    test('is heard and seen at the right place', () => {
        for (const way of WAYS) {
            const { module, kill, run, listen, ctx } = createWreckScene();
            const blasts = listen<Blast>(ctx.signals.blast);
            const clatter = listen<Clatter>(ctx.signals.clatter);
            force(module, way);
            kill(createBuilding('house'));
            run(6);
            expect([way, blasts.length > 0, clatter.length > 2]).toEqual([way, true, true]);
            const isFar = ({ x, z }: { x: number; z: number }) => Math.hypot(x - 12 * TILE, z - 12 * TILE) > 6 * TILE;
            expect(blasts.some(isFar)).toBe(false);
            // A chip that is hit by something heavier can fly farther than all others.
            expect(clatter.filter(isFar).length).toBeLessThan(clatter.length * 0.05 + 1);
        }
    });

    test('leaves the first explosion to the weapon of a building that explodes', () => {
        const { module, kill, run, listen, ctx } = createWreckScene();
        const blasts = listen<Blast>(ctx.signals.blast);
        force(module, 'burnDown');
        kill(createBuilding('house', 12, 12, { explodes: true, rules: { strength: 300, deathWeapon: 'NukePayload' } }));
        run(1 / 60);
        expect(blasts).toEqual([]);
        // Later ones are its own.
        run(4);
        expect(blasts.length).toBeGreaterThan(0);
    });

    test('leaves the ruin to the game if that has one', () => {
        const { module, kill, run, tools } = createWreckScene();
        force(module, 'implode');
        kill(createBuilding('house', 12, 12, { rules: { strength: 300, leaveRubble: true } }));
        run(60, 20);
        expect(tools.solids.count).toBe(0);
        kill(createBuilding('house'));
        run(60, 20);
        expect(tools.solids.pieces.map((piece: any) => piece.isFixed)).toEqual([true]);
    });
});

describe('the pieces of a building', () => {
    test('are cut off at the ground only as long as they stand', () => {
        for (const way of ['caveIn', 'blowOut', 'lean', 'topple', 'burnDown'] as const) {
            const { module, kill, run, tools } = createWreckScene();
            force(module, way);
            kill(createBuilding('house'));
            let loose = 0;
            for (let i = 0; i < 60; i++) {
                run(0.1);
                for (const { isHeld, isFixed, descent, restedFor, keep, floor } of tools.solids.pieces) {
                    if (!isHeld && !isFixed && !descent && restedFor <= keep) {
                        loose++;
                        expect([way, floor]).toEqual([way, undefined]);
                    }
                }
            }
            expect(loose).toBeGreaterThan(20);
        }
    });

    test('of a roof that caves in lie behind the walls, even if the building is smaller than its footprint', () => {
        for (const seed of [1, 2, 3, 4]) {
            const { module, kill, run, tools } = createWreckScene({ seed });
            const middle = 11.5 * TILE;
            /** Front, left and up from the middle of the building. */
            const placesIn = (pieces: any[]) => pieces.flatMap((piece) => Array.from({ length: piece.voxels }, (_, i) => {
                const { x, y, z } = piece.locate(...piece.members[0].solid.places.subarray(i * 3, i * 3 + 3));
                return [(middle - z) / VOXEL, (middle - x) / VOXEL, y / VOXEL];
            }));
            force(module, 'caveIn');
            kill(createBuilding('house', 10, 10, { art: { ...BUILDINGS.house, isVoxel: false, foundation: { width: 3, height: 3 } } }));
            run(1 / 60);
            const standing = tools.solids.pieces.filter(({ behind }: any) => behind <= ROOF_BEHIND);
            const roof = standing.filter(({ behind }: any) => behind === ROOF_BEHIND);
            const cover = new Silhouette({ solid: { places: placesIn(standing).flat() }, center: { x: 0, y: 0, z: 0 } } as unknown as Part);
            const total = placesIn(roof).length;
            while (roof.some(({ isGone }: any) => !isGone)) {
                run(1 / 60);
            }
            run(0.2);
            const fallen = placesIn(tools.solids.pieces.filter(({ isHeld, isFixed }: any) => !isHeld && !isFixed));
            const hidden = fallen.filter(([front, left, up]) => cover.hides(front, left, up));
            expect(total).toBeGreaterThan(5000);
            expect(fallen.length).toBeGreaterThan(total * 0.9);
            expect(hidden.length).toBeGreaterThan(fallen.length * 0.9);
        }
    });

    test('fall on a floor where the roof is gone, until the rubble covers it', () => {
        for (const way of WAYS) {
            const { module, kill, run, tools } = createWreckScene();
            const countFloors = () => tools.solids.pieces.filter(({ isFixed, members: [{ solid }] }: any) => isFixed && solid.half[2] === 0).length;
            force(module, way);
            kill(createBuilding('house'));
            run(1 / 60);
            expect(countFloors()).toBe(0);
            run(0.2);
            expect([way, countFloors()]).toEqual([way, ['blowOut', 'burnDown', 'caveIn', 'slice'].includes(way) ? 1 : 0]);
            run(12, 20);
            expect([way, countFloors()]).toEqual([way, 0]);
        }
    });

    test('make way for a new building, but not for those that stood beside it', () => {
        for (const way of ['crumble', 'blowOut'] as const) {
            const { module, kill, run, tools, world, ctx } = createWreckScene();
            const place = (rx: number, ry: number) =>
                world.place(createBuilding('house') as any, [[rx, ry], [rx + 1, ry], [rx, ry + 1], [rx + 1, ry + 1]], true);
            const countCovered = () => tools.solids.pieces.filter(({ body: { x, z } }: any) => ctx.ground.hasRoof(x, z)).length;
            force(module, way);
            place(8, 11);
            place(14, 11);
            kill(createBuilding('house', 12, 12));
            run(6);
            const { pieces } = tools.solids;
            const heap = pieces.find(({ isFixed }: any) => isFixed);
            expect([Math.round(heap.body.x / TILE), Math.round(heap.body.z / TILE)]).toEqual([12, 12]);
            expect(heap.keep).toBeGreaterThan(60);
            const count = pieces.length;
            place(11, 11);
            expect(countCovered()).toBeGreaterThan(1);
            // Some of them are still in the air, and whatever lies on the heap falls once more when that sinks.
            run(10);
            expect([way, heap.isGone, countCovered()]).toEqual([way, true, 0]);
            // Whatever lies farther away stays for its time.
            expect([way, pieces.length > 0, pieces.length < count]).toEqual([way, true, true]);
        }
    });

    test('hide nobody who stands in front of the building, and the ground hides nothing of them', () => {
        /** How near the viewer a place is, in world units along the line of sight. */
        const measure = (sum: number, height = 0) => sum * Math.sqrt(3 / 8) + height / 2;
        for (const kind of ['house', 'tower'] as const) {
            const { module, kill, run, tools } = createWreckScene();
            force(module, 'implode');
            const drawn = spyOn(tools.solids['flying'], 'add');
            kill(createBuilding(kind));
            run(0.1);
            const standing = tools.solids.pieces.filter(({ isHeld }: { isHeld: boolean }) => isHeld);
            expect(standing).toHaveLength(1);
            const [, , , x, y, z, , , , , nearer] = drawn.mock.lastCall!;
            const depth = measure(x + z, y) + (nearer * 2) / NEARER_PER_DEPTH;
            const ground = x + z + ((standing[0].lowest - y / PIXEL_RISE) * TILE) / 15;
            expect(depth).toBeGreaterThan(measure(ground));
            expect(depth).toBeLessThan(measure((24 + BUILDINGS[kind].foundation.width + 0.25) * TILE));
        }
    });
});

describe('limits of the collapses', () => {
    test('hold when many large buildings fall at once', () => {
        for (const [tier, limit] of [[EffectsQuality.Medium, 60], [EffectsQuality.High, 130], [EffectsQuality.Ultra, 200]] as [QualityTier, number][]) {
            const { kill, run, tools, system } = createWreckScene({ tier });
            for (let i = 0; i < 24; i++) {
                kill(createBuilding(i % 3 ? 'house' : 'palace', 7 + (i % 6) * 2, 7 + Math.floor(i / 6) * 3));
                run(0.1);
                expect(tools.solids.room).toBeGreaterThanOrEqual(0);
            }
            run(7);
            expect(tools.solids.count).toBeLessThanOrEqual(limit + 24);
            // The rubble has room of its own, however many pieces are in the air.
            expect(tools.solids.pieces.filter((piece: any) => piece.isFixed).length).toBeGreaterThan(8);
            system.dispose();
            expect(countTaken(tools)).toBe(0);
        }
    });

    test('one after the other is cut to pieces when a bomb takes several, and none is missing until then', () => {
        const { module, kill, run, tools } = createWreckScene();
        force(module, 'wingByWing');
        const count = 6;
        for (let i = 0; i < count; i++) {
            kill(createBuilding('house', 8 + (i % 3) * 4, 10 + Math.floor(i / 3) * 4));
        }
        const counts = [tools.solids.count];
        for (let i = 0; i < count; i++) {
            run(1 / 60);
            counts.push(tools.solids.count);
        }
        expect(counts[0]).toBe(count);
        expect(counts.every((pieces, i) => i === 0 || pieces > counts[i - 1])).toBe(true);
        run(1 / 60);
        expect(tools.solids.count).toBe(counts[count]);
    });

    test('weak devices let buildings fall to pieces in one go', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low] as const) {
            const { kill, tools } = createWreckScene({ tier });
            kill(createBuilding('house'));
            expect(tools.solids.count).toBe(0);
        }
    });

    test('buildings without a picture still fall', () => {
        const { kill, run, count, tools } = createWreckScene();
        kill(createHouse(12, 12, { art: { imageName: 'unknown', foundation: { width: 2, height: 2 } } }));
        run(0.4);
        expect(tools.solids.count).toBe(0);
        expect(count().particles).toBeGreaterThan(5);
    });
});

describe('the shell of a building', () => {
    test('puts every voxel exactly behind its pixel', () => {
        for (const [width, height, tiles] of [[120, 100, 2], [24, 90, 1]]) {
            const { shell: { whole, paints }, image } = createShell(width, height, tiles);
            const pixels = new Set<number>();
            for (const [front, left, up, i] of placesOf(whole)) {
                const column = getColumn(front, left) - image.right;
                const row = Math.floor(tiles * 15 - getRow(front, left, up)) - image.down;
                expect(column >= 0 && column < width && row >= -1 && row <= height).toBe(true);
                pixels.add(column + row * width);
                expect(whole.solid.paints[i] === paints.tones[120] || whole.solid.paints[i] === paints.tones[5]).toBe(true);
            }
            expect(pixels.size).toBeGreaterThan(width * height * 0.93);
        }
    });

    test('knows towers and windows', () => {
        expect(createShell().shell.isTower).toBe(false);
        expect(createShell(24, 90, 1).shell.isTower).toBe(true);
        const { whole: { solid } } = createShell().shell;
        const openings = solid.glow.filter((glow) => glow === OPENING_GLOW).length;
        expect(openings).toBe(36);
    });

    test('hides what is inside', () => {
        const { shell: { whole } } = createShell();
        const cover = new Silhouette(whole);
        const random = new VfxRandom(4);
        const rooms = createRooms([{ axis: 0, at: 38, from: -40, to: 40 }, { axis: 1, at: 38, from: -40, to: 40 }], 60, whole, random)!;
        for (const part of [rooms, createFrame(76, 76, 60, whole, random)!, createFloor(76, 76, whole, random)!]) {
            expect(part.solid.count).toBeGreaterThan(500);
            for (const [front, left, up] of placesOf(part)) {
                // Beams are drawn where they were tested, but single pixels may be off by rounding.
                expect([[0, 0], [0.01, 0], [-0.01, 0], [0, 0.01], [0, -0.01]].some(([dx, dy]) => cover.hides(front + dx, left + dy, up))).toBe(true);
            }
        }
        expect(createRooms([{ axis: 0, at: 900, from: -40, to: 40 }], 60, whole, random)).toBeUndefined();
        expect(createFloor(76, 76, { ...whole, center: { x: 0, y: 0, z: 300 } }, random)).toBeUndefined();
    });

    test('has nothing hanging in the air after a cut', () => {
        const { shell: { whole } } = createShell();
        for (const slant of [-0.6, -0.3, 0, 0.4, 0.6]) {
            const length = Math.hypot(1, slant);
            const cut = { x: slant / length, y: 0, z: 1 / length, distance: 4, ragged: 0, glow: 0 };
            const [upper, lower] = cutSolid(whole.solid, cut, new VfxRandom(3));
            const lowest = new Map<number, number>();
            for (const [front, left, up] of placesOf(upper!)) {
                const column = getColumn(front, left);
                lowest.set(column, Math.min(lowest.get(column) ?? Infinity, getRow(front, left, up)));
            }
            let hanging = 0;
            for (const [front, left, up] of placesOf(lower!)) {
                // The thickness of the broken wall lies behind its edge.
                hanging += getRow(front, left, up) > (lowest.get(getColumn(front, left)) ?? Infinity) + 6 ? 1 : 0;
            }
            expect(hanging).toBe(0);
        }
    });
});

describe('dust of a collapse', () => {
    test('flows around walls and comes to rest', () => {
        const { tools, run, ctx, world } = createWreckScene({ tier: EffectsQuality.High });
        const { ground } = ctx;
        const roofY = ground.roofY.bind(ground);
        const isWall = (x: number, z: number) => x > 13 * TILE && x < 14 * TILE && z > 10 * TILE && z < 14 * TILE;
        ground.roofY = (x: number, z: number) => isWall(x, z) ? 400 : roofY(x, z);
        expect(world.map).toBeDefined();
        tools.dust.spread({ x: 12 * TILE, z: 12 * TILE, width: 100, depth: 100, speed: 700, count: 40, size: 1, row: 0 });
        expect(tools.dust.count).toBeGreaterThan(20);
        let farthest = 0;
        for (let i = 0; i < 60; i++) {
            run(1 / 30);
            for (const { x, z } of tools.dust.fronts) {
                expect(isWall(x, z)).toBe(false);
                farthest = Math.max(farthest, x);
            }
        }
        expect(farthest).toBeGreaterThan(12.8 * TILE);
        expect(tools.dust.count).toBe(0);
    });
});
