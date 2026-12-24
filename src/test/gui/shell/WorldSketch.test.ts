import { describe, expect, test } from 'bun:test';
import { MapCamera } from '@/gui/shell/world/MapCamera';
import { ink, PixelSheet } from '@/gui/shell/world/sketch/PixelSheet';
import { Marks } from '@/gui/shell/world/sketch/Marks';
import { createRoutes } from '@/gui/shell/world/sketch/routes';
import { War } from '@/gui/shell/world/sketch/War';
import { blur, makeGrain } from '@/gui/shell/world/relief/worldRaster';
import { paintTable } from '@/gui/shell/world/relief/paintTable';
function createSheet(width = 756, height = 430): PixelSheet {
    const sheet = new PixelSheet();
    sheet.resize(width, height);
    return sheet;
}
function createCamera(pose = { lon: 6, lat: 41.5, span: 0.272, tilt: 36, x: 0.6, y: 0.5 }): MapCamera {
    const camera = new MapCamera();
    Object.assign(camera, { width: 756, height: 430 });
    Object.assign(camera.pose, pose);
    camera.aim();
    return camera;
}
const used = ({ pixels }: PixelSheet): number => pixels.reduce((sum, pixel) => sum + (pixel ? 1 : 0), 0);
describe('sheet of pixels', () => {
    test('colours are written as the canvas wants them', () => {
        const sheet = createSheet(2, 1);
        sheet.dot(0, 0, ink('#f5b548'));
        expect([...new Uint8Array(sheet.pixels.buffer)]).toEqual([0xf5, 0xb5, 0x48, 255, 0, 0, 0, 0]);
    });
    test('half transparent over solid stays solid, over nothing stays half transparent', () => {
        const sheet = createSheet(2, 1);
        sheet.dot(0, 0, ink('#000000'));
        sheet.dot(0, 0, ink('#ffffff', 0.4), 2);
        const [r, , , a, r2, , , a2] = new Uint8Array(sheet.pixels.buffer);
        expect([r, a, r2, a2]).toEqual([102, 255, 255, 102]);
    });
    test('nothing is written beyond the edges or the bounds', () => {
        const sheet = createSheet(10, 10);
        sheet.dot(-5, -5, ink('#ffffff'), 8, 8);
        expect(used(sheet)).toBe(9);
        sheet.clear();
        sheet.clip(4, 6);
        sheet.dot(0, 0, ink('#ffffff'), 50, 50);
        expect(used(sheet)).toBe(36);
    });
    test('it dissolves evenly', () => {
        const amounts = [0, 4, 8, 16].map((cover) => {
            const sheet = createSheet(16, 16);
            sheet.cover = cover;
            sheet.dot(0, 0, ink('#ffffff'), 16, 16);
            return used(sheet);
        });
        expect(amounts).toEqual([0, 64, 128, 256]);
    });
    test('a line joins its ends without gaps', () => {
        const sheet = createSheet(), way: [number, number][] = [];
        sheet.line(3, 7, 40, -5, (x, y) => way.push([x, y]));
        expect([way[0], way[way.length - 1], way.length]).toEqual([[3, 7], [40, -5], 38]);
    });
});
describe('war on the map', () => {
    test('nothing drives over the words at the left and behind the foot', () => {
        const sheet = createSheet(), camera = createCamera(), war = new War();
        for (let i = 0; i < 200; i++) {
            war.advance(1);
            sheet.clip(150, 380);
            war.paintGround(sheet, camera);
            war.paint(sheet, camera, i, 16);
        }
        let outside = 0;
        sheet.pixels.forEach((pixel, i) => { outside += pixel && (i % 756 < 150 || i >= 380 * 756) ? 1 : 0; });
        expect(outside).toBe(0);
        expect(used(sheet)).toBeGreaterThan(500);
    });
    test('ships and planes fade in and out: nobody appears or vanishes at once', () => {
        for (const route of createRoutes()) {
            for (let i = 0; i < Math.max(1, route.ships); i++) {
                let last = route.clarityAt(route.at - i * 1.5), step = 0;
                for (let time = 0; time < 400; time += 1 / 15) {
                    route.advance(1 / 15);
                    const now = route.clarityAt(route.at - i * 1.5);
                    step = Math.max(step, Math.abs(now - last));
                    last = now;
                }
                expect(step).toBeLessThan(0.4);
            }
        }
    });
});
describe('marks on the map', () => {
    test('the line from a word ends at the ring', () => {
        const sheet = createSheet(), camera = createCamera(), marks = new Marks();
        marks.place = { lon: 14.4, lat: 52.2 };
        marks.from = { x: 400, y: 700 };
        const { x, y } = camera.project(14.4, 52.2);
        marks.paintLead(sheet, camera, 0.5);
        const half = used(sheet);
        marks.paintLead(sheet, camera, 1);
        expect(used(sheet)).toBeGreaterThan(half * 1.5);
        const near = sheet.pixels.some((pixel, i) => pixel === ink('#f5b548') && Math.hypot(i % 756 - x, Math.floor(i / 756) - y) < 12);
        expect(near).toBe(true);
    });
    test('flags of a wrong colour get the one of their side, a place beyond the picture does no harm', () => {
        const sheet = createSheet(), camera = createCamera(), marks = new Marks();
        marks.flags = [{ nation: 'fra', lon: 2.6, lat: 46.6, colour: 'red' }, { nation: 'kor', lon: 127.8, lat: 36.4, isReady: true }, { nation: 'usa', lon: -98, lat: 39, isReady: false }];
        marks.paintFlags(sheet, camera);
        marks.paintRunners(sheet, camera, 3);
        expect(sheet.pixels.includes(ink('#4a8fe0'))).toBe(true);
    });
});
describe('pictures that are made in the browser', () => {
    test('grain is the same everywhere and even', () => {
        const grain = makeGrain(64);
        expect([...grain.slice(0, 4)]).toEqual([...makeGrain(64).slice(0, 4)]);
        expect(grain.reduce((sum, value) => sum + value, 0) / grain.length).toBeWithin(120, 135);
    });
    test('smoothing keeps the amount and goes round the back of the world', () => {
        const bytes = new Uint8Array(32 * 32);
        for (let y = 0; y < 32; y++) {
            bytes[y * 32] = 250;
        }
        blur(bytes, 32, 2, 3);
        expect(bytes[16 * 32 + 31]).toBeGreaterThan(20);
        expect(bytes[16 * 32 + 1]).toBe(bytes[16 * 32 + 31]);
        const row = bytes.slice(16 * 32, 17 * 32).reduce((sum, value) => sum + value, 0);
        expect(row).toBeWithin(235, 265);
    });
    test('every material grows lighter with the light', () => {
        const table = paintTable(), brightness = (material: number, step: number) => { const at = (material * 16 + step) * 4; return table[at] + table[at + 1] + table[at + 2]; };
        for (let material = 0; material < 16; material++) {
            expect(brightness(material, 15)).toBeGreaterThan(brightness(material, 10));
            expect(brightness(material, 10)).toBeGreaterThan(brightness(material, 3));
            expect(brightness(material, 3)).toBeGreaterThan(brightness(material, 0));
        }
    });
});
