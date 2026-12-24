import type { CellChange } from '@/game/breach/groundTypes';
import { StoneField } from '@/engine/view3d/things/StoneField';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import type { VfxContext, VfxWorld } from '../core/VfxContext';
import type { RockNote } from '../core/VfxSignals';
import { BlastMemory } from './fall/findShock';
import { type FallDetail, RockFall } from './fall/RockFall';
import { RockDust } from './fall/RockDust';
import { StoneGround } from './fall/StoneGround';
import { RockHits } from './RockHits';
import { Trickle } from './Trickle';
const TILE = 256;
/** Stones that come down at once. Weak devices see fewer and larger ones, the weakest only the dust. */
const DETAILS: Record<EffectsQuality, FallDetail | undefined> = {
    [EffectsQuality.Auto]: undefined,
    [EffectsQuality.Minimal]: undefined,
    [EffectsQuality.Low]: { coarse: 1.6, isDeep: false, isFine: false, most: 14, crumbs: 0.4, stay: 8 },
    [EffectsQuality.Medium]: { coarse: 1.25, isDeep: false, isFine: true, most: 38, crumbs: 1, stay: 14 },
    [EffectsQuality.High]: { coarse: 1, isDeep: true, isFine: true, most: 80, crumbs: 1.6, stay: 22 },
    [EffectsQuality.Ultra]: { coarse: 0.88, isDeep: true, isFine: true, most: 130, crumbs: 2.2, stay: 34 },
};
/** Of a stone, in cubic world units: from which size on one hears it land by itself. A cube of 60 has 216000. */
const HEAVY = 1.2e5;
/** World units per second at which such a stone has to land for that. */
const LOUD_SPEED = 170;
/** What all that shows breaking rock works with. */
export class RockScene {
    readonly dust: RockDust;
    readonly hits: RockHits;
    readonly trickle: Trickle;
    readonly blasts = new BlastMemory();
    /** Solid stones. Only in the 3D view, and made anew with it. */
    fall?: RockFall;
    private field?: StoneField;
    private version = -1;
    private world?: VfxWorld;
    constructor(readonly ctx: VfxContext) {
        this.dust = new RockDust(ctx);
        this.hits = new RockHits(ctx, this.dust);
        this.trickle = new Trickle(ctx, this.dust, (x, z) => this.isRevealed(x, z));
        ctx.signals.blast.on((blast) => this.blasts.add(blast));
    }
    /** How much of it this device can show. Undefined where dust has to do. */
    get detail(): FallDetail | undefined {
        return DETAILS[this.ctx.quality.tier];
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.hits.connect(world);
    }
    /** False where the player sees only shroud: nothing may be shown or heard there. */
    isRevealed(x: number, z: number): boolean {
        return this.world?.isRevealed(x, z) ?? true;
    }
    /** The ground of these cells has moved: what lies there falls anew, and no wall trickles there any more. */
    settle(cells: readonly CellChange[]): void {
        const { width } = this.ctx.ground, moved = new Set(cells.map(({ tile: { rx, ry } }) => rx + ry * width));
        moved.forEach((index) => this.trickle.stop(index));
        this.fall?.wake((x, z) => moved.has(Math.floor(x / TILE) + Math.floor(z / TILE) * width));
    }
    note(kind: RockNote['kind'], x: number, y: number, z: number, size: number): void {
        this.ctx.signals.rock.emit({ x, y, z, kind, size });
    }
    update(dt: number): void {
        this.followView();
        this.blasts.update(dt);
        this.hits.update(dt);
        this.fall?.update(dt);
        this.trickle.update(dt);
        this.dust.update(dt);
    }
    clear(): void {
        this.fall?.clear();
        this.trickle.clear();
        this.dust.clear();
    }
    dispose(): void {
        this.leaveView();
    }
    /** The 3D view has its own things, and they go with it. */
    private followView(): void {
        const { models, ground, random, bodies } = this.ctx;
        if (models.version === this.version) {
            return;
        }
        this.version = models.version;
        this.leaveView();
        if (!models.stage) {
            return;
        }
        this.field = new StoneField(models.stage);
        this.fall = new RockFall(new StoneGround(ground), this.field, random, {
            loosened: ({ body }) => this.dust.burst(body.x, body.y, body.z, body.vx / 200, body.vz / 200, Math.min(1.6, Math.cbrt(body.volume) / 80), body.volume > 1e5 ? 1.6 : 0.4),
            hit: ({ body }, speed, x, y, z) => {
                const size = Math.cbrt(body.volume);
                this.dust.thump(x, y, z, size, speed);
                if (body.volume > HEAVY && speed > LOUD_SPEED) {
                    this.note('thud', x, y, z, Math.min(1.5, size / 90) * Math.min(1.4, speed / 380));
                }
            },
            broke: ({ body }) => this.dust.burst(body.x, body.y, body.z, 0, 0, 1.2, 4),
            splashed: ({ body }, level) => this.dust.splash(body.x, level, body.z, Math.cbrt(body.volume), body.speed),
            settled: () => { },
        });
        bodies.heavies.add(this.fall);
    }
    private leaveView(): void {
        if (this.fall) {
            this.fall.clear();
            this.ctx.bodies.heavies.delete(this.fall);
        }
        this.field?.dispose();
        this.field = this.fall = undefined;
    }
}
