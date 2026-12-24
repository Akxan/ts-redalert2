import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { DayTime } from '@/gui/screen/mainMenu/backdrop/Atmosphere';
import { BattlefieldScene, type SceneOptions } from '@/gui/screen/mainMenu/backdrop/BattlefieldScene';

const WEATHERS = [WeatherKind.Clear, WeatherKind.Cloudy, WeatherKind.Rain, WeatherKind.Storm, WeatherKind.Fog, WeatherKind.Snow, WeatherKind.Sand];
const TIMES = [DayTime.Dawn, DayTime.Day, DayTime.Dusk, DayTime.Night];

// Hundreds of pictures are drawn here, which takes long on a slow or busy machine.
setDefaultTimeout(120000);

function createScene(options: Partial<SceneOptions> = {}): BattlefieldScene {
    const scene = new BattlefieldScene({
        width: 316, height: 285, seed: 1, detail: 1, precipitation: 1, maxParticles: 10000, gore: true, shake: true, ...options,
    });
    while (!scene.build(1000, () => performance.now())) {
        // Not finished within the budget, go on.
    }
    return scene;
}

/** Runs the scene in frames of 1/20 s and returns a checksum of the last picture. */
function play(scene: BattlefieldScene, seconds: number): number {
    const picture = new Uint32Array(scene.width * scene.height);
    for (let frame = 0; frame < seconds * 20; frame++) {
        scene.advance(1 / 20);
        scene.render(picture);
    }
    let sum = 0;
    for (const word of picture) {
        if (word >>> 24 !== 255) {
            throw new Error('A pixel is not opaque');
        }
        sum = (Math.imul(sum, 31) + word) | 0;
    }
    return sum;
}

describe('menu battlefield', () => {
    test('the same seed gives the same battle, another seed another one', () => {
        const first = play(createScene({ seed: 42 }), 6);
        expect(play(createScene({ seed: 42 }), 6)).toBe(first);
        expect(play(createScene({ seed: 43 }), 6)).not.toBe(first);
    });

    test('the outcome does not depend on how the preparation is sliced', () => {
        const whole = play(createScene({ seed: 5 }), 1);
        const sliced = new BattlefieldScene({ width: 316, height: 285, seed: 5, detail: 1, precipitation: 1, maxParticles: 10000, gore: true, shake: true });
        let clock = 0;
        while (!sliced.build(1, () => clock++)) {
            // Every call does one small piece.
        }
        expect(play(sliced, 1)).toBe(whole);
    });

    test('every weather runs at every hour', () => {
        for (const weather of WEATHERS) {
            for (const time of TIMES) {
                expect(() => play(createScene({ seed: weather * 10 + time, weather, time, pinned: true }), 3)).not.toThrow();
            }
        }
    });

    test('goes on for a long visit and changes the weather or the hour on the way', () => {
        const scene = createScene({ seed: 9 });
        const looks = new Set<string>();
        for (let minute = 0; minute < 5; minute++) {
            for (let i = 0; i < 60 * 4; i++) {
                scene.advance(0.25);
            }
            play(scene, 0.1);
            looks.add(`${scene.weather}/${scene.time}`);
        }
        expect(looks.size).toBeGreaterThan(1);
    });

    test('keeps a pinned weather and changes it when told to', () => {
        const scene = createScene({ seed: 11, weather: WeatherKind.Snow, pinned: true });
        for (let i = 0; i < 4 * 150; i++) {
            scene.advance(0.25);
        }
        expect(scene.weather).toBe(WeatherKind.Snow);
        scene.pin(WeatherKind.Rain);
        expect(scene.weather).toBe(WeatherKind.Rain);
        expect(() => play(scene, 20)).not.toThrow();
    });

    test('stays below the particle cap of the weakest device', () => {
        const scene = createScene({ detail: 1, precipitation: 1.5, maxParticles: 256, weather: WeatherKind.Storm });
        expect(scene.particleLimit).toBeLessThanOrEqual(256);
        expect(() => play(scene, 6)).not.toThrow();
    });

    test('fits into other picture areas', () => {
        for (const [width, height] of [[80, 70], [200, 180], [316, 200], [480, 300]]) {
            expect(() => play(createScene({ width, height, seed: width }), 3)).not.toThrow();
        }
    });

    test('answers to the player: strikes, gore and shake off, looking around', () => {
        const scene = createScene({ seed: 3 });
        scene.adjust({ gore: false, shake: false, detail: 0.3 });
        scene.lookAt(1);
        scene.strike(20);
        scene.strike(300);
        scene.lookAt(-5);
        expect(() => play(scene, 5)).not.toThrow();
    });
});
