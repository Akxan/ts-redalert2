import { describe, expect, test } from 'bun:test';
import { FramePacer } from '@/engine/gfx/FramePacer';
import { ScreenRate } from '@/engine/gfx/ScreenRate';
import { Sharpness, type PixelSizes } from '@/engine/view3d/pipeline/Sharpness';
import { QualityManager } from '@/performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';

const { Minimal, Low, Medium, High } = EffectsQuality;
/** A computer as far as the choice of the level can feel it. */
interface Machine {
    /** Milliseconds that its card needs for one picture of the highest level on its screen, every pixel drawn. */
    card: number;
    /** Milliseconds of its processor for the drawing of one picture of the highest level, and for one turn of the match. */
    thread: number;
    turn?: number;
    hertz?: number;
    pixelScale?: number;
    tier: QualityTier;
    isGpuTimeKnown?: boolean;
}
/** What a level costs as a share of the highest one at the same size of the pixels, from the battle in the rain in `guides/performance.md`. */
const CARD: Record<QualityTier, number> = { 1: 0.41, 2: 0.59, 3: 0.6, 4: 0.7, 5: 1 };
const THREAD: Record<QualityTier, number> = { 1: 0.26, 2: 0.42, 3: 0.57, 4: 0.83, 5: 1 };
const TURN = 1000 / 30;

/** @param pause Seconds from which and up to which the match stands still: three pictures a second, and nobody reports them, see `PictureRest` */
function play(machine: Machine, seconds = 90, pause: readonly [number, number] = [0, 0]) {
    const { card, thread, turn = 1, hertz = 60, pixelScale = 1, isGpuTimeKnown = true } = machine, refresh = 1000 / hertz;
    const quality = new QualityManager(machine.tier), screen = new ScreenRate(), pacer = new FramePacer(screen, quality);
    const sharpness = new Sharpness(screen, true, quality), changes: number[] = [], shown: number[] = [], course: string[] = [];
    quality.setRoom(sharpness);
    quality.restart();
    let now = 0, cardFree = 0, step: PixelSizes = { things: 1, land: 1 }, seed = 7, gpuMs: number | undefined, lastTurn = 0, lastWork = 0, lastFrame = 0;
    const noise = () => 0.94 + 0.12 * ((seed = seed * 16807 % 2147483647) / 2147483647);
    while (now < seconds * 1000) {
        screen.addFrame(now, gpuMs !== undefined && gpuMs > 0.7 * (now - lastFrame));
        lastFrame = now;
        screen.gap && quality.setScreenGap(screen.gap);
        const turns = Math.min(3, Math.floor((now - lastTurn) / TURN)), simulationMs = turns * turn * noise();
        lastTurn += turns * TURN;
        let busy = simulationMs, waits = 0;
        const isStill = now >= pause[0] * 1000 && now < pause[1] * 1000, isWanted = !isStill || now - (shown[shown.length - 1] ?? 0) >= 300;
        if (pacer.take(now, Math.max(lastWork, gpuMs ?? 0)) && isWanted) {
            const { tier } = quality.profile.value, scale = tier <= Low ? 1 : Math.min(2, pixelScale);
            const next = sharpness.find(tier, scale, gpuMs, now);
            // A canvas with fewer pixels per pixel of the game costs less by itself.
            const pixels = (scale / pixelScale) ** 2, rate = 0.12 + 0.41 / next.things ** 2 + 0.47 / next.land ** 2;
            const work = card * CARD[tier] * pixels * rate * (0.8 + 0.2 * quality.load) * noise();
            const visualMs = thread * THREAD[tier] * (0.75 + 0.25 * quality.load) * noise();
            waits = cardFree;
            busy += visualMs;
            lastWork = busy;
            cardFree = Math.max(cardFree, now + busy) + work;
            gpuMs = isGpuTimeKnown ? work : undefined;
            shown.push(now);
            isStill || quality.recordFrame({ timestamp: now, simulationMs, visualMs, gpuMs }, true);
            if (quality.profile.value.tier !== tier || next.things !== step.things || next.land !== step.land) {
                changes.push(now);
                step = next;
                course.push(`${(now / 1000).toFixed(1)}s ${EffectsQuality[quality.profile.value.tier]} ${step.things}/${step.land}`);
            }
        }
        // The browser lets one picture wait for the card, and begins the next one with the refresh after that.
        now = Math.ceil((Math.max(now + busy, waits) + 0.01) / refresh) * refresh;
    }
    const late = shown.filter((time) => time > seconds * 500), gaps = late.slice(1).map((time, i) => time - late[i]).sort((a, b) => a - b);
    return {
        tier: quality.profile.value.tier, step, isHalved: quality.describe().isHalved, load: quality.load,
        fps: 1000 * gaps.length / (late[late.length - 1] - late[0]), uneven: gaps[Math.floor(gaps.length * 0.95)] / gaps[Math.floor(gaps.length / 2)],
        course, screenGap: screen.gap, during: changes.filter((time) => time > pause[0] * 1000 && time < pause[1] * 1000 + 3000).length,
        settled: (changes[changes.length - 1] ?? 0) / 1000, changes: changes.length,
        early: 1000 * shown.filter((time) => time > 10_000 && time < 15_000).length / 5000,
    };
}
const isShown = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SHOW;
/** For looking at: SHOW=1 bun test ./src/test/performance/WholeMachines.test.ts */
const show = (name: string, { tier, step, fps, isHalved, uneven, settled, changes, course, early }: ReturnType<typeof play>) => isShown && console.log(
    `${name.padEnd(46)} ${EffectsQuality[tier].padEnd(8)} pixels ${step.things}/${step.land}  ${fps.toFixed(0)} fps${isHalved ? ' (every second)' : ''}, `
    + `${early.toFixed(0)} after 10 s, p95 ${uneven.toFixed(1)} x, last change ${settled.toFixed(0)} s, ${changes} changes: ${course.join(', ')}`);

describe('a whole machine finds its level', () => {
    const machines: Array<[string, Machine]> = [
        ['strong card, 60 Hz', { card: 9, thread: 6, tier: High }],
        ['strong card, 144 Hz', { card: 9, thread: 6, hertz: 144, tier: High }],
        ['notebook, 120 Hz, fine screen', { card: 16, thread: 5, hertz: 120, pixelScale: 2, tier: High }],
        ['card of ten years ago', { card: 60, thread: 11, turn: 3, tier: Medium }],
        ['old card taken for a strong one', { card: 90, thread: 11, turn: 3, tier: High }],
        ['office notebook', { card: 110, thread: 13, turn: 3, tier: Low }],
        ['office notebook taken for a strong one', { card: 110, thread: 13, turn: 3, tier: High }],
        ['very weak card', { card: 240, thread: 30, turn: 4, tier: Low }],
        ['weak card taken for a strong one', { card: 240, thread: 30, turn: 4, tier: High }],
        ['slow processor, strong card', { card: 9, thread: 26, turn: 4, tier: High }],
        ['very slow processor', { card: 60, thread: 90, turn: 6, tier: Low }],
        ['better than it looks', { card: 14, thread: 7, tier: Low }],
    ];
    for (const [name, machine] of machines) {
        test(name, () => {
            const end = play(machine);
            show(name, end);
            expect(end.changes).toBeLessThan(6);
            expect(end.settled).toBeLessThan(45);
            expect(end.fps).toBeGreaterThan(29);
        });
    }
    test('a pause changes nothing', () => {
        for (const machine of [{ card: 9, thread: 6, hertz: 144, tier: High }, { card: 90, thread: 11, hertz: 120, tier: Low }, { card: 240, thread: 30, tier: Minimal }] as Machine[]) {
            const end = play(machine, 90, [45, 70]), usual = play(machine);
            show(`with a pause, card ${machine.card}`, end);
            expect(end.during).toBe(0);
            expect([end.tier, end.step, end.isHalved]).toEqual([usual.tier, usual.step, usual.isHalved]);
            expect(end.screenGap).toBeCloseTo(1000 / (machine.hertz ?? 60), 0);
        }
    });
    test('without times of the card one try in a minute is enough', () => {
        const end = play({ card: 110, thread: 13, turn: 3, tier: High, isGpuTimeKnown: false });
        show('office notebook, card tells no times', end);
        expect(end.changes).toBeLessThan(5);
        expect(end.fps).toBeGreaterThan(55);
    });
    test('comes to rest on every card', () => {
        for (const hertz of [60, 75, 120, 144]) {
            for (const tier of [Minimal, Low, Medium, High] as const) {
                for (let card = 4; card < 700; card *= 1.35) {
                    const end = play({ card, thread: 8, hertz, tier }, 120);
                    show(`${hertz} Hz ${EffectsQuality[tier]} card ${card.toFixed(0)}`, end);
                    // Up to seven steps lead from the lowest level to the highest one.
                    expect(end.changes).toBeLessThan(9);
                    expect(end.fps).toBeGreaterThan(card < 120 ? 54 : card < 220 ? 28 : 12);
                }
            }
        }
    });
});
