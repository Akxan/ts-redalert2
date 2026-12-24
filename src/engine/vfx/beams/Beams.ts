import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Rifts, type Rift } from "../chrono/Rifts";
import type { LampBatches, LampSink } from "../core/LampLight";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { DeepLamps } from "../glow/DeepLamps";
import { GlowStrokes } from "../glow/GlowStrokes";
import { SurfaceMarks } from "../marks/SurfaceMarks";
import { Waves } from "../waves/Waves";
/** Lines of light by quality level, from Auto to Ultra. */
const STROKES = [0, 700, 1300, 2400, 3600, 4800];
const MARKS = 48;
const MOST_ACTS = 72;
/** Something that shines for a while and is drawn anew in every frame. */
export interface BeamAct {
    /** Moves on by `dt` seconds and draws itself. Returns false when it is over. */
    play(beams: Beams, dt: number): boolean;
    /** Its light on everything around it. */
    shine?(lamps: LampSink): void;
}
/** Whether beams are made of light in the air right now. Projectiles bring flat lines of their own if not. */
export const beamView = { isOn: false };
const crawl: Rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 0 };
interface Lamp {
    x: number;
    y: number;
    z: number;
    reach: number;
    color: number;
    strength: number;
}
/** What beams, bolts and charges are drawn with in the 3D view: light in the air, on the ground and on hulls. Nothing is there in the classic view. */
export class Beams {
    strokes?: GlowStrokes;
    marks?: SurfaceMarks;
    waves?: Waves;
    /** Goes up 15 times a second. */
    beat = 0;
    private arcs?: Rifts;
    private lenses?: Rifts;
    private stage?: typeof viewFrame.stage;
    private readonly acts: BeamAct[] = [];
    private readonly lamps: Lamp[] = [];
    private lampCount = 0;
    private readonly deep = new DeepLamps();
    constructor(readonly ctx: VfxContext) {
        (ctx as VfxContext & { lamps: LampBatches }).lamps.add({ light: (lamps: LampSink) => this.shine(lamps) } as never);
    }
    /** The 3D view draws, and this takes part in it. */
    get isOn(): boolean {
        return !!this.strokes;
    }
    /** 0.3 on the weakest devices to 1. */
    get detail(): number {
        return Math.min(1, 0.1 + this.ctx.quality.tier * 0.225);
    }
    /** The oldest one makes room when there are too many. */
    add(act: BeamAct): void {
        if (this.isOn) {
            if (this.acts.length >= MOST_ACTS) {
                this.acts.shift();
            }
            this.acts.push(act);
        }
    }
    begin(time: number): void {
        const { stage, surfaces } = viewFrame;
        if (stage !== this.stage) {
            this.drop();
            this.stage = stage;
        }
        this.lampCount = 0;
        this.beat = Math.floor(time * 15);
        if (!stage || !surfaces) {
            return;
        }
        if (!this.strokes) {
            const { tier } = this.ctx.quality;
            this.strokes = new GlowStrokes(stage, surfaces, STROKES[tier] || 1300);
            this.marks = tier >= EffectsQuality.Low ? new SurfaceMarks(stage, surfaces, MARKS) : undefined;
            this.waves = new Waves(stage, surfaces);
            this.arcs = new Rifts(surfaces, stage.uniforms.uTime, false);
            stage.late.add(this.arcs.mesh);
            // The picture is copied for it, which costs too much on weak devices.
            this.lenses = tier >= EffectsQuality.Medium ? new Rifts(surfaces, stage.uniforms.uTime, true) : undefined;
            if (this.lenses) {
                stage.late.add(this.lenses.mesh);
            }
            stage.prepareShaders();
            beamView.isOn = true;
        }
        this.strokes.begin();
        this.marks?.begin();
        this.waves!.begin();
        this.arcs!.begin();
        this.lenses?.begin();
    }
    play(dt: number): void {
        const { acts } = this;
        let kept = 0;
        for (let i = 0; i < acts.length; i++) {
            const act = acts[i];
            if (act.play(this, dt)) {
                acts[kept++] = act;
            }
        }
        acts.length = kept;
    }
    end(): void {
        this.strokes?.end(this.ctx);
        this.marks?.end();
        this.waves?.end();
        this.arcs?.end();
        this.lenses?.end();
    }
    /** A ball of air that bends the light, in this frame. */
    bend(rift: Rift): void {
        if (rift.radius > 8 && this.ctx.view.contains(rift.x, rift.y, rift.z, rift.radius / 4)) {
            this.lenses?.add(rift);
        }
    }
    /** Electricity runs over everything in a ball, in this frame. @param power 0..1 */
    electrify(x: number, y: number, z: number, radius: number, power: number, seed: number): void {
        if (this.arcs && power > 0.03) {
            Object.assign(crawl, { x, y, z, radius, light: 0.12 * power, arcs: power, seed });
            this.arcs.add(crawl);
        }
    }
    /** Light on everything around a place, in this frame. */
    lamp(x: number, y: number, z: number, reach: number, color: number, strength: number): void {
        if (strength > 0.02) {
            const lamp = this.lamps[this.lampCount++] ??= { x: 0, y: 0, z: 0, reach: 0, color: 0, strength: 0 };
            lamp.x = x;
            lamp.y = y;
            lamp.z = z;
            lamp.reach = reach;
            lamp.color = color;
            lamp.strength = strength;
        }
    }
    onQualityChange(): void {
        this.drop();
    }
    dispose(): void {
        this.drop();
    }
    private shine(sink: LampSink): void {
        const lamps = this.deep.over(sink);
        for (let i = 0; i < this.lampCount; i++) {
            const { x, y, z, reach, color, strength } = this.lamps[i];
            lamps.add(x, y, z, reach, color, strength);
        }
        this.acts.forEach((act) => act.shine?.(lamps));
    }
    private drop(): void {
        this.strokes?.dispose();
        this.marks?.dispose();
        this.waves?.dispose();
        this.arcs?.dispose();
        this.lenses?.dispose();
        this.strokes = this.marks = this.waves = this.arcs = this.lenses = this.stage = undefined;
        this.acts.length = this.lampCount = 0;
        beamView.isOn = false;
    }
}
