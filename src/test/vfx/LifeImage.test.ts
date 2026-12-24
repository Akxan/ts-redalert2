import { describe, expect, test } from 'bun:test';
import type { PlacedModel } from '@/engine/vfx/core/ModelPlaces';
import { PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { BuildingLooks } from '@/engine/vfx/life/BuildingLooks';
import { BuildingSite, Facade } from '@/engine/vfx/life/Facade';
import { ImageOutline } from '@/engine/vfx/life/ImageOutline';
import { LeafKind } from '@/engine/vfx/life/lifeSprites';
import { judgeCrown } from '@/engine/vfx/life/nature/Trees';
import { Pictures, type PictureFile } from '@/engine/vfx/life/Pictures';
import { RunningBuilding } from '@/engine/vfx/life/RunningBuilding';
import { findChanges } from '@/engine/vfx/life/Shutters';
import { createFile, createHouse, createImage } from './lifeFixture';

/** Upper edge of a drawing with its foot at row 100, one number per column. */
function fromTops(tops: number[]): ImageOutline {
    return new ImageOutline(0, Int16Array.from(tops), new Int16Array(tops.length).fill(100));
}
const repeat = (value: number, count: number): number[] => Array(count).fill(value);
const toScreen = ({ x, y, z }: { x: number; y: number; z: number }) => [((x - z) * 30) / 256, ((x + z) * 15) / 256 - y / PIXEL_RISE];
/** Round opening of a chimney, seen from above at an angle. */
const chimney = (top: number): number[] => [top + 3, top + 2, top + 1, ...repeat(top, 6), top + 1, top + 2, top + 3];

describe('ImageOutline', () => {
    test('finds upper edge, base line and highest point on the canvas', () => {
        const outline = ImageOutline.read(createImage([
            '......',
            '..aa..',
            '.bbbb.',
            '.b..b.',
        ], 10, 20))!;
        expect([outline.left, outline.right, outline.width]).toEqual([11, 14, 4]);
        expect([11, 12, 13, 14].map((column) => outline.topAt(column))).toEqual([22, 21, 21, 22]);
        expect([11, 12, 13, 14].map((column) => outline.bottomAt(column))).toEqual([23, 22, 22, 23]);
        expect(outline.highest()).toEqual({ x: 12, y: 21 });
        expect(outline.lowest()).toBe(23);
        expect(outline.getBounds()).toEqual({ left: 11, right: 14, top: 21, bottom: 23 });
    });

    test('an empty picture has no outline', () => {
        expect(ImageOutline.read(createImage(['...', '...']))).toBeUndefined();
        expect(ImageOutline.read(createImage([]))).toBeUndefined();
    });

    test('knows the gaps between two parts of a drawing', () => {
        const outline = ImageOutline.read(createImage(['a..a', 'a..a']))!;
        expect([-1, 0, 1, 2, 3, 4].map((column) => outline.has(column))).toEqual([false, true, false, false, true, false]);
    });

    test('takes the middle of a flat top', () => {
        expect(fromTops([50, 50, 40, 40, 40, 40, 40, 50]).highest()).toEqual({ x: 4, y: 40 });
    });

    test('a mast is no roof', () => {
        const outline = fromTops([...repeat(60, 20), 20, ...repeat(60, 10), ...repeat(50, 11), ...repeat(60, 5)]);
        expect(outline.highest()).toEqual({ x: 20, y: 20 });
        expect(outline.findRoof()).toEqual({ x: 36, y: 50 });
        expect(fromTops([30, 30, 30]).findRoof()).toEqual({ x: 1, y: 30 });
    });

    test('a missing picture is replaced by a block on its foundation', () => {
        const block = ImageOutline.ofBlock(3, 2, 40);
        expect([block.left, block.right]).toEqual([-60, 90]);
        expect(block.highest()).toEqual({ x: 0, y: -40 });
        expect(block.lowest()).toBe(75);
        expect(block.bottomAt(-60)).toBe(30);
    });
});

describe('findOpenings', () => {
    const find = (tops: number[]) => fromTops(tops).findOpenings().map(({ x, y }) => [x, y]);
    const slope = (from: number, to: number) => Array.from({ length: Math.abs(to - from) * 2 }, (_, i) => from + Math.sign(to - from) * Math.floor(i / 2));

    test('finds a chimney on a roof, but not the ridge of the roof', () => {
        const ridge = [...slope(60, 40), ...slope(40, 60)];
        expect(find([...ridge, ...repeat(60, 10), ...chimney(30), ...repeat(60, 10)])).toEqual([[96, 30]]);
    });

    test('a roof with a flat top and sloping sides is no chimney', () => {
        expect(find([...repeat(90, 5), ...slope(52, 40), ...repeat(40, 8), ...slope(40, 52), ...repeat(90, 5)])).toEqual([]);
    });

    test('the corner of a hall that ends next to a chimney is none', () => {
        expect(find([...repeat(80, 5), ...slope(60, 48), ...chimney(30), ...repeat(80, 5)])).toEqual([[35, 30]]);
    });

    test('the star on top of a tower and a mast are no chimneys', () => {
        const star = [34, 34, 33, 33, 33, 32, 30, 30, 32, 33, 33, 33, 34, 34];
        expect(find([...repeat(60, 10), ...star, ...repeat(60, 10)])).toEqual([]);
        expect(find([...repeat(60, 10), 20, 20, ...repeat(60, 10)])).toEqual([]);
    });

    test('finds one that a roof hides up to its neck, on one side or on both', () => {
        expect(find([...repeat(50, 6), ...chimney(38), ...repeat(46, 3), ...chimney(30), ...repeat(70, 10)])).toEqual([[12, 38], [27, 30]]);
        expect(find([...repeat(90, 5), ...chimney(40), ...slope(48, 70)])).toEqual([[11, 40]]);
    });

    test('a chimney at the edge of the drawing stands above the ground', () => {
        expect(find([...chimney(30), ...repeat(60, 10)])).toEqual([[6, 30]]);
        expect(fromTops(chimney(96)).findOpenings()).toEqual([]);
    });

    test('a wide cooling tower counts as well, and once', () => {
        const half = Array.from({ length: 26 }, (_, i) => 30 + Math.round(13 * (1 - Math.sqrt(1 - ((i - 26) / 26) ** 2))));
        expect(find([...repeat(110, 10), ...half, ...half.reverse(), ...repeat(110, 10)])).toEqual([[36, 30]]);
        expect(find([...repeat(90, 5), 41, 40, 40, 41, 40, 40, 40, 41, ...repeat(90, 5)])).toHaveLength(1);
    });
});

describe('smoke that the game draws', () => {
    const COLORS = [0, 0xd8dce4, 0x4a4640, 0xc02020];
    const [STEAM, SOOT, RED] = ['a', 'b', 'c'];
    /** A hall with a chimney, its opening is 12 pixels wide and starts in row 100. */
    const PLANT = createFile([createImage(['.'.repeat(12) + 'a'.repeat(12), ...Array(30).fill('.'.repeat(12) + 'a'.repeat(12)), ...Array(20).fill('a'.repeat(60))], 102, 100)]);
    const OPENING = { x: 120, y: 100, width: 12 };
    /** Twelve rows that end above the opening and lean to the right. */
    const plume = (letter: string, x = 0, y = 0) =>
        createImage(Array.from({ length: 12 }, (_, i) => (' '.repeat(11 - i) + letter.repeat(5)).padEnd(16)), 118 + x, 88 + y);
    function createPlant(animation?: PictureFile, offset = { X: 0, Y: 0 }, getPalette: () => any = () => ({ getColorAsHex: (index: number) => COLORS[index] })) {
        const pictures = new Pictures();
        pictures.open({ imageFinder: { tryFind: (name) => ({ PLANT, PLANT_B: animation })[name] }, theater: { getPalette } });
        const plant = createHouse(undefined, {
            rules: { power: 200, aiBasePlanningSide: 0 },
            art: {
                imageName: 'PLANT', useTheaterExtension: false, foundation: { width: 2, height: 2 }, paletteType: 4, art: {
                    getString: (key: string) => ({ ActiveAnim: 'NOWHERE', ActiveAnimTwo: 'PLANT_B' })[key] ?? '',
                    getNumber: (key: string) => ({ ActiveAnimTwoX: offset.X, ActiveAnimTwoY: offset.Y })[key] ?? 0,
                },
            },
        });
        return { plant, looks: new BuildingLooks(pictures) };
    }
    const find = (...args: Parameters<typeof createPlant>) => {
        const { plant, looks } = createPlant(...args);
        return looks.findDrawnSmoke(plant, OPENING);
    };

    test('is followed to its end, and its colour tells steam from smoke', () => {
        const steam = find(createFile([plume(STEAM)]))!;
        expect(steam).toMatchObject({ y: 88, isSteam: true });
        expect(Math.abs(steam.x - 130)).toBeLessThanOrEqual(1);
        expect(find(createFile([plume(SOOT)]))).toMatchObject({ y: 88, isSteam: false });
    });

    test('is found on a canvas of another size with an offset', () => {
        expect(find(createFile([plume(STEAM, -80, -74)], 100, 80), { X: 10, Y: -6 })).toEqual(find(createFile([plume(STEAM)])));
    });

    test('a flag, a blinking light or something far away is no smoke', () => {
        expect(find(createFile([plume(RED)]))).toBeUndefined();
        expect(find(createFile([plume(STEAM), createImage(['....'])]))).toBeUndefined();
        expect(find(createFile([plume(STEAM, 40)]))).toBeUndefined();
        expect(find(createFile([plume(STEAM, 0, -20)]))).toBeUndefined();
    });

    test('a missing animation or an unknown palette does not break it', () => {
        expect(find()).toBeUndefined();
        expect(find(createFile([plume(STEAM)]), undefined, () => {
            throw new Error('Unknown palette');
        })).toBeUndefined();
        expect(find(createFile([plume(STEAM)]), undefined, () => undefined)).toBeUndefined();
    });

    test('an animation is told by its name only if it shows nothing but smoke', () => {
        const findNames = (...images: ReturnType<typeof plume>[]) => {
            const { plant, looks } = createPlant(createFile(images));
            return looks.findSmokeAnimations(plant, [OPENING]);
        };
        expect(findNames(plume(STEAM))).toEqual(['PLANT_B']);
        expect(findNames(plume(SOOT))).toEqual(['PLANT_B']);
        const withFlag = createImage([...Array.from({ length: 12 }, () => '   ' + STEAM.repeat(5) + '      ' + RED.repeat(4)), '.'.repeat(18)], 116, 88);
        expect(findNames(withFlag)).toEqual([]);
        expect(findNames(plume(STEAM, 40))).toEqual([]);
        expect(findNames(plume(STEAM), createImage(['....']))).toEqual([]);
    });

    test('the module only carries its end on, and smokes on its own where there is none', () => {
        const look = (animation?: PictureFile) => {
            const { plant, looks } = createPlant(animation);
            const { vents, facade } = new RunningBuilding(plant, looks, new VfxRandom(1));
            expect(vents).toHaveLength(1);
            const [, opening] = toScreen(facade.place(OPENING.x, OPENING.y, { x: 0, y: 0, z: 0 }));
            return { ...vents[0], rise: opening - toScreen(vents[0])[1] };
        };
        const tail = look(createFile([plume(SOOT)]));
        expect(tail).toMatchObject({ isTail: true, isSteam: false });
        expect(tail.rise).toBeGreaterThan(0);
        expect(tail.rise).toBeLessThan(12);
        const own = look();
        expect(own).toMatchObject({ isTail: false, isSteam: true, width: 12 });
        expect(own.rise).toBeLessThan(0);
    });

    test('the chimney of a model is found again while the building still rises out of the ground', () => {
        const { plant, looks } = createPlant();
        const running = new RunningBuilding(plant, looks, new VfxRandom(1));
        const chimneys = [{ x: 400, y: -30, z: 140 }, { x: 400, y: -30, z: 330 }];
        const model: PlacedModel = {
            place: { x: 0, y: 0, z: 0 }, scale: 1, count: (name) => (name === 'chimney' ? chimneys.length : 0),
            locate: (name, target, number = 0) => {
                const at = name === 'chimney' ? chimneys[number] : undefined;
                return at && target.set(at.x, at.y, at.z);
            },
        };
        running.look(running.state, model);
        expect(running.vents.map(({ x, y, z }) => ({ x, y, z })).sort((a, b) => a.z - b.z)).toEqual(chimneys);
        chimneys.forEach((chimney) => chimney.y = 403);
        running.vents.forEach((vent) => running.follow(vent));
        expect(running.vents.map(({ y, mouthY, isSteam }) => ({ y, mouthY, isSteam }))).toEqual(Array(2).fill({ y: 403, mouthY: 403, isSteam: true }));
        // The places in the picture of the classic view never move.
        running.look(running.state);
        const [vent] = running.vents, before = { ...vent };
        running.follow(vent);
        expect(vent).toEqual(before);
    });
});

describe('Facade', () => {
    const WIDTH = 200;
    const HEIGHT = 160;
    const site = new BuildingSite(1000, 209, 2000, 3, 2);
    const facade = new Facade(site, ImageOutline.ofBlock(3, 2, 40), WIDTH, HEIGHT);
    /** Where the game draws the middle of the canvas: at the back corner of the foundation. */
    const [backX, backY] = toScreen({ x: 1000 - 1.5 * 256, y: 209, z: 2000 - 256 });

    test('puts every pixel of the picture back to its place on the screen', () => {
        for (const [column, row] of [[60, 60], [100, 50], [130, 90], [170, 100]]) {
            const [x, y] = toScreen(facade.place(column, row, { x: 0, y: 0, z: 0 }));
            expect(x).toBeCloseTo(backX + column - WIDTH / 2, 3);
            expect(y).toBeCloseTo(backY + row - HEIGHT / 2, 3);
        }
    });

    test('uses the two front walls, never something behind them', () => {
        for (let column = 45; column < 185; column += 7) {
            const { x, z } = facade.place(column, 60, { x: 0, y: 0, z: 0 });
            expect(x === site.frontX || z === site.frontZ).toBe(true);
        }
    });

    test('runs along the front edges from the left to the right corner', () => {
        const place = (along: number) => {
            const { x, z } = site.placeOnEdge(along, 0, { x: 0, y: 0, z: 0 });
            return [x, z];
        };
        expect(place(0)).toEqual([site.frontX - 3 * 256, site.frontZ]);
        expect(place(0.6)).toEqual([site.frontX, site.frontZ]);
        expect(place(1)).toEqual([site.frontX, site.frontZ - 2 * 256]);
    });

    test('vehicles come out of the gate towards larger x', () => {
        const wall = facade.placeBeforeGate(0, 0, { x: 0, y: 0, z: 0 });
        const outside = facade.placeBeforeGate(0, 100, { x: 0, y: 0, z: 0 });
        expect(outside.x - wall.x).toBe(100);
        expect(outside.z).toBe(wall.z);
        expect(outside.z).toBe(site.frontZ - 128);
    });
});

describe('findChanges', () => {
    const plain = createImage(Array(40).fill('a'.repeat(40)));

    test('finds the windows that look different when soldiers are inside', () => {
        const rows = Array.from({ length: 40 }, (_, y) => Array.from({ length: 40 }, (_unused, x) =>
            (x >= 12 && x < 18 && y >= 11 && y < 18) || (x >= 31 && x < 38 && y >= 22 && y < 28) ? 'b' : 'a').join(''));
        const places = findChanges(plain, createImage(rows)).sort((a, b) => a.x - b.x);
        expect(places).toEqual([{ x: 15, y: 14 }, { x: 34, y: 25 }]);
    });

    test('finds nothing in equal or empty pictures', () => {
        expect(findChanges(plain, plain)).toEqual([]);
        expect(findChanges(createImage([]), createImage([]))).toEqual([]);
    });
});

describe('judgeCrown', () => {
    const ROUND = ['..aaaa..', '.aaaaaa.', 'aaaaaaa', 'aaaaaaa', '.aaaaaa.', '...tt...', '...tt...', '...tt...'];
    const CONE = ['...aa...', '...aa...', '..aaaa..', '..aaaa..', '.aaaaaa.', '.aaaaaa.', 'aaaaaaa', '...tt...'];
    const judge = (rows: string[], colors: Record<string, number>) =>
        judgeCrown(createFile([createImage(rows)]), (index) => ({ t: 0x4a3020, ...colors })[String.fromCharCode(96 + index)]!);

    test('tells the leaves by the colours of the picture, and needles by its shape', () => {
        expect(judge(ROUND, { a: 0x2e4114 })).toEqual({ leaf: LeafKind.Green, hasSnow: false });
        expect(judge(ROUND, { a: 0x708040 })).toEqual({ leaf: LeafKind.Light, hasSnow: false });
        expect(judge(ROUND, { a: 0x794818 })).toEqual({ leaf: LeafKind.Dry, hasSnow: false });
        expect(judge(CONE, { a: 0x233c14 })).toEqual({ leaf: LeafKind.Needle, hasSnow: false });
    });

    test('sees the snow on a fir, also if most of it is green', () => {
        const rows = CONE.map((row, i) => (i % 2 ? row : row.replace('aa', 'ab')));
        expect(judge(rows, { a: 0x233c14, b: 0xf0f4ff })).toEqual({ leaf: LeafKind.Needle, hasSnow: true });
    });

    test('nothing but snow falls from a bare tree', () => {
        expect(judge(ROUND, { a: 0x6f6961 })).toEqual({ hasSnow: false });
        expect(judge(ROUND, { a: 0xe8ecf4 })).toEqual({ hasSnow: true });
        expect(judge(['....'], {})).toEqual({ hasSnow: false });
    });
});
