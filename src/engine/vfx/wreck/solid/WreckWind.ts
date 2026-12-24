import { GRAVITY, METER } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import { feelAir, feelPressure } from "../../air/feelAir";
import type { VfxContext } from "../../core/VfxContext";
import { floorBelow } from "../pieces/motion";
import { measureBox } from "./box";
import type { Piece } from "./Piece";
/** Kilograms per cubic metre of a hull with all the room in it, burnt out, and of what a house is made of. */
const HULL = 180;
const MASONRY = 1800;
/** Kilograms per cubic metre of air, how much of the wind a thing with edges feels, and metres per second gained in a second. */
const AIR = 1.2;
const DRAG = 1.1;
const PULL = 9.81;
/** Wind of the weather below this moves nothing here, in world units per second. */
const FAINT = 450;
/** It takes more to get a thing going than to keep it sliding. */
const STUCK = 1.15;
/** Every so many frames a piece that lies is asked. */
const NAP = 4;
/** World units that a hull trembles in wind that could just carry it. */
const TREMBLE = 1.6;
/** The wind presses above its middle: that share of its height. */
const LEVER = 0.2;
/** Slower than this nothing is left on the ground. */
const SCRATCHING = 25;
/**
 * Moving air on what is left of machines and houses, in the 3D view. The hull of a tank only trembles, a hatch slides away below a
 * rotor, and a tornado takes cars along.
 */
export class WreckWind {
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private frame = 0;
    private time = 0;
    /** @param scratch What a piece leaves behind that slides over the ground, see `Shoving` */
    constructor(private readonly ctx: VfxContext, private readonly scratch: (piece: Piece, dirX: number, dirZ: number, way: number, floor: number, speed: number) => void) { }
    /** @param pieces Those that have come down */
    update(dt: number, pieces: readonly Piece[]): void {
        const { ctx: { air, models, wind, weather } } = this;
        if (dt <= 0 || !models.isShown) {
            return;
        }
        this.frame++;
        this.time += dt;
        const isWindy = !!weather.whirl || wind.x * wind.x + wind.z * wind.z > FAINT * FAINT;
        for (let i = 0; i < pieces.length; i++) {
            const piece = pieces[i], { body } = piece;
            if (piece.isFixed || piece.isHeld || piece.descent || !piece.isSkinned || (body.isAsleep && (this.frame + i) % NAP)) {
                continue;
            }
            if (isWindy || !air.isCalm(body.x, body.z)) {
                this.blow(piece, dt, i);
            }
            else if (piece.shiftX || piece.shiftY) {
                piece.shiftX = piece.shiftY = 0;
            }
        }
    }
    private blow(piece: Piece, dt: number, index: number): void {
        const { ctx, ctx: { ground }, flow, time } = this, { body, material } = piece, { x, y, z } = body, { halfX, halfY, halfZ } = measureBox(body.support);
        feelAir(ctx, x, y, z, flow);
        const wayX = flow.x - body.vx, wayY = Math.max(0, flow.y - body.vy), wayZ = flow.z - body.vz, way = Math.sqrt(wayX * wayX + wayY * wayY + wayZ * wayZ);
        if (way < 1) {
            return;
        }
        // Speed at which it would fall evenly: its weight for each square metre that it shows to the air.
        const thick = (6 * halfX * halfY * halfZ) / (halfX * halfY + halfY * halfZ + halfZ * halfX) / METER, weight = (material === "metal" ? HULL : MASONRY) * thick;
        const fall = METER * Math.sqrt((2 * PULL * weight) / (AIR * DRAG)), push = feelPressure(ctx, x, y, z) * (way / fall) ** 2;
        if (body.isAsleep) {
            if (push < body.friction * STUCK) {
                const size = TREMBLE * Math.min(1, Math.sqrt(push));
                piece.shiftX = size * Math.sin(time * 41 + index * 2.4);
                piece.shiftY = size * 0.4 * Math.abs(Math.sin(time * 33 + index * 1.7));
                return;
            }
            body.wake();
        }
        piece.shiftX = piece.shiftY = 0;
        const share = Math.min(1, (push * GRAVITY * dt) / way), turn = (share * LEVER * piece.tallness) / (0.3 * body.radius * body.radius);
        body.vx += wayX * share;
        body.vy += wayY * share;
        body.vz += wayZ * share;
        body.wx += wayZ * turn;
        body.wz -= wayX * turn;
        const speed = Math.hypot(body.vx, body.vz);
        if (body.isOnGround && speed > SCRATCHING) {
            this.scratch(piece, body.vx / speed, body.vz / speed, speed * dt, floorBelow(ground, x, y, z), speed);
        }
    }
}
