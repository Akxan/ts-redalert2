import type { VfxContext } from "../../../core/VfxContext";
import type { Blast } from "../../../core/VfxSignals";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { Doll } from "../../doll/Doll";
import { Gesture } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import type { Look } from "../../SoldierArt";
import type { CrewTools } from "../CrewPieces";
import { holdIn } from "./moves";
import type { Stage } from "./Stage";
/** Somebody who is dead and stays where he is, half out of his hatch or behind his wheel. */
interface Hanger {
    readonly doll: Doll;
    readonly look: Look;
    readonly stage: Stage;
    /** How far he is out, see `holdIn`. */
    readonly out: number;
    readonly gesture: Gesture;
    readonly isBurnt: boolean;
    /** Has the place of his hatch, wherever the wreck is. */
    readonly at: Victim;
    age: number;
    /** Seconds until the next drop. */
    drip: number;
}
/** So many bodies hang on wrecks at the same time, for each quality tier. The oldest one falls down when there is one more. */
const LIMITS: Partial<Record<EffectsQuality, number>> = { [EffectsQuality.Medium]: 2, [EffectsQuality.High]: 4, [EffectsQuality.Ultra]: 7 };
/** Seconds in which blood runs out of him, and how many drops of it fall in the beginning. */
const BLEEDING = 11;
const DROPS_PER_SECOND = 5;
/** World units around an explosion, for the square root of its power, in which it throws him down. */
const REACH = 170;
const WEAK = 0.3;
const middle = { x: 0, y: 0, z: 0 };
/** The dead who are part of a wreck. They go where it goes, snow covers them with it, and they fall off when it bursts. */
export class Hangers {
    private hangers: Hanger[] = [];
    constructor(private readonly ctx: VfxContext, private readonly tools: CrewTools) { }
    get count(): number {
        return this.hangers.length;
    }
    /** Whether the wreck can hold somebody at all: it has to be there for longer, and to say where it is. */
    get isPossible(): boolean {
        return !!LIMITS[this.ctx.quality.tier];
    }
    /** From now on he hangs there. His figure goes over from the stage of the dying to the wreck. */
    add(victim: Victim, stage: Stage, out: number, gesture: Gesture, isBurnt = false): void {
        const { doll, look } = victim;
        if (!doll || !stage.wreck.isKnown || !this.isPossible) {
            return;
        }
        while (this.hangers.length >= LIMITS[this.ctx.quality.tier]!) {
            this.drop(this.hangers.shift()!, 0, 0, 0);
        }
        this.hangers.push({ doll, look, stage, out, gesture, isBurnt, at: victim, age: 0, drip: 0 });
        victim.doll = victim.remains = undefined;
    }
    update(dt: number): void {
        const { dolls } = this.tools.corpses;
        for (let i = this.hangers.length - 1; i >= 0; i--) {
            const hanger = this.hangers[i], { doll, at, stage, out, gesture } = hanger;
            hanger.age += dt;
            if (doll.isGone) {
                this.hangers.splice(i, 1);
            }
            else if (!holdIn(at, stage, out)) {
                this.hangers.splice(i, 1);
                this.drop(hanger, stage.course.x * 40, 0, stage.course.z * 40);
            }
            else if (dolls.drive(doll, () => this.hold(hanger, gesture))) {
                this.bleed(hanger, dt);
            }
        }
    }
    /** What goes off in the wreck throws out whoever still hangs there. */
    feel({ x, z, power }: Blast): void {
        for (let i = this.hangers.length - 1; i >= 0 && power > WEAK; i--) {
            const hanger = this.hangers[i], { at, age } = hanger, distance = Math.hypot(at.x - x, at.z - z);
            if (age > 0.1 && distance < REACH * Math.sqrt(power)) {
                const { random } = this.ctx, angle = distance > 20 ? Math.atan2(at.z - z, at.x - x) + random.spread(0.7) : random.next() * Math.PI * 2, speed = 120 + 170 * Math.min(1.5, power);
                this.hangers.splice(i, 1);
                this.drop(hanger, Math.cos(angle) * speed, speed * random.range(1.1, 1.7), Math.sin(angle) * speed);
            }
        }
    }
    /** The option was switched off, their figures go with all others. */
    clear(): void {
        this.hangers.splice(0).forEach(({ doll }) => this.tools.corpses.dolls.remove(doll));
    }
    private hold({ doll, at: { x, y, z, angle } }: Hanger, gesture: Gesture): void {
        doll.hold();
        doll.stand({ x, y, z }, angle, "Ready", 0, gesture);
    }
    private drop({ doll, look, isBurnt }: Hanger, vx: number, vy: number, vz: number): void {
        const { random } = this.ctx, limp = doll.letGo();
        doll.findMiddle(middle);
        middle.y = doll.y + doll.half * 0.8;
        limp?.takeOff();
        limp?.steer(vx, vz, vy);
        limp?.twirl(random.spread(3), random.spread(1.5), random.spread(3), middle);
        this.tools.corpses.throw(look, middle, vx, vy, vz, isBurnt ? 0.1 : 0.45, doll).burnt = isBurnt;
    }
    /** It runs down his arms and over the armour, and a pool grows below him. */
    private bleed(hanger: Hanger, dt: number): void {
        const { ctx: { random, ground }, tools: { bleeding, fragments } } = this, { at: { x, y, z }, age, isBurnt, stage: { course, wreck } } = hanger;
        hanger.drip -= dt;
        if (isBurnt || age > BLEEDING || hanger.drip > 0) {
            return;
        }
        hanger.drip = (1 + age) / DROPS_PER_SECOND * random.range(0.6, 1.4);
        const rim = y + 40, reach = wreck.edge({ x, z }, course) + 14;
        fragments.drip(x + course.x * 34, rim, z + course.z * 34);
        if (random.chance(0.35)) {
            const footX = x + course.x * reach + random.spread(16), footZ = z + course.z * reach + random.spread(16);
            bleeding.open(footX, ground.floorY(footX, footZ, y), footZ, 0.09, 0);
        }
    }
}
