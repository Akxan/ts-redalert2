import { afterEach, describe, expect, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import { MatchArt, type ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import { UNITS_ASIDE, UNITS_DOWN } from '@/engine/vfx/wreck/art/footprint';
import { joinImages, readLayers, type ArtSection } from '@/engine/vfx/wreck/art/layers';
import type { PlacedImage } from '@/engine/vfx/wreck/art/shellArt';
import type { Collapse } from '@/engine/vfx/wreck/death/building/acts';
import type { Piece } from '@/engine/vfx/wreck/solid/Piece';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createHouse, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const createSection = (values: Record<string, string | number | boolean>): ArtSection => ({
    getString: (key) => String(values[key] ?? ''), getNumber: (key, fallback = 0) => Number(values[key] ?? fallback), getBool: (key) => !!values[key],
});
const ANIMATIONS: Record<string, ArtSection> = {
    DISH: createSection({ Shadow: true, LoopStart: 3 }), DISH_D: createSection({ Shadow: true, Image: 'DISH', Start: 9 }), LAMPS: createSection({ LoopStart: 1 }),
};
const CATALOGUE = {
    hasObject: (name: string, type: ObjectType) => type === ObjectType.Animation && name in ANIMATIONS,
    getObject: (name: string) => ({ art: ANIMATIONS[name] }),
};
const createImage = (right: number, down: number, width: number, height: number, color: number): PlacedImage =>
    ({ right, down, width, height, imageData: new Uint8Array(width * height).fill(color) });

describe('the pictures of a building', () => {
    test('are its slab, itself and whatever throws a shadow', () => {
        const section = createSection({ BibShape: 'SLAB', ActiveAnim: 'LAMPS', ActiveAnimTwo: 'DISH', ActiveAnimTwoX: 4, ActiveAnimTwoY: -7, ActiveAnimThree: 'NOWHERE' });
        expect(readLayers('RADAR', section, CATALOGUE)).toEqual([
            { imageName: 'SLAB', right: 0, down: 0 }, { imageName: 'RADAR', right: 0, down: 0 }, { imageName: 'DISH', frame: 3, right: 4, down: -7 },
        ]);
    });

    test('are those of the damaged building', () => {
        const section = createSection({ IdleAnim: 'DISH', IdleAnimDamaged: 'DISH_D' });
        expect(readLayers('RADAR', section, CATALOGUE).at(-1)).toEqual({ imageName: 'DISH', frame: 9, right: 0, down: 0 });
    });

    test('are at least its own without a section or with a broken one', () => {
        const own = [{ imageName: 'RADAR', right: 0, down: 0 }];
        const fail = () => {
            throw new Error('Broken file');
        };
        expect(new MatchArt({ game: {} } as any).getLayers({ imageName: 'RADAR' })).toEqual(own);
        expect(new MatchArt({ game: {} } as any).getLayers({ imageName: 'RADAR', section: createSection({ ActiveAnim: 'DISH' }) })).toEqual(own);
        expect(new MatchArt({ game: { art: CATALOGUE } } as any).getLayers({ imageName: 'RADAR', section: { getString: fail, getNumber: fail, getBool: fail } })).toEqual(own);
    });

    test('become one, the last of them in front', () => {
        const [back, front] = [createImage(0, 0, 4, 2, 5), createImage(2, -1, 3, 2, 7)];
        front.imageData = Uint8Array.of(7, 7, 7, 0, 7, 7);
        expect(joinImages([back, front])).toEqual({
            right: 0, down: -1, width: 5, height: 3, imageData: Uint8Array.of(0, 0, 7, 7, 7, 5, 5, 5, 7, 7, 5, 5, 5, 5, 0),
        });
        // Empty pictures lie anywhere and would only make it larger.
        expect(joinImages([back, createImage(-90, -90, 1, 1, 0)])).toEqual(back);
        expect(joinImages([createImage(1, 2, 1, 1, 0)])).toMatchObject({ right: 1, down: 2 });
    });
});

describe('a building in a match', () => {
    const HALL = 120;
    const DISH = 200;
    /** A low hall in the middle of a wide yard. */
    const hall = new Uint8Array(120 * 130);
    for (let y = 60; y < 130; y++) {
        hall.fill(HALL, y < 90 ? 40 + y * 120 : y * 120, y < 90 ? 80 + y * 120 : (y + 1) * 120);
    }
    const files: Record<string, ImageFile> = {
        radar: { width: 120, height: 130, numImages: 1, getImage: () => ({ x: 0, y: 0, width: 120, height: 130, imageData: hall }) },
        DISH: { width: 30, height: 30, numImages: 8, getImage: () => ({ x: 0, y: 0, width: 30, height: 30, imageData: new Uint8Array(900).fill(DISH) }) },
    };
    function build(way: Collapse) {
        const scene = createWreckScene({ tier: EffectsQuality.Ultra, match: { imageFinder: { tryFind: (name: string) => files[name] } } });
        const { module, tools, kill } = scene;
        tools.art.source.world.game.art = CATALOGUE;
        (module as any).buildings.fates.choose = () => way;
        const art = { imageName: 'radar', isVoxel: false, remapable: true, height: 3, foundation: { width: 2, height: 2 }, art: createSection({ ActiveAnim: 'DISH', ActiveAnimY: -20 }) };
        return { ...scene, kill: () => kill(createHouse(12, 12, { name: 'radar', art })) };
    }

    test('falls with its dish', () => {
        const { kill, tools } = build('lean');
        kill();
        const countPaint = (color: number) => tools.solids.pieces.reduce((sum: number, { members: [{ solid }] }: Piece) =>
            sum + solid.paints.filter((paint) => paint === solid.set.tones[color]).length, 0);
        expect(countPaint(DISH)).toBeGreaterThan(500);
        expect(countPaint(HALL)).toBeGreaterThan(500);
    });

    test('burns where its picture shows something', () => {
        const { kill, run, ctx } = build('burnDown');
        const { particles, kit } = ctx;
        const spawn = particles.spawn.bind(particles);
        const flames: [number, number][] = [];
        particles.spawn = (type, x, y, z, ...rest) => {
            if (type === kit.flame) {
                const [right, down] = [x - 11 * TILE, z - 11 * TILE];
                flames.push([Math.floor((right - down) / UNITS_ASIDE) + 60, Math.floor((right + down) / UNITS_DOWN - (y - 8) / PIXEL_RISE) + 65]);
            }
            return spawn(type, x, y, z, ...rest);
        };
        kill();
        run(1.9);
        expect(flames.length).toBeGreaterThan(20);
        const isDrawn = (column: number, row: number) => (hall[column + row * 120] || (Math.abs(column - 60) <= 15 && Math.abs(row - 45) <= 15)) && column >= 0 && column < 120;
        for (const [column, row] of flames) {
            expect([column, row, [-1, 0, 1].some((off) => isDrawn(column, row + off))]).toEqual([column, row, true]);
        }
    });
});
