import { describe, expect, test } from 'bun:test';
import { Pinch } from '@/gui/Pinch';
import { CameraZoom } from '@/engine/renderable/CameraZoom';
import { WheelSteps } from '@/gui/screen/game/worldInteraction/WheelSteps';
import { BoxedVar } from '@/util/BoxedVar';

const fingers = (distance: number) => [{ clientX: 100, clientY: 200 }, { clientX: 100 + distance * 0.6, clientY: 200 + distance * 0.8 }];

describe('Pinch', () => {
    test('says nothing while the fingers keep their distance, also when they move together', () => {
        const pinch = new Pinch();
        pinch.begin(fingers(100));
        expect(pinch.read(fingers(100).map(({ clientX, clientY }) => ({ clientX: clientX + 70, clientY })))).toBeCloseTo(0);
    });

    test('does not take a tap with two fingers for a zoom, but then nothing of the way is lost', () => {
        const pinch = new Pinch();
        pinch.begin(fingers(100));
        expect([104, 97, 109].map((distance) => pinch.read(fingers(distance)))).toEqual([0, 0, 0]);
        expect(pinch.read(fingers(200))).toBeCloseTo(-360);
        expect(pinch.read(fingers(199))).toBeGreaterThan(0);
    });

    test('has no answer for a single finger', () => {
        const pinch = new Pinch();
        pinch.begin(fingers(100));
        expect(pinch.read(fingers(100).slice(0, 1))).toBe(0);
        expect(pinch.read(fingers(300))).toBe(0);
    });

    test('brings the view twice as close when the fingers are twice as far apart, whatever the speed', () => {
        for (const step of [1, 7, 25]) {
            const pinch = new Pinch(), zoom = new CameraZoom(new BoxedVar(false)), wheel = new WheelSteps();
            zoom.setLimits(0.5);
            pinch.begin(fingers(100));
            let time = 1000;
            for (let distance = 100; distance < 200;) {
                distance = Math.min(200, distance + step);
                const way = pinch.read(fingers(distance));
                // Slow tablets report the fingers only now and then.
                time += 200;
                for (const wheelDeltaY of [Math.sign(way), way - Math.sign(way)]) {
                    wheel.turn(zoom, { wheelDeltaY, timeStamp: time });
                }
            }
            for (let t = 0; t < 100; t++) {
                zoom.update(t * 16);
            }
            expect(zoom.getZoom()).toBeCloseTo(2, 1);
        }
    });
});
