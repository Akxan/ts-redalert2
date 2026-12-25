import type { AnimDef, ClipDef, ModelDef } from './ModelPack';
const FULL_TURN = Math.PI * 2;
/** Parts that one does not see before something happens: the sandbags of soldiers who have moved in. */
const HIDDEN = /^garrison$/;
/** Share of the construction in which one piece comes up. */
const SHORTEST_RISE = 0.18;
const LONGEST_RISE = 0.4;
/** How a model is at rest, the same for all of its figures: no turns, and which parts one sees. */
interface Rest {
    readonly turns: Float32Array;
    readonly shown: Uint8Array;
}
const rests = new WeakMap<ModelDef, Rest>();
/** What moves the parts of a figure on their own. */
export interface PoseClock {
    /** Seconds since the beginning of the match. */
    time: number;
    /** World units driven, for tracks and wheels. Of both sides where they differ. */
    way: number;
    wayLeft?: number;
    wayRight?: number;
    /** Seconds of a clock that an animation has of its own, by its name. What does not run stays where its clock has stopped then. */
    timeOf?(name: string): number;
}
/** Where the parts of one figure are. Set the movements, then `compute()` makes the matrices for the graphics card. */
export class Pose {
    /** Rows of a 3 x 4 matrix per part. */
    readonly matrices: Float32Array;
    /** Changes the movements just before every `compute()`: what is broken does not follow them. */
    strain?: (pose: Pose) => void;
    /** Set after `compute()`, cleared when the matrices are uploaded. */
    needsUpload = true;
    private readonly count: number;
    private readonly turns: Float32Array;
    private readonly shifts: Float32Array;
    /** Height of every part as a share of its real one. */
    private readonly heights: Float32Array;
    private readonly shown: Uint8Array;
    private readonly rest: Rest;
    private readonly anims: [string, AnimDef][];
    private kept?: { turns: Float32Array; shifts: Float32Array };
    private ownBearing?: { turns: Float32Array; shift: Float32Array };
    constructor(private readonly def: ModelDef) {
        this.count = def.parts.length;
        this.anims = Object.entries(def.anims ?? {});
        this.matrices = new Float32Array(this.count * 12);
        this.turns = new Float32Array(this.count * 4);
        this.shifts = new Float32Array(this.count * 3);
        this.heights = new Float32Array(this.count);
        this.shown = new Uint8Array(this.count);
        this.rest = this.findRest();
        this.reset();
        this.compute();
    }
    /** Everything at rest and visible, apart from what is hidden until it is needed. Of parts that show one after the other only the first one. */
    reset(): void {
        this.turns.set(this.rest.turns);
        this.shown.set(this.rest.shown);
        this.shifts.fill(0);
        this.heights.fill(1);
    }
    /** Turns of all parts and the shift of the first one, for whoever wants to change them between a movement and `compute()`. */
    get bearing(): { readonly turns: Float32Array; readonly shift: Float32Array } {
        return this.ownBearing ??= { turns: this.turns, shift: this.shifts.subarray(0, 3) };
    }
    part(name: string): number {
        return this.def.parts.findIndex((part) => part.name === name);
    }
    /** Turns a part around an axis through its pivot. The axis has unit length, positive is counter-clockwise seen from its tip. */
    turn(part: number, x: number, y: number, z: number, angle: number): void {
        const sin = Math.sin(angle / 2), at = part * 4;
        this.turns[at] = x * sin;
        this.turns[at + 1] = y * sin;
        this.turns[at + 2] = z * sin;
        this.turns[at + 3] = Math.cos(angle / 2);
    }
    shift(part: number, x: number, y: number, z: number): void {
        const at = part * 3;
        this.shifts[at] = x;
        this.shifts[at + 1] = y;
        this.shifts[at + 2] = z;
    }
    /** Lets a heap get lower: what is under its pivot rises, what is above it sinks. @param share 1 = as it was built */
    flatten(part: number, share: number): void {
        this.heights[part] = share;
    }
    show(part: number, isShown: boolean): void {
        this.shown[part] = isShown ? 1 : 0;
    }
    /**
     * Plays the own animations of the model.
     * @param isRunning Leave out what stands still. Things that only show while they run, such as sparks, vanish then.
     */
    animate(clock: PoseClock, isRunning?: (name: string) => boolean): void {
        for (const [name, anim] of this.anims) {
            const isLamp = anim.kind === 'frames' || anim.kind === 'blink';
            if (!isRunning || isRunning(name) || clock.timeOf && !isLamp) {
                this.step(name, anim, clock, clock.timeOf ? clock.timeOf(name) : clock.time);
            }
            else if (anim.kind === 'frames') {
                anim.parts.forEach((part) => this.show(part, false));
            }
            else if (anim.kind === 'blink') {
                this.show(anim.part, false);
            }
        }
    }
    /** Shows one picture of an animation of the kind `frames`. */
    choose(name: string, number: number): void {
        const anim = this.def.anims?.[name];
        if (anim?.kind === 'frames') {
            this.showOne(anim.parts, number);
        }
    }
    /** Moves a sliding part (door, lift, load) to a place on its way, 0 = as it was built, 1 = at the end. */
    slide(name: string, share: number): void {
        const anim = this.def.anims?.[name];
        if (anim?.kind === 'slide') {
            this.shift(anim.part, anim.way[0] * share, anim.way[1] * share, anim.way[2] * share);
        }
    }
    /**
     * Lets the pieces of a structure grow out of the ground one after the other.
     * @param tops Height of every part above the ground
     * @param share Share of the construction that is done
     */
    raise(tops: Float32Array, share: number): void {
        const { parts } = this.def;
        for (let i = 0; i < this.count; i++) {
            const { rise, parent } = parts[i];
            if (rise !== undefined || parent < 0) {
                const begin = Math.min(rise ?? 0, 1 - SHORTEST_RISE), length = Math.max(SHORTEST_RISE, Math.min(LONGEST_RISE, 1 - begin));
                const done = Math.min(1, Math.max(0, (share - begin) / length));
                this.shift(i, 0, (done * done * (3 - 2 * done) - 1) * (tops[i] + 8), 0);
            }
        }
    }
    /**
     * Turns the first part around a point above its origin and lifts it. Some of the parts that hang on it stay where they are, such as the
     * wheels below a body that rocks on its springs. The first part must not be turned yet.
     * @param resting Numbers of these parts, (x, y, z, w) the turn, `height` of the point
     */
    rock(resting: readonly number[], x: number, y: number, z: number, w: number, height: number, lift: number): void {
        const { turns, shifts, def: { parts } } = this, { pivot } = parts[0];
        const fromX = pivot[0] + shifts[0], fromY = pivot[1] + shifts[1] - height, fromZ = pivot[2] + shifts[2];
        const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w);
        const d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w);
        const g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), k = 1 - 2 * (x * x + y * y);
        const wayX = fromX - (a * fromX + b * fromY + c * fromZ), wayY = fromY - (d * fromX + e * fromY + f * fromZ) - lift;
        const wayZ = fromZ - (g * fromX + h * fromY + k * fromZ);
        turns[0] = x;
        turns[1] = y;
        turns[2] = z;
        turns[3] = w;
        shifts[0] -= wayX;
        shifts[1] -= wayY;
        shifts[2] -= wayZ;
        for (let i = 0; i < resting.length; i++) {
            const part = resting[i], q = part * 4, at = part * 3, { pivot: own } = parts[part];
            const px = own[0] + shifts[at] + wayX, py = own[1] + shifts[at + 1] + wayY, pz = own[2] + shifts[at + 2] + wayZ;
            shifts[at] = a * px + d * py + g * pz - own[0];
            shifts[at + 1] = b * px + e * py + h * pz - own[1];
            shifts[at + 2] = c * px + f * py + k * pz - own[2];
            const tx = turns[q], ty = turns[q + 1], tz = turns[q + 2], tw = turns[q + 3];
            turns[q] = w * tx - x * tw - y * tz + z * ty;
            turns[q + 1] = w * ty - y * tw - z * tx + x * tz;
            turns[q + 2] = w * tz - z * tw - x * ty + y * tx;
            turns[q + 3] = w * tw + x * tx + y * ty + z * tz;
        }
    }
    /** @param at Number of the pose within the clip. Between two of them the body moves on smoothly. */
    playClip(clip: ClipDef, at: number): void {
        const { frames, loop } = clip, count = frames.length;
        const place = loop ? ((at % count) + count) % count : Math.min(count - 1, Math.max(0, at));
        const first = Math.floor(place), share = place - first;
        const from = frames[first], to = frames[loop ? (first + 1) % count : Math.min(count - 1, first + 1)];
        const { turns } = this, moved = this.countMoved(from);
        for (let i = 0; i < moved; i++) {
            const a = 3 + i * 4;
            mixTurns(from, a, to, a, share, turns, i * 4);
            if (this.def.parts[i].parent < 0) {
                this.shift(i, mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share));
            }
        }
    }
    /** Mixes a pose of a clip into what the body does. @param weight 0 = nothing of it, 1 = nothing else */
    mix(frame: ClipDef['frames'][number], weight: number): void {
        const { turns, shifts, def: { parts } } = this, moved = this.countMoved(frame);
        for (let i = 0; i < moved; i++) {
            mixTurns(turns, i * 4, frame, 3 + i * 4, weight, turns, i * 4);
            if (parts[i].parent < 0) {
                this.shift(i, mix(shifts[i * 3], frame[0], weight), mix(shifts[i * 3 + 1], frame[1], weight), mix(shifts[i * 3 + 2], frame[2], weight));
            }
        }
    }
    /** Remembers how the body stands now, to go on smoothly from there with `blend()`. */
    keep(): void {
        this.kept ??= { turns: new Float32Array(this.turns.length), shifts: new Float32Array(this.shifts.length) };
        this.kept.turns.set(this.turns);
        this.kept.shifts.set(this.shifts);
    }
    /** @param share 0 = as it was remembered, 1 = as it is set now */
    blend(share: number): void {
        const { kept, turns, shifts } = this;
        if (!kept || share >= 1) {
            return;
        }
        for (let q = 0; q < turns.length; q += 4) {
            mixTurns(kept.turns, q, turns, q, share, turns, q);
        }
        for (let i = 0; i < shifts.length; i++) {
            shifts[i] = mix(kept.shifts[i], shifts[i], share);
        }
    }
    compute(): void {
        this.strain?.(this);
        const { parts } = this.def, { matrices: m, turns, shifts, heights, shown } = this;
        for (let i = 0; i < this.count; i++) {
            const { parent, pivot } = parts[i], q = i * 4, at = i * 12;
            if (!shown[i] || (parent >= 0 && !this.isShown(parent))) {
                m.fill(0, at, at + 12);
                continue;
            }
            const x = turns[q], y = turns[q + 1], z = turns[q + 2], w = turns[q + 3], height = heights[i];
            const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w) * height, c = 2 * (x * z + y * w);
            const d = 2 * (x * y + z * w), e = (1 - 2 * (x * x + z * z)) * height, f = 2 * (y * z - x * w);
            const g = 2 * (x * z - y * w), h = 2 * (y * z + x * w) * height, k = 1 - 2 * (x * x + y * y);
            const tx = pivot[0] + shifts[i * 3], ty = pivot[1] + shifts[i * 3 + 1], tz = pivot[2] + shifts[i * 3 + 2];
            if (parent < 0) {
                m[at] = a; m[at + 1] = b; m[at + 2] = c; m[at + 3] = tx;
                m[at + 4] = d; m[at + 5] = e; m[at + 6] = f; m[at + 7] = ty;
                m[at + 8] = g; m[at + 9] = h; m[at + 10] = k; m[at + 11] = tz;
                continue;
            }
            for (let row = 0; row < 3; row++) {
                const p = parent * 12 + row * 4, o = at + row * 4;
                const p0 = m[p], p1 = m[p + 1], p2 = m[p + 2];
                m[o] = p0 * a + p1 * d + p2 * g;
                m[o + 1] = p0 * b + p1 * e + p2 * h;
                m[o + 2] = p0 * c + p1 * f + p2 * k;
                m[o + 3] = p0 * tx + p1 * ty + p2 * tz + m[p + 3];
            }
        }
        this.needsUpload = true;
    }
    /** Was the part there at the last `compute()`, with everything it hangs on? */
    isShown(part: number): boolean {
        const m = this.matrices, i = part * 12;
        return !!(m[i] || m[i + 1] || m[i + 2]);
    }
    /** Where a point of the model is now, relative to its origin, before the turn of the whole figure. */
    locate(part: number, at: readonly number[], target: { x: number; y: number; z: number }): void {
        const m = this.matrices, i = part * 12;
        target.x = m[i] * at[0] + m[i + 1] * at[1] + m[i + 2] * at[2] + m[i + 3];
        target.y = m[i + 4] * at[0] + m[i + 5] * at[1] + m[i + 6] * at[2] + m[i + 7];
        target.z = m[i + 8] * at[0] + m[i + 9] * at[1] + m[i + 10] * at[2] + m[i + 11];
    }
    private step(name: string, anim: AnimDef, { way, wayLeft = way, wayRight = way }: PoseClock, time: number): void {
        switch (anim.kind) {
            case 'frames':
                this.showOne(anim.parts, Math.floor((time / anim.seconds) * anim.parts.length));
                break;
            case 'tread': {
                const driven = name.endsWith('L') ? wayLeft : name.endsWith('R') ? wayRight : way;
                this.showOne(anim.parts, Math.floor(driven / anim.way));
                break;
            }
            case 'spin':
                this.turnOn(anim.part, anim.axis, (time * anim.turnsPerSecond % 1) * FULL_TURN);
                break;
            case 'swing':
                this.turnOn(anim.part, anim.axis, anim.angle * Math.sin((time / anim.seconds) * FULL_TURN));
                break;
            case 'slide': {
                const share = 0.5 - 0.5 * Math.cos((time / anim.seconds) * FULL_TURN);
                this.shift(anim.part, anim.way[0] * share, anim.way[1] * share, anim.way[2] * share);
                break;
            }
            case 'blink':
                this.show(anim.part, (time / anim.seconds + (anim.offset ?? 0)) % 1 < anim.on);
                break;
            case 'belt': {
                const driven = name.endsWith('L') ? wayLeft : name.endsWith('R') ? wayRight : way, rounds = driven / anim.way, share = rounds - Math.floor(rounds);
                const { parts, moves } = anim;
                for (let i = 0; i < parts.length; i++) {
                    const move = moves[i];
                    this.shift(parts[i], move[0] * share, move[1] * share, move[2] * share);
                    // Most of the links lie or hang straight.
                    if (move[3]) {
                        this.turn(parts[i], 0, 0, -1, move[3] * share);
                    }
                }
                break;
            }
            case 'wheel': {
                const driven = name.endsWith('L') ? wayLeft : name.endsWith('R') ? wayRight : way;
                const half = (driven / anim.radius) % FULL_TURN / 2, sin = Math.sin(half), cos = Math.cos(half), { parts } = anim, { turns } = this;
                for (let i = 0; i < parts.length; i++) {
                    const at = parts[i] * 4;
                    turns[at] = turns[at + 1] = 0;
                    turns[at + 2] = -sin;
                    turns[at + 3] = cos;
                }
                break;
            }
        }
    }
    private findRest(): Rest {
        const known = rests.get(this.def);
        if (known) {
            return known;
        }
        this.turns.fill(0);
        for (let i = 0; i < this.count; i++) {
            this.turns[i * 4 + 3] = 1;
            this.show(i, !HIDDEN.test(this.def.parts[i].name));
        }
        for (const [, anim] of this.anims) {
            if (anim.kind === 'frames' || anim.kind === 'tread') {
                this.showOne(anim.parts, 0);
            }
        }
        const rest = { turns: this.turns.slice(), shown: this.shown.slice() };
        rests.set(this.def, rest);
        return rest;
    }
    /** Turns a part from where it is already: a crane can have one movement for its work and another one for its rest. */
    private turnOn(part: number, axis: readonly [number, number, number], angle: number): void {
        const { turns } = this, at = part * 4, [ax, ay, az] = axis, sin = Math.sin(angle / 2) / (Math.hypot(ax, ay, az) || 1);
        const x = ax * sin, y = ay * sin, z = az * sin, w = Math.cos(angle / 2);
        const fromX = turns[at], fromY = turns[at + 1], fromZ = turns[at + 2], fromW = turns[at + 3];
        turns[at] = fromW * x + fromX * w + fromY * z - fromZ * y;
        turns[at + 1] = fromW * y - fromX * z + fromY * w + fromZ * x;
        turns[at + 2] = fromW * z + fromX * y - fromY * x + fromZ * w;
        turns[at + 3] = fromW * w - fromX * x - fromY * y - fromZ * z;
    }
    /** Parts that a movement knows. Ears and hems, which were made parts of their own after it, are not among them. */
    private countMoved(frame: ClipDef['frames'][number]): number {
        return Math.min(this.count, Math.floor((frame.length - 3) / 4));
    }
    private showOne(parts: readonly number[], number: number): void {
        const chosen = ((number % parts.length) + parts.length) % parts.length;
        for (let i = 0; i < parts.length; i++) {
            this.shown[parts[i]] = i === chosen ? 1 : 0;
        }
    }
}
/** Writes the turn between two others to `target`, the short way round. All of them quaternions. */
function mixTurns(from: ArrayLike<number>, a: number, to: ArrayLike<number>, b: number, share: number, target: Float32Array, q: number): void {
    const near = from[a] * to[b] + from[a + 1] * to[b + 1] + from[a + 2] * to[b + 2] + from[a + 3] * to[b + 3] < 0 ? -share : share;
    const x = from[a] * (1 - share) + to[b] * near, y = from[a + 1] * (1 - share) + to[b + 1] * near;
    const z = from[a + 2] * (1 - share) + to[b + 2] * near, w = from[a + 3] * (1 - share) + to[b + 3] * near;
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    target[q] = x * scale;
    target[q + 1] = y * scale;
    target[q + 2] = z * scale;
    target[q + 3] = w * scale;
}
function mix(from: number, to: number, share: number): number {
    return from + (to - from) * share;
}
