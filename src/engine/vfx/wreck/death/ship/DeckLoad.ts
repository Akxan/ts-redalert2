import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { findAircraftScale, GRAVITY } from "@/engine/view3d/things/proportions";
import { BatchMode, SpriteBatch } from "../../../core/SpriteBatch";
import type { VfxContext } from "../../../core/VfxContext";
import { FLOTSAM_VIEWS, type FlotsamKind } from "../../../sea/flotsamArt";
import type { Jetsam } from "../../../sea/Jetsam";
import type { Hulk } from "./Hulk";
/** An aircraft on a deck, in the space of the ship. */
interface Parked {
    hulk: Hulk;
    x: number;
    z: number;
    vx: number;
    vz: number;
    /** Where it points, radians from the bow. */
    turn: number;
    spin: number;
    /** Its model in the 3D view. */
    figure?: Figure;
}
const MODEL = "HORNET";
const MAX_PARKED = 24;
/** After the hulls, which write their depth. */
const RENDER_ORDER = 1;
/** Slope from which the wheels slide: about 13 degrees. */
const GRIP = 0.23;
const TAU = Math.PI * 2;
const spot = new THREE.Vector3();
const down = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const heading = new THREE.Quaternion();
/** Aircraft that stand on the deck of a carrier until it is too steep for them. */
export class DeckLoad {
    private parked: Parked[] = [];
    private batch: SpriteBatch;
    /** Of the view that its models belong to. */
    private version = 0;
    constructor(private ctx: VfxContext, private jetsam: Jetsam, private kind: FlotsamKind) {
        this.version = ctx.models.version;
        this.batch = new SpriteBatch(MAX_PARKED, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER);
        ctx.root.add(this.batch.mesh);
    }
    /** In a row along the edge, as they wait for their start. */
    park(hulk: Hulk, count: number): void {
        const { random } = this.ctx;
        const { slices } = hulk;
        const side = random.pick([-1, 1]);
        for (let i = 0; i < count && this.parked.length < MAX_PARKED && slices.length; i++) {
            const slice = slices[Math.min(slices.length - 1, Math.floor(((i + 0.8) / (count + 0.6)) * slices.length))];
            this.parked.push({ hulk, x: slice.x, z: side * slice.half * 0.3, vx: 0, vz: 0, turn: side * random.range(0.5, 0.9), spin: 0 });
        }
    }
    update(dt: number): void {
        const { models } = this.ctx;
        if (this.version !== models.version) {
            this.version = models.version;
            this.parked.forEach((plane) => plane.figure = undefined);
        }
        this.parked = this.parked.filter((plane) => this.slide(plane, dt));
        this.draw();
    }
    dispose(): void {
        this.parked.forEach((plane) => this.undress(plane));
        this.parked.length = 0;
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** Returns false when it left the deck. */
    private slide(plane: Parked, dt: number): boolean {
        const { hulk } = plane;
        hulk.toShip(down.set(0, -1, 0));
        const slope = Math.hypot(down.x, down.z);
        if (slope > GRIP) {
            const pull = (GRAVITY * (slope - GRIP * 0.8)) / slope;
            plane.vx += down.x * pull * dt;
            plane.vz += down.z * pull * dt;
            plane.spin += this.ctx.random.spread(4) * dt;
        }
        plane.x += plane.vx * dt;
        plane.z += plane.vz * dt;
        plane.turn += plane.spin * dt;
        const { half, deck } = hulk.sliceAt(plane.x);
        const isOver = plane.x > hulk.front || plane.x < hulk.rear || Math.abs(plane.z) > half * 1.05;
        hulk.toWorld(plane.x, deck, plane.z, spot);
        if (!isOver && !hulk.isGone && spot.y > hulk.level) {
            return true;
        }
        this.undress(plane);
        const speed = Math.hypot(plane.vx, plane.vz);
        const direction = hulk.yaw + Math.atan2(-plane.vz, plane.vx);
        this.jetsam.throwOut("plane", spot.x, Math.max(hulk.level + 10, spot.y + 6), spot.z, Math.cos(direction) * speed, 25, -Math.sin(direction) * speed);
        return false;
    }
    private draw(): void {
        const { batch, kind: { sprite }, ctx: { light, models, palette, view } } = this;
        if (!this.parked.length && !batch.mesh.visible) {
            return;
        }
        batch.begin();
        for (const plane of this.parked) {
            const { hulk, x, z, turn } = plane;
            const { x: worldX, y, z: worldZ } = hulk.toWorld(x, hulk.sliceAt(x).deck, z, spot);
            const figure = (plane.figure ??= models.make(MODEL));
            if (figure) {
                figure.place.copy(spot);
                figure.turn.setFromRotationMatrix(hulk.place).multiply(heading.setFromAxisAngle(up, turn));
                figure.scale = findAircraftScale(figure.model, 0);
                figure.soot = hulk.soot * 0.6;
            }
            else if (view.contains(worldX, y, worldZ, 30)) {
                const image = getView(hulk.yaw + turn);
                batch.add(sprite, image, palette.row("master"), worldX, y + 8, worldZ, 1, 0, 1, light.tintAt(worldX, worldZ), 12);
            }
        }
        batch.end();
    }
    private undress(plane: Parked): void {
        if (plane.figure) {
            this.ctx.models.remove(plane.figure, this.version);
            plane.figure = undefined;
        }
    }
}
/** Number of the picture that shows something pointing there. The first one is for direction 0 of the match. */
function getView(yaw: number): number {
    return ((Math.round((yaw / TAU - 0.25) * FLOTSAM_VIEWS) % FLOTSAM_VIEWS) + FLOTSAM_VIEWS) % FLOTSAM_VIEWS;
}
