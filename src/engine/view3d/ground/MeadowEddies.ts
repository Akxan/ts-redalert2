import { Vector4 } from 'three';
import { airField } from '@/engine/vfx/air/AirField';
import { AirKind, TRAIL_SIZE, type AirSource } from '@/engine/vfx/air/AirSource';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { MOST_EDDIES } from '@/engine/vfx/terrain/paint/landBreeze';
/** Lines for each of them in the shader. */
const LINES = 3;
/** World units away from the middle of the picture that make one count half. */
const FAR = 1800;
/** World units per second below which no blade answers. */
const FAINT = 60;
/** Nobody has to look at more of them. */
const MOST_KEPT = 48;
/** The whirls behind wings are felt on the ground when they are lower than this, in distances between the two. */
const LOW = 1.6;
/** Seconds until a trail has died down, behind a body and behind wings, and share of its speed that a body gives to the air. */
const SECONDS = [1.1, 2.8] as const;
const DRAGGED = 0.4;
/** Half the width of the air that a body drags along, in bodies, and how it gets wider per second. */
const WIDTH = 1.15;
const WIDENING = 1.5;
/** Air above a fire comes in along the ground with this share of the speed at which it rises, felt up to so many radii. */
const DRAFT = 0.37;
const DRAFT_REACH = 5;
/** A jet spreads by this share of its way. It keeps its speed for so many radii of its nozzle. */
const SPREAD = 0.107;
const CORE = 12.4;
interface Eddy {
    rank: number;
    readonly lines: readonly [Vector4, Vector4, Vector4];
}
/**
 * Air that passes low over a meadow, for the shader of the land: behind vehicles, rockets and wings, out of engines, muzzles and
 * launchers, into a fire, and around in a dust devil. Rotors, explosions and the weather have ways of their own.
 */
export class MeadowEddies {
    readonly uniforms = {
        /** For each: from where to where. Speed at both ends and half the width there. Whirls of wings: half their distance and force at both ends. */
        uEddies: { value: Array.from({ length: MOST_EDDIES * LINES }, () => new Vector4()) },
        uEddyCount: { value: 0 },
    };
    private readonly eddies: Eddy[] = [];
    private count = 0;
    private x = 0;
    private z = 0;
    constructor(private readonly ground: GroundModel) { }
    /** @param focus Middle of the picture on the ground */
    update({ x, z }: { readonly x: number; readonly z: number }): void {
        this.count = 0;
        this.x = x;
        this.z = z;
        airField.forEachOf(AirKind.Wake, this.follow);
        airField.forEachOf(AirKind.Jet, this.blow);
        airField.forEachOf(AirKind.Heat, this.draw);
        airField.forEachOf(AirKind.Whirl, this.turn);
        const { eddies, uniforms: { uEddies, uEddyCount } } = this, shown = (uEddyCount.value = Math.min(MOST_EDDIES, this.count));
        for (let i = 0; i < shown; i++) {
            let best = i;
            for (let other = i + 1; this.count > MOST_EDDIES && other < this.count; other++) {
                best = eddies[other].rank > eddies[best].rank ? other : best;
            }
            const eddy = eddies[best];
            eddies[best] = eddies[i];
            eddies[i] = eddy;
            eddy.lines.forEach((line, k) => uEddies.value[i * LINES + k].copy(line));
        }
    }
    /** @param strength World units per second on the ground where it is strongest */
    private take(x: number, z: number, strength: number): readonly [Vector4, Vector4, Vector4] | undefined {
        if (!(strength > FAINT) || this.count >= MOST_KEPT) {
            return undefined;
        }
        const eddy = (this.eddies[this.count++] ??= { rank: 0, lines: [new Vector4(), new Vector4(), new Vector4()] });
        eddy.rank = strength / (1 + ((x - this.x) ** 2 + (z - this.z) ** 2) / (FAR * FAR));
        eddy.lines[2].set(0, 0, 0, 0);
        return eddy.lines;
    }
    /** What something that passes leaves behind it. */
    private readonly follow = ({ trail, count, span, lift, radius, strength, power }: Readonly<AirSource>): void => {
        if (!trail || count < 2) {
            return;
        }
        const last = (count - 1) * TRAIL_SIZE, seconds = SECONDS[span ? 1 : 0];
        const levelOf = (at: number) => trail[at + 1] - trail[at + 4];
        if (!span) {
            const took = Math.max(0.03, trail[last + 3] - trail[3]), wayX = trail[0] - trail[last], wayZ = trail[2] - trail[last + 2], speed = Math.hypot(wayX, wayZ) / took;
            const wideOf = (at: number) => WIDTH * radius * (1 + WIDENING * trail[at + 3]), holdOf = (at: number) => Math.exp(-((levelOf(at) / wideOf(at)) ** 2)) * (1 - trail[at + 3] / seconds) ** 2;
            const near = speed * DRAGGED * power * Math.max(strength, 0.4) * holdOf(0), lines = this.take(trail[0], trail[2], near);
            if (lines) {
                lines[0].set(trail[0], trail[2], trail[last], trail[last + 2]);
                // It runs along with the body, so against the way from its newest place to the oldest one.
                lines[1].set(-near, Math.min(-1, -speed * DRAGGED * power * holdOf(last)), wideOf(0), wideOf(last));
            }
            return;
        }
        // Behind wings: from where the whirls have sunk to the ground.
        const sinking = lift / (2 * Math.PI * span), dropOf = (at: number) => sinking * trail[at + 3], lowest = 0.35 * span;
        const highOf = (at: number) => Math.max(lowest, levelOf(at) - dropOf(at));
        let first = 0;
        while (first < last && highOf(first) > LOW * span) {
            first += TRAIL_SIZE;
        }
        if (first >= last) {
            return;
        }
        const halfOf = (at: number) => span / 2 + Math.max(0, dropOf(at) - Math.max(0, levelOf(at) - lowest));
        const forceOf = (at: number) => (lift / (2 * Math.PI)) * Math.max(0.01, 1 - trail[at + 3] / seconds) * power, high = highOf(first);
        const lines = this.take(trail[first], trail[first + 2], (2 * forceOf(first)) / high);
        if (lines) {
            lines[0].set(trail[first], trail[first + 2], trail[last], trail[last + 2]);
            lines[1].set(0, 0, high, highOf(last));
            lines[2].set(halfOf(first), halfOf(last), forceOf(first), forceOf(last));
        }
    };
    /** Gas that is blown along the ground. */
    private readonly blow = ({ x, y, z, dirX, dirY, dirZ, speed, radius, reach, strength }: Readonly<AirSource>): void => {
        const level = Math.hypot(dirX, dirZ), high = Math.max(0, y - this.ground.groundY(x, z));
        if (level < 0.5) {
            return;
        }
        // It meets the ground where it is as wide as it is high.
        const along = Math.max(radius, (0.8 * high) / (SPREAD - Math.min(0, dirY) / level));
        if (along >= reach * 0.7) {
            return;
        }
        const speedAt = (way: number) => (speed * strength * 0.7) / Math.sqrt(1 + (way / (CORE * radius)) ** 2), end = reach * 0.8;
        const lines = this.take(x + dirX * along, z + dirZ * along, speedAt(along));
        if (lines) {
            lines[0].set(x + dirX * along, z + dirZ * along, x + dirX * end, z + dirZ * end);
            lines[1].set(speedAt(along), speedAt(end), Math.hypot(radius, SPREAD * along) * 1.5, SPREAD * end * 1.5);
        }
    };
    /** A fire draws in air along the ground. */
    private readonly draw = ({ x, z, radius, speed, strength }: Readonly<AirSource>): void => {
        const lines = this.take(x, z, speed * DRAFT * strength);
        if (lines) {
            lines[0].set(x, z, radius, radius * DRAFT_REACH);
            lines[1].set(0, speed * DRAFT * strength, 0, -1);
        }
    };
    private readonly turn = ({ x, z, radius, reach, speed, strength }: Readonly<AirSource>): void => {
        const lines = this.take(x, z, Math.abs(speed) * strength);
        if (lines) {
            lines[0].set(x, z, radius, reach);
            lines[1].set(speed * strength, 0, 0, -1);
        }
    };
}
