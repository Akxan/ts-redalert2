import { BodyType } from '../core/BodyPool';
import type { VfxContext } from '../core/VfxContext';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import type { RockDust } from './fall/RockDust';
/** Rock out of which small stones come loose now and then. */
export interface LooseRock {
    /** Middle of its upper edge. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Way in which they fall, of length 1. */
    readonly outX: number;
    readonly outZ: number;
    /** World units along the edge, and how far below it they can come loose. */
    readonly length: number;
    readonly depth: number;
    /** Stones per second at the beginning, and the seconds in which that gets less and less until nothing falls any more. */
    readonly rate: number;
    readonly seconds: number;
    /** Seconds until it begins, and how fast the stones set out, in world units per second. */
    readonly wait?: number;
    readonly speed?: number;
}
interface Source extends LooseRock {
    /** Number of the place, so that every place has only one of them. */
    readonly key: number;
    left: number;
    due: number;
    waits: number;
}
/** Places at once for each level of quality. */
const MOST: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0, [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 4, [EffectsQuality.Medium]: 10, [EffectsQuality.High]: 20, [EffectsQuality.Ultra]: 30,
};
/** Share of the stones that pull a wisp of dust along. */
const DUSTY = 0.55;
/** Small stones that run down cracked rock, as a warning, and for a while after it has come down. */
export class Trickle {
    private readonly stone: BodyType;
    private readonly pebble: BodyType;
    private readonly sources: Source[] = [];
    constructor(private readonly ctx: VfxContext, private readonly dust: RockDust, private readonly isRevealed: (x: number, z: number) => boolean) {
        const { palette, kit: { sprites } } = ctx, kind = { sprite: sprites.chip, palette: palette.row('dust'), friction: 0.3, after: 'vanish' as const };
        this.stone = new BodyType({ ...kind, size: 1, radius: 11, weight: 1.2, bounce: 0.32, rest: 7, models: ['PC_STONE', { model: 'PC_STONE', size: 0.8 }] });
        this.pebble = new BodyType({ ...kind, radius: 6, weight: 0.9, bounce: 0.38, shadow: false, rest: 4, models: ['PC_PEBBLE', { model: 'PC_PEBBLE', size: 1.4 }] });
    }
    /** @param key Whatever trickles there already gives way */
    start(key: number, rock: LooseRock): void {
        const known = this.sources.findIndex((source) => source.key === key), most = MOST[this.ctx.quality.tier];
        if (known >= 0) {
            this.sources.splice(known, 1);
        }
        while (this.sources.length >= Math.max(1, most)) {
            this.sources.shift();
        }
        if (most) {
            this.sources.push({ ...rock, key, left: rock.seconds, due: 0.4, waits: rock.wait ?? 0 });
        }
    }
    stop(key: number): void {
        const at = this.sources.findIndex((source) => source.key === key);
        at >= 0 && this.sources.splice(at, 1);
    }
    clear(): void {
        this.sources.length = 0;
    }
    update(dt: number): void {
        const { ctx: { random }, sources } = this;
        for (let i = sources.length - 1; i >= 0; i--) {
            const source = sources[i];
            if ((source.waits -= dt) > 0) {
                continue;
            }
            if ((source.left -= dt) <= 0) {
                sources.splice(i, 1);
                continue;
            }
            // Now several at once, now nothing for a while.
            source.due += source.rate * (source.left / source.seconds) ** 1.5 * dt;
            if (source.due >= 1) {
                const count = Math.min(random.int(1, 4), 1 + Math.floor(source.due * 2));
                source.due -= count;
                this.drop(source, count);
            }
        }
    }
    private drop({ x, y, z, outX, outZ, length, depth, speed = 0 }: Source, count: number): void {
        const { random, bodies, view, signals } = this.ctx, along = random.spread(length / 2), px = x - outZ * along, pz = z + outX * along, py = y - random.next() * random.next() * depth;
        if (!view.contains(px, py, pz, 120) || !this.isRevealed(px, pz)) {
            return;
        }
        const row = this.dust.rowAt(px, pz);
        for (let i = this.ctx.amount(count); i > 0; i--) {
            const out = random.range(16, 60) + speed * random.range(0.5, 1), side = random.spread(26);
            bodies.spawn(random.chance(0.25) ? this.stone : this.pebble, px + outX * 12 + random.spread(20), py - random.range(0, 24), pz + outZ * 12 + random.spread(20),
                outX * out - outZ * side, random.range(-40, 20), outZ * out + outX * side, -1, row);
        }
        if (random.chance(DUSTY)) {
            this.dust.wisp(px + outX * 14, py - 10, pz + outZ * 14, outX * 18, outZ * 18);
        }
        signals.rock.emit({ x: px, y: py - depth / 2, z: pz, kind: 'trickle', size: count / 4 });
    }
}
