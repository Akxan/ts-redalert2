import type { Figure } from '../model/Figure';
import type { ModelDef } from '../model/ModelPack';
/** What stays on the ground while the body above it rocks. */
const UNDERCARRIAGE = /^(wheel|steer|track|roller|idler|sprocket|tyre)/;
/** Height of the axles, as a share of the height of the model: around it the body rolls. */
const AXLES = 0.12;
/** Less than this in radians and world units cannot be seen. */
const UNSEEN = 1e-4;
/** What the body of a vehicle does on its springs, above wheels and tracks that stay on the ground. Whoever moves the vehicle writes it. */
export class BodySprings {
    /** Lean of its top towards (x, z) in the world, in radians. */
    leanX = 0;
    leanZ = 0;
    /** World units that it is above its usual height. */
    lift = 0;
    private constructor(readonly def: ModelDef, private readonly resting: readonly number[]) { }
    /** Undefined for what has neither wheels nor tracks. @param known The one from before, it goes on as long as the model stays the same */
    static find(def: ModelDef, known: BodySprings | undefined): BodySprings | undefined {
        if (known?.def === def) {
            return known;
        }
        const { parts, clips } = def, resting = clips || parts[0].parent >= 0 ? [] : parts.flatMap(({ name, parent }, part) => parent === 0 && UNDERCARRIAGE.test(name) ? [part] : []);
        const springs = resting.length ? new BodySprings(def, resting) : undefined;
        if (springs && known) {
            springs.set(known.leanX, known.leanZ, known.lift);
        }
        return springs;
    }
    set(leanX: number, leanZ: number, lift: number): void {
        this.leanX = leanX;
        this.leanZ = leanZ;
        this.lift = lift;
    }
    /** Bends the pose of its figure before it is computed. @param angle Direction of the vehicle, see `Figure.face` */
    bend({ pose, scale, model: { def: { bounds } } }: Figure, angle: number): void {
        const { leanX, leanZ, lift } = this, size = Math.sqrt(leanX * leanX + leanZ * leanZ);
        if (size < UNSEEN && Math.abs(lift) < UNSEEN) {
            return;
        }
        const cos = Math.cos(angle), sin = Math.sin(angle), share = size > UNSEEN ? Math.sin(size / 2) / size : 0.5;
        pose.rock(this.resting, (leanX * sin + leanZ * cos) * share, 0, -(leanX * cos - leanZ * sin) * share, Math.cos(size / 2), bounds[4] * AXLES, lift / scale);
    }
}
