import { Vector4 } from 'three';
import { airField } from '@/engine/vfx/air/AirField';
import { AirKind, TRAIL_SIZE, type AirSource } from '@/engine/vfx/air/AirSource';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { MOST_EDDIES } from '@/engine/vfx/terrain/paint/landBreeze';
/** Lines for each of them in the shader. */
const LINES = 3;
/** World units away from the middle of the picture that make one count half. */
const FAR = 1800;
/** World units per second below which no blade answers. From twice as much on it does so in full. */
const FAINT = 60;
/** Seconds in which one that gets or loses its place in the shader comes and goes, and how much more another one has to count to take its place. */
const COMING = 0.3;
const GOING = 0.3;
const HOLD = 1.35;
/** One that has just begun grows by itself, for so many seconds. */
const YOUNG = 0.1;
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
    source: Readonly<AirSource>;
    rank: number;
    /** 0 to 1, less than 1 for the weakest ones. */
    ease: number;
    readonly lines: readonly [Vector4, Vector4, Vector4];
}
/** One of the few that the shader sees. */
interface Place {
    source?: Readonly<AirSource>;
    /** How much of it is felt, 0 to 1. */
    share: number;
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
    private readonly places: readonly Place[] = Array.from({ length: MOST_EDDIES }, () => ({ share: 0 }));
    private count = 0;
    private x = 0;
    private z = 0;
    constructor(private readonly ground: GroundModel) { }
    /** @param focus Middle of the picture on the ground, @param dt Seconds since the last frame */
    update({ x, z }: { readonly x: number; readonly z: number }, dt: number): void {
        this.count = 0;
        this.x = x;
        this.z = z;
        airField.forEachOf(AirKind.Wake, this.follow);
        airField.forEachOf(AirKind.Jet, this.blow);
        airField.forEachOf(AirKind.Heat, this.draw);
        airField.forEachOf(AirKind.Whirl, this.turn);
        const { eddies, places } = this, wanted = Math.min(MOST_EDDIES, this.count);
        for (let i = 0; i < wanted; i++) {
            let best = i;
            for (let other = i + 1; this.count > MOST_EDDIES && other < this.count; other++) {
                best = eddies[other].rank > eddies[best].rank ? other : best;
            }
            const eddy = eddies[best];
            eddies[best] = eddies[i];
            eddies[i] = eddy;
        }
        // The grass around a fire would jump if it lost its place to a shot and got it back, so everything comes and goes softly.
        for (const place of places) {
            const at = this.find(place.source);
            place.share = at < 0 ? 0 : at < wanted ? Math.min(1, place.share + dt / COMING) : place.share - dt / GOING;
            if (place.share <= 0) {
                place.source = undefined;
            }
        }
        for (let i = 0; i < wanted; i++) {
            const { source } = eddies[i], free = this.placeOf(source) ? undefined : this.placeOf(undefined);
            if (free) {
                free.source = source;
                free.share = Math.max(0.01, 1 - source.age / YOUNG);
            }
        }
        this.write();
    }
    private write(): void {
        const { eddies, places, uniforms: { uEddies: { value }, uEddyCount } } = this;
        uEddyCount.value = 0;
        for (const { source, share } of places) {
            if (source) {
                const { lines: [way, blow, roll], ease } = eddies[this.find(source)], force = share * ease, at = uEddyCount.value++ * LINES;
                value[at].copy(way);
                value[at + 1].set(blow.x * force, blow.y * force, blow.z, blow.w);
                value[at + 2].set(roll.x, roll.y, roll.z * force, roll.w * force);
            }
        }
    }
    /** @param source None for a free place */
    private placeOf(source: Readonly<AirSource> | undefined): Place | undefined {
        for (const place of this.places) {
            if (place.source === source) {
                return place;
            }
        }
        return undefined;
    }
    private find(source?: Readonly<AirSource>): number {
        for (let i = 0; source && i < this.count; i++) {
            if (this.eddies[i].source === source) {
                return i;
            }
        }
        return -1;
    }
    /** @param strength World units per second on the ground where it is strongest */
    private take(source: Readonly<AirSource>, x: number, z: number, strength: number): readonly [Vector4, Vector4, Vector4] | undefined {
        if (!(strength > FAINT)) {
            return undefined;
        }
        const eddy = (this.eddies[this.count++] ??= { source, rank: 0, ease: 0, lines: [new Vector4(), new Vector4(), new Vector4()] });
        eddy.source = source;
        eddy.rank = (strength / (1 + ((x - this.x) ** 2 + (z - this.z) ** 2) / (FAR * FAR))) * (this.placeOf(source) ? HOLD : 1);
        // Never quite 0: the shader divides one end by the other.
        eddy.ease = Math.min(1, Math.max(0.02, strength / FAINT - 1));
        eddy.lines[2].set(0, 0, 0, 0);
        return eddy.lines;
    }
    /** What something that passes leaves behind it. */
    private readonly follow = (source: Readonly<AirSource>): void => {
        const { trail, count, span, lift, radius, strength, power } = source;
        if (!trail || count < 2) {
            return;
        }
        const last = (count - 1) * TRAIL_SIZE, seconds = SECONDS[span ? 1 : 0];
        const levelOf = (at: number) => trail[at + 1] - trail[at + 4];
        if (!span) {
            const took = Math.max(0.03, trail[last + 3] - trail[3]), wayX = trail[0] - trail[last], wayZ = trail[2] - trail[last + 2], speed = Math.hypot(wayX, wayZ) / took;
            const wideOf = (at: number) => WIDTH * radius * (1 + WIDENING * trail[at + 3]), holdOf = (at: number) => Math.exp(-((levelOf(at) / wideOf(at)) ** 2)) * (1 - trail[at + 3] / seconds) ** 2;
            const near = speed * DRAGGED * power * Math.max(strength, 0.4) * holdOf(0), lines = this.take(source, trail[0], trail[2], near);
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
        const lines = this.take(source, trail[first], trail[first + 2], (2 * forceOf(first)) / high);
        if (lines) {
            lines[0].set(trail[first], trail[first + 2], trail[last], trail[last + 2]);
            lines[1].set(0, 0, high, highOf(last));
            lines[2].set(halfOf(first), halfOf(last), forceOf(first), forceOf(last));
        }
    };
    /** Gas that is blown along the ground. */
    private readonly blow = (source: Readonly<AirSource>): void => {
        const { x, y, z, dirX, dirY, dirZ, speed, radius, reach, strength } = source;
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
        const lines = this.take(source, x + dirX * along, z + dirZ * along, speedAt(along));
        if (lines) {
            lines[0].set(x + dirX * along, z + dirZ * along, x + dirX * end, z + dirZ * end);
            lines[1].set(speedAt(along), speedAt(end), Math.hypot(radius, SPREAD * along) * 1.5, SPREAD * end * 1.5);
        }
    };
    /** A fire draws in air along the ground. */
    private readonly draw = (source: Readonly<AirSource>): void => {
        const { x, z, radius, speed, strength } = source;
        const lines = this.take(source, x, z, speed * DRAFT * strength);
        if (lines) {
            lines[0].set(x, z, radius, radius * DRAFT_REACH);
            lines[1].set(0, speed * DRAFT * strength, 0, -1);
        }
    };
    private readonly turn = (source: Readonly<AirSource>): void => {
        const { x, z, radius, reach, speed, strength } = source;
        const lines = this.take(source, x, z, Math.abs(speed) * strength);
        if (lines) {
            lines[0].set(x, z, radius, reach);
            lines[1].set(speed * strength, 0, 0, -1);
        }
    };
}
