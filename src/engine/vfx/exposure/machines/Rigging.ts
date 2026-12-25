import { VfxRandom } from "../../core/VfxRandom";
import type { ExposureKit } from "../ExposureKit";
import { bendMast, BENDS, CLOTH_FRAMES, MAST_LENGTHS, TARP_FRAMES } from "../exposureSprites";
import type { Craft } from "./Craft";
import type { HullModel, HullPart, Point } from "./HullModel";
/** Wind along the hull at which an antenna bends as far as it can. */
const FULL_BEND = 1000;
/** Spring of an antenna, per second, and how much a start or a shot whips it. */
const STIFFNESS = 380;
const DAMPING = 3.6;
const WHIP = 0.035;
const SHOT_WHIP = 26;
/** Share of the vehicles of a kind that have one, and of those a pennant. */
const MASTS = 0.8;
const PENNANTS = 0.34;
/** Lightest vehicle with a tarpaulin, and the pressure at which it starts to beat. */
const TARP_WEIGHT = 0.3;
const TARP_WIND = 0.16;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Things on a vehicle that move in the wind: an antenna that whips, a pennant, the loose corner of a tarpaulin. */
export class Rigging {
    private readonly foot?: { part: HullPart; x: number; y: number; z: number };
    private readonly tarp?: { x: number; y: number; z: number };
    private readonly mast: number;
    private readonly pennant?: number;
    private bend = 0;
    private speed = 0;
    constructor(private readonly kit: ExposureKit, craft: Craft, { body, turret }: HullModel) {
        const { unit, random, weight } = craft;
        // All vehicles of a kind look the same.
        const kind = VfxRandom.fromName("rigging" + unit.name);
        const hasMast = kind.chance(MASTS);
        const side = kind.sign();
        this.mast = kind.int(0, MAST_LENGTHS.length - 1);
        if (hasMast) {
            const part = turret ?? body;
            this.foot = { part, ...findDeck(part, -0.62, side * 0.55) };
        }
        if (weight > TARP_WEIGHT && random.chance(0.6)) {
            this.tarp = findDeck(body, -0.9, -side * 0.6);
        }
        const color = unit.owner?.color?.asHex?.();
        if (hasMast && random.chance(PENNANTS) && color !== undefined) {
            this.pennant = kit.ctx.palette.teamRow(color);
        }
    }
    /** @param heading Direction of the shot in radians */
    fire(heading: number): void {
        const { right } = this.kit.elements;
        this.speed -= (Math.sin(heading) * right.x + Math.cos(heading) * right.z > 0 ? 1 : -1) * SHOT_WHIP;
    }
    update({ windX, windZ, airSpeed, pressure, mover, gainX, gainZ, id }: Craft, { body }: HullModel): void {
        const { kit, foot, tarp } = this;
        if (kit.isSolid) {
            // A model has its own antenna.
            this.bend = this.speed = 0;
            return;
        }
        const { elements, sprites, rows } = kit;
        const { dt, time, right } = elements;
        const length = Math.hypot(right.x, right.z);
        const aside = ((windX * airSpeed - mover.vx) * right.x + (windZ * airSpeed - mover.vz) * right.z) / length;
        const flutter = Math.sin(time * 17 + id) * pressure * 0.9;
        const target = Math.min(1, Math.max(-1, aside / FULL_BEND)) * BENDS + flutter;
        this.speed += ((target - this.bend) * STIFFNESS - this.speed * DAMPING) * dt - ((gainX * right.x + gainZ * right.z) / length) * WHIP;
        this.bend = Math.min(BENDS, Math.max(-BENDS, this.bend + this.speed * dt));
        const phase = Math.floor((time * (6 + pressure * 16) + id * 0.37) % CLOTH_FRAMES);
        if (foot) {
            const bend = Math.round(this.bend);
            const { x, y, z } = foot.part.toWorld(foot.x, foot.y, foot.z, spot);
            kit.stick(sprites.mast, this.mast * sprites.mast.frames + bend + BENDS, rows.master, x, y, z, 0, false, 1, 3);
            if (this.pennant !== undefined) {
                this.showPennant(x, y, z, bend, phase, elements.turnOf(windX, windZ), pressure);
            }
        }
        if (tarp && pressure > TARP_WIND) {
            const { x, y, z } = body.toWorld(tarp.x, tarp.y, tarp.z, spot);
            const isLeft = windX * right.x + windZ * right.z < 0;
            kit.stick(sprites.tarp, (id % sprites.tarp.variants) * TARP_FRAMES + ((phase + id) % TARP_FRAMES), rows.master, x, y, z, 0, isLeft, 1, 4);
        }
    }
    private showPennant(x: number, y: number, z: number, bend: number, phase: number, turn: number, pressure: number): void {
        const { kit, mast, pennant } = this;
        const { right, up } = kit.elements;
        const tip = bendMast(bend, MAST_LENGTHS[mast], 1);
        const isLeft = Math.cos(turn) < 0;
        // Hangs down when the air is calm.
        const down = 1.1 * Math.max(0, 1 - pressure * 4);
        const side = tip.side + (isLeft ? -1 : 1) * Math.cos(down) * 3;
        const rise = tip.rise - 1 - Math.sin(down) * 3;
        kit.stick(kit.sprites.pennant, phase, pennant!, x + right.x * side + up.x * rise, y + right.y * side + up.y * rise,
            z + right.z * side + up.z * rise, isLeft ? -down : down, isLeft, 1, 4);
    }
}
/** Place on top of a part, given as shares of its half length and half width. */
function findDeck({ shape: { deck, front, rear, side } }: HullPart, along: number, across: number): { x: number; y: number; z: number } {
    const wantedX = (front - rear) / 2 + ((front + rear) / 2) * along;
    const wantedY = side * across;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < deck.length; i += 3) {
        const far = Math.hypot(deck[i] - wantedX, deck[i + 1] - wantedY);
        if (far < least) {
            least = far;
            best = i;
        }
    }
    return { x: deck[best], y: deck[best + 1], z: deck[best + 2] };
}
