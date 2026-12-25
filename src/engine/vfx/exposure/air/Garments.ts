import { StrandKind, type Clothes, type Strand } from "@/engine/view3d/model/clothes";
import type { Figure } from "@/engine/view3d/model/Figure";
import { FRAME } from "../../gore/doll/Skeleton";
import { rotateBack, setAxisAngle } from "../../gore/doll/turns";
import type { Limbs } from "../../hits/people/Limbs";
import { getPressure } from "../Elements";
/** Share per second at which cloth follows the wind. */
const FOLLOWING = 11;
/** Radians to which cloth flies up in the strongest wind, and the pressure at which it does half of that. */
const FLYING = 1.3;
const HALFWAY = 0.32;
/** World units of cloth that fly as far as this says. A long robe is heavier. */
const COAT = 26;
/** Share of its flight by which cloth flutters, and how often per second in no wind and more for each unit of pressure. */
const FLUTTER = 0.3;
const RATE = 1.9;
const FASTER = 4.2;
/** Share of the half width of a coat between the cloth and the legs, and how much narrower it gets while it is blown out. */
const GAP = 0.42;
const NARROWER = 0.24;
/** Share of a gust by which the edge swings to the side. */
const ASIDE = 0.3;
/** World units that the coat of somebody who lies on the ground flutters. */
const LYING = 2.2;
/** Own speed in world units per second that counts at most, and the pressure from which on it counts. */
const FASTEST = 1400;
const MOVING = 0.1;
/** Stiffness and damping per second of what is held at one end, how far it is blown, and how far it goes into the body behind it. */
const STRANDS: Readonly<Record<StrandKind, { stiffness: number; damping: number; far: number; flutter: number }>> = {
    [StrandKind.Scarf]: { stiffness: 210, damping: 9, far: 1.75, flutter: 0.34 },
    [StrandKind.Hair]: { stiffness: 170, damping: 10, far: 1.35, flutter: 0.2 },
    [StrandKind.Aerial]: { stiffness: 420, damping: 2.8, far: 0.62, flutter: 0.16 },
};
const PRESSED = 0.12;
const STEP = 0.016;
/** Less than this nobody sees. */
const NOTHING = 0.004;
const TURN = Math.PI * 2;
/** Whole turns after which all waves of the flutter are where they began. */
const ROUNDS = 100;
/**
 * What the wind makes of the coat or the skirt, the scarf, the hair and the aerial of somebody: they follow it a moment later, flutter
 * faster the harder it blows, and swing back when it is still. Belongs to the body that the same air bends.
 */
export class Garments {
    private clothes?: Clothes;
    private model?: Figure["model"];
    /** The wind that they have got, as pressure. */
    private x = 0;
    private z = 0;
    private phase: number;
    /** Radians that the free end is away from where it hangs, and per second. */
    private farX = 0;
    private farZ = 0;
    private speedX = 0;
    private speedZ = 0;
    /** Where he was at the last picture, and his own speed. */
    private lastX = NaN;
    private lastZ = 0;
    private ownX = 0;
    private ownZ = 0;
    /** @param phase 0 to 1, nobody flutters in step with others */
    constructor(phase: number) {
        this.phase = phase * TURN;
    }
    get isAtRest(): boolean {
        return !this.clothes || Math.abs(this.x) + Math.abs(this.z) < NOTHING && Math.abs(this.farX) + Math.abs(this.farZ) + Math.abs(this.speedX) + Math.abs(this.speedZ) < NOTHING * 4;
    }
    /** @param x Of unit length, like z: where the air goes, @param pressure how hard it pushes him */
    update(dt: number, x: number, z: number, pressure: number): void {
        if (!this.clothes) {
            return;
        }
        // Who walks into the wind has more of it.
        const own = Math.min(1, pressure / MOVING), speed = pressure > 0 ? 1000 * Math.cbrt(pressure * pressure) : 0;
        const flowX = x * speed - this.ownX * own, flowZ = z * speed - this.ownZ * own, flow = Math.hypot(flowX, flowZ);
        const push = flow > 1 ? getPressure(flow) / flow : 0, share = 1 - Math.exp(-dt * FOLLOWING);
        this.x += (flowX * push - this.x) * share;
        this.z += (flowZ * push - this.z) * share;
        const has = Math.hypot(this.x, this.z);
        this.phase = (this.phase + dt * TURN * (RATE + FASTER * has)) % (TURN * ROUNDS);
        if (this.clothes.strand) {
            this.swing(dt, this.clothes.strand, has);
        }
    }
    fallAsleep(): void {
        this.x = this.z = this.farX = this.farZ = this.speedX = this.speedZ = this.ownX = this.ownZ = 0;
        this.lastX = NaN;
    }
    /** Turns what is held at one end, before the matrices are computed. @param dt Seconds since the last time */
    bend(figure: Figure, limbs: Limbs, turns: Float32Array, cos: number, sin: number, dt: number): void {
        const { model, place } = figure;
        if (model !== this.model) {
            this.model = model;
            this.clothes = model.def.clothes;
        }
        if (!this.clothes) {
            return;
        }
        if (dt > 0) {
            const x = place.x - this.lastX, z = place.z - this.lastZ, share = 1 - Math.exp(-dt * FOLLOWING), isNear = Math.abs(x) + Math.abs(z) < FASTEST * dt;
            this.ownX += ((isNear ? x / dt : 0) - this.ownX) * share;
            this.ownZ += ((isNear ? z / dt : 0) - this.ownZ) * share;
            this.lastX = place.x;
            this.lastZ = place.z;
        }
        const { strand } = this.clothes;
        if (strand) {
            const { part, kind } = strand, from = limbs.parents[part] * FRAME + 3, isUp = kind === StrandKind.Aerial;
            rotateBack(limbs.frames, from, this.farX * cos - this.farZ * sin, 0, this.farX * sin + this.farZ * cos, local, 0);
            // A scarf hangs on the breast, hair on the back of the head: they do not go through him.
            const isInward = kind === StrandKind.Scarf ? local[0] < 0 : kind === StrandKind.Hair && local[0] > 0;
            const ahead = isInward ? local[0] * PRESSED : local[0], right = local[2], far = Math.hypot(ahead, right), way = isUp ? 1 : -1;
            if (far > NOTHING) {
                setAxisAngle(turns, part * 4, (way * right) / far, 0, (-way * ahead) / far, far);
            }
        }
    }
    /**
     * Blows out the hem, after the matrices are computed. On the side of the wind the cloth lies on the legs, on the other one it flies.
     * @param held 0 to 1, how much of it hands hold down
     */
    drape({ pose: { matrices: m }, model, angle }: Figure, held: number): void {
        const { x, z, clothes } = this, has = Math.hypot(x, z);
        if (!clothes?.hems.length || model !== this.model || has < NOTHING) {
            return;
        }
        const cos = Math.cos(angle), sin = Math.sin(angle), leeX = (x * cos - z * sin) / has, leeZ = (x * sin + z * cos) / has;
        const wide = clothes.wideX * Math.abs(leeX) + clothes.wideZ * Math.abs(leeZ), hipX = m[3], hipZ = m[11];
        // Whoever lies has nothing that hangs.
        const upright = Math.min(1, Math.max(0, m[5])), fly = (FLYING * has / (has + HALFWAY)) * (1 - 0.6 * held), much = FLUTTER * (0.35 + 0.65 * Math.min(1, has));
        for (let i = 0; i < clothes.hems.length; i++) {
            const { part, length } = clothes.hems[i], at = part * 12, beat = this.phase + i * 1.3;
            const flown = fly * Math.min(1.1, Math.sqrt(COAT / length)) * (1 + much * (Math.sin(beat) + 0.5 * Math.sin(beat * 1.73 + 1)));
            const lee = length * Math.sin(flown) * upright, luff = Math.min(lee, wide * GAP), middle = (lee + luff) / 2, spread = (lee - luff) / 2 / wide;
            const lift = (length * (1 - Math.cos(flown)) * upright) / 2, rise = lift / wide, squeeze = NARROWER * Math.sin(flown) * upright;
            const aside = ASIDE * lee * (0.4 + 0.6 * has) * Math.sin(beat * 0.61 + 2), swerve = aside / wide / 2;
            const offX = m[at + 3] - hipX, offZ = m[at + 11] - hipZ, along = offX * leeX + offZ * leeZ, across = offZ * leeX - offX * leeZ;
            const far = middle + spread * along, side = aside / 2 + swerve * along - squeeze * across;
            m[at + 3] += leeX * far - leeZ * side;
            m[at + 7] += lift + rise * along + (1 - upright) * has * LYING * (1 + Math.sin(beat));
            m[at + 11] += leeZ * far + leeX * side;
            for (let column = at; column < at + 3; column++) {
                const lengthwise = m[column] * leeX + m[column + 8] * leeZ, crosswise = m[column + 8] * leeX - m[column] * leeZ;
                const stretched = spread * lengthwise, turned = swerve * lengthwise - squeeze * crosswise;
                m[column] += leeX * stretched - leeZ * turned;
                m[column + 4] += rise * lengthwise;
                m[column + 8] += leeZ * stretched + leeX * turned;
            }
        }
    }
    private swing(dt: number, { kind }: Strand, has: number): void {
        const { stiffness, damping, far, flutter } = STRANDS[kind], blown = (far * has) / (has + HALFWAY) / (has || 1), { phase } = this;
        // To the lee and a little up and down, and beside it to both sides.
        const along = 1 + flutter * Math.sin(phase * 1.31), across = flutter * 1.2 * Math.sin(phase * 0.83 + 1);
        const goalX = (this.x * along - this.z * across) * blown, goalZ = (this.z * along + this.x * across) * blown;
        for (let left = dt; left > 1e-6; left -= STEP) {
            const step = Math.min(STEP, left);
            this.speedX += ((goalX - this.farX) * stiffness - this.speedX * damping) * step;
            this.speedZ += ((goalZ - this.farZ) * stiffness - this.speedZ * damping) * step;
            this.farX += this.speedX * step;
            this.farZ += this.speedZ * step;
        }
    }
}
const local = new Float64Array(3);
