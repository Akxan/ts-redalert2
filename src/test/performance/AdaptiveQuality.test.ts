import { describe, expect, test } from 'bun:test';
import { AdaptiveQualityController, MIN_LOAD } from '@/performance/quality/AdaptiveQualityController';
import { QualityManager } from '@/performance/quality/QualityManager';
import { EffectsQuality, FrameLimit, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';

const { Auto, Minimal, Low, Medium, High, Ultra } = EffectsQuality;

/** A machine with given costs per frame, drawing on a 60 Hz screen. */
interface Machine {
    gpu?: (tier: QualityTier, load: number) => number;
    visual?: (tier: QualityTier, load: number) => number;
    simulation?: number;
    /** Shortest time between two frames, e.g. 33.3 on a phone that saves power. */
    cap?: number;
    noise?: number;
    /** What the graphics card says about its own work. */
    knownGpu?: number;
}
function createRandom(seed = 1) {
    let state = seed;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
}
class Session {
    time = 0;
    lateFrames = 0;
    readonly changes: Array<{ at: number; tier: QualityTier }> = [];
    private debt = 0;
    private readonly random = createRandom();
    constructor(readonly controller: AdaptiveQualityController, private machine: Machine) { }
    run(seconds: number, machine: Machine = this.machine, playing = true) {
        this.machine = machine;
        const end = this.time + seconds * 1000;
        while (this.time < end) {
            const { tier, load } = this.controller;
            const simulationMs = machine.simulation ?? 2;
            const visualMs = machine.visual?.(tier, load) ?? 4;
            const work = Math.max(simulationMs + visualMs, machine.gpu?.(tier, load) ?? 5) * (1 + (this.random() - 0.5) * (machine.noise ?? 0.1));
            // Frames appear with the next screen refresh after the work is done, as with a buffer queue.
            const refresh = machine.cap ?? 1000 / 60;
            this.debt += work;
            const refreshes = Math.max(1, Math.ceil(this.debt / refresh - 0.02));
            this.debt = Math.max(0, this.debt - refreshes * refresh);
            this.time += refreshes * refresh;
            this.lateFrames += Number(refreshes > 1);
            this.controller.addFrame({ timestamp: this.time, simulationMs, visualMs, gpuMs: machine.knownGpu }, playing);
            if (this.controller.tier !== tier) {
                this.changes.push({ at: Math.round(this.time / 1000), tier: this.controller.tier });
            }
        }
        return this;
    }
}
const costs = (values: Record<number, number>) => (tier: QualityTier, load: number) => values[tier] * (0.7 + 0.3 * load);
const start = (tier: QualityTier, machine: Machine) => new Session(new AdaptiveQualityController(tier), machine);

describe('AdaptiveQualityController', () => {
    test('leaves a fast machine alone', () => {
        const session = start(High, {}).run(600);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
    });

    test('does not make the picture poorer because of other programs', () => {
        // Frames take 40 ms, but the match and the graphics card need only a fraction of that.
        const busy = { gpu: () => 40, simulation: 1, visual: () => 3, knownGpu: 6, noise: 0.6 };
        const session = start(High, {}).run(5).run(60, busy);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
        // The same without knowing it, and with a graphics card that really is the reason.
        for (const knownGpu of [undefined, 38]) {
            const tiers = start(High, {}).run(5).run(60, { ...busy, knownGpu }).changes.map(({ tier }) => tier);
            expect(Math.min(...tiers)).toBeLessThan(High);
        }
    });

    test('lowers load first and keeps the level when that is enough', () => {
        const session = start(High, { gpu: (_tier, load) => 9 + 13 * load }).run(20);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBeLessThan(0.7);
        expect(session.controller.load).toBeGreaterThanOrEqual(MIN_LOAD);
        session.run(30, {});
        expect(session.controller.load).toBe(1);
    });

    test('tries a higher load ever more rarely when it keeps failing', () => {
        const session = start(High, { gpu: (_tier, load) => 9 + 13 * load }).run(300);
        let tries = 0, previous = session.controller.load;
        const lateFrames = session.lateFrames;
        for (let i = 0; i < 300; i++) {
            session.run(1);
            tries += Number(session.controller.load > previous + 0.05);
            previous = session.controller.load;
        }
        expect(tries).toBeGreaterThan(3);
        expect(tries).toBeLessThan(25);
        expect((session.lateFrames - lateFrames) / 300).toBeLessThan(2.5);
        expect(session.changes).toEqual([]);
    });

    test('accepts a 50 Hz screen', () => {
        const session = start(High, { cap: 20, noise: 0.02 }).run(120);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
    });

    test('moves load without jumps', () => {
        const session = start(High, { gpu: (_tier, load) => 60 * load });
        let previous = 1, largest = 0;
        for (let i = 0; i < 400; i++) {
            session.run(0.04);
            largest = Math.max(largest, Math.abs(session.controller.load - previous));
            previous = session.controller.load;
        }
        expect(largest).toBeGreaterThan(0);
        expect(largest).toBeLessThan(0.1);
    });

    test('steps down to the level the graphics chip can hold and stays there', () => {
        const machine = { gpu: costs({ [Minimal]: 6, [Low]: 13, [Medium]: 27, [High]: 48 }) };
        const session = start(High, machine).run(30);
        expect(session.controller.tier).toBe(Low);
        // At once, because every level in between would build its shaders for nothing.
        expect(session.changes.length).toBe(1);
        expect(session.changes[0].at).toBeLessThan(5);
        session.run(1500);
        // Every retry of the next level failed, so it gives up after a bounded number of tries.
        expect(session.controller.tier).toBe(Low);
        expect(session.changes.length).toBeLessThanOrEqual(2 + 2 * 2);
        const settled = session.changes.length;
        session.run(1500);
        expect(session.changes.length).toBe(settled);
    });

    test('reaches the lowest level on a very slow machine and does not bounce', () => {
        const session = start(High, { gpu: costs({ [Minimal]: 60, [Low]: 90, [Medium]: 130, [High]: 210 }) }).run(60);
        expect(session.controller.tier).toBe(Minimal);
        expect(session.changes.map((change) => change.tier)).toEqual([Minimal]);
        expect(session.controller.load).toBeCloseTo(MIN_LOAD, 5);
        session.run(600);
        expect(session.changes.length).toBe(1);
    });

    test('works when every frame takes longer than a usual pause', () => {
        const session = start(Medium, { gpu: () => 700 }).run(120);
        expect(session.controller.tier).toBe(Minimal);
    });

    test('blames drawing on the processor too', () => {
        const session = start(High, { visual: costs({ [Minimal]: 6, [Low]: 8, [Medium]: 11, [High]: 40 }), simulation: 4 }).run(30);
        expect(session.controller.tier).toBe(Medium);
    });

    test('leaves a level that never becomes even, and stays below it', () => {
        const session = start(High, { visual: costs({ [Minimal]: 6, [Low]: 10, [Medium]: 17, [High]: 40 }), simulation: 4 }).run(40);
        expect(session.controller.tier).toBe(Low);
        const { length } = session.changes;
        session.run(120);
        expect(session.changes.length).toBe(length);
    });

    test('recognises a 30 fps cap and gives the picture back', () => {
        const session = start(High, { cap: 1000 / 30, noise: 0.02 }).run(25);
        expect(session.controller.tier).toBe(High);
        expect(session.controller.load).toBe(1);
        expect(session.controller.isCapped).toBe(true);
        const settled = session.changes.length;
        session.run(900);
        expect(session.controller.tier).toBe(High);
        expect(session.changes.length).toBe(settled);
        // The cap goes away, e.g. the charger is plugged in; a really slow scene is still noticed afterwards.
        session.run(10, {});
        expect(session.controller.isCapped).toBe(false);
        session.run(30, { gpu: costs({ [Minimal]: 6, [Low]: 13, [Medium]: 16, [High]: 30 }) });
        expect(session.controller.tier).toBe(Medium);
    });

    test('still reacts to slow drawing below a cap', () => {
        const session = start(High, { cap: 1000 / 30, noise: 0.02 }).run(25);
        session.run(40, { cap: 1000 / 30, gpu: costs({ [Minimal]: 20, [Low]: 28, [Medium]: 32, [High]: 45 }) });
        expect(session.controller.tier).toBe(Medium);
    });

    test('does not touch the picture when game turns eat the frame', () => {
        const session = start(High, { simulation: 40, visual: () => 5 }).run(120);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
    });

    test('ignores hidden tabs, loading and single hitches', () => {
        const session = start(High, {});
        for (let i = 0; i < 40; i++) {
            session.run(4);
            session.time += i % 2 ? 8000 : 260;
        }
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
        session.controller.restart();
        session.run(2, { gpu: () => 90 });
        expect(session.controller.load).toBe(1);
    });

    test('raises a cautious start only while playing and never to Ultra', () => {
        const menu = start(Low, {}).run(300, {}, false);
        expect(menu.changes).toEqual([]);
        const match = start(Low, {}).run(300);
        expect(match.controller.tier).toBe(High);
        expect(match.changes.map((change) => change.tier)).toEqual([Medium, High]);
    });

    test('a menu that loads files in the background is not a slow picture', () => {
        const session = start(High, { gpu: () => 60, visual: () => 3 }).run(60, undefined, false);
        expect(session.changes).toEqual([]);
        expect(session.controller.load).toBe(1);
    });

    test('settles whatever the machine is', () => {
        const random = createRandom(99);
        for (let i = 0; i < 60; i++) {
            const base = 3 + random() * 50, factor = 1.1 + random();
            const machine: Machine = {
                gpu: (tier, load) => base * factor ** (tier - 1) * (0.6 + 0.4 * load),
                visual: (tier) => 2 + tier * random() * 3,
                simulation: random() * 14,
                noise: random() * 0.5,
                cap: random() < 0.3 ? 1000 / 30 : undefined,
            };
            const session = start((1 + Math.floor(random() * 4)) as QualityTier, machine).run(1200);
            const settled = session.changes.length;
            expect(settled).toBeLessThan(20);
            session.run(600);
            expect(session.changes.length - settled).toBeLessThanOrEqual(1);
        }
    });
});

describe('QualityManager', () => {
    const slow = (manager: QualityManager, seconds: number) => {
        for (let time = 0; time < seconds * 1000; time += 70) {
            manager.recordFrame({ timestamp: time, simulationMs: 1, visualMs: 60 }, true);
        }
    };

    test('changes the profile in Auto and only load when the player pinned a level', () => {
        const setting = new BoxedVar<EffectsQuality>(Auto);
        const manager = new QualityManager(High);
        manager.bind(setting);
        const seen: QualityTier[] = [];
        manager.profile.onChange.subscribe((profile) => seen.push(profile.tier));
        slow(manager, 40);
        expect(seen).toEqual([Medium, Low, Minimal]);
        expect(manager.load).toBeCloseTo(MIN_LOAD, 5);

        setting.value = Ultra;
        expect(manager.profile.value.tier).toBe(Ultra);
        expect(manager.load).toBe(1);
        expect(manager.isAuto).toBe(false);
        slow(manager, 40);
        expect(manager.profile.value.tier).toBe(Ultra);
        expect(manager.load).toBeCloseTo(MIN_LOAD, 5);

        // Back to what Auto had found out before.
        setting.value = Auto;
        expect(manager.profile.value.tier).toBe(Minimal);
        manager.setDeviceTier(Low);
        expect(manager.profile.value.tier).toBe(Low);
    });

    test('shows another level only when the graphics card is ready for it', async () => {
        const setting = new BoxedVar<EffectsQuality>(Auto), manager = new QualityManager(High), seen: QualityTier[] = [], done: (() => void)[] = [];
        manager.bind(setting);
        manager.profile.onChange.subscribe((profile) => seen.push(profile.tier));
        manager.prepare = (show, hide) => {
            show();
            hide();
            return new Promise((resolve) => done.push(resolve));
        };
        slow(manager, 40);
        // One try, and nothing is judged while it lasts.
        expect(seen).toEqual([Medium, High]);
        expect(done.length).toBe(1);
        done[0]();
        await Promise.resolve();
        expect(seen.splice(0)).toEqual([Medium, High, Medium]);
        setting.value = Ultra;
        setting.value = Low;
        // The first of the two is no longer wanted.
        done[1]();
        await Promise.resolve();
        expect(manager.profile.value.tier).toBe(Medium);
        done[2]();
        await Promise.resolve();
        expect(manager.profile.value.tier).toBe(Low);
        // Whoever has nothing to wait for says so.
        manager.prepare = () => undefined;
        setting.value = High;
        expect(manager.profile.value.tier).toBe(High);
    });

    test('survives a listener that fails', () => {
        const manager = new QualityManager(High);
        manager.profile.onChange.subscribe(() => { throw new Error('no memory'); });
        const original = console.error;
        console.error = () => { };
        try {
            slow(manager, 40);
        }
        finally {
            console.error = original;
        }
        expect(manager.profile.value.tier).toBe(Minimal);
    });

    test('follows only the last bound setting', () => {
        const first = new BoxedVar<EffectsQuality>(Low), second = new BoxedVar<EffectsQuality>(High);
        const manager = new QualityManager();
        manager.bind(first);
        manager.bind(second);
        first.value = Minimal;
        expect(manager.profile.value.tier).toBe(High);
    });
});

describe('what a player says about the number of pictures', () => {
    const pace = (frameLimit = FrameLimit.Auto, performanceFirst = false) => ({ frameLimit: new BoxedVar(frameLimit), performanceFirst: new BoxedVar(performanceFirst) });

    test('a machine that cannot hold 60 at the lowest level shows 30 steady ones, and tries again seldom', () => {
        const controller = new AdaptiveQualityController(Low as QualityTier);
        controller.aim(1000 / 60, true);
        const session = new Session(controller, { gpu: costs({ [Minimal]: 26, [Low]: 40, [Medium]: 80, [High]: 120 }) }).run(20);
        expect(controller.tier).toBe(Minimal);
        expect(controller.isHalved).toBe(true);
        // It becomes easy again, for example because the battle is over.
        session.run(90, {});
        expect(controller.isHalved).toBe(false);
    });

    test('without a wish for it nothing is halved', () => {
        const controller = new AdaptiveQualityController(Minimal as QualityTier);
        new Session(controller, { gpu: () => 30 }).run(60);
        expect(controller.isHalved).toBe(false);
    });

    test('a limit of 30 is no slow machine, and the time that is left is not filled with work', () => {
        const manager = new QualityManager(Medium as QualityTier), wish = pace(FrameLimit.Fps30);
        manager.bindPace(wish);
        expect(manager.frameGoal).toBeCloseTo(1000 / 30, 3);
        expect(manager.frameBudget).toBeCloseTo(1000 / 60, 3);
        for (let time = 0; time < 120000; time += 1000 / 30) {
            manager.recordFrame({ timestamp: time, simulationMs: 3, visualMs: 9 }, true);
        }
        expect(manager.profile.value.tier).toBe(Medium);
        expect(manager.load).toBe(1);
        wish.frameLimit.value = FrameLimit.None;
        expect(manager.frameGoal).toBe(0);
    });

    test('performance first takes one level away, whatever was chosen, and gives it back', () => {
        const manager = new QualityManager(High as QualityTier), wish = pace(), setting = new BoxedVar<EffectsQuality>(Auto);
        manager.bind(setting);
        manager.bindPace(wish);
        const tier = () => manager.profile.value.tier;
        expect(tier()).toBe(High);
        wish.performanceFirst.value = true;
        expect(tier()).toBe(Medium);
        setting.value = Ultra;
        expect(tier()).toBe(Medium);
        setting.value = Low;
        expect(tier()).toBe(Minimal);
        wish.performanceFirst.value = false;
        expect(tier()).toBe(Low);
        setting.value = Auto;
        expect(tier()).toBe(High);
    });

    test('a coarser picture gets its chance before a level falls', () => {
        const run = (canGiveWay: boolean) => {
            const controller = new AdaptiveQualityController(High as QualityTier);
            controller.room = { canGiveWay };
            // The picture gives way after three seconds at most, and then everything is well.
            return new Session(controller, { gpu: () => 30, knownGpu: 30 }).run(3.5).run(2, { gpu: () => 12, knownGpu: 12 }).controller;
        };
        expect(run(true).load).toBe(1);
        expect(run(false).load).toBeLessThan(1);
    });

    test('a level that the graphics card could never draw is not even tried', () => {
        const run = (nextGpuMs: number) => {
            const controller = new AdaptiveQualityController(Low as QualityTier);
            controller.room = { canGiveWay: false, nextGpuMs };
            return new Session(controller, { knownGpu: 10 }).run(60).changes.length;
        };
        expect(run(24)).toBe(0);
        expect(run(6)).toBeGreaterThan(0);
    });
});
