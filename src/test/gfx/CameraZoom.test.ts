import { describe, expect, test } from 'bun:test';
import { avoidPixelBorders, CameraZoom, findStartZoom } from '@/engine/renderable/CameraZoom';
import { ScrollSpeed } from '@/gui/screen/game/worldInteraction/ScrollSpeed';
import { WheelSteps } from '@/gui/screen/game/worldInteraction/WheelSteps';
import { BoxedVar } from '@/util/BoxedVar';

const LEVELS = [0.5, 0.6, 0.75, 0.85, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
function create(): CameraZoom {
    const zoom = new CameraZoom(new BoxedVar<boolean>(false));
    zoom.update(0);
    return zoom;
}
/** Lets a second pass at 60 frames. */
function settle(zoom: CameraZoom, from = 0): { x: number; y: number } {
    const way = { x: 0, y: 0 };
    for (let time = from; time <= from + 1000; time += 16) {
        const shift = zoom.update(time);
        way.x += shift?.x ?? 0;
        way.y += shift?.y ?? 0;
    }
    return way;
}

describe('CameraZoom', () => {
    test('stops at every level on the way in and out', () => {
        const zoom = create();
        const seen: number[] = [];
        for (let i = 0; i < 20; i++) {
            zoom.step(-1);
            settle(zoom, i * 2000);
        }
        for (let i = 20; i < 40; i++) {
            seen.push(zoom.getZoom());
            zoom.step(1);
            settle(zoom, i * 2000);
        }
        expect([...new Set(seen)]).toEqual(LEVELS);
    });

    test('glides there and keeps what is below the pointer in its place', () => {
        const zoom = create();
        const anchor = { x: 300, y: -120 };
        zoom.step(4, anchor);
        zoom.update(16);
        expect(zoom.getZoom()).toBeWithin(1, 2);
        const first = 1 - 1 / zoom.getZoom();
        const rest = settle(zoom, 32);
        expect(zoom.getZoom()).toBe(2);
        // From 300 pixels of the map right of the middle to 150.
        expect(rest.x + anchor.x * first).toBeCloseTo(150, 6);
        expect(rest.y + anchor.y * first).toBeCloseTo(-60, 6);
    });

    test('several notches become one movement that never stops or turns back in between', () => {
        for (const hertz of [60, 75, 120, 144]) {
            const zoom = create();
            const speeds: number[] = [];
            let last = 1, notches = 0;
            for (let time = 0; time <= 1000; time += 1000 / hertz) {
                if (time >= notches * 150 && notches < 5) {
                    zoom.step(1);
                    notches++;
                }
                zoom.update(time);
                speeds.push(Math.log(zoom.getZoom() / last) * hertz);
                last = zoom.getZoom();
            }
            const moving = speeds.slice(Math.ceil(0.05 * hertz), Math.floor(0.65 * hertz));
            expect(Math.min(...moving)).toBeGreaterThan(0.3 * Math.max(...moving));
            // No jump of the speed, neither at a notch nor at the end.
            const changes = speeds.slice(1).map((speed, i) => Math.abs(speed - speeds[i]));
            expect(Math.max(...changes)).toBeLessThan(60 / hertz);
        }
    });

    test('is as quick on every screen', () => {
        const [slow, fast] = [30, 240].map((hertz) => {
            const zoom = create();
            zoom.step(3);
            for (let frame = 0; frame <= hertz / 5; frame++) {
                zoom.update((frame * 1000) / hertz);
            }
            return zoom.getZoom();
        });
        expect(slow).toBeCloseTo(fast, 6);
    });

    test('follows the fingers between two levels and comes to rest on one', () => {
        const zoom = create();
        let time = 0;
        const run = (way: number) => {
            zoom.follow(way);
            zoom.update((time += 16));
        };
        for (let i = 0; i < 40; i++) {
            run(0.03);
        }
        expect(LEVELS).not.toContain(zoom.getZoom());
        settle(zoom, time);
        expect(zoom.getZoom()).toBe(1.25);
        time += 1000;
        run(-0.1);
        settle(zoom, time);
        expect(zoom.getZoom()).toBe(1.25);
        time += 1000;
        run(-0.4);
        settle(zoom, time);
        expect(zoom.getZoom()).toBe(1);
    });

    test('stays within its limits, also when they change', () => {
        const zoom = create();
        zoom.setLimits(0.8);
        zoom.setZoom(0.1);
        expect(zoom.getZoom()).toBe(0.8);
        zoom.setLimits(1);
        expect(zoom.getZoom()).toBe(1);
        zoom.step(-3);
        settle(zoom);
        expect(zoom.getZoom()).toBe(1);
    });
});

describe('avoidPixelBorders', () => {
    test('leaves the usual view alone', () => {
        expect(avoidPixelBorders(1, 768, 0.1)).toBe(0);
    });

    test('keeps the pixels of the screen off the borders between pixels of the map', () => {
        for (const zoom of LEVELS) {
            for (const size of [768, 769, 1112, 1557]) {
                for (const offset of [0, 0.1]) {
                    const shift = avoidPixelBorders(zoom, size, offset);
                    expect(Math.abs(shift)).toBeLessThanOrEqual(0.5);
                    let closest = 1;
                    for (let pixel = 0; pixel < 80; pixel++) {
                        const place = (pixel + 0.5 - size / 2) / zoom + offset + shift;
                        closest = Math.min(closest, Math.abs(place - Math.round(place)));
                    }
                    expect(closest).toBeGreaterThan(0.01);
                }
            }
        }
    });
});

describe('WheelSteps', () => {
    const turn = (deltas: number[], gap: number) => {
        const wheel = new WheelSteps();
        return deltas.map((delta, i) => wheel.read(delta, i * gap));
    };

    test('one level per notch of a mouse wheel, however little it reports and however quick it turns', () => {
        for (const gap of [30, 80, 130, 400]) {
            // A slow wheel on a Mac, one that gets faster, one on Windows.
            for (const deltas of [[4.000244, 4.000244, 4.000244], [4.000244, 12, 28.0002], [100, 100, 100]]) {
                expect(turn(deltas, gap)).toEqual(deltas.map(() => ({ levels: -1, isNotch: true })));
            }
        }
        expect(turn([4, -120], 300).map(({ levels }) => levels)).toEqual([-1, 1]);
    });

    test('a swipe on a touchpad is followed without steps', () => {
        const swipe = turn([1, 2, 4, 9, 14, 10, 6, 4, 2, 1], 12);
        expect(swipe.some(({ isNotch }) => isNotch)).toBe(false);
        expect(swipe.reduce((sum, { levels }) => sum + levels, 0)).toBeCloseTo(-53 / 90, 6);
    });

    test('slow fingers are no wheel', () => {
        expect(turn([1, 1, 2, 5, 3], 60).some(({ isNotch }) => isNotch)).toBe(false);
    });
});

describe('ScrollSpeed', () => {
    const scroll = (hertz: number) => {
        const speed = new ScrollSpeed();
        const ways: number[] = [];
        for (let frame = 0; frame <= hertz; frame++) {
            const time = (frame * 1000) / hertz;
            ways.push(speed.advance({ x: time < 500 ? 10 : 0, y: 0 }, time).x);
        }
        return { ways, speed };
    };

    test('goes the same way on every screen', () => {
        for (const hertz of [50, 60, 75, 120, 144, 240]) {
            const { ways, speed } = scroll(hertz);
            const total = ways.reduce((sum, way) => sum + way, 0);
            expect(Math.abs(total - 300)).toBeLessThan(10 * 60 / hertz + 0.5);
            expect(speed.isStill()).toBe(true);
        }
    });

    test('moves by the same way in every picture once it is at full speed', () => {
        const { ways } = scroll(120);
        for (const way of ways.slice(40, 60)) {
            expect(way).toBeCloseTo(5, 1);
        }
    });

    test('does not jump after a pause', () => {
        const speed = new ScrollSpeed();
        speed.advance({ x: 10, y: 0 }, 0);
        expect(speed.advance({ x: 10, y: 0 }, 60000).x).toBeLessThanOrEqual(60);
        speed.stop();
        expect(speed.advance({ x: 10, y: 0 }, 90000).x).toBe(0);
    });
});

describe('findStartZoom', () => {
    test('comes closer on large windows', () => {
        expect([600, 740, 830, 970, 1300, 2100].map((height) => findStartZoom(height, 2))).toEqual([1, 1, 1.5, 1.5, 2, 2]);
    });

    test('covers whole pixels of the screen only', () => {
        expect([600, 970, 1050, 1400, 2130].map((height) => findStartZoom(height, 1))).toEqual([1, 1, 1, 2, 2]);
        expect(findStartZoom(1000, 3)).toBe(1);
    });
});
