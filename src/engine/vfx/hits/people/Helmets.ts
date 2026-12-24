import type { Figure } from "@/engine/view3d/model/Figure";
import { BodyType, type BodyImpact } from "../../core/BodyPool";
import { LoosePiece } from "../../core/pieces/LoosePiece";
import type { VfxContext } from "../../core/VfxContext";
import { defineGoreSprites, Helmet } from "../../gore/goreSprites";
import { findHelmet, type Soldier } from "../../gore/readCasualty";
import type { HitTarget } from "../matchTypes";
import { takeOffHelmet } from "./bareHead";
/** Speed in world units per second with which one flies off, for the softest and the hardest blow, and how it rises. */
const AWAY = [45, 215] as const;
const RISE = [120, 290] as const;
/** After so many contacts nobody hears it any more. */
const HEARD = 5;
/** Models that have been looked at whether they have one: one per frame, long before the first of them is hit. */
const PER_FRAME = 1;
/** What people wear on their heads. A blow takes it off, and it lies on the ground until his wounds are healed. */
export class Helmets {
    /** Of steel or something as hard, and of cloth or fur. */
    private readonly hard: BodyType;
    private readonly soft: BodyType;
    private readonly bald = new WeakSet<object>();
    private readonly ready = new WeakSet<object>();
    constructor(private readonly ctx: VfxContext) {
        const { helmet: sprite } = defineGoreSprites(ctx.sprites), palette = ctx.palette.row("master");
        this.hard = new BodyType({ sprite, palette, radius: 7, weight: 0.7, bounce: 0.46, friction: 0.24, onImpact: (impact) => this.land(impact, "helmetDrop") });
        this.soft = new BodyType({ sprite, palette, radius: 6, weight: 0.35, bounce: 0.12, friction: 0.75, drag: 0.5, onImpact: (impact) => this.land(impact, "hatDrop") });
    }
    /** Whether he wears something of steel, if it can be taken off or not. */
    isHard(target: HitTarget): boolean {
        const helmet = findHelmet(target as unknown as Soldier);
        return helmet !== undefined && helmet !== Helmet.Fur && !this.bald.has(target);
    }
    /**
     * Knocks it off his head.
     * @param dx, dz Way of the blow, @param force 0 to 1
     * @returns False if nothing on his head can fall off
     */
    strikeOff(target: HitTarget, figure: Figure, x: number, y: number, z: number, dx: number, dz: number, force: number): boolean {
        const bared = takeOffHelmet(figure.model);
        if (!bared || figure.model === bared.bare) {
            return false;
        }
        const { bodies, models, random } = this.ctx, isHard = this.isHard(target), color = target.owner?.color?.asHex();
        const piece = LoosePiece.create(models, { model: bared.helmet, size: figure.scale, rust: 0, soot: 0, isExact: true }, random, color);
        this.bald.add(target);
        figure.model = bared.bare;
        if (piece) {
            const speed = AWAY[0] + (AWAY[1] - AWAY[0]) * force * random.range(0.7, 1.15);
            bodies.spawn(isHard ? this.hard : this.soft, x, y, z, dx * speed + random.spread(40), RISE[0] + (RISE[1] - RISE[0]) * force * random.range(0.6, 1.1),
                dz * speed + random.spread(40), 0, -1, piece);
        }
        return true;
    }
    /** Keeps the head of somebody bare when another figure has begun to show him. */
    follow(target: object, figure: Figure): void {
        if (this.bald.has(target)) {
            figure.model = takeOffHelmet(figure.model)?.bare ?? figure.model;
        }
    }
    /** He has got a new one. */
    putOn(target: object, figure: Figure | undefined): void {
        if (this.bald.delete(target) && figure) {
            figure.model = takeOffHelmet(figure.model)?.whole ?? figure.model;
        }
    }
    /** Looks at the models of those who are on the screen, so that nobody waits when the first one is hit. */
    prepare(targets: readonly HitTarget[]): void {
        const { models } = this.ctx;
        for (let i = 0, left = PER_FRAME; i < targets.length && left; i++) {
            const model = models.find(targets[i])?.model;
            if (model && !this.ready.has(model.def.parts)) {
                this.ready.add(model.def.parts);
                takeOffHelmet(model);
                left--;
            }
        }
    }
    private land({ x, y, z, speed, contact }: BodyImpact, sound: "helmetDrop" | "hatDrop"): void {
        if (contact < HEARD && (contact === 1 || sound === "helmetDrop")) {
            this.ctx.signals.body.emit({ x, y, z, sound, force: Math.min(1, speed / 480) });
        }
    }
}
