import { describe, expect, test } from 'bun:test';
import type { VfxContext, VfxFrame, VfxModule } from '@/engine/vfx/core/VfxContext';
import { createSea, TILE } from './seaFixture';

const RATES = [30, 60, 100, 120, 144, 240];
/** Asks for the light of a fire with every frame, as whatever burns does. */
class Torch implements VfxModule {
    readonly name = 'torch';
    private ctx!: VfxContext;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
    }
    update({ dt }: VfxFrame): void {
        this.ctx.kit.glow(20 * TILE, 0, 20 * TILE, 200, 'fire', dt, 0.5);
    }
}
/** Sum of all lamps in every frame that is drawn, after the effects have got used to the screen. */
function watch(gaps: (i: number) => number, frames = 60): number[] {
    const { system, ctx, run } = createSea({ others: [new Torch()] }), found: number[] = [];
    let i = 0, now = 5000;
    run(0.1);
    for (; i < 60 + frames; i++) {
        system.update((now += 1000 * gaps(i)));
        let sum = 0;
        for (const batch of ctx.lamps) {
            batch.light({ add: (_x, _y, _z, _reach, _color, strength) => (sum += strength) });
        }
        if (i >= 60) {
            found.push(sum);
        }
    }
    return found;
}

describe('light that is asked for with every frame', () => {
    test('is there once in every frame, however fast the screen is', () => {
        for (const rate of RATES) {
            const seen = watch(() => 1 / rate);
            expect(Math.min(...seen)).toBeCloseTo(0.5, 1);
            expect(Math.max(...seen)).toBeCloseTo(0.5, 1);
        }
    });
    test('neither goes out nor doubles when the gaps between the frames differ', () => {
        const seen = watch((i) => [1 / 120, 1 / 120, 1 / 60, 1 / 120, 1 / 40, 1 / 240][(i * 7) % 6]);
        expect(Math.min(...seen)).toBeCloseTo(0.5, 1);
        expect(Math.max(...seen)).toBeCloseTo(0.5, 1);
    });
});
