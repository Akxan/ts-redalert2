import type { Mover } from "./Mover";
import { Smear } from "./Soles";
import { Puff, type TrafficKit } from "./TrafficKit";
import { Drive } from "./UnitProfile";
/** World units between two presses. Tracks press a shallow groove and a deep bar by turns: that makes the pattern. */
const GROOVE_STEP = 24;
const GROOVE_LENGTH = 25;
const BAR_LENGTH = 10;
const TYRE_WIDTH = 10;
/** World units from the left side to the right one, so that the prints of a side join up. */
const STEP = 32;
/** Degrees between two marks of a vehicle that turns on the spot. */
const TURN_STEP = 15;
const FAST = 700;
/** Lumps that fall off a muddy track per print. */
const CRUMBS = 0.3;
/** Ice breaks this much further around a vehicle than it is wide. */
const CRACK_REACH = 1.5;
/** Chips that jump out of the cracks below a heavy tank per step. */
const CHIPS = 3;
const SIDES = [-1, 1];
/** Vehicles on tracks or wheels: grooves, dust, mud, splashes and dirty traces, all once per distance travelled. */
export class Treads {
    constructor(private kit: TrafficKit) { }
    update(mover: Mover): void {
        const { way, fromX, fromZ } = mover;
        const dx = mover.x - fromX;
        const dz = mover.z - fromZ;
        for (let mark = way.first(GROOVE_STEP); mark <= way.last(GROOVE_STEP); mark++) {
            const share = way.share(mark, GROOVE_STEP);
            for (const side of SIDES) {
                this.press(mover, fromX + dx * share, fromZ + dz * share, side, (mark & 1) === 1);
            }
        }
        for (let mark = way.first(STEP); mark <= way.last(STEP); mark++) {
            const share = way.share(mark, STEP);
            const x = fromX + dx * share;
            const z = fromZ + dz * share;
            const side = mark & 1;
            this.print(mover, x, z, side);
            this.stir(mover, x, z, side);
            this.crack(mover, x, z);
        }
        this.pivot(mover);
    }
    private press(mover: Mover, x: number, z: number, side: number, isBar: boolean): void {
        const { profile } = mover.unit;
        const { dirX, dirZ } = mover;
        const { footing, ctx, fine } = this.kit;
        const hasTracks = profile.drive === Drive.Tracks;
        const hasBars = hasTracks && fine;
        if (isBar && !hasBars) {
            return;
        }
        const gauge = getGauge(profile.side) * side;
        x -= dirZ * gauge;
        z += dirX * gauge;
        // Tracks that struggle tear up what others only press down.
        const weight = (0.7 + 0.35 * profile.heft) * footing.pressureAt(x, z, mover.y) * mover.traction.violence;
        if (weight) {
            // In mud there is no firm ground between the bars.
            const groove = hasBars ? 0.5 + 0.7 * ctx.terrain.mudAt(x, z) : 0.9;
            ctx.terrain.press(x, z, dirX, dirZ, isBar ? BAR_LENGTH : GROOVE_LENGTH, hasTracks ? profile.side * 0.24 : TYRE_WIDTH,
                weight * (isBar ? 1.35 : groove));
        }
    }
    /** Blood, mud or water that sticks to the part of a track below the middle of the vehicle. */
    private print(mover: Mover, x: number, z: number, side: number): void {
        const { kit } = this;
        const { profile } = mover.unit;
        const { dirX, dirZ } = mover;
        const gauge = getGauge(profile.side) * SIDES[side];
        x -= dirZ * gauge;
        z += dirX * gauge;
        const footing = kit.footing.read(x, mover.y, z);
        kit.smear(mover.soles, side, 2 * STEP, profile.drive === Drive.Tracks ? kit.sprites.tread : kit.sprites.tyre, footing, x, z, dirX, dirZ);
        if (!footing.muddy && kit.amount(mover.soles.carries(Smear.Mud, side) * CRUMBS)) {
            kit.shed(x, footing.y + 25, z, mover.vx * 0.3, mover.vz * 0.3);
        }
    }
    /** The ice of a pool carries a vehicle, but not without a crack. */
    private crack(mover: Mover, x: number, z: number): void {
        const { kit } = this;
        const { heft, side, front } = mover.unit.profile;
        const footing = kit.footing.read(x, mover.y, z);
        if (footing.frozen) {
            const { terrain, random } = kit.ctx;
            terrain.burden(x, z, side * CRACK_REACH, heft);
            const along = random.spread(front);
            const aside = random.spread(side);
            kit.clods(kit.amount(CHIPS * heft), footing, x + mover.dirX * along - mover.dirZ * aside, z + mover.dirZ * along + mover.dirX * aside,
                mover.vx * 0.2, mover.vz * 0.2, 260);
        }
    }
    /** What the end of a track throws up behind it. */
    private stir(mover: Mover, x: number, z: number, side: number): void {
        const { kit } = this;
        const { profile } = mover.unit;
        const { dirX, dirZ, speed } = mover;
        const gauge = getGauge(profile.side) * SIDES[side];
        const rear = profile.rear * 0.85;
        x -= dirX * rear + dirZ * gauge;
        z -= dirZ * rear - dirX * gauge;
        const footing = kit.footing.read(x, mover.y, z);
        const fast = Math.min(1.25, speed / FAST) * mover.traction.violence;
        const outX = -dirZ * SIDES[side];
        const outZ = dirX * SIDES[side];
        const amount = fast * (0.4 + 0.6 * profile.heft);
        if (footing.dust && !mover.soles.isWet(side)) {
            for (let i = kit.amount(footing.dust * amount * 1.2); i > 0; i--) {
                kit.puff(footing, amount > 0.55 && kit.ctx.random.chance(0.45) ? Puff.Big : Puff.Usual, x, z,
                    outX * 28 - dirX * speed * 0.08, outZ * 28 - dirZ * speed * 0.08, 45 + 40 * fast);
            }
        }
        if (footing.muddy) {
            kit.clods(kit.amount(footing.mud * amount * 2.6), footing, x, z,
                outX * 55 - dirX * speed * 0.42, outZ * 55 - dirZ * speed * 0.42, 180 + 190 * fast);
            if (kit.amount(footing.mud * amount * 0.6)) {
                kit.float(kit.spray, footing, x, z, -dirX * speed * 0.2, -dirZ * speed * 0.2);
            }
        }
        else if (footing.mud || footing.snow) {
            kit.clods(kit.amount((footing.snow ? 0.5 : footing.mud) * amount * 1.3), footing, x, z,
                outX * 20 - dirX * speed * 0.28, outZ * 20 - dirZ * speed * 0.28, 150 + 190 * fast);
        }
    }
    /** Tracks scrape over the ground when a vehicle turns on the spot. */
    private pivot(mover: Mover): void {
        const { turn, unit: { profile } } = mover;
        if (mover.moving) {
            return;
        }
        for (let mark = turn.first(TURN_STEP); mark <= turn.last(TURN_STEP); mark++) {
            for (const side of SIDES) {
                const gauge = getGauge(profile.side) * side;
                const x = mover.x - mover.dirZ * gauge;
                const z = mover.z + mover.dirX * gauge;
                const footing = this.kit.footing.read(x, mover.y, z);
                const pressure = footing.pressureAt(x, z, mover.y);
                if (pressure) {
                    this.kit.ctx.terrain.press(x, z, mover.dirX, mover.dirZ, profile.rear * 0.7, profile.side * 0.18, 0.5 * profile.heft * pressure);
                }
                const end = profile.rear * (mark & 1 ? 0.8 : -0.8) * side;
                const outX = -mover.dirZ * side;
                const outZ = mover.dirX * side;
                if (footing.muddy) {
                    this.kit.clods(this.kit.amount(footing.mud * profile.heft * 1.5), footing, x + mover.dirX * end, z + mover.dirZ * end,
                        outX * 110, outZ * 110, 200);
                }
                else if (this.kit.amount(footing.dust * profile.heft * 0.7)) {
                    this.kit.puff(footing, Puff.Usual, x + mover.dirX * end, z + mover.dirZ * end, outX * 40, outZ * 40, 40);
                }
            }
        }
    }
}
/** Distance of a track from the middle of the vehicle. */
export function getGauge(side: number): number {
    return side * 0.72;
}
