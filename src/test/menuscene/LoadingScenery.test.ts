import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import { OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import { fitPicture, MARGIN } from '@/gui/screen/game/loadingScreen/scenery/fitPicture';
import { flagOf } from '@/gui/screen/game/loadingScreen/scenery/effects/flags';
import { Gauge } from '@/gui/screen/game/loadingScreen/scenery/Gauge';
import { getPicture, pictureNames, pictureOf } from '@/gui/screen/game/loadingScreen/scenery/pictures';
import { readSheet } from '@/gui/screen/game/loadingScreen/scenery/readSheet';
import type { Motion } from '@/gui/screen/game/loadingScreen/scenery/Scene';
import { Stage } from '@/gui/screen/game/loadingScreen/scenery/Stage';

const FOLDER = path.resolve(import.meta.dir, '../../../public/res/loading');
const COUNTRIES = ['Americans', 'Alliance', 'French', 'Germans', 'British', 'Africans', 'Arabs', 'Confederation', 'Russians'];
const bytesOf = (name: (typeof pictureNames)[number]): Buffer => readFileSync(path.join(FOLDER, getPicture(name).info.file.split('?')[0]));
const sheetOf = (name: (typeof pictureNames)[number]): ReturnType<typeof readSheet> => {
    const bytes = bytesOf(name);
    return readSheet(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};

describe('framing of a loading picture', () => {
    const windows = [[3024, 1720, 94], [1920, 1080, 60], [1920, 940, 54], [2560, 1440, 81], [3440, 1440, 81], [1024, 768, 40], [1366, 650, 38], [1280, 720, 40], [3024, 1964, 110], [3840, 2160, 120], [1640, 2360, 90], [800, 600, 36], [390, 844, 36]];

    for (const name of pictureNames) {
        test(`${name} fills every window down to the gauge`, () => {
            const { scene, info } = getPicture(name);
            for (const [width, height, text] of windows) {
                const fit = fitPicture(scene, info.size, width, height, text), room = fitPicture(scene, info.size, width, height, text, height / 4), where = `${width}x${height}`;
                expect([where, room.y >= fit.y, room.y <= scene.top, room.y + room.height - room.foot <= info.size[1], room.title]).toEqual([where, true, true, true, fit.title]);
                expect([where, Number.isInteger(fit.pixel), fit.width * fit.pixel >= width, fit.height * fit.pixel >= height]).toEqual([where, true, true, true]);
                expect([where, fit.x >= MARGIN, fit.x + fit.width <= info.size[0] - MARGIN]).toEqual([where, true, true]);
                expect([where, fit.y >= 0, fit.y <= scene.top, fit.y + fit.height - fit.foot <= info.size[1]]).toEqual([where, true, true, true]);
                expect([where, !scene.whole || fit.y <= scene.whole[0] || fit.y >= scene.whole[1]]).toEqual([where, true]);
            }
        });
    }
});

describe('loading pictures', () => {
    test('every country has one, and so has everybody else', () => {
        for (const country of [...COUNTRIES, OBS_COUNTRY_NAME, 'Atlantis']) {
            expect(getPicture(pictureOf(country)).info).toBeDefined();
        }
        for (const country of COUNTRIES) {
            const flag = flagOf(country)!;
            for (let i = 0; i < 400; i++) {
                expect(flag.colors[flag.at((i % 20) / 20, Math.floor(i / 20) / 20)]).toMatch(/^#[0-9a-f]{6}$/);
            }
        }
    });

    test('small flags beside the players keep all their marks', () => {
        for (const country of [...COUNTRIES, OBS_COUNTRY_NAME]) {
            const flag = flagOf(country)!;
            for (const [width, height] of [[22, 14], [24, 15], [29, 18], [33, 21], [50, 31]]) {
                const seen = new Set<number>();
                for (let i = 0; i < width * height; i++) {
                    seen.add(flag.at(((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height, 1 / height));
                }
                expect([country, width, seen.size]).toEqual([country, width, flag.colors.length]);
            }
        }
    });

    for (const name of pictureNames) {
        test(`${name}: file, list and scene belong together`, async () => {
            const { scene, info } = getPicture(name), bytes = bytesOf(name), sheet = await sheetOf(name);
            expect(info.file).toBe(`${info.file.split('?')[0]}?${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}`);
            expect(bytes.length).toBeLessThan(700000);
            for (const [plane, [, , width, height, left, top]] of Object.entries(info.planes)) {
                expect([plane, left + width <= sheet.width, top + height <= sheet.height]).toEqual([plane, true, true]);
            }
            for (const plane of scene.groups.flatMap(({ planes }) => planes)) {
                expect([plane, !!(info.planes[plane] ?? scene.rooms?.[plane])]).toEqual([plane, true]);
            }
            expect(Object.keys(info.planes)).toContain('marker');
            const motions = [scene.shake, ...scene.groups.flatMap(({ motion, own }) => [motion, ...Object.values(own ?? {})])].filter((motion): motion is Motion => !!motion);
            for (const { path: way } of motions) {
                expect([way[0][0], way[way.length - 1][0]]).toEqual([0, 1]);
                expect(way.every(([moment], i) => !i || moment >= way[i - 1][0])).toBe(true);
            }
        });

        test(`${name}: a moment always looks the same, whatever was shown before`, async () => {
            const { scene, info } = getPicture(name), stage = new Stage(scene, info, await sheetOf(name));
            const look = (time: number): string => {
                stage.draw(time);
                const hash = createHash('sha256');
                stage.layers.forEach(({ pixels }) => hash.update(new Uint8Array(pixels.buffer)));
                return hash.digest('hex');
            };
            const first = look(3.2);
            expect(look(17.7)).not.toBe(first);
            look(scene.still);
            look(0);
            expect(look(3.2)).toBe(first);
        });
    }

    test('stay below six megabytes together', () => {
        expect(pictureNames.reduce((sum, name) => sum + statSync(path.join(FOLDER, getPicture(name).info.file.split('?')[0])).size, 0)).toBeLessThan(6e6);
    });
});

test('the gauge never runs backwards and reaches its end', async () => {
    const { scene, info } = getPicture(pictureNames[0]), gauge = new Gauge(300, scene.colors, await sheetOf(pictureNames[0]), info.planes, scene.flies);
    const filled = (): number => {
        const { layer } = gauge, row = layer.pixels.subarray(27 * layer.width, 28 * layer.width), rest = row[250];
        return row.subarray(0, 260).findIndex((value) => value === rest);
    };
    gauge.setProgress(30);
    gauge.draw(1, true);
    const before = filled();
    gauge.setProgress(10);
    gauge.draw(2, true);
    expect(before).toBeGreaterThan(40);
    expect(filled()).toBe(before);
    gauge.setProgress(100);
    gauge.draw(3, true);
    expect(gauge.layer.pixels[27 * 300 + 259]).not.toBe(0);
});
