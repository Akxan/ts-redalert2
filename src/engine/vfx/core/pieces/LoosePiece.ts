import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { Cover, Exposure } from "@/engine/view3d/things/Cover";
import type { ModelPlaces } from "../ModelPlaces";
import type { Fallen } from "../WeatherCover";
import type { HitMark } from "../../hits/HitState";
import type { VfxRandom } from "../VfxRandom";
import { getMuddy } from "./mire";
import { measureShape, type PieceShape } from "./PieceShape";
import { Tumbler } from "./Tumbler";
/** Name of a model, or more about it. */
export type PieceModel = string | PieceLook;
/** The model that stands for a picture in the 3D view. */
export interface PieceLook extends PieceWear {
    /** Name of the model, or the model itself if it was cut out of another one. */
    model: string | LoadedModel;
}
/** Everything about it but the model. */
export interface PieceWear {
    /** How the model looks then, such as "wreck". As it was built if left out. */
    state?: string;
    /** 1 if left out. */
    size?: number;
    /** 0..1, at most. */
    rust?: number;
    /** 0..1, about. */
    soot?: number;
    /** Earth that stuck to it before. */
    mud?: number;
    /** Rust and soot are exactly these, because it was seen before. */
    isExact?: boolean;
    /** What the weather had left on it before it broke off. Clean if left out. */
    cover?: Readonly<Fallen>;
    /** Leaves, blades, twigs: with a dark line around them one would see nothing but the line. */
    isFine?: boolean;
    /** Traces of the hits on what it was a part of, in the space of the same model. */
    scars?: readonly HitMark[];
}
export const UP: Readonly<THREE.Vector3> = new THREE.Vector3(0, 1, 0);
const RUST = 0.34;
/** World units from the centre to the end of things that are large enough to press grass down, and how much further than themselves they do that. */
const PRESSING = 12;
const BESIDE = 6;
/** Snow that gathers on a loose thing if it keeps falling: from 1 on it is white all over, then it disappears. */
const MOST_SNOW = 1.5;
const middle = new THREE.Vector3(), spot = new THREE.Vector3(), around = new THREE.Quaternion();
/** A loose thing of the 3D view: its model and how it is turned. Lies in the hands of whoever moves it. */
export class LoosePiece {
    readonly tumbler: Tumbler;
    /** How much earth sticks to it, 0..1. */
    mud = 0;
    /** Wind in which it came to rest, in world units per second. Only a stronger one moves it again. */
    held = 0;
    private figure?: Figure;
    /** What the weather has left on it since it broke off. */
    protected cover?: Cover;
    /** Of the view that the figure belongs to. */
    protected version = -1;
    private readonly rust: number;
    private readonly soot: number;
    private readonly state: string;
    protected worn?: Readonly<Fallen>;
    private readonly isFine: boolean;
    private readonly scars?: readonly HitMark[];
    /** Of its middle, when it was shown last. */
    readonly place = new THREE.Vector3();
    /** @param model Undefined if somebody else draws it, then he has to tell its shape */
    protected constructor(protected readonly models: ModelPlaces, private readonly model: LoadedModel | undefined,
        { state = "", size = 1, rust = RUST, soot = 0, mud = 0, isExact = false, cover, isFine = false, scars }: PieceWear, private readonly color: number | undefined, random: VfxRandom, shape?: PieceShape) {
        this.tumbler = new Tumbler(shape ?? measureShape(model!, state), size);
        this.state = state;
        this.isFine = isFine;
        this.scars = scars;
        this.rust = isExact ? rust : rust * random.next();
        this.soot = isExact ? soot : Math.min(1, soot * random.range(0.75, 1.2) + random.next() * 0.12);
        this.wear(cover, mud);
    }
    /** What the weather and the ground had left on whoever or whatever it was a part of. Has to be known before it is shown. */
    wear(cover: Readonly<Fallen> | undefined, mud: number): void {
        this.worn = cover && { snow: cover.snow, ice: cover.ice, wet: cover.wet, dust: cover.dust };
        this.mud = mud;
    }
    /**
     * @param color Of the owner, 0xRRGGBB
     * @returns Undefined in the classic view, or as long as the model is on its way
     */
    static create(models: ModelPlaces, look: PieceLook, random: VfxRandom, color?: number): LoosePiece | undefined {
        const model = typeof look.model === "string" ? models.get(look.model) : models.isShown ? look.model : undefined;
        return model && new LoosePiece(models, model, look, color, random);
    }
    /**
     * Lies down on one of its sides, more likely on a broad one.
     * @param angle Around the upright axis
     * @param normal Of the ground
     * @returns Height of its centre above the ground
     */
    lay(random: VfxRandom, angle: number, normal: Readonly<THREE.Vector3>): number {
        const { tumbler } = this, { sides } = tumbler.shape;
        tumbler.lay(sides[Math.floor(random.next() ** 2.5 * sides.length)], angle, normal);
        return tumbler.reach(normal) / normal.y;
    }
    /** Flies off, turned and turning at random. Its ends move about as fast as the piece itself. */
    toss(random: VfxRandom, speed: number): void {
        const { turn, spin, radius } = this.tumbler;
        turn.set(random.spread(1), random.spread(1), random.spread(1), random.spread(1) + 0.01).normalize();
        spin.set(random.spread(1), random.spread(1), random.spread(1)).multiplyScalar(Math.min(20, 2 + speed / radius));
    }
    /** Sets a wheel on its tread, turning the way it goes. */
    roll(vx: number, vz: number): void {
        const { shape: { roll }, scale, turn, spin } = this.tumbler, speed = Math.hypot(vx, vz);
        if (roll && speed > 1) {
            spot.set(vz / speed, 0, -vx / speed);
            turn.setFromUnitVectors(roll.axis, spot);
            spin.copy(spot).multiplyScalar(speed / (roll.radius * scale));
        }
    }
    /** Sets something that lies turning, by so many radians per second at most. */
    stir(random: VfxRandom, spin: number): void {
        this.tumbler.spin.set(random.spread(spin), random.spread(spin), random.spread(spin));
    }
    /** Lets the weather of some seconds gather on it. */
    expose(dt: number, exposure?: Exposure): void {
        const { cover, figure } = this;
        if (cover && figure) {
            cover.update(dt, exposure);
            cover.apply(figure);
            figure.mud = this.mud;
        }
    }
    /** It has lain in soft earth for so many seconds. @param softness 0 firm .. 1 liquid */
    lieIn(softness: number, dt: number): void {
        this.mud = getMuddy(this.mud, softness, dt);
    }
    /** A knock. @param share Of the snow and dust on it that falls off */
    shake(share: number): void {
        this.cover?.shake(share);
    }
    /** Share of it that has disappeared below fresh snow, 0..1. */
    get buried(): number {
        return Math.max(0, (this.cover?.snow ?? 0) - 1) / (MOST_SNOW - 1);
    }
    /** Of its model. */
    get name(): string {
        return this.model?.name ?? "";
    }
    /** How much larger than its model it is. */
    get scale(): number {
        return this.tumbler.scale;
    }
    /** From its lowest to its highest point as it was built. */
    get height(): number {
        const { shape: { half }, scale } = this.tumbler;
        return 2 * half.y * scale;
    }
    /**
     * Shows it as it was built, with the origin of its model at a place.
     * @param normal Of the ground, upright if left out
     */
    stand(x: number, y: number, z: number, angle: number, normal = UP): void {
        const { shape: { centre }, scale, turn } = this.tumbler;
        turn.setFromUnitVectors(UP as THREE.Vector3, normal as THREE.Vector3).multiply(around.setFromAxisAngle(UP as THREE.Vector3, angle));
        spot.copy(centre).multiplyScalar(scale).applyQuaternion(turn);
        this.show(x + spot.x, y + spot.y, z + spot.z);
    }
    /** Shows it with the origin of its model at a place, turned like this. */
    pose({ x, y, z }: Readonly<THREE.Vector3>, turned: Readonly<THREE.Quaternion>): void {
        const { shape: { centre }, scale, turn } = this.tumbler;
        turn.copy(turned as THREE.Quaternion);
        spot.copy(centre).multiplyScalar(scale).applyQuaternion(turn);
        this.show(x + spot.x, y + spot.y, z + spot.z);
    }
    /** Shows it with its centre at a place. @param turn If it is on its way to the turn that it has already */
    show(x: number, y: number, z: number, turn: THREE.Quaternion = this.tumbler.turn): void {
        const { models, tumbler } = this;
        this.place.set(x, y, z);
        if (this.version !== models.version) {
            this.version = models.version;
            this.figure = this.model && models.show(this.model, this.color);
            this.cover = this.beginCover();
            this.figure && this.equip(this.figure);
        }
        const { figure } = this;
        if (figure) {
            const { shape: { centre }, scale } = tumbler;
            figure.turn.copy(turn);
            figure.place.set(x, y, z).sub(middle.copy(centre).multiplyScalar(scale).applyQuaternion(turn));
            figure.mud = this.mud;
        }
    }
    /** In a new view it goes on with what lay on it before. */
    protected beginCover(): Cover | undefined {
        const before = this.cover ?? this.worn, cover = this.models.expose(MOST_SNOW);
        return before && cover ? cover.take(before) : cover;
    }
    /** Moves what is shown already straight up, or down if it is less than 0. Costs next to nothing. */
    raise(way: number): void {
        this.place.y += way;
        if (this.figure) {
            this.figure.place.y += way;
            this.figure.mud = this.mud;
        }
    }
    /** What stays the same as long as there is a figure. */
    private equip(figure: Figure): void {
        const { tumbler } = this;
        this.cover?.apply(figure);
        figure.state = this.state;
        figure.scale = tumbler.scale;
        figure.reach = this.isFine ? 0 : tumbler.radius;
        figure.rust = this.rust;
        figure.soot = this.soot;
        if (this.scars?.length) {
            this.models.scarred.set(figure, this.scars);
        }
    }
    /** Bends down the grass on which it lies. Small things disappear between the blades. */
    press(x: number, z: number): void {
        const { shape: { half }, scale, turn, radius } = this.tumbler;
        if (radius < PRESSING) {
            return;
        }
        // Its longest axis, as it lies on the ground.
        const axis = half.x >= half.y && half.x >= half.z ? 0 : half.y >= half.z ? 1 : 2;
        spot.set(0, 0, 0).setComponent(axis, half.getComponent(axis) * scale).applyQuaternion(turn);
        const width = Math.max(half.getComponent((axis + 1) % 3), half.getComponent((axis + 2) % 3)) * scale;
        this.models.flatten(x, z, Math.atan2(-spot.z, spot.x), Math.max(width, Math.hypot(spot.x, spot.z)) + BESIDE, width + BESIDE);
    }
    remove(): void {
        if (this.figure) {
            this.models.scarred.delete(this.figure);
            this.models.remove(this.figure, this.version);
            this.figure = undefined;
            this.version = -1;
        }
    }
}
/** The same things after a fire. */
export function burnt(models: readonly PieceModel[], soot = 0.75): PieceLook[] {
    return models.map((model) => (typeof model === "string" ? { model, soot } : { ...model, soot }));
}
