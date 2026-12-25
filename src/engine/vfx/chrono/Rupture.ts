import { Vector3 } from "three";
import { Surface } from "../core/GroundModel";
import type { LampSink } from "../core/LampLight";
import { energyHum } from "../energy/energyHum";
import type { AirDust } from "./airDust";
import { clamp01, smooth, TILE, type ChronoContext } from "./ChronoContext";
import type { Rift } from "./Rifts";
const LIGHT = 0x7fc4ff;
const FLASH = 0xd8efff;
/** Seconds in which the ball falls in, opens at the goal, and becomes clear there. */
const COLLAPSE = 0.13;
/** Seconds that the ground stays frozen, and in which the ice melts. The burnt edge stays longer. */
const FROZEN = 5;
const THAW = 17;
const HEALING = 40;
const OPENING = 0.17;
const CLEARING = 0.95;
/** Directions in which grass is laid flat. */
const BLADES = 14;
/** Places around it where water is thrown up. */
const WALL = 9;
/** What happens at one end of a way through time. */
export enum RuptureKind {
    /** The ball grows around things, takes them apart and falls into its middle. */
    Leave = 0,
    /** A spark waits there, then the ball bursts open and lets them out. */
    Arrive = 1
}
/** A hole in time: it opens at a place, is there for a while and closes with a bang. */
export class Rupture {
    /** Where everything goes to, or comes from. */
    readonly heart: Vector3;
    /** 0..1 until the moment of the jump. */
    progress = 0;
    /** Seconds since the jump, below 0 before that. */
    after = -1;
    readonly rift: Rift;
    /** Is anything of it on the screen? */
    isSeen = true;
    /** How much of the ground is frozen, and what is left of its burnt edge: above 0.72 that still glows. */
    frost = 0;
    edge = 0;
    private flash = 0;
    private readonly isWet: boolean;
    /**
     * @param ticks Of the match until the jump
     * @param force 1 = the chronosphere, a single thing much less
     */
    constructor(private readonly ctx: ChronoContext, private readonly dust: AirDust, readonly kind: RuptureKind, readonly x: number, readonly y: number, readonly z: number,
        readonly radius: number, private readonly ticks: number, readonly force: number) {
        this.heart = new Vector3(x, y + radius * 0.3, z);
        this.isWet = ctx.ground.surfaceAt(x, z, y) === Surface.Water;
        if (force > 0.6 && kind === RuptureKind.Leave) {
            ctx.signals.energy.emit({ x, y, z, noise: "riftOpen", strength: 1 });
        }
        this.rift = { x, y: y + radius * 0.1, z, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: ctx.random.range(0, 40) };
    }
    /** The ball is gone. */
    get isClosed(): boolean {
        return this.after > (this.kind === RuptureKind.Leave ? COLLAPSE : CLEARING);
    }
    /** And its traces as well. */
    get isOver(): boolean {
        return this.isClosed && this.frost <= 0 && this.edge <= 0;
    }
    /** The match has moved the things: the bang comes at the same moment. */
    jump(): void {
        if (this.after >= 0) {
            return;
        }
        const { ctx, dust, x, y, z, radius, force, kind } = this;
        this.after = 0;
        this.progress = 1;
        this.flash = this.edge = 1;
        if (!this.isSeen) {
            return;
        }
        dust.burst(x, y, z, radius, force);
        const isLeaving = kind === RuptureKind.Leave;
        ctx.signals.energy.emit({ x, y, z, noise: force > 0.6 ? isLeaving ? "riftClap" : "riftBurst" : isLeaving ? "timeJump" : "timeLand", strength: force > 0.6 ? 1 : 0.6 + force });
        if (this.isWet) {
            // Where something was there is a hole in the water now, and what arrives pushes the water aside.
            const { random } = ctx, height = (isLeaving ? -46 : 60) * force;
            ctx.signals.ripple.emit({ x, z, radius: radius * 0.4, height });
            // A ragged wall of white water around it.
            for (let i = 0; i < WALL; i++) {
                const angle = (i + random.next()) / WALL * Math.PI * 2, far = radius * random.range(0.78, 0.95);
                ctx.signals.ripple.emit({ x: x + Math.cos(angle) * far, z: z + Math.sin(angle) * far, radius: radius * random.range(0.12, 0.2), height: height * random.range(0.35, 0.6) });
            }
            ctx.signals.splash.emit({ x, y, z, size: 1 + 2.4 * force });
        }
        // The air rushes in to a place that is empty, and away from one that is full. The grass lies as it was blown.
        for (let i = 0; i < BLADES * Math.min(1, 0.4 + force); i++) {
            const angle = (i + 0.5) / BLADES * Math.PI * 2, far = radius * 1.12;
            ctx.models.flatten(x + Math.cos(angle) * far, z - Math.sin(angle) * far, angle + (isLeaving ? Math.PI : 0), radius * 0.42, radius * 0.28);
        }
        // Vehicles rock on their springs, leaves and snow come down, wires swing.
        ctx.signals.gust.emit({ x, y, z, power: (isLeaving ? 1.3 : 2.4) * force, kind: "electric" });
        if (force > 0.5) {
            // Birds fly up, lamps flicker.
            ctx.signals.shock.emit({ x, y, z, strength: 0.8 * force });
            ctx.signals.surge.emit({ x, z, radius: 6 * TILE, seconds: 0.7 });
        }
    }
    /** @param ticks Of the match that have passed */
    update(dt: number, ticks: number): void {
        const { ctx, dust, x, y, z, radius } = this;
        this.isSeen = ctx.view.contains(x, y, z, radius * 1.5);
        this.flash *= Math.exp(-dt * 9);
        if (this.after >= 0) {
            this.after += dt;
        }
        else {
            // It never gets there by itself, the match says when.
            this.progress = Math.min(0.995, this.progress + ticks / Math.max(1, this.ticks));
        }
        if (this.kind === RuptureKind.Leave) {
            this.closeIn();
        }
        else {
            this.openUp();
        }
        if (this.after < 0 && this.force > 0.6 && this.isSeen) {
            energyHum.add("riftField", x, y, z, this.kind === RuptureKind.Leave ? 0.4 + 0.8 * this.progress : 0.12 + 0.3 * this.progress, 0.9 + 0.35 * this.progress * this.progress);
        }
        this.freeze(dt);
        if (this.isSeen && dt > 0) {
            const pull = this.after >= 0 ? 0 : this.kind === RuptureKind.Leave ? smooth(0.06, 0.8, this.progress) : this.progress * 0.25;
            if (pull > 0) {
                dust.draw(x, y, z, radius, pull, dt);
            }
            if (this.frost > 0.2) {
                dust.chill(x, y, z, radius * this.frost, dt);
            }
        }
    }
    private freeze(dt: number): void {
        const { after, kind, progress, ctx: { weather } } = this;
        if (this.isWet) {
            this.frost = this.edge = 0;
            return;
        }
        if (after < 0) {
            this.frost = kind === RuptureKind.Leave ? smooth(0.12, 0.95, progress) : 0;
            return;
        }
        const warmth = 1 + 1.5 * weather.rain;
        this.frost = after < FROZEN ? kind === RuptureKind.Leave ? 1 : smooth(0, 0.4, after) : Math.max(0, this.frost - dt / THAW * warmth);
        // What glows goes out at once, what is burnt heals slowly.
        this.edge = Math.max(0, this.edge - dt * (this.edge > 0.72 ? 0.28 / 1.4 : 0.72 / HEALING));
    }
    light(lamps: LampSink): void {
        const { rift: { x, z, radius, light }, y, flash, force } = this;
        if (!this.isSeen) {
            return;
        }
        if (flash > 0.02) {
            lamps.add(x, y + this.radius * 0.45, z, this.radius * 4.2, FLASH, 2.1 * flash * (0.5 + 0.5 * force));
        }
        if (radius > 1) {
            lamps.add(x, y + this.radius * 0.5, z, 160 + this.radius * 2.1, LIGHT, 0.25 + 0.75 * light);
        }
    }
    /** The ball that leaves: it springs open, turns faster and faster, and falls into its middle. */
    private closeIn(): void {
        const { rift, progress: p, after, radius } = this;
        const open = clamp01(p / 0.15), spring = 1 + 2.2 * Math.pow(open - 1, 3) + 1.2 * Math.pow(open - 1, 2), close = smooth(0.84, 1, p);
        const falls = after < 0 ? 0 : clamp01(after / COLLAPSE);
        rift.radius = radius * spring * (1 - 0.74 * close * close) * (1 - falls);
        rift.bend = 0.34 * open - 0.3 * smooth(0.3, 0.9, p) - 0.85 * close;
        rift.whirl = 0.5 * smooth(0.45, 0.9, p) + 4 * close;
        rift.light = 0.04 + 0.16 * p * p + 0.75 * close;
        rift.fog = 0.14 * open + 0.2 * p + 0.3 * close;
        rift.hull = 0.6 + 0.35 * close + 0.35 * (1 - open);
        rift.arcs = 0.5 + 0.5 * smooth(0.1, 0.55, p);
    }
    /** The ball that arrives: a spark that trembles, a burst, and then the air in it becomes clear. */
    private openUp(): void {
        const { rift, progress: p, after, radius } = this;
        if (after < 0) {
            const tremble = Math.sin(p * 47) * Math.sin(p * 29 + 1);
            rift.radius = radius * (0.05 + 0.15 * smooth(0, 0.9, p)) * (1 + 0.16 * tremble);
            rift.y = this.y + radius * 0.1 + radius * 0.16 * (1 - p);
            rift.bend = 1.2;
            rift.whirl = 2.4 * p;
            rift.light = 0.35 + 0.4 * p;
            rift.fog = 0.5;
            rift.hull = 0.8;
            rift.arcs = 0.8;
            return;
        }
        const open = clamp01(after / OPENING), wide = 1 - Math.pow(1 - open, 3), clear = smooth(0.22, 1, after / CLEARING);
        rift.y = this.y + radius * 0.1;
        rift.radius = radius * (0.2 + 0.8 * wide + 0.07 * clear);
        rift.bend = 0.3 * (1 - clear) + 0.8 * (1 - wide);
        rift.whirl = 3 * (1 - wide) + 0.25 * (1 - clear);
        rift.light = Math.max(1 - open, 0.2 * (1 - clear));
        rift.fog = 0.45 * (1 - clear);
        rift.hull = (0.95 - 0.35 * open) * (1 - clear);
        rift.arcs = 1 - clear;
    }
}
