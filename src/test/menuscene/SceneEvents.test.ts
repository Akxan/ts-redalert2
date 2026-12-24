import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { BattlefieldScene, type SceneOptions } from '@/gui/screen/mainMenu/backdrop/BattlefieldScene';
import { INCOMING_SECONDS, SceneEvents, type SceneEventKind } from '@/gui/screen/mainMenu/backdrop/SceneEvents';

setDefaultTimeout(120000);
const STEP = 1 / 20;
type Note = [time: number, kind: SceneEventKind, column: number, distance: number, strength: number];

function createScene(options: Partial<SceneOptions> = {}): BattlefieldScene {
    const scene = new BattlefieldScene({
        width: 316, height: 285, seed: 1, detail: 1, precipitation: 1, maxParticles: 10000, gore: true, shake: true, ...options,
    });
    while (!scene.build(1000, () => performance.now())) {
        // Not finished within the budget, go on.
    }
    return scene;
}

/** Everything that happens in some seconds. */
function listen(scene: BattlefieldScene, seconds: number, watch?: (time: number) => void): Note[] {
    const notes: Note[] = [];
    for (let frame = 0; frame < seconds / STEP; frame++) {
        scene.advance(STEP);
        const { events } = scene;
        for (let i = 0; i < events.length; i++) {
            const { kind, column, distance, strength } = events.at(i);
            notes.push([frame * STEP, kind, column, distance, strength]);
        }
        watch?.(frame * STEP);
    }
    return notes;
}

describe('what the menu battlefield tells', () => {
    test('is the same for the same seed', () => {
        const first = listen(createScene({ seed: 42 }), 20);
        expect(first.length).toBeGreaterThan(30);
        expect(listen(createScene({ seed: 42 }), 20)).toEqual(first);
        expect(listen(createScene({ seed: 43 }), 20)).not.toEqual(first);
    });

    test('does not change the battle', () => {
        const pictures = [true, false].map((isHeard) => {
            const scene = createScene({ seed: 7 });
            const picture = new Uint32Array(scene.width * scene.height);
            const sums: number[] = [];
            for (let frame = 0; frame < 200; frame++) {
                scene.advance(STEP);
                if (isHeard) {
                    scene.survey();
                }
                scene.render(picture);
                sums.push(picture.reduce((sum, word) => (Math.imul(sum, 31) + word) | 0, 0));
            }
            return sums;
        });
        expect(pictures[0]).toEqual(pictures[1]);
    });

    test('has a place and a strength', () => {
        const kinds = new Set<SceneEventKind>();
        for (let seed = 1; seed <= 6; seed++) {
            for (const [, kind, column, distance, strength] of listen(createScene({ seed }), 40)) {
                kinds.add(kind);
                expect(Math.abs(column)).toBeLessThan(2);
                expect(distance).toBeGreaterThanOrEqual(0);
                expect(distance).toBeLessThanOrEqual(1);
                expect(strength).toBeGreaterThan(0);
            }
        }
        for (const kind of ['rifle', 'machineGun', 'tankGun', 'blast', 'wreck', 'farGun', 'incoming', 'howitzer', 'debris'] as const) {
            expect(kinds).toContain(kind);
        }
    });

    test('announces a falling shell before it hits', () => {
        const notes = Array.from({ length: 6 }, (_, seed) => listen(createScene({ seed: seed + 1 }), 40)).flatMap((list) => list
            .filter(([time, kind]) => kind === 'incoming' && time < 38)
            .map(([time, , column]) => list.some(([hit, what, where]) =>
                (what === 'blast' || what === 'wreck') && Math.abs(hit - time - INCOMING_SECONDS) < 0.15 && Math.abs(where - column) < 0.25)));
        expect(notes.length).toBeGreaterThan(5);
        expect(notes.filter(Boolean).length / notes.length).toBeGreaterThan(0.9);
    });

    test('forgets what happened before the last step', () => {
        const scene = createScene({ seed: 3 });
        expect(scene.events.length).toBe(0);
        let most = 0;
        listen(scene, 60, () => most = Math.max(most, scene.events.length));
        expect(most).toBeLessThan(40);
    });

    test('describes the weather and the machines', () => {
        const storm = createScene({ seed: 4, weather: WeatherKind.Storm, pinned: true });
        const notes = listen(storm, 40);
        expect(storm.survey().rain).toBeGreaterThan(0.8);
        expect(Math.abs(storm.survey().wind)).toBeGreaterThan(25);
        expect(notes.some(([, kind]) => kind === 'lightning')).toBe(true);
        const clear = createScene({ seed: 4, weather: WeatherKind.Clear, pinned: true });
        const machines = new Set<string>();
        listen(clear, 60, () => {
            const survey = clear.survey();
            for (let i = 0; i < survey.machineCount; i++) {
                machines.add(survey.machineAt(i).kind);
            }
        });
        expect(clear.survey().rain).toBe(0);
        expect(machines.size).toBeGreaterThan(1);
    });
});

describe('the list of events', () => {
    test('reuses its entries and does not grow without end', () => {
        const events = new SceneEvents();
        events.add('blast', 0.5, 0.2, 1);
        const first = events.at(0);
        events.clear();
        events.add('crows', -1, 1, 0.5);
        expect(events.at(0)).toBe(first);
        expect({ ...first }).toEqual({ kind: 'crows', column: -1, distance: 1, strength: 0.5 });
        for (let i = 0; i < 500; i++) {
            events.add('rifle', 0, 0, 1);
        }
        expect(events.length).toBeLessThan(100);
    });
});
