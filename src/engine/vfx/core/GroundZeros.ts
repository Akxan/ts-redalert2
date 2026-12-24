import { Signal } from "./Signal";
/** Explosions as strong as this leave nothing standing around them. The missile has 12, the bomb of a demolition truck 4. */
export const RAZING_POWER = 3;
/** How far everything is swept away, and how far it still singes, in radii of the hole. */
const FLAT = 2.2;
const REACH = 3.6;
/** World units per second at which the front of the pressure runs over the ground. */
export const FRONT_SPEED = 3300;
/** So many are remembered, the oldest one goes first. */
const MOST = 6;
/** Ages in seconds at which the hole is swept clean, how much of it, and how long the fire hides that. */
const CLEARINGS = [0.15, 0.9, 2.4, 5, 9];
const CLEAN = 0.94;
const HIDING = 1.4;
/** Longer than any building needs to come down, in seconds. */
const PATIENCE = 12;
/** What is closer to the centre than this is pushed in any direction. */
const CENTRE = 24;
/** How hard a place is hit, from the edge to the centre. */
export enum Ring {
    None = 0,
    /** Walls and grass are burnt on the side of the blast. */
    Edge = 1,
    /** Everything is pressed flat and swept outwards. */
    Flat = 2,
    /** The hole: nothing is left. */
    Core = 3
}
/** Nothing may lie in a hole any more. */
export interface Clearing {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    /** Nobody sees it go. */
    readonly isHidden: boolean;
}
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** What a building covers: its corner with the smallest coordinates, and its sides. */
export interface Area {
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly depth: number;
}
/** Where one of the strongest explosions hit the ground, and what it does around that place. All lengths are world units. */
export class GroundZero implements Point {
    /** Match seconds since then. */
    age = 0;
    /** How often the hole was swept clean. */
    clearings = 0;
    /** Nothing is left of it any more. */
    isOvergrown = false;
    /** How far the hole is swept clean. */
    readonly clean: number;
    readonly flat: number;
    readonly reach: number;
    /** @param core Radius of the hole */
    constructor(readonly x: number, readonly y: number, readonly z: number, readonly power: number, readonly core: number) {
        this.clean = core * CLEAN;
        this.flat = core * FLAT;
        this.reach = core * REACH;
    }
    distanceTo(x: number, z: number): number {
        return Math.hypot(x - this.x, z - this.z);
    }
    ringAt(x: number, z: number): Ring {
        const distance = this.distanceTo(x, z);
        return distance < this.core ? Ring.Core : distance < this.flat ? Ring.Flat : distance < this.reach ? Ring.Edge : Ring.None;
    }
    /** How hard it pushes there: 1 at the edge of the hole, 0 where things begin to stand. */
    forceAt(x: number, z: number): number {
        return Math.max(0, Math.min(1, (this.flat - this.distanceTo(x, z)) / (this.flat - this.core)));
    }
    /** How hot it gets there: 1 up to where everything lies flat, 0 where the fire ends. */
    heatAt(x: number, z: number): number {
        return Math.max(0, Math.min(1, (this.reach - this.distanceTo(x, z)) / (this.reach - this.flat)));
    }
    /** Seconds until the front of the pressure is there. */
    delayAt(x: number, z: number): number {
        return this.distanceTo(x, z) / FRONT_SPEED;
    }
    /** Unit vector along the ground away from the centre. @param turn Angle for what stands right there */
    pushAt(x: number, z: number, turn: number): { dirX: number; dirZ: number } {
        const distance = this.distanceTo(x, z);
        return distance > CENTRE ? { dirX: (x - this.x) / distance, dirZ: (z - this.z) / distance } : { dirX: Math.cos(turn), dirZ: Math.sin(turn) };
    }
}
/** The strongest explosions of a match. Everybody who has to do with what they leave asks here. */
export class GroundZeros {
    /** Right after the match has reported what died of it, in the same tick. */
    readonly onStrike = new Signal<GroundZero>();
    /** Whatever has left something in the hole takes it away: right before `onStrike`, and later once more what fell back into the heat. */
    readonly onClear = new Signal<Clearing>();
    /** Whether something that stands there keeps up the earth of a hole, which goes down as soon as it is gone. The ground sets this. */
    holds?: (area: Area) => boolean;
    /** What is coming down on such earth right now, and how many seconds it waits for that at most. */
    private readonly loads = new Map<Area, number>();
    private known: GroundZero[] = [];
    /** Their missiles have ended, but the match has not said yet that they went off. One can set off another. */
    private due: GroundZero[] = [];
    get all(): readonly GroundZero[] {
        return this.known;
    }
    /**
     * The match lets things die before it reports the explosion, but the missile ends before all of them.
     * @param core Radius of the hole
     */
    expect({ x, y, z }: Point, power: number, core: number): void {
        this.due.push(new GroundZero(x, y, z, power, core));
    }
    /** It goes off. */
    strike({ x, y, z }: Point, power: number, core: number): GroundZero {
        const { known } = this;
        const zero = this.due.find((due) => due.power === power && due.distanceTo(x, z) < 1) ?? new GroundZero(x, y, z, power, core);
        this.due = this.due.filter((due) => due !== zero);
        known.push(zero);
        if (known.length > MOST) {
            known.shift();
        }
        this.sweep(zero);
        this.onStrike.emit(zero);
        return zero;
    }
    /** The one that hits a place right now, the match has not gone on since. */
    findFresh(x: number, z: number): GroundZero | undefined {
        const fresh = [...this.due, ...this.known.filter((zero) => zero.age === 0)].filter((zero) => zero.ringAt(x, z) !== Ring.None);
        return fresh.sort((a, b) => a.distanceTo(x, z) / a.core - b.distanceTo(x, z) / b.core)[0];
    }
    /** Something begins to fall on earth that keeps up only as long as `relieve` has not been called. */
    burden(area: Area): void {
        this.loads.set(area, PATIENCE);
    }
    relieve(area: Area): void {
        this.loads.delete(area);
    }
    isLoaded(x: number, z: number): boolean {
        for (const load of this.loads.keys()) {
            if (x > load.x && z > load.z && x < load.x + load.width && z < load.z + load.depth) {
                return true;
            }
        }
        return false;
    }
    /** Call it once per frame after all others have seen the new ones. */
    update(dt: number): void {
        this.due.length = 0;
        for (const [load, seconds] of this.loads) {
            seconds > dt ? this.loads.set(load, seconds - dt) : this.loads.delete(load);
        }
        for (const zero of this.known) {
            // Also while the match stands still, or everything would die in it once more.
            zero.age += Math.max(dt, 1e-6);
            if (zero.age > CLEARINGS[zero.clearings]) {
                zero.clearings++;
                this.sweep(zero);
            }
        }
    }
    clear(): void {
        this.known.length = this.due.length = 0;
        this.holds = undefined;
        this.loads.clear();
        this.onStrike.clear();
        this.onClear.clear();
    }
    private sweep({ x, z, clean, age }: GroundZero): void {
        this.onClear.emit({ x, z, radius: clean, isHidden: age < HIDING });
    }
}
