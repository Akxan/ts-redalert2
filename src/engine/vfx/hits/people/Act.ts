import type { BodySound } from "../../core/VfxSignals";
import type { Key, Solved } from "./Key";
import { solve, turnAround } from "./Key";
import { slerp, type Limbs } from "./Limbs";
/** How a body gets from one key to the next: struck at once and then slower, falling faster and faster, or by itself. */
export type Pace = "hit" | "fall" | "ease" | "even";
/** Seconds after the beginning, the key, and how he gets there. Without a key he does what the match says. */
export type Moment = readonly [time: number, key: Key | null, pace?: Pace];
/** Values at certain seconds after the beginning. */
export type Track = readonly (readonly [time: number, value: number])[];
/** Where a blow comes from, seen by the one who is hit. */
export enum Side {
    Front = 0,
    Back = 1,
    Left = 2,
    Right = 3
}
/** How somebody is left at the end of an act, before he goes on. */
export enum Rest {
    Upright = 0,
    Knees = 1,
    Seat = 2,
    Back = 3,
    Belly = 4,
    Aside = 5
}
/** Something that a body does because it was hit. */
export interface Act {
    readonly name: string;
    readonly keys: readonly Moment[];
    /** The blow that it was made for comes from there. He turns a little so that it fits the real one. Left out if it does not matter. */
    readonly from?: Side;
    /** He turns round as far as it takes for that. */
    readonly turnsRound?: boolean;
    /** World units that he is pushed along the way of the blow. What is left at the end he walks back. */
    readonly way?: Track;
    /** World units that he is lifted off the ground. */
    readonly rise?: Track;
    /** Degrees that he turns round, to the left. */
    readonly spin?: Track;
    readonly rest?: Rest;
    /** His feet stay on the ground and follow him in steps. Left out if the keys say what the legs do. */
    readonly isStanding?: boolean;
    /** His trunk bends as much as the keys say on top of what it does, for people who walk on meanwhile. The hips are moved instead of placed. */
    readonly isAdded?: boolean;
    /** Drops what he holds after so many seconds, now and then, and has it back when he is up again. With a second number he always does, and picks it up then. */
    readonly drops?: readonly [falls: number, taken?: number];
    /** He shakes: degrees and rounds per second. */
    readonly shakes?: readonly [angle: number, speed: number];
    /** What is heard of it besides his steps and falls: seconds after the beginning, and the sound. */
    readonly noise?: readonly [time: number, sound: BodySound];
    /** How much his weight in the choice is, 1 if left out. */
    readonly weight?: number;
    /** Goes round and round between its first and its last key until somebody ends it. */
    readonly isLoop?: boolean;
}
/** Seconds by which arms and head come later than the trunk: a body is no board. */
const LAG = { head: 0.03, arms: 0.035, hands: 0.055 };
/** What an act wants from a body at one moment. */
export class ActPlayer {
    act?: Act;
    isMirrored = false;
    /** Seconds since its beginning, in the time of the act. */
    time = 0;
    /** Everything that the match does not say: turns and how much they count, 0 to 1. */
    readonly turns: Float32Array;
    readonly share: Float32Array;
    readonly shift = new Float32Array(3);
    shiftShare = 0;
    /** World units along the way of the blow and up, and radians. */
    way = 0;
    rise = 0;
    spin = 0;
    private speed = 1;
    private strength = 1;
    private solved: readonly (Solved | undefined)[] = [];
    private readonly lags: Float32Array;
    constructor(private readonly limbs: Limbs) {
        const { count, head, arms, weapon } = limbs;
        this.turns = new Float32Array(count * 4);
        this.share = new Float32Array(count);
        this.lags = new Float32Array(count);
        for (const { upper, lower, end } of arms) {
            [[upper, LAG.arms], [lower, LAG.hands], [end, LAG.hands], [weapon, LAG.hands]].forEach(([part, lag]) => {
                if (part >= 0) {
                    this.lags[part] = lag;
                }
            });
        }
        if (head >= 0) {
            this.lags[head] = LAG.head;
        }
    }
    get length(): number {
        const { act } = this;
        return act ? act.keys[act.keys.length - 1][0] : 0;
    }
    get isOver(): boolean {
        return !this.act || (!this.act.isLoop && this.time >= this.length);
    }
    /**
     * @param speed 1 = as it was made
     * @param strength How far it goes, 1 = as it was made. Only somebody who stays on his feet can do half of something
     */
    start(act: Act, isMirrored: boolean, speed: number, strength = 1, time = 0): void {
        this.act = act;
        this.isMirrored = isMirrored;
        this.speed = speed;
        this.strength = act.isStanding || act.isAdded ? strength : 1;
        this.time = time;
        this.solved = getSolved(this.limbs, act, isMirrored);
        this.read();
    }
    stop(): void {
        this.act = undefined;
        this.share.fill(0);
        this.shiftShare = this.way = this.rise = this.spin = 0;
    }
    step(dt: number): void {
        if (this.act) {
            this.time += dt * this.speed;
            this.read();
        }
    }
    private read(): void {
        const { act, limbs: { count }, lags, solved, turns, share, shift, strength } = this, { keys } = act!, length = this.length;
        const time = act!.isLoop ? this.time % length : this.time;
        let at = 0, begin = -1, end = 0, s = 0;
        const seek = (moment: number) => {
            at = moment;
            end = 0;
            while (end < keys.length - 1 && keys[end][0] < at) {
                end++;
            }
            begin = Math.max(0, end - 1);
            const from = keys[begin][0], to = keys[end][0];
            s = end === begin || to <= from ? 1 : ease(Math.min(1, Math.max(0, (at - from) / (to - from))), keys[end][2]);
        };
        let lag = -1;
        for (let part = 0; part < count; part++) {
            if (lags[part] !== lag) {
                lag = lags[part];
                // Everybody starts and ends at the same time.
                seek(act!.isLoop ? (time - lag + length) % length : Math.max(0, time - lag * Math.min(1, (length - time) / 0.15)));
            }
            const a = solved[begin], b = solved[end], wa = a ? a.share[part] : 0, wb = b ? b.share[part] : 0;
            share[part] = (wa + (wb - wa) * s) * strength;
            if (!wa && !wb) {
                continue;
            }
            if (!wa || !wb) {
                const one = wa ? a! : b!;
                for (let i = 0; i < 4; i++) {
                    turns[part * 4 + i] = one.turns[part * 4 + i];
                }
                continue;
            }
            slerp(a!.turns, part * 4, b!.turns, part * 4, s, turns, part * 4);
        }
        seek(time);
        const a = solved[begin], b = solved[end], wa = a?.hasShift ? 1 : 0, wb = b?.hasShift ? 1 : 0;
        this.shiftShare = (wa + (wb - wa) * s) * strength;
        for (let i = 0; i < 3; i++) {
            shift[i] = wa && wb ? a!.shift[i] + (b!.shift[i] - a!.shift[i]) * s : wa ? a!.shift[i] : wb ? b!.shift[i] : 0;
        }
        this.way = follow(act!.way, time) * strength;
        this.rise = follow(act!.rise, time);
        this.spin = follow(act!.spin, time) * (Math.PI / 180) * (this.isMirrored ? -1 : 1);
    }
}
const solutions = new WeakMap<Limbs, Map<Act, (readonly (Solved | undefined)[])[]>>();
/** Keys are worked out once for every kind of body. */
function getSolved(limbs: Limbs, act: Act, isMirrored: boolean): readonly (Solved | undefined)[] {
    let known = solutions.get(limbs);
    if (!known) {
        solutions.set(limbs, (known = new Map()));
    }
    let both = known.get(act);
    if (!both) {
        known.set(act, (both = []));
    }
    return both[+isMirrored] ??= act.keys.map(([, key]) => {
        const solved = key ? solve(limbs, key) : undefined;
        return solved && isMirrored ? turnAround(limbs, solved) : solved;
    });
}
function ease(s: number, pace: Pace = "ease"): number {
    switch (pace) {
        case "hit":
            return 1 - (1 - s) * (1 - s);
        case "fall":
            return s * s;
        case "ease":
            return s * s * (3 - 2 * s);
        case "even":
            return s;
    }
}
/** The value of a track, without corners: a curve through its points that never swings further than they go. */
export function follow(track: Track | undefined, time: number): number {
    if (!track?.length) {
        return 0;
    }
    const last = track.length - 1;
    if (time <= track[0][0]) {
        return track[0][1];
    }
    if (time >= track[last][0]) {
        return track[last][1];
    }
    let i = 1;
    while (track[i][0] < time) {
        i++;
    }
    const [t0, a] = track[i - 1], [t1, b] = track[i], span = t1 - t0, s = (time - t0) / span, slope = (b - a) / span;
    const before = i > 1 ? (a - track[i - 2][1]) / (t0 - track[i - 2][0]) : slope, after = i < last ? (track[i + 1][1] - b) / (track[i + 1][0] - t1) : 0;
    const m0 = i > 1 ? soften(before, slope) : slope * 1.5, m1 = soften(slope, after);
    const s2 = s * s, s3 = s2 * s;
    return a * (2 * s3 - 3 * s2 + 1) + m0 * span * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + m1 * span * (s3 - s2);
}
/** The slope between two pieces: flat where the way turns round. */
function soften(a: number, b: number): number {
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}
