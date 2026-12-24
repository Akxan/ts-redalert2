import type { Place, Ruin, Thrown } from "../../../core/VfxSignals";
import type { Loss } from "../CrewReader";
import { HullShape } from "../hull/HullShape";
/** Half the length, half the width and the height of a tank, for wrecks that do not say where they are. */
const LENGTH = 92;
const WIDTH = 54;
const HEIGHT = 112;
/** The hole that a turret leaves. */
const HOLE = { front: 0, left: 0, up: 0.62 };
/** Where people get out if the model does not say it: behind the gun, and through the two doors of a cab. */
const HATCH: Exit = { front: -0.1, left: 0.1, up: 1, isDoor: false };
const DOORS: readonly Exit[] = [{ front: 0.42, left: 1, up: 0.72, isDoor: true }, { front: 0.42, left: -1, up: 0.72, isDoor: true }];
/** An opening that is so far to one side, and so far below the roof, is a door. */
const ASIDE = 0.42;
const BELOW_ROOF = 0.93;
/** Nobody gets out on top of a wreck that leans over more than this. */
const UPRIGHT = 0.6;
const FAR = 400;
/** A direction on the map as a unit vector. */
export interface Course {
    x: number;
    z: number;
}
/** A way out, in shares of the hull like those of `Ruin.locate`. */
export interface Exit {
    readonly front: number;
    readonly left: number;
    readonly up: number;
    /** In the side of a cab. Otherwise it is a hatch in the roof. */
    readonly isDoor: boolean;
}
/** Where the origin of its model is now, and where the axes of the model point. */
export interface Hull extends Place {
    readonly ahead: Place;
    readonly right: Place;
    readonly up: Place;
}
/** Units of the model from its origin up to where its shape is met on average. */
const MIDDLE = 70;
const NOTHING = -1e6;
/** What is left of a vehicle, and the ways out of it. It may still roll on, burst or sink into the ground. */
export class Wreck {
    readonly exits: readonly Exit[];
    /** As it was when somebody called `follow()`. */
    readonly hull: Hull = { x: 0, y: 0, z: 0, ahead: { x: 1, y: 0, z: 0 }, right: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 } };
    private readonly shape?: HullShape;
    /** The origin of its model, in shares of the hull. */
    private readonly origin?: readonly number[];
    private isLyingRight = false;
    constructor(readonly loss: Loss, private readonly ruin?: Ruin) {
        const { shown } = loss;
        this.exits = this.findExits();
        this.origin = shown && this.toShares(shown);
        this.shape = this.origin && shown && HullShape.of(shown.model);
        this.follow();
    }
    /** Does it say where it is? Otherwise it is only known where it was. */
    get isKnown(): boolean {
        return !!this.ruin?.locate;
    }
    /** Its turret, as soon as that has left it. */
    get turret(): Thrown | undefined {
        return this.ruin?.turret?.();
    }
    get isUpright(): boolean {
        const low = this.at(0, 0, 0), high = this.at(0, 0, 1);
        return !!low && !!high && high.y - low.y > Math.hypot(high.x - low.x, high.y - low.y, high.z - low.z) * UPRIGHT;
    }
    /** @param front, left, up Shares of its half length, its half width and its height. Undefined when it is in pieces */
    at(front: number, left: number, up: number): Place | undefined {
        const { ruin, loss: { x, y, z, headX, headZ, size } } = this;
        if (ruin?.locate) {
            return ruin.locate(front, left, up);
        }
        const along = front * LENGTH * size, aside = left * WIDTH * size;
        // Whoever looks along x has his left hand at -z.
        return { x: x + headX * along + headZ * aside, y: y + up * HEIGHT * size, z: z + headZ * along - headX * aside };
    }
    /** Looks where its hull is. @returns False when nobody can lie on it, because it lies on its side, is in pieces or never was a model */
    follow(): boolean {
        const { hull, hull: { ahead, right, up }, origin, shape } = this;
        const from = shape && this.isUpright ? this.at(0, 0, 0) : undefined, at = from && this.at(origin![0], origin![1], origin![2]);
        this.isLyingRight = !!at;
        if (from && at) {
            hull.x = at.x;
            hull.y = at.y;
            hull.z = at.z;
            point(ahead, from, this.at(1, 0, 0) ?? from, 1);
            point(right, from, this.at(0, 1, 0) ?? from, -1);
            point(up, from, this.at(0, 0, 1) ?? from, 1);
        }
        return this.isLyingRight;
    }
    /** Height of its armour above a place on the map, far below everything beside it. */
    deckY(x: number, z: number): number {
        const { hull, hull: { ahead, right, up }, isLyingRight, loss: { shown }, shape } = this;
        if (!isLyingRight || !shown || !shape) {
            return NOTHING;
        }
        // Its upper side is not right above the ground below it when it leans over.
        const { scale } = shown, dx = x - hull.x - up.x * MIDDLE * scale, dz = z - hull.z - up.z * MIDDLE * scale;
        const along = dx * ahead.x + dz * ahead.z, aside = dx * right.x + dz * right.z, top = shape.topAt(along / scale, aside / scale, !!this.turret);
        return top < 0 ? NOTHING : hull.y + along * ahead.y + aside * right.y + top * scale * up.y;
    }
    /** Where the rim of a way out is now. When the turret is gone everybody gets out through the hole below it. */
    rim({ front, left, up, isDoor }: Exit): Place | undefined {
        return this.turret && !isDoor && up > HOLE.up ? this.at(HOLE.front, HOLE.left, HOLE.up) : this.at(front, left, up);
    }
    /** From its middle to one of its sides. @param left 1 or -1 */
    side(left: number): Course {
        const middle = this.at(0, 0, 0.5), side = this.at(0, left, 0.5), { headX, headZ } = this.loss;
        const x = middle && side ? side.x - middle.x : headZ * left, z = middle && side ? side.z - middle.z : -headX * left, length = Math.hypot(x, z) || 1;
        return { x: x / length, z: z / length };
    }
    /** World units along the ground from a place on it to where it ends in a direction. */
    edge({ x, z }: { x: number; z: number }, way: Course): number {
        const middle = this.at(0, 0, 0);
        let least = FAR;
        for (const side of [this.at(1, 0, 0), this.at(0, 1, 0)]) {
            const toX = (side?.x ?? 0) - (middle?.x ?? 0), toZ = (side?.z ?? 0) - (middle?.z ?? 0), square = toX * toX + toZ * toZ;
            const pace = (way.x * toX + way.z * toZ) / square;
            if (middle && Math.abs(pace) > 1e-5) {
                least = Math.min(least, (Math.sign(pace) - ((x - middle.x) * toX + (z - middle.z) * toZ) / square) / pace);
            }
        }
        return Math.max(0, least);
    }
    /** A place in the world as shares of the hull, as it is now. */
    private toShares(place: Place): readonly number[] | undefined {
        const origin = this.at(0, 0, 0), axes = [this.at(1, 0, 0), this.at(0, 1, 0), this.at(0, 0, 1)];
        return !origin || axes.some((axis) => !axis) ? undefined : axes.map((axis) => {
            const x = axis!.x - origin.x, y = axis!.y - origin.y, z = axis!.z - origin.z;
            return ((place.x - origin.x) * x + (place.y - origin.y) * y + (place.z - origin.z) * z) / (x * x + y * y + z * z);
        });
    }
    /** The openings of its model, as shares of the hull, so that they stay where they are on it whatever it does. */
    private findExits(): readonly Exit[] {
        const { exits, hasDoors } = this.loss, found: Exit[] = [];
        for (const place of exits) {
            const shares = this.toShares(place);
            if (shares) {
                const [front, left, up] = shares, isDoor = Math.abs(left) > ASIDE && up < BELOW_ROOF;
                found.push({ front, left: isDoor ? Math.sign(left) : left, up: isDoor ? Math.max(0.55, up) : Math.min(1.05, up), isDoor });
            }
        }
        const doors = found.filter(({ isDoor }) => isDoor);
        if (hasDoors) {
            // Models have one door with a name, and there is always another one on the other side.
            return doors.length ? [...doors, ...doors.map((door) => ({ ...door, left: -door.left }))] : DOORS;
        }
        const hatches = found.filter(({ isDoor, up }) => !isDoor && up > 0.4);
        return hatches.length ? hatches : doors.length ? doors : [HATCH];
    }
}
/** @param sign -1 = the other way */
function point(axis: Place, from: Place, to: Place, sign: number): void {
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, length = (Math.hypot(x, y, z) || 1) * sign;
    axis.x = x / length;
    axis.y = y / length;
    axis.z = z / length;
}
