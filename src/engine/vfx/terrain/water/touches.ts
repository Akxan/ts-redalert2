import { AirKind, type AirField, type Flow } from "../../air/AirField";
import { TRAIL_SIZE, type AirSource } from "../../air/AirSource";
/** A jet gets wider by this share of its way, see `blowJet`. */
const SPREAD = 0.107;
/** A jet that points down by at least this share blows a hole into the water, any other one draws a line. */
const STEEP = 0.15;
/** World units behind a nozzle at which a level jet is looked at, and up to which share of its reach. */
const BEHIND = 220;
const REACH_SHARE = 0.8;
/** Length of the line that it draws there, and half the width of the thinnest one. */
const LINE = 90;
const THINNEST = 24;
/** Places of the trail of a plane between which its two whirls have come down, and where they are, in spans from its middle. */
const FIRST = 1;
const LAST = 2;
const ASIDE = 0.45;
/** World units above the water at which the air is felt, and world units per second below which it leaves no trace. */
const ABOVE = 14;
const FAINT = 170;
/** Where moving air from above or behind something meets the water. */
export interface Touch {
    /** Line along which it does, the same place twice for a hole. */
    fromX: number;
    fromZ: number;
    x: number;
    z: number;
    /** Half its width in world units. */
    wide: number;
    /** World units per second of the air that runs over the water there. */
    speed: number;
    isHole: boolean;
}
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Finds out where the gas of jets and rockets and the whirls behind the wings of low planes reach open water. */
export class Touches {
    private readonly touch: Touch = { fromX: 0, fromZ: 0, x: 0, z: 0, wide: 0, speed: 0, isHole: false };
    /**
     * @param levelAt Height of the water at a place, NaN where there is none
     * @param visit Gets the same object every time
     */
    constructor(private readonly air: AirField, private readonly levelAt: (x: number, z: number) => number, private readonly visit: (touch: Readonly<Touch>) => void) { }
    update(): void {
        this.air.forEachOf(AirKind.Jet, this.followJet);
        this.air.forEachOf(AirKind.Wake, this.followWings);
    }
    private readonly followJet = ({ x, y, z, dirX, dirY, dirZ, reach, radius }: Readonly<AirSource>): void => {
        const { touch, levelAt } = this, below = levelAt(x, z), isHole = dirY < -STEEP;
        const high = y - (Number.isNaN(below) ? levelAt(x + dirX * BEHIND, z + dirZ * BEHIND) : below), way = isHole ? high / -dirY : Math.max(BEHIND, high / SPREAD);
        if (!(high > 0) || way > reach * REACH_SHARE) {
            return;
        }
        touch.isHole = isHole;
        touch.fromX = x + dirX * way;
        touch.fromZ = z + dirZ * way;
        touch.x = touch.fromX + (isHole ? 0 : dirX * LINE);
        touch.z = touch.fromZ + (isHole ? 0 : dirZ * LINE);
        touch.wide = Math.max(THINNEST, radius + SPREAD * way * 0.8);
        this.tell();
    };
    private readonly followWings = ({ trail, count, span }: Readonly<AirSource>): void => {
        if (!trail || !span || count <= LAST) {
            return;
        }
        const { touch } = this, from = LAST * TRAIL_SIZE, to = FIRST * TRAIL_SIZE, wayX = trail[to] - trail[from], wayZ = trail[to + 2] - trail[from + 2], way = Math.hypot(wayX, wayZ);
        if (way < 1) {
            return;
        }
        for (let side = -1; side <= 1; side += 2) {
            const offX = (-wayZ / way) * side * ASIDE * span, offZ = (wayX / way) * side * ASIDE * span;
            touch.isHole = false;
            touch.fromX = trail[from] + offX;
            touch.fromZ = trail[from + 2] + offZ;
            touch.x = trail[to] + offX;
            touch.z = trail[to + 2] + offZ;
            touch.wide = THINNEST;
            this.tell();
        }
    };
    private tell(): void {
        const { touch, air } = this, { x, z, fromX, fromZ } = touch, level = this.levelAt(x, z);
        flow.x = flow.y = flow.z = 0;
        if (Number.isNaN(level) || !air.sourcesAt((x + fromX) / 2, level + ABOVE, (z + fromZ) / 2, flow)) {
            return;
        }
        // What comes straight down runs out to all sides.
        touch.speed = Math.hypot(flow.x, flow.z) + Math.max(0, -flow.y);
        if (touch.speed > FAINT) {
            this.visit(touch);
        }
    }
}
