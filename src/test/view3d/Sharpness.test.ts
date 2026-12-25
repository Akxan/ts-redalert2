import { describe, expect, test } from 'bun:test';
import { ScreenRate } from '@/engine/gfx/ScreenRate';
import { Sharpness } from '@/engine/view3d/pipeline/Sharpness';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';

const { Minimal, Low, Medium, High, Ultra } = EffectsQuality;

/** A graphics card, a screen and the clock of both. */
class Desk {
    now = 1000;
    /** The sizes in the order in which they came. */
    readonly seen: string[] = [];
    lost = 0;
    frames = 0;
    private readonly sharpness = new Sharpness();
    private time?: number;
    private ready = [0, 0];

    /**
     * @param cost Milliseconds for the finest picture at full speed
     * @param rate Pictures per second of the screen
     * @param isThrifty Slows down until it is busy for at least two thirds of the time, as those of notebooks do
     */
    constructor(private cost: number, private readonly rate = 60, private readonly isThrifty = false, private readonly pixelScale = 2) {
    }

    /** @param share What other programs leave of the graphics card */
    play(tier: number, seconds: number, share = 1): string {
        const interval = 1000 / this.rate;
        for (const end = this.now + seconds * 1000; this.now < end;) {
            const { things, land } = this.sharpness.find(tier as QualityTier, this.pixelScale, this.time, this.now), size = `${things}/${land}`;
            if (size !== this.seen.at(-1)) {
                this.seen.push(size);
            }
            const work = this.cost * (0.12 + 0.41 / things ** 2 + 0.47 / land ** 2);
            this.time = (this.isThrifty ? Math.max(work, Math.min(work * 3, interval * 0.66)) : work) / share;
            // Two pictures may wait for the card, then the next one has to.
            const [before, last] = this.ready;
            this.ready = [last, Math.max(last, this.now) + this.time];
            const next = Math.ceil(Math.max(this.now + interval, before) / interval - 1e-6) * interval;
            this.lost += next - this.now > interval * 1.5 ? 1 : 0;
            this.frames++;
            this.now = next;
        }
        return this.seen.at(-1)!;
    }
}

describe('sharpness of the 3D view', () => {
    test('without an answer of the graphics card the level of quality decides', () => {
        const sizes = (pixelScale: number) => [Minimal, Low, Medium, High, Ultra].map((tier) => {
            const { things, land } = new Sharpness().find(tier as QualityTier, pixelScale, undefined, 0);
            return `${things}/${land}`;
        });
        expect(sizes(1)).toEqual(['2/2', '2/2', '1/1', '1/1', '1/1']);
        expect(sizes(2)).toEqual(['4/4', '4/4', '2/2', '1/2', '1/1']);
        expect(sizes(3)).toEqual(['6/6', '6/6', '2/4', '1/2', '1/1']);
        const sharpness = new Sharpness();
        expect([High, Medium, Low].map((tier, i) => sharpness.find(tier as QualityTier, 2, undefined, i).things)).toEqual([1, 2, 4]);
    });

    test('a strong graphics card gets the finest picture at every level of quality', () => {
        const desk = new Desk(6);
        expect(desk.play(Low, 20)).toBe('1/1');
        expect(desk.seen[0]).toBe('4/4');
        // Later the level falls because the processor is busy: the picture stays sharp.
        expect(desk.play(Medium, 10)).toBe('1/1');
        expect(desk.play(Low, 10)).toBe('1/1');
    });

    test('first the land gives way, the things on it stay sharp', () => {
        const desk = new Desk(22);
        expect(desk.play(Ultra, 15)).toBe('1/2');
        expect(desk.seen).toEqual(['1/1', '1/2']);
    });

    test('a weak one gets larger pixels until it keeps up, and seldom tries again', () => {
        const desk = new Desk(40);
        expect(desk.play(High, 120)).toBe('2/2');
        // At once to the one that it can draw in time.
        expect(desk.seen.slice(0, 3)).toEqual(['1/2', '2/2', '1.5/1.5']);
        expect(desk.seen.length).toBeLessThanOrEqual(8);
        expect(desk.lost / desk.frames).toBeLessThan(0.06);
    });

    test('one that is far too weak is left alone', () => {
        const desk = new Desk(110);
        expect(desk.play(Low, 200)).toBe('4/4');
        expect(desk.seen).toEqual(['4/4']);
    });

    test('a good level of quality never gets the coarse picture of a bad one', () => {
        expect(new Desk(200).play(Ultra, 30)).toBe('2/2');
        expect(new Desk(200, 60, false, 1).play(High, 30)).toBe('1/2');
        expect(new Desk(200).play(Medium, 30)).toBe('2/4');
        const desk = new Desk(200);
        desk.play(Low, 10);
        expect(desk.play(High, 5)).toBe('2/2');
    });

    test('on a fast screen the land keeps up with it, the things stay sharp for longer', () => {
        expect(new Desk(8, 60).play(High, 30)).toBe('1/1');
        expect(new Desk(11, 120).play(High, 15)).toBe('1/2');
        expect(new Desk(15, 120).play(High, 15)).toBe('1/2');
        expect(new Desk(17, 120).play(High, 15)).toBe('1.5/1.5');
        expect(new Desk(22, 120).play(High, 15)).toBe('2/2');
        // Even more pictures per second are not worth a coarser one.
        expect(new Desk(11, 240).play(High, 15)).toBe('1/2');
    });

    test('a card that never keeps up with a fast screen is not taken for a slow screen', () => {
        const screen = new ScreenRate(), sharpness = new Sharpness(screen);
        let now = 0;
        for (let frame = 0; frame < 200; frame++) {
            screen.addFrame(now += 1000 / 144, false);
        }
        expect(screen.gap).toBeCloseTo(1000 / 144, 1);
        const sizes = new Set<string>();
        for (let frame = 0; frame < 400; frame++) {
            const { things, land } = sharpness.find(Ultra as QualityTier, 1, 15, now += 1000 / 66);
            sizes.add(`${things}/${land}`);
        }
        expect([...sizes]).toEqual(['1/1', '1/2']);
    });

    test('a window that moves to a slower screen is noticed', () => {
        const screen = new ScreenRate();
        let now = 0;
        for (let frame = 0; frame < 200; frame++) {
            screen.addFrame(now += 1000 / 144, false);
        }
        for (let frame = 0; frame < 600; frame++) {
            screen.addFrame(now += 1000 / 60, false);
        }
        expect(screen.gap).toBeCloseTo(1000 / 60, 1);
    });

    test('finds back to the sharp picture although the card takes its time when it has little to do', () => {
        const desk = new Desk(7, 120, true);
        expect(desk.play(Low, 90)).toBe('1/1');
    });

    test('finds back when another program has used the card for a while', () => {
        const desk = new Desk(8, 120, true);
        desk.play(Ultra, 5);
        expect(desk.play(Ultra, 20, 0.25)).toBe('2/2');
        expect(desk.play(Ultra, 25)).toBe('1/2');
        expect(desk.play(Ultra, 60)).toBe('1/1');
    });

    test('lost frames are not its fault when the graphics card has time', () => {
        const sharpness = new Sharpness();
        let now = 0, sizes = sharpness.find(High as QualityTier, 2, undefined, now);
        for (let frame = 0; frame < 2000; frame++) {
            now += frame % 3 ? 16.7 : 50;
            sizes = sharpness.find(High as QualityTier, 2, 5, now);
        }
        expect(sizes).toEqual({ things: 1, land: 1 });
    });

    test('a card that has given up before gets no pixel finer than those of the game, however fast it says it is', () => {
        const sizes = (pixelScale: number) => [Minimal, Low, Medium, High, Ultra].map((tier) => {
            const sharpness = new Sharpness(), seen = new Set<string>();
            for (let frame = 0; frame < 2000; frame++) {
                const { things, land } = sharpness.find(tier as QualityTier, pixelScale, 1, frame * 17, true);
                seen.add(`${things}/${land}`);
            }
            return [...seen].join(' ');
        });
        expect(sizes(2)).toEqual(['4/4', '2/4', '2/2', '2/2', '2/2']);
        expect(sizes(1)).toEqual(['2/2', '1/2', '1/1', '1/1', '1/1']);
        // The player asks for more: back to the usual rules.
        const sharpness = new Sharpness();
        sharpness.find(Medium as QualityTier, 2, undefined, 0, true);
        expect(sharpness.find(Ultra as QualityTier, 2, undefined, 17)).toEqual({ things: 1, land: 1 });
    });

    test('starts again on another screen', () => {
        const sharpness = new Sharpness();
        for (let i = 0; i < 300; i++) {
            sharpness.find(High as QualityTier, 2, 40, i * 40);
        }
        expect(sharpness.find(High as QualityTier, 1, 5, 12100)).toEqual({ things: 1, land: 1 });
    });

    test('a busy card does not pass for a slow screen', () => {
        const slow = new ScreenRate(), idle = new ScreenRate();
        for (let i = 0; i < 200; i++) {
            // A screen with 144 whose card manages every third picture.
            slow.addFrame(i * 20.83, true);
            idle.addFrame(i * 20, false);
        }
        expect(slow.gap).toBeCloseTo(1000 / 60);
        expect(idle.gap).toBeCloseTo(20);
    });
});
