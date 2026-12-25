import { Animation, GroundRule, ParticleType } from "../../core/ParticlePool";
import { Fluid } from "../../core/Terrain";
import { INK } from "../../core/VfxPalette";
import { getDustRow, getFabricTypes, getMaterial } from "../../wreck/death/fabric";
import type { Fabric } from "../../wreck/sprites/rubbleSprites";
import { Condition, MarkKind, type HitMark, type TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import { isExplosive } from "./smallThings";
/** Per second, for all marks of a building together. */
const HOT_PLUMES = 7;
const PLUMES = 5;
const WALL_FLAMES = 22;
const WINDOW_FLAMES = 14;
const SPARKS = 2.5;
const DROPS = 26;
const PAPER = 0.8;
const CRUMBS = [0, 0.05, 0.3, 0.9];
const GROANS = 0.18;
/** A pipe is shut off after so many seconds. One drop in so many adds to the puddle, by this amount. */
const LEAK_SECONDS = 40;
const DROPS_PER_SPILL = 60;
const SPILL = 0.2;
/** World units from the wall to where its water lands, and from the end of a cable up to where it hangs. */
const SPOUT = 60;
const CABLE_LENGTH = 90;
/** Something that happens at a mark. */
type Act = (this: WallDecay, place: Struck, target: HitTarget, fabric: Fabric, mark: HitMark) => void;
/** What goes on in a damaged building after the hits: smoke and flames out of its holes, short circuits, water, crumbs that come loose. */
export class WallDecay {
    private paper: ParticleType;
    constructor(private tools: HitTools) {
        const { sprites, palette } = tools.ctx;
        this.paper = new ParticleType({
            sprite: sprites.define("hits.paper", { width: 4, height: 4, frames: 4, variants: 2 }, (canvas, frame, variant) => {
                canvas.rect(0, 1, [3, 2, 1, 2][frame], variant ? 2 : 1, frame === 1 ? INK.snow[2] : INK.snow[3]);
            }),
            palettes: [palette.row("master")], life: [2.5, 4.5], animation: Animation.Loop, fps: 9, gravity: 90, drag: 1.6, wind: 1.1, jitter: 260,
            ground: GroundRule.Stop, nearer: 6, priority: 0,
        });
    }
    /** Call it once per frame. */
    update(target: HitTarget, fabric: Fabric, state: TargetState, dt: number): void {
        const { ctx: { random, signals } } = this.tools;
        const { condition, marks } = state;
        if (!marks.length) {
            return;
        }
        if (condition === Condition.Dying && random.chance(dt * GROANS)) {
            const { x, y, z } = target.position.worldPosition;
            signals.creak.emit({ x, y, z, size: 3, fabric });
        }
        // One place at a time is enough, all of them take turns.
        const mark = random.pick(marks);
        const act = this.choose(mark, state, dt);
        const place = act && this.tools.surfaces.show(target, mark);
        if (place) {
            act.call(this, place, target, fabric, mark);
        }
    }
    /** What comes out of a mark in this frame, mostly nothing. */
    private choose({ kind, heat, born }: HitMark, { condition, burning }: TargetState, dt: number): Act | undefined {
        const { ctx, hits } = this.tools;
        const { random } = ctx;
        const share = dt * (ctx.amount(100) / 100);
        const age = hits.now - born;
        const isOpen = kind === MarkKind.Hole || kind === MarkKind.Gap;
        if (kind === MarkKind.Cable) {
            return random.chance(share * SPARKS) ? this.spark : undefined;
        }
        if (kind === MarkKind.Leak) {
            return age < LEAK_SECONDS && random.chance(share * DROPS) ? this.spout : undefined;
        }
        if (kind === MarkKind.Cloth) {
            return random.chance(share * PAPER) ? this.blowPaper : undefined;
        }
        if (random.chance(dt * CRUMBS[condition])) {
            return condition === Condition.Dying ? this.shed : this.crumble;
        }
        if (random.chance(share * (burning > 0 && kind === MarkKind.Scorch ? WALL_FLAMES : isOpen && condition === Condition.Dying ? WINDOW_FLAMES : 0))) {
            return this.burn;
        }
        return random.chance(share * (heat > 0.3 && age < 3 ? HOT_PLUMES : isOpen && condition >= Condition.Damaged ? PLUMES : 0)) ? this.smoke : undefined;
    }
    private smoke({ x, y, z, outX, outZ }: Struck): void {
        const { ctx: { particles }, types } = this.tools;
        particles.spawn(types.plume, x, y + 6, z, outX * 50, 80, outZ * 50);
    }
    private burn({ x, y, z, outX, outZ }: Struck): void {
        const { ctx: { random, particles }, types } = this.tools;
        particles.spawn(types.lick, x + random.spread(16), y + random.range(-10, 40), z + random.spread(16), outX * 20, 90, outZ * 20);
    }
    /** The torn end of a cable touches the wall. */
    private spark(place: Struck, target: HitTarget, _fabric: Fabric, mark: HitMark): void {
        const { ctx: { kit, amount }, types, hangings, surfaces } = this.tools, end = hangings.findWire(mark) ?? (surfaces.getFigure(target) ? undefined : { ...place, y: place.y - CABLE_LENGTH });
        if (end) {
            kit.burst(types.crackle, amount(5), end.x, end.y, end.z, 170, 190);
            kit.flash(end.x, end.y, end.z, 130, "electric", 0.1, 0.6);
        }
    }
    /** Oil out of a well or a barrel, steam where there are machines, water out of every other pipe. */
    private spout({ x, y, z, outX, outZ }: Struck, target: HitTarget, fabric: Fabric): void {
        const { ctx: { random, particles, kit, palette, terrain }, types } = this.tools;
        const isFuel = isExplosive(target), isOil = isFuel || !!target.rules?.produceCashAmount;
        if (isFuel && random.chance(0.5)) {
            // What runs out of it is alight.
            particles.spawn(types.lick, x + random.spread(8), y - 4, z + random.spread(8), outX * 30, -40, outZ * 30);
        }
        if (fabric === "steel" && !isOil) {
            particles.spawn(types.plume, x, y, z, outX * random.range(120, 240), 40, outZ * random.range(120, 240), 1, palette.row("steam"));
            return;
        }
        const speed = random.range(80, 130);
        particles.spawn(isOil ? types.oil : kit.droplet, x, y, z, outX * speed + random.spread(18), random.range(0, 50), outZ * speed + random.spread(18),
            isOil ? 1.6 : 1);
        if (random.chance(1 / DROPS_PER_SPILL)) {
            terrain.spill(isOil ? Fluid.Oil : Fluid.Water, x + outX * SPOUT, z + outZ * SPOUT, SPILL);
        }
    }
    private blowPaper({ x, y, z, outX, outZ }: Struck): void {
        const { ctx: { random, particles } } = this.tools;
        particles.spawn(this.paper, x, y, z, outX * random.range(60, 160), random.range(20, 130), outZ * random.range(60, 160));
    }
    private crumble({ x, y, z }: Struck, _target: HitTarget, fabric: Fabric): void {
        const { ctx: { signals, ground } } = this.tools;
        this.dust(x, y, z, fabric);
        signals.clatter.emit({ x, y, z, speed: 150, material: getMaterial(fabric), surface: ground.surfaceAt(x, z, y) });
    }
    /** A whole piece comes off. */
    private shed({ x, y, z, outX, outZ }: Struck, _target: HitTarget, fabric: Fabric): void {
        const { ctx: { random, bodies }, types } = this.tools;
        this.dust(x, y, z, fabric);
        bodies.spawn(random.pick(getFabricTypes(types.debris, fabric)), x + outX * 20, y, z + outZ * 20, outX * 40 + random.spread(25), 18,
            outZ * 40 + random.spread(25));
    }
    private dust(x: number, y: number, z: number, fabric: Fabric): void {
        const { ctx, types } = this.tools;
        const { particles, kit, palette } = ctx;
        kit.burst(kit.chip, ctx.amount(3), x, y, z, 60, 40, 1, getDustRow(palette, fabric));
        particles.spawn(types.trickle, x, y, z, 0, -30, 0, 1, types.getCloudRow(fabric));
    }
}
