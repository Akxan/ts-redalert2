import { afterEach, describe, expect, test } from 'bun:test';
import { cutShell, type PlacedImage, type ShellArt } from '@/engine/vfx/wreck/art/shellArt';
import { findSpires } from '@/engine/vfx/wreck/art/spires';
import type { ImageFile } from '@/engine/vfx/wreck/art/ArtSource';
import type { SourceImage } from '@/engine/vfx/wreck/cut/imageCut';
import type { Collapse } from '@/engine/vfx/wreck/death/building/acts';
import { drawPiece } from '@/engine/vfx/wreck/solid/drawPiece';
import { PAINT } from '@/engine/vfx/wreck/solid/paints';
import { Piece } from '@/engine/vfx/wreck/solid/Piece';
import { fromDirection, rotateBy } from '@/engine/vfx/wreck/solid/rotation';
import type { Part } from '@/engine/vfx/wreck/solid/Solid';
import { getColumn, getRow } from '@/engine/vfx/wreck/solid/view';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createHouse, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const WIDTH = 120;
const HEIGHT = 130;
/** Colours of the picture. */
const WALL = 120;
const CHIMNEY = 200;
/** Ways in which what is on the roof falls for itself. */
const WAYS: Collapse[] = ['implode', 'burnDown', 'wingByWing', 'caveIn', 'crumble', 'discharge', 'meltdown', 'blowOut', 'fireball'];

type Box = [left: number, top: number, right: number, bottom: number, color: number];
const BODY: Box = [0, 50, WIDTH - 1, HEIGHT - 1, WALL];
const STACK: Box = [30, 8, 41, 49, CHIMNEY];
function draw(...boxes: Box[]): SourceImage {
    const imageData = new Uint8Array(WIDTH * HEIGHT);
    for (const [left, top, right, bottom, color] of boxes) {
        for (let y = top; y <= bottom; y++) {
            imageData.fill(color, left + y * WIDTH, right + 1 + y * WIDTH);
        }
    }
    return { width: WIDTH, height: HEIGHT, imageData };
}
function cut(picture: SourceImage, columns = 2, rows = 2): { shell: ShellArt; image: PlacedImage } {
    const image = { ...picture, right: -WIDTH / 2, down: (columns + rows) * 7.5 - HEIGHT };
    const footprint = { x: 0, y: 0, z: 0, width: columns * TILE, depth: rows * TILE, levels: 3 };
    const steps = cutShell('works', image, footprint, 'stone', (index) => index * 0x010101);
    for (let step = steps.next(); ; step = steps.next()) {
        if (step.done) {
            return { shell: step.value!, image };
        }
    }
}
/** Pixels of the picture that show some voxel, as column and row in one number. */
function getPixels({ solid, center }: Part, { right, down }: PlacedImage): Set<number> {
    const pixels = new Set<number>();
    for (let i = 0; i < solid.count; i++) {
        const front = solid.places[i * 3] + center.x;
        const left = solid.places[i * 3 + 1] + center.y;
        const row = Math.floor(30 - getRow(front, left, solid.places[i * 3 + 2] + center.z)) - down;
        pixels.add(getColumn(front, left) - right + row * WIDTH);
    }
    return pixels;
}

describe('finding what sticks out of a roof', () => {
    test('chimneys, masts and statues', () => {
        expect(findSpires(draw(BODY, STACK, [80, 20, 81, 49, CHIMNEY]))).toEqual([
            { left: 30, right: 41, top: 8, foot: 49 }, { left: 80, right: 81, top: 20, foot: 49 },
        ]);
        // A head on a body.
        expect(findSpires(draw(BODY, [57, 5, 62, 12, CHIMNEY], [53, 13, 66, 49, CHIMNEY]))).toEqual([{ left: 53, right: 66, top: 5, foot: 49 }]);
    });

    test('but no wings, gables and small things', () => {
        const gable = Array.from({ length: 40 }, (_, i): Box => [59 - i, 10 + i, 60 + i, 10 + i, WALL]);
        for (const picture of [draw(BODY), draw(BODY, [0, 20, 69, 49, WALL]), draw(BODY, ...gable), draw(BODY, [20, 44, 23, 49, WALL]), draw()]) {
            expect(findSpires(picture)).toEqual([]);
        }
    });
});

describe('a building with a chimney', () => {
    test('looks as before with all its parts together', () => {
        const { shell: { whole, spires, paints }, image } = cut(draw(BODY, STACK));
        expect(spires.length).toBe(1);
        const [{ part }] = spires;
        expect(part.solid.paints.every((paint) => paint === paints.tones[CHIMNEY])).toBe(true);
        expect(whole.solid.paints.every((paint) => paint === paints.tones[WALL])).toBe(true);
        const chimney = getPixels(part, image);
        for (let row = 9; row < 49; row++) {
            for (let column = 30; column <= 41; column++) {
                expect(chimney.has(column + row * WIDTH)).toBe(true);
            }
        }
        for (const pixel of chimney) {
            const column = pixel % WIDTH;
            const row = Math.floor(pixel / WIDTH);
            expect(column >= 30 && column <= 41 && row >= 7 && row <= 50).toBe(true);
        }
        expect(getPixels(whole, image).size).toBeGreaterThan(WIDTH * 80 * 0.93);
    });

    test('keeps it if it is small or a tower', () => {
        expect(cut(draw(BODY, STACK), 2, 1).shell.spires).toEqual([]);
        const tower = { width: 24, height: 90, imageData: new Uint8Array(24 * 90).fill(WALL) };
        tower.imageData.fill(0, 0, 9).fill(0, 14, 24);
        const steps = cutShell('tower', { ...tower, right: -12, down: -30 }, { x: 0, y: 0, z: 0, width: TILE, depth: TILE, levels: 3 }, 'stone', (index) => index);
        let step = steps.next();
        while (!step.done) {
            step = steps.next();
        }
        expect(step.value).toMatchObject({ isTower: true, spires: [] });
    });

    test('has no gaps in it when it falls', () => {
        const { shell: { spires: [{ part: { solid } }] } } = cut(draw(BODY, [30, 4, 65, 49, CHIMNEY]));
        for (const angle of [0.5, 1, 1.5]) {
            for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
                const rotation = fromDirection(0);
                rotateBy(rotation, x * angle, 0, z * angle);
                const piece = new Piece({ members: [{ solid, x: 0, y: 0, z: 0 }], row: 0, rotation, x: 0, y: 0, z: 0 });
                const picture = new Uint8Array(128 * 128);
                drawPiece(piece, 128, 128, picture, 0, 128);
                // Through a gap one sees the dark inside of the other wall.
                const isPaint = (at: number) => picture[at] >= PAINT;
                let painted = 0;
                let gaps = 0;
                for (let at = 256; at < picture.length - 256; at++) {
                    const isBetween = (step: number) => isPaint(at - step) && (isPaint(at + step) || isPaint(at + step * 2));
                    painted += isPaint(at) ? 1 : 0;
                    gaps += !isPaint(at) && (isBetween(1) || isBetween(128)) ? 1 : 0;
                }
                expect(painted).toBeGreaterThan(500);
                expect([angle, x, z, gaps < painted * 0.015]).toEqual([angle, x, z, true]);
            }
        }
    });

    const file: ImageFile = { width: WIDTH, height: HEIGHT, numImages: 1, getImage: () => ({ x: 0, y: 0, ...draw(BODY, STACK) }) };
    function build(way: Collapse) {
        const scene = createWreckScene({ tier: EffectsQuality.Ultra, match: { imageFinder: { tryFind: () => file } } });
        const { module, kill, tools } = scene;
        (module as any).buildings.fates.choose = () => way;
        kill(createHouse(12, 12, { name: 'works', art: { imageName: 'works', isVoxel: false, remapable: true, height: 3, foundation: { width: 2, height: 2 } } }));
        const isChimney = ({ members: [{ solid }] }: Piece) => {
            const tone = solid.set.tones[CHIMNEY];
            return solid.paints.filter((paint) => paint === tone).length > solid.count * 0.7;
        };
        return { ...scene, getChimneys: (): Piece[] => tools.solids.pieces.filter(isChimney) };
    }

    test('loses it as a whole', () => {
        for (const way of WAYS) {
            const { getChimneys, run, tools } = build(way);
            const [standing] = getChimneys();
            expect([way, standing.isHeld]).toEqual([way, true]);
            let isLoose = false;
            for (let i = 0; i < 40 && !isLoose; i++) {
                run(0.1);
                isLoose = getChimneys().some((piece) => !piece.isHeld && piece.voxels > standing.voxels * 0.8);
            }
            expect([way, isLoose]).toEqual([way, true]);
            run(100, 20);
            expect([way, tools.solids.count, tools.schedule.count]).toEqual([way, 0, 0]);
        }
    });

    test('shares everything with it until it breaks off', () => {
        const { getChimneys, run } = build('discharge');
        run(0.3);
        const [chimney] = getChimneys();
        expect(chimney.isHeld).toBe(true);
        expect(chimney.wear.heat).toBeGreaterThan(0);
        run(4);
        expect(chimney.isGone).toBe(true);
    });
});
