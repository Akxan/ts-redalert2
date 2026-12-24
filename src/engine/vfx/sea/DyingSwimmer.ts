import * as THREE from "three";
import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { ClipDef } from "@/engine/view3d/model/ModelPack";
import type { ModelPlaces } from "../core/ModelPlaces";
import { LoosePiece } from "../core/pieces/LoosePiece";
import type { VfxRandom } from "../core/VfxRandom";
import { cutPerson } from "../gore/cutPerson";
/** The two ways to die that every animal has, and how it lies there afterwards. */
const WAYS = [{ clip: "WetDie1", end: "limp" }, { clip: "WetDie2", end: "limp2" }] as const;
/** Rounds per second of its fastest strokes. */
const STROKES = 1.9;
/** Radians that it throws itself around, and how often. */
const WRITHING = 0.5;
const WRITHING_RATE = 13;
/** Seconds until the strokes have passed over into its death. */
const PASSING = 0.25;
const WET = { snow: 0, ice: 0, wet: 1, dust: 0 };
const UP = new THREE.Vector3(0, 1, 0), twist = new THREE.Quaternion(), roll = new THREE.Quaternion(), place = new THREE.Vector3(), offset = new THREE.Vector3();
/** A dolphin or a squid of the 3D view that is dying. */
export class DyingSwimmer {
    private readonly figure?: Figure;
    private readonly version: number;
    private readonly turn: THREE.Quaternion;
    private readonly way: typeof WAYS[number];
    private readonly strokes?: ClipDef;
    private readonly death?: ClipDef;
    private passed = 0;
    /** @param alive As the match showed it a moment ago @param color Of the owner, 0xRRGGBB */
    constructor(private readonly models: ModelPlaces, alive: Figure, private readonly color: number | undefined, private readonly random: VfxRandom, private readonly beat: number) {
        this.version = models.version;
        this.turn = alive.turn.clone();
        this.way = random.pick(WAYS);
        this.figure = models.make(alive.model.name, color);
        if (this.figure) {
            this.figure.scale = alive.scale;
            this.figure.rust = 0;
            this.figure.wet = 1;
            this.strokes = alive.model.clip("Panic");
            this.death = alive.model.clip(this.way.clip) ?? alive.model.clip("Die1");
        }
    }
    /** False as soon as the view has changed. */
    get isShown(): boolean {
        return !!this.figure && this.version === this.models.version;
    }
    /** It beats about. @param y Of the map, the water of this view lies lower @param age Seconds since it was hit */
    lash(x: number, y: number, z: number, age: number): void {
        const { figure, strokes, beat } = this;
        if (figure && this.isShown) {
            strokes && figure.pose.playClip(strokes, (age * STROKES * strokes.seconds % 1) * strokes.frames.length);
            const wild = Math.min(1, age * 5);
            this.put(figure, x, y, z, Math.sin(age * WRITHING_RATE + beat) * WRITHING * wild, Math.sin(age * WRITHING_RATE * 0.7 + beat * 2) * WRITHING * wild);
            figure.pose.compute();
        }
    }
    /**
     * It turns over and lies still.
     * @param done Share of that, 0..1
     * @param depth Share of its way down that it goes, 0 = it stays at the surface
     * @param drop World units that it is deeper than that
     */
    die(x: number, y: number, z: number, done: number, depth: number, drop: number, dt: number): void {
        const { figure, death } = this;
        if (!figure || !this.isShown) {
            return;
        }
        const { pose } = figure;
        if (!this.passed) {
            pose.keep();
        }
        this.passed += dt;
        const frame = this.play(figure, death, done);
        pose.shift(0, frame[0], frame[1] > 0 ? frame[1] : frame[1] * depth, frame[2]);
        pose.blend(Math.min(1, this.passed / PASSING));
        this.put(figure, x, y - drop, z, 0, 0);
        pose.compute();
        // Nobody sees anything through the water.
        figure.isVisible = drop < figure.model.def.bounds[4] * figure.scale + WATER_DROP;
    }
    /** The carcass, where and how it lies now. Whoever takes it moves it. */
    release(): LoosePiece | undefined {
        const { figure, models, way: { end } } = this;
        const piece = figure && this.isShown ? LoosePiece.create(models, { model: cutPerson(figure.model), state: end, size: figure.scale, rust: 0, isExact: true, cover: WET }, this.random, this.color) : undefined;
        if (piece && figure) {
            const [x, , z] = this.play(figure, this.death, 1);
            piece.pose(place.copy(figure.place).add(offset.set(x, 0, z).multiplyScalar(figure.scale).applyQuaternion(figure.turn)), figure.turn);
        }
        return piece;
    }
    remove(): void {
        this.figure && this.models.remove(this.figure, this.version);
    }
    /** @returns The way of its body, three numbers */
    private play({ pose }: Figure, clip: ClipDef | undefined, done: number): readonly number[] {
        if (!clip) {
            return [0, 0, 0];
        }
        const at = Math.min(1, done) * (clip.frames.length - 1), first = Math.floor(at), next = Math.min(clip.frames.length - 1, first + 1);
        pose.playClip(clip, at);
        return [0, 1, 2].map((axis) => clip.frames[first][axis] + (clip.frames[next][axis] - clip.frames[first][axis]) * (at - first));
    }
    private put({ place, turn }: Figure, x: number, y: number, z: number, yaw: number, lean: number): void {
        place.set(x, y - WATER_DROP, z);
        turn.copy(this.turn).multiply(twist.setFromAxisAngle(UP, yaw)).multiply(roll.setFromAxisAngle(offset.set(1, 0, 0), lean));
    }
}
