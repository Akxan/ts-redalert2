import { PACE } from "@/engine/view3d/things/proportions";
import type { MachineArt } from "../../art/machineArt";
import type { Member, Piece } from "../../solid/Piece";
import { rotateBy, turnVector } from "../../solid/rotation";
import type { Place } from "../../solid/Solid";
import type { WreckTools } from "../../WreckTools";
import { buildHull, MachineScene, type MachineEnd } from "./MachineScene";
const TAU = Math.PI * 2;
/** How far a leg swings to the side and is lifted when it kicks, in radians. */
const SWING = 0.5;
const LIFT = 0.55;
/** Radians per second of the swing. */
const KICK_SPEED = 21;
const KICKS_PER_SECOND = 20;
/** Angle at which the legs of a dead one are folded in. */
const CURL = -0.85;
/** One of the legs that are still attached. Lengths in voxels, in the space of the hull. */
interface Limb {
    member: Member;
    /** Where it is fastened. */
    joint: Place;
    /** From there to its centre, as it was built. */
    arm: Place;
    /** Direction in which it stands away from the body, of length 1. */
    outX: number;
    outY: number;
    /** They do not kick at the same time. */
    phase: number;
}
/** A dying robot. Its legs go on kicking as long as it has them. */
export class RobotScene extends MachineScene {
    private limbs: Limb[];
    private constructor(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd, private readonly whole: Piece) {
        super(tools, art, row, end, whole);
        // A dark line would fill the gaps between its legs.
        whole.isLined = false;
        this.limbs = art.legs.map(({ joint }, i) => {
            const member = this.attached[this.attached.length - art.legs.length + i];
            const { x, y, z } = member;
            const reach = Math.hypot(joint.x, joint.y) || 1;
            return {
                member, joint: { x: x + joint.x, y: y + joint.y, z: z + joint.z }, arm: { x: -joint.x, y: -joint.y, z: -joint.z },
                outX: -joint.x / reach, outY: -joint.y / reach, phase: tools.ctx.random.next() * TAU,
            };
        });
    }
    static override create(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd): RobotScene | undefined {
        const hull = buildHull(tools, art, row, end);
        return hull && new RobotScene(tools, art, row, end, hull);
    }
    /** Legs that it still has. In the parts of a broken one nothing moves any more. */
    get legs(): number {
        return this.hull === this.whole ? this.limbs.length : 0;
    }
    /** Its legs kick, weaker and weaker. */
    kick(seconds: number, strength: number, haste = 1): void {
        this.moveLegs(seconds, (progress) => {
            const force = strength * (1 - 0.6 * progress);
            const time = this.hull.age * KICK_SPEED * haste;
            this.pose(({ phase }) => [Math.sin(time + phase) * SWING * force, (0.5 + 0.5 * Math.cos(time * 0.83 + phase * 2)) * LIFT * force]);
        });
    }
    /** A model moves its legs in every frame, pictures of them are drawn anew too slowly for that. */
    private moveLegs(seconds: number, run: (progress: number) => void): void {
        if (this.hull.isSkinned) {
            this.along(seconds, run);
        }
        else {
            this.during(seconds, KICKS_PER_SECOND, run);
        }
    }
    /** Folds its legs in like a dead spider. */
    curlUp(seconds: number): void {
        this.moveLegs(seconds, (progress) => this.pose(({ phase }) => [0, CURL * progress * (0.8 + 0.2 * Math.sin(phase))]));
    }
    /** Jumps up with the last strength of its legs. */
    hop(speed: number): void {
        const { random } = this.tools.ctx;
        this.hull.release(random.spread(speed * 0.35), speed, random.spread(speed * 0.35), random.spread(2.2), random.spread(5), random.spread(2.2));
    }
    /**
     * Breaks a leg off. The end of it flies away, the body falls to this side.
     * @param toward Direction in the space of the hull, any leg if left out
     */
    loseLeg(speed: number, toward?: Place): void {
        const { limbs, legs, row, tools: { solids, ctx: { random } } } = this;
        if (!legs || !this.isThere) {
            return;
        }
        const [first] = limbs;
        const limb = toward ? limbs.reduce((best, other) => reaches(other, toward) > reaches(best, toward) ? other : best, first) : random.pick(limbs);
        const { member, joint, outX, outY } = limb;
        const from = this.hull.locate(joint.x, joint.y, joint.z);
        const out = this.turnIntoWorld(outX, outY, 0);
        limbs.splice(limbs.indexOf(limb), 1);
        const options = this.takeOff(member);
        solids.palette.share(row);
        solids.makeRoom(1);
        const leg = solids.add({
            ...options, row, vx: (options.vx ?? 0) + PACE * out.x * speed, vy: PACE * random.range(240, 520), vz: (options.vz ?? 0) + PACE * out.z * speed,
            wx: PACE * random.spread(9), wy: PACE * random.spread(6), wz: PACE * random.spread(9), soot: 0.25, bounce: 0.35, keep: random.range(9, 17),
        });
        if (leg) {
            leg.isLined = false;
        }
        this.sparks(5, from, 330);
    }
    loseAllLegs(speed: number): void {
        for (let n = this.legs; n > 0; n--) {
            this.loseLeg(speed * this.tools.ctx.random.range(0.6, 1.2));
        }
    }
    /** @param getAngles To the side and up, in radians */
    private pose(getAngles: (limb: Limb) => [number, number]): void {
        if (!this.legs) {
            return;
        }
        for (const limb of this.limbs) {
            const { member, joint, arm, outX, outY } = limb;
            const [swing, lift] = getAngles(limb);
            const turn = Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
            rotateBy(turn, outY * lift, -outX * lift, 0);
            rotateBy(turn, 0, 0, swing);
            const { x, y, z } = turnVector(turn, arm.x, arm.y, arm.z);
            Object.assign(member, { turn, x: joint.x + x, y: joint.y + y, z: joint.z + z });
        }
        this.hull.rearrange();
        this.hull.body.wake();
    }
}
function reaches({ outX, outY }: Limb, { x, y }: Place): number {
    return outX * x + outY * y;
}
