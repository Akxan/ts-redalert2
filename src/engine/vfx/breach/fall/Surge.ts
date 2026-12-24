import { SIDES } from '@/game/breach/ramps';
import type { CellChange } from '@/game/breach/groundTypes';
import { Surface } from '../../core/GroundModel';
import { CloudKind } from '../../core/cloudShader';
import { GroundRule, ParticleType } from '../../core/ParticlePool';
import type { VfxContext } from '../../core/VfxContext';
import { defineBlastSprites } from '../../combat/sprites/blastSprites';
import { TerrainType } from '../../../type/TerrainType';
const TILE = 256;
/** Fountains along each side of a cell that the sea has lost, and spray for each of them, by quality tier. */
const FOUNTAINS = [0, 0.5, 1, 1.7, 2.5, 3.2], SPRAY = [0, 3, 7, 12, 18, 24];
/** Seconds after the event in which the rock arrives, and those in which single blocks still follow. */
const ARRIVES = [0.42, 0.85] as const, FOLLOWS = [0.9, 1.7] as const;
/** Share of the fountains that belong to the blocks that follow. */
const LATE = 0.35;
/** World units out from the new bank in which they stand. */
const OUT = [14, 96] as const;
/** Fountains that wait at once: a nuclear strike at a coast may not flood the display. */
const MOST = 72;
/** Size of the wave of one of them, and of the largest, which is also the one that is heard. */
const WAVE = [2.2, 4] as const, ROAR = 5.5;
interface Fountain {
    x: number;
    z: number;
    outX: number;
    outZ: number;
    wait: number;
    /** 1 for a usual one. */
    force: number;
}
/** Rock falls into the sea: it presses the water out, which stands up in white fountains along the new bank and runs away as waves. */
export class Surge {
    private readonly columns: readonly ParticleType[];
    private readonly spray: ParticleType;
    private readonly foam: ParticleType;
    private readonly waiting: Fountain[] = [];
    constructor(private readonly ctx: VfxContext) {
        // They are in the atlas already, the shells of a battleship throw up the same water.
        const sprites = defineBlastSprites(ctx.sprites), water = ctx.palette.row('water');
        this.columns = sprites.column.map((sprite, i) => new ParticleType({
            sprite, palettes: [water], life: i ? [1.05, 1.35] : [0.65, 0.85], nearer: 4 - Math.max(...sprite.h) / 2, priority: 2, cloud: CloudKind.Water,
        }));
        this.foam = new ParticleType({ sprite: sprites.foam, palettes: [water], life: [1.2, 1.9], coverage: [1, 0.95, 0.6] });
        this.spray = new ParticleType({ sprite: ctx.kit.sprites.dot, palettes: [water], life: [0.7, 1.4], gravity: 1100, drag: 0.5, wind: 0.2, ground: GroundRule.Die, nearer: 4, priority: 0 });
    }
    /** @param isSeen Whether the player sees the place */
    rise(cells: readonly CellChange[], isSeen: (x: number, z: number) => boolean): void {
        const { ground, random, quality } = this.ctx, { width } = ground;
        let loudest: Fountain | undefined;
        for (const { tile: { rx, ry }, before, after } of cells) {
            if (before.terrainType !== TerrainType.Water || after.terrainType === TerrainType.Water) {
                continue;
            }
            for (const { dx, dy } of SIDES) {
                const x = rx + dx, y = ry + dy;
                if (x < 0 || y < 0 || x >= width || y >= ground.height || ground.surfaceOf(x + y * width) !== Surface.Water || !isSeen((x + 0.5) * TILE, (y + 0.5) * TILE)) {
                    continue;
                }
                for (let i = random.round(FOUNTAINS[quality.tier]); i > 0 && this.waiting.length < MOST; i--) {
                    const along = random.spread(0.5) * TILE, out = random.range(...OUT) + TILE / 2, isLate = random.chance(LATE), [soonest, latest] = isLate ? FOLLOWS : ARRIVES;
                    const fountain = {
                        x: (rx + 0.5) * TILE + dx * out - dy * along, z: (ry + 0.5) * TILE + dy * out + dx * along, outX: dx, outZ: dy,
                        wait: random.range(soonest, latest), force: isLate ? random.range(0.35, 0.8) : random.range(0.75, 1.35),
                    };
                    this.waiting.push(fountain);
                    if (!isLate && (!loudest || fountain.force > loudest.force)) {
                        loudest = fountain;
                    }
                }
            }
        }
        if (loudest) {
            loudest.force = 1.7;
        }
    }
    update(dt: number): void {
        const { waiting } = this;
        for (let i = waiting.length - 1; i >= 0; i--) {
            const fountain = waiting[i];
            if ((fountain.wait -= dt) <= 0) {
                waiting[i] = waiting[waiting.length - 1];
                waiting.pop();
                this.burst(fountain);
            }
        }
    }
    clear(): void {
        this.waiting.length = 0;
    }
    private burst({ x, z, outX, outZ, force }: Fountain): void {
        const { ctx, ctx: { ground, particles, random, kit, signals, view, quality } } = this;
        // Meanwhile more of the bank may have come down here.
        if (!ground.isAwash(x, z)) {
            return;
        }
        const y = ground.groundY(x, z);
        signals.splash.emit({ x, y, z, size: force > 1.6 ? ROAR : WAVE[0] + (WAVE[1] - WAVE[0]) * Math.min(1, force) });
        if (!view.contains(x, y, z, 500)) {
            return;
        }
        particles.spawn(this.columns[force > 0.7 ? 1 : 0], x, y, z, 0, 0, 0, 1);
        particles.spawn(this.foam, x, y, z, outX * 40, 0, outZ * 40, force > 1.2 ? 2 : 1);
        particles.spawn(kit.wideRipple, x, y, z, 0, 0, 0, 1);
        // It is thrown away from the rock, some of it as high as the cliff was.
        for (let i = random.round(SPRAY[quality.tier] * force); i > 0; i--) {
            const away = random.range(60, 420) * force, side = random.spread(190) * force;
            particles.spawn(this.spray, x + random.spread(34), y + 8, z + random.spread(34), outX * away - outZ * side, random.range(240, 860) * Math.sqrt(force), outZ * away + outX * side, random.chance(0.25) ? 2 : 1);
        }
        for (let i = ctx.amount(3 * force); i > 0; i--) {
            particles.spawn(kit.steam, x + random.spread(60), y + random.range(20, 190) * force, z + random.spread(60), outX * 90 + random.spread(50), random.range(20, 130), outZ * 90 + random.spread(50), random.range(1, 1.7), -1, 1.3);
        }
    }
}
