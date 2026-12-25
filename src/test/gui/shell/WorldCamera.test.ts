import { describe, expect, test } from 'bun:test';
import { Glides } from '@/gui/shell/world/Glides';
import { toLat, toLon, toU, toV, turnTo, wrapLon } from '@/gui/shell/world/geo';
import { MapCamera } from '@/gui/shell/world/MapCamera';
import { MapPilot } from '@/gui/shell/world/MapPilot';
import { mapPixel } from '@/gui/shell/world/mapPixel';
import { mapViews } from '@/gui/shell/world/mapViews';
import { nations } from '@/gui/shell/world/nations';
const paris = { lon: 2.35, lat: 48.86 };
describe('degrees and the square of the world', () => {
    test('there and back', () => {
        for (const lon of [-180, -73.6, 0, 151.2]) {
            expect(toLon(toU(lon))).toBeCloseTo(lon, 9);
        }
        for (const lat of [-84, -33.8, 0, 78.4]) {
            expect(toLat(toV(lat))).toBeCloseTo(lat, 9);
        }
    });
    test('the shorter way goes over the date line', () => {
        expect(turnTo(170, -170)).toBe(20);
        expect(turnTo(-170, 170)).toBe(-20);
        expect(wrapLon(190)).toBe(-170);
        expect(wrapLon(-190)).toBe(170);
    });
    test('a pixel of the map is a whole number of pixels of the screen', () => {
        expect([768, 860, 1080, 1440, 2160].map((height) => mapPixel(height))).toEqual([2, 2, 2, 3, 5]);
        for (const ratio of [1, 1.25, 1.5, 1.75, 2, 2.2]) {
            expect(Math.abs(mapPixel(900, ratio) * ratio % 1)).toBeLessThan(1e-9);
        }
    });
});
describe('camera', () => {
    const camera = new MapCamera();
    camera.width = 756;
    camera.height = 430;
    Object.assign(camera.pose, { lon: 6, lat: 41.5, span: 0.272, tilt: 36, x: 0.6, y: 0.5 });
    camera.aim();
    test('its place lies where the pose says', () => {
        const { x, y, nearness } = camera.project(6, 41.5);
        expect([x, y, nearness]).toEqual([expect.closeTo(0.6 * 756, 6), expect.closeTo(215, 6), expect.closeTo(1, 9)]);
    });
    test('a point of the picture and its place on the map belong together', () => {
        for (const [x, y] of [[0, 0], [755, 429], [300, 100], [500, 400]]) {
            const place = camera.placeAt(x, y), back = camera.project(place.lon, place.lat);
            expect(back.x).toBeCloseTo(x, 6);
            expect(back.y).toBeCloseTo(y, 6);
        }
    });
    test('mountains stand up, and what is nearer is larger', () => {
        const flat = camera.project(10, 46).y;
        camera.heightAt = () => 0.8;
        expect(camera.project(10, 46).y).toBeLessThan(flat - 5);
        camera.heightAt = () => 0;
        expect(camera.project(10, 20).nearness).toBeGreaterThan(camera.project(10, 60).nearness);
    });
    test('longitudes go on beyond the date line, so that the ruler does not jump', () => {
        Object.assign(camera.pose, { lon: 175 });
        camera.aim();
        const right = camera.placeAt(755, 215);
        expect(right.turn).toBeGreaterThan(180);
        expect(right.lon).toBeLessThan(0);
        expect(camera.project(-179, 41.5).x).toBeGreaterThan(camera.project(179, 41.5).x);
    });
});
describe('glides', () => {
    test('a newer call takes over from where the number is now', () => {
        const glides = new Glides(), pose = { x: 0, y: 5 };
        glides.start(pose, { x: 100 }, 200);
        glides.advance(16);
        glides.advance(84);
        const { x } = pose;
        expect(x).toBeCloseTo(50, 6);
        glides.start(pose, { x: 0 }, 100);
        glides.advance(1);
        expect(Math.abs(pose.x - x)).toBeLessThan(1);
        glides.advance(500);
        expect(pose).toEqual({ x: 0, y: 5 });
        expect(glides.isBusy).toBe(false);
    });
    test('a movement that begins long after the last picture does not jump', () => {
        const glides = new Glides(), pose = { x: 0 };
        glides.start(pose, { x: 1 }, 260);
        glides.advance(400);
        expect(pose.x).toBeLessThan(0.2);
    });
    test('other numbers of the same thing go on', () => {
        const glides = new Glides(), light = { dim: 0, lamp: 0, grid: 0 };
        glides.start(light, { dim: 1, grid: 1 }, 100);
        glides.start(light, { lamp: 1, grid: 0.5 }, 50);
        glides.advance(16);
        glides.advance(200);
        expect(light).toEqual({ dim: 1, lamp: 1, grid: 0.5 });
    });
    test('whoever changes his mind on the way keeps his speed: nothing jerks', () => {
        for (const goal of [300, 120, -40]) {
            const glides = new Glides(), pose = { x: 0 }, seen: number[] = [];
            glides.start(pose, { x: 100 }, 500);
            for (let i = 0; i < 60; i++) {
                if (i === 15) {
                    glides.start(pose, { x: goal }, 500);
                }
                glides.advance(16);
                seen.push(pose.x);
            }
            const speeds = seen.map((x, i) => x - (seen[i - 1] ?? 0)), changes = speeds.map((speed, i) => Math.abs(speed - (speeds[i - 1] ?? 0)));
            // The fastest picture of the whole way moves by more than ten; from one to the next it never changes by a third of that.
            expect(Math.max(...changes)).toBeLessThan(2.5);
            expect(pose.x).toBeCloseTo(goal, 9);
        }
    });
    test('without a time it is there at once', () => {
        const glides = new Glides(), pose = { x: 0 };
        glides.start(pose, { x: 1 }, 0);
        expect([pose.x, glides.isBusy]).toEqual([1, false]);
    });
});
describe('pilot', () => {
    function create(width = 1512, height = 860) {
        const clock = { now: 0 }, pilot = new MapPilot(() => clock.now);
        pilot.resize(width, height, 2);
        const run = (millis: number, step = 16) => {
            for (let spent = 0; spent < millis; spent += step) {
                clock.now += step;
                pilot.advance(step);
            }
        };
        return { pilot, clock, run };
    }
    /** Where the place of the view lies in the window. */
    const spot = (pilot: MapPilot) => { const { x, y } = pilot.camera.project(pilot.view!.lon, pilot.view!.lat); return [Math.round(x * 2), Math.round(y * 2)]; };
    test('the first view is there at once, the next one after its flight', () => {
        const { pilot, run } = create();
        pilot.flyTo(mapViews.start(), 720);
        expect(pilot.camera.pose.lon).toBe(18);
        run(300);
        pilot.flyTo(mapViews.battlefield(paris), 720);
        run(360);
        expect(pilot.camera.pose.lon).toBeGreaterThan(paris.lon);
        expect(pilot.camera.pose.lon).toBeLessThan(18);
        run(440);
        expect(pilot.camera.pose.lon).toBeCloseTo(paris.lon, 6);
        expect(pilot.isFlying).toBe(false);
    });
    test('the place comes into the middle of the free part, also when that changes later', () => {
        const { pilot, run } = create();
        pilot.setFreePart({ x: 900, y: 100, width: 500, height: 300 });
        pilot.flyTo(mapViews.battlefield(paris), 0);
        expect(spot(pilot)).toEqual([1150, 250]);
        run(300);
        pilot.setFreePart({ x: 900, y: 100, width: 500, height: 500 });
        run(150);
        expect(spot(pilot)[1]).toBeGreaterThan(250);
        run(300);
        expect(spot(pilot)).toEqual([1150, 350]);
    });
    test('the same view again does not disturb the flight', () => {
        const { pilot, run } = create();
        pilot.flyTo(mapViews.start(), 0);
        run(300);
        pilot.flyTo(mapViews.battlefield(paris), 720);
        run(320);
        const { lon } = pilot.camera.pose;
        pilot.flyTo(mapViews.battlefield(paris), 0);
        run(16);
        expect(Math.abs(pilot.camera.pose.lon - lon)).toBeLessThan(1);
    });
    test('when the window changes a flight goes on, a camera at rest is there at once', () => {
        const { pilot, run } = create();
        pilot.flyTo(mapViews.start(), 0);
        run(300);
        pilot.flyTo(mapViews.home(paris, 1.76), 1300);
        run(400);
        const { lat } = pilot.camera.pose;
        pilot.resize(1920, 1080, 2);
        expect(pilot.camera.pose.lat).toBe(lat);
        run(1400);
        expect(pilot.isFlying).toBe(false);
        pilot.resize(1280, 720, 2);
        expect(pilot.isFlying).toBe(false);
        expect([pilot.camera.width, pilot.camera.height]).toEqual([640, 360]);
        expect(spot(pilot)).toEqual([768, 360]);
    });
    test('a long flight goes higher in the middle and takes longer', () => {
        const { pilot, run } = create();
        pilot.flyTo(mapViews.battlefield(paris), 0);
        run(300);
        pilot.flyTo(mapViews.battlefield({ lon: 151, lat: -33 }), 800);
        run(640);
        expect(pilot.camera.pose.span).toBeGreaterThan(0.16);
        expect(pilot.isFlying).toBe(true);
        run(700);
        expect(pilot.camera.pose.span).toBeCloseTo(0.125, 6);
        expect(pilot.isFlying).toBe(false);
    });
    test('the camera leans over to the pointer in whole pixels, and not in narrow windows', () => {
        const wide = create(), narrow = create(1024, 768);
        for (const { pilot, run } of [wide, narrow]) {
            pilot.flyTo(mapViews.home(paris, 1.76), 0);
            pilot.pointer = { x: 0, y: 0 };
            run(800);
        }
        expect(wide.pilot.camera.lean).toBe(4);
        expect(wide.pilot.isFlying).toBe(false);
        expect(narrow.pilot.camera.lean).toBe(0);
    });
    test('a jump is noticed by the next picture, once', () => {
        const { pilot } = create();
        pilot.flyTo(mapViews.start(), 0);
        expect([pilot.advance(16), pilot.advance(16)]).toEqual([true, false]);
        pilot.isStill = true;
        pilot.setFreePart({ x: 0, y: 0, width: 500, height: 300 });
        expect(pilot.advance(0)).toBe(false);
        pilot.flyTo(mapViews.battlefield(paris), 500);
        pilot.advance(0);
        pilot.setFreePart({ x: 0, y: 0, width: 500, height: 600 });
        expect([pilot.advance(0), pilot.advance(0)]).toEqual([true, false]);
    });
    test('a country fills the free part, and is not lost in a low one', () => {
        const { pilot } = create();
        for (const [height, span] of [[860, 0.62], [430, 1.24], [360, 1.481], [120, 1.481]]) {
            pilot.setFreePart({ x: 0, y: 0, width: 900, height });
            pilot.flyTo(mapViews.nation('deu'), 0);
            pilot.advance(0);
            expect(pilot.camera.pose.span).toBeCloseTo(nations.deu.span * span, 4);
        }
    });
    test('without movements every flight is a jump', () => {
        const { pilot, run } = create();
        pilot.flyTo(mapViews.start(), 0);
        run(100);
        pilot.isStill = true;
        pilot.flyTo(mapViews.battlefield(paris), 720);
        expect(pilot.camera.pose.lon).toBeCloseTo(paris.lon, 9);
        expect(pilot.isFlying).toBe(false);
    });
    test('on the ready picture it looks straight down and never beyond the edges', () => {
        const { pilot } = create(), flat = { width: 1280, top: toV(78), bottom: toV(-58) };
        pilot.setFlat(flat);
        for (const view of [mapViews.start(), mapViews.battlefield({ lon: 26.6, lat: 66.6 }), mapViews.battlefield({ lon: 146, lat: -42 })]) {
            pilot.flyTo(view, 0);
            const { camera } = pilot;
            expect(camera.pose.tilt).toBe(0);
            expect([1280, 2560]).toContainEqual(Math.round(camera.lens.scale));
            expect(toV(camera.placeAt(0, 0).lat)).toBeGreaterThanOrEqual(flat.top - 1e-9);
            expect(toV(camera.placeAt(0, camera.height).lat)).toBeLessThanOrEqual(flat.bottom + 1e-9);
        }
    });
});
