import type { CellChange } from '@/game/breach/groundTypes';
import { cutRock } from '@/engine/view3d/things/cutRock';
import { StoneField } from '@/engine/view3d/things/StoneField';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import type { VfxContext, VfxWorld } from '../core/VfxContext';
import type { RockNote, RockShot } from '../core/VfxSignals';
import { boulderMap, sortOf } from './BoulderMap';
import { ClassicCracks } from './classic/ClassicCracks';
import { ClassicStage } from './classic/ClassicStage';
import { RockSort, rockSortOf } from './fall/breakBoulder';
import { BlastMemory } from './fall/findShock';
import { type FallDetail, RockFall } from './fall/RockFall';
import { RockDust } from './fall/RockDust';
import { StoneGround } from './fall/StoneGround';
import { Surge } from './fall/Surge';
import { Grinding } from './Grinding';
import { RockHits } from './RockHits';
import { RockScars } from './shots/RockScars';
import { Trickle } from './Trickle';
const TILE = 256;
/** Stones that come down at once. Weak devices see fewer and larger ones, the weakest only the dust. */
const DETAILS: Record<EffectsQuality, FallDetail | undefined> = {
    [EffectsQuality.Auto]: undefined,
    [EffectsQuality.Minimal]: undefined,
    [EffectsQuality.Low]: { coarse: 1.6, isDeep: false, isFine: true, most: 14, crumbs: 0.4, stay: 8, thrown: 0.3 },
    [EffectsQuality.Medium]: { coarse: 1.25, isDeep: false, isFine: true, most: 38, crumbs: 1, stay: 14, settled: 220, thrown: 0.6 },
    [EffectsQuality.High]: { coarse: 1, isDeep: true, isFine: true, most: 80, crumbs: 1.6, stay: 22, settled: 640, thrown: 1 },
    [EffectsQuality.Ultra]: { coarse: 0.88, isDeep: true, isFine: true, most: 105, crumbs: 2, stay: 34, settled: 1000, thrown: 1.3 },
};
/** The cells around one. */
const NEXT = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
/** Seconds without a 3D view until this is the classic one: at the start of a match the 3D view needs a moment. */
const CLASSIC_WAIT = 0.5;
/** Where no blocks fall any more those that lie there stay for so many seconds, and then sink. */
const LAST = { stay: 3 };
/** Of a stone, in cubic world units: from which size on one hears it land by itself. A cube of 60 has 216000. */
const HEAVY = 1.2e5;
/** World units per second at which such a stone has to land for that. */
const LOUD_SPEED = 170;
/** The same for the stones that stay, by their longest half in world units, and how large one is that is as loud as a stone can be. */
const HEAVY_REACH = 42, LOUDEST_REACH = 110;
/** What all that shows breaking rock works with. */
export class RockScene {
    readonly dust: RockDust;
    readonly surge: Surge;
    readonly hits: RockHits;
    readonly trickle: Trickle;
    readonly grinding = new Grinding(this);
    readonly blasts = new BlastMemory();
    /** Fissures of the classic view. The 3D view paints them into its rock. */
    readonly lines: ClassicCracks;
    /** Solid stones, made anew whenever the view changes. */
    fall?: RockFall;
    private field?: StoneField;
    /** Of bullets, from the first one on. The classic view has none. */
    private scars?: RockScars;
    private classic?: ClassicStage;
    private version = -1;
    private waited = 0;
    private world?: VfxWorld;
    constructor(readonly ctx: VfxContext) {
        this.dust = new RockDust(ctx);
        this.surge = new Surge(ctx);
        this.lines = new ClassicCracks(ctx);
        this.hits = new RockHits(ctx, this.dust);
        this.trickle = new Trickle(ctx, this.dust, (x, z) => this.isRevealed(x, z));
        ctx.signals.blast.on((blast) => {
            this.blasts.add(blast);
            this.fall?.shake(blast);
        });
        ctx.signals.rockShot.on((shot) => this.chip(shot));
        ctx.bodies.heavies.add(this.grinding);
    }
    /** How much of it this device can show. Undefined where dust has to do. */
    get detail(): FallDetail | undefined {
        const detail = DETAILS[this.ctx.quality.tier];
        // Nothing can look out of the ground of the classic view, which is a picture.
        return detail && this.classic ? { ...detail, settled: 0 } : detail;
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
        cells.forEach(({ tile: { rx, ry } }) => this.lines.remove(rx, ry));
        // A wall ends where the cell beside it has gone.
        this.scars?.remove((rx, ry) => moved.has(rx + ry * width) || NEXT.some(([dx, dy]) => moved.has(rx + dx + (ry + dy) * width)));
        this.fall?.wake((x, z) => moved.has(Math.floor(x / TILE) + Math.floor(z / TILE) * width));
    }
    /** One of the stones that stay has come down. Those who drop it make its dust. @param size Its longest half in world units */
    land({ x, y, z, size }: { x: number; y: number; z: number; size: number }): void {
        if (size > HEAVY_REACH && this.isRevealed(x, z)) {
            this.note('thud', x, y, z, Math.min(1.2, size / LOUDEST_REACH));
        }
    }
    /** A boulder is gone. */
    clean(rx: number, ry: number): void {
        this.scars?.remove((x, y) => x === rx && y === ry);
    }
    note(kind: RockNote['kind'], x: number, y: number, z: number, size: number): void {
        this.classic?.shine(this.ctx.light.tintAt(x, z));
        this.ctx.signals.rock.emit({ x, y, z, kind, size });
    }
    update(dt: number): void {
        this.followView(dt);
        this.blasts.update(dt);
        this.hits.update(dt);
        this.fall?.update(dt);
        this.scars?.follow((rx, ry) => !!boulderMap.find(rx, ry)?.isMoving);
        this.trickle.update(dt);
        this.grinding.update(dt);
        this.dust.update(dt);
        this.surge.update(dt);
        this.lines.update(dt);
    }
    /** Nothing that one sees may vanish because the device was given less or more to do. */
    changeQuality(): void {
        this.fall?.prepare(this.detail ?? LAST);
    }
    /** The graphics card has forgotten where the stones are. */
    invalidate(): void {
        this.field?.invalidate();
    }
    dispose(): void {
        this.leaveView();
        this.ctx.bodies.heavies.delete(this.grinding);
        this.lines.dispose();
    }
    rehearse(): void {
        this.followView(0);
        const { stage } = this.ctx.models;
        if (this.detail && this.fall && stage) {
            this.scars ??= new RockScars(stage);
        }
    }
    /** A bullet throws up a little dust and some splinters, and leaves a pale spot. */
    private chip(shot: RockShot): void {
        const { random, models: { stage } } = this.ctx, { x, z, rx, ry } = shot;
        if (!this.isRevealed(x, z)) {
            return;
        }
        this.hits.graze(shot);
        if (this.detail && this.fall && stage) {
            (this.scars ??= new RockScars(stage)).add(shot, shot.locate ? this.sortAt(rx, ry) : RockSort.Cliff, random.next(), random.next(), random.next());
        }
    }
    /** What a boulder is made of. */
    private sortAt(rx: number, ry: number): RockSort {
        const { world, ctx: { models } } = this, { map } = world!.game, boulder = map.getObjectsOnTile(map.tiles.getByMapCoords(rx, ry)).find((thing: any) => thing.isOverlay() && thing.rules.isARock);
        const model = models.get(String(boulder?.art?.imageName ?? '').toUpperCase());
        return model ? rockSortOf(cutRock(model, sortOf(rx, ry))) : RockSort.Greystone;
    }
    /** Each view has its own things, and they go with it. */
    private followView(dt: number): void {
        const { models, ground, random, bodies, root } = this.ctx;
        if (models.version !== this.version) {
            this.version = models.version;
            this.leaveView();
            this.waited = 0;
        }
        if (this.fall || (!models.stage && (this.waited += dt) < CLASSIC_WAIT)) {
            return;
        }
        this.field = new StoneField(models.stage ?? (this.classic = new ClassicStage(root)));
        this.dust.isClassic = !!this.classic;
        this.fall = new RockFall(new StoneGround(ground), this.field, random, {
            loosened: ({ body }) => this.dust.burst(body.x, body.y, body.z, body.vx / 200, body.vz / 200, Math.min(1.6, Math.cbrt(body.volume) / 80), body.volume > 1e5 ? 1.6 : 0.4),
            hit: ({ body }, speed, x, y, z) => {
                const size = Math.cbrt(body.volume);
                this.dust.thump(x, y, z, size, speed);
                if (body.volume > HEAVY && speed > LOUD_SPEED && this.isRevealed(x, z)) {
                    this.note('thud', x, y, z, Math.min(1.5, size / 90) * Math.min(1.4, speed / 380));
                }
            },
            broke: ({ body }) => this.dust.burst(body.x, body.y, body.z, 0, 0, 1.2, 4),
            splashed: ({ body }, level) => this.dust.splash(body.x, level, body.z, Math.cbrt(body.volume), body.speed),
            settled: () => { },
        }, () => models.source?.expose());
        bodies.heavies.add(this.fall);
    }
    private leaveView(): void {
        if (this.fall) {
            this.fall.clear();
            this.ctx.bodies.heavies.delete(this.fall);
        }
        this.field?.dispose();
        this.scars?.dispose();
        this.classic?.dispose();
        this.field = this.fall = this.classic = this.scars = undefined;
    }
}
