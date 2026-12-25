import type { Matter } from "./matter";
/** How worn down a target is, in the steps that show. */
export enum Condition {
    Healthy = 0,
    Worn = 1,
    Damaged = 2,
    Dying = 3
}
/** The part a mark belongs to and turns with. */
export enum Part {
    Body = 0,
    Turret = 1
}
/** Traces of hits, from the least to the worst. What they look like depends on what the target is made of. */
export enum MarkKind {
    /** Blood of somebody who stood close by. */
    Blood = 0,
    /** Colours that have faded under radiation. */
    Bleach = 1,
    /** Scratch in the paint, hole of a bullet in plaster, graze on a body. */
    Graze = 2,
    /** Grey star of lead where a bullet has burst on armour. */
    Speck = 3,
    /** Small crater in armour, chipped plaster, wound. */
    Pit = 4,
    /** Long bright furrow of a shot that has glanced off. */
    Groove = 5,
    Scorch = 6,
    /** Paint that has boiled and burnt off. */
    Blister = 7,
    /** Branches burnt in by electricity. */
    Arc = 8,
    /** Parallel scratches of something that was crushed, of teeth or of claws. */
    Scrape = 9,
    Dent = 10,
    /** Plates that sound has shaken into waves. */
    Ripple = 11,
    Crack = 12,
    /** Eaten away, it has run down. */
    Acid = 13,
    /** Molten streak of a beam. */
    Melt = 14,
    /** Shot through armour, breach in a wall. */
    Hole = 15,
    /** A plate or a piece of the wall is gone. */
    Gap = 16,
    /** Loose ends that move from here on: a torn cable or hose, a curtain in a broken window, a burst pipe or tank. */
    Cable = 17,
    Cloth = 18,
    Leak = 19
}
export type LooseKind = MarkKind.Cable | MarkKind.Cloth | MarkKind.Leak;
/** Traces that only models show. The pictures of the classic view are too coarse for them. */
export type FineKind = MarkKind.Bleach | MarkKind.Speck | MarkKind.Groove | MarkKind.Blister | MarkKind.Scrape | MarkKind.Ripple | MarkKind.Acid;
/** Marks that lie flat on the surface, in both views. */
export type FlatKind = Exclude<MarkKind, LooseKind | FineKind>;
const FINE: ReadonlySet<MarkKind> = new Set<FineKind>([MarkKind.Bleach, MarkKind.Speck, MarkKind.Groove, MarkKind.Blister, MarkKind.Scrape, MarkKind.Ripple, MarkKind.Acid]);
/**
 * A place on the surface of a target in world units, in the space of the 3D models. Units: x to the front, y up,
 * z to the right, origin on the ground in the middle or on the ring of the turret. Structures: x and z along the
 * axes of the map from the corner of the footprint where both are smallest.
 */
export interface SurfacePoint {
    readonly part: Part;
    /** The same as a number in the model that shows the target. The place is then the one on that model as it was built, see `ModelSpot`. */
    readonly piece?: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Unit vector that points out of the surface. */
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    /** What the target is made of there, its paint as an index of the master palette, and the direction in which the shot came in, on the model as it was built. */
    readonly matter?: Matter;
    readonly color?: number;
    readonly way?: readonly [x: number, y: number, z: number];
}
export interface HitMark<Kind extends MarkKind = MarkKind> extends SurfacePoint {
    readonly kind: Kind;
    /** 1 = usual for its kind. */
    readonly size: number;
    /** Direction of a streak on the surface in radians. */
    readonly turn: number;
    /** 0 to 1, how much it glowed at first. */
    readonly heat: number;
    /** Reading of `HitState.now` when it was made. */
    readonly born: number;
    /** Tells apart marks that are otherwise the same. */
    readonly seed: number;
    /** Of blood: reading of `HitState.washed` when it was made. */
    readonly bled?: number;
}
/** What a soldier does because of a hit, in the order in which one gives way to the next. */
export enum Reaction {
    None = 0,
    Duck = 1,
    Flinch = 2,
    Cower = 3,
    Retch = 4,
    Stagger = 5,
    Twitch = 6,
    Burn = 7,
    /** Knocked over: flies, lies, gets up. */
    Fall = 8
}
export interface RunningReaction {
    readonly kind: Reaction;
    /** Way he is pushed along the axes of the map, a unit vector. */
    readonly dirX: number;
    readonly dirZ: number;
    /** 0 to 1. */
    readonly force: number;
    readonly seconds: number;
    readonly born: number;
    readonly seed: number;
}
/** What hits have done to the parts of a vehicle that can move. */
export interface LooseState {
    /** Sides that have lost their track: -1 = left, 1 = right. */
    readonly bare: Set<-1 | 1>;
    /** Numbers of the wheels without air. */
    readonly flat: Set<number>;
    /** Hatches that were thrown open, by the number of their part. */
    readonly hatches: Map<number, OpenHatch>;
    /** Radians by which the hull leans over to where air or track is missing, to the front and to the right. */
    listFront: number;
    listRight: number;
    /** Things that have fallen off its deck. */
    dropped: number;
    /** The lid of a hatch was blown away. */
    isOpen?: boolean;
}
export interface OpenHatch {
    /** Reading of `HitState.now`. */
    readonly born: number;
    /** 0 to 1, how far. */
    readonly force: number;
    /** What it does after that. */
    readonly end: "open" | "falls" | "closes";
}
/** All that hits have done to one unit or building. */
export class TargetState {
    readonly marks: HitMark[] = [];
    /** Percent. */
    health = 100;
    /** Radians by which its springs or its hull have given way for good, towards the front and to the right. */
    listFront = 0;
    listRight = 0;
    /** Plates, helmet and other parts that were struck off so far. */
    lostParts = 0;
    /** What has come loose on the model of a unit, see `LooseParts`. */
    loose?: LooseState;
    /** Seconds that electricity still runs through it, and that it still burns. */
    shocked = 0;
    burning = 0;
    /** 0 to 1, what radiation has done to a soldier. */
    sickness = 0;
    reaction?: RunningReaction;
    /** Whether the marks are on a model of the 3D view or on the picture of the classic one. */
    isOnModel?: boolean;
    /** Where it is under repair, for a moment after every bit of health that comes back. */
    repair?: { readonly place: SurfacePoint; readonly until: number };
    /** Seconds since whoever shows it has looked at it, and whether only its old marks were to be seen then. */
    waited = 0;
    isQuiet = false;
    /** The marks at that look: how many there were, and the youngest one. */
    private lookedAt = 0;
    private youngest?: HitMark;
    get condition(): Condition {
        return getCondition(this.health);
    }
    /** Whether a reaction, electricity, fire, sickness or a repair goes on. */
    get isBusy(): boolean {
        return !!this.reaction || !!this.repair || this.shocked > 0 || this.burning > 0 || this.sickness > 0;
    }
    /** Whether marks have come or gone since `look`. New ones are always the last ones. */
    get hasNewMarks(): boolean {
        const { marks } = this;
        return marks.length !== this.lookedAt || marks[marks.length - 1] !== this.youngest;
    }
    /** Call it when all marks have been shown. */
    look(isQuiet: boolean): void {
        const { marks } = this;
        this.waited = 0;
        this.isQuiet = isQuiet;
        this.lookedAt = marks.length;
        this.youngest = marks[marks.length - 1];
    }
}
export interface HitLimits {
    marksPerTarget: number;
    marksInTotal: number;
}
/** Seconds after which only a third of the glow of a small mark is left. */
const COOLING_SECONDS = 1.1;
/** Sickness that is gone per second. */
const RECOVERY = 0.03;
/** Repairs come in steps about a second apart. */
const REPAIR_SECONDS = 1.7;
/** Until the blood of others is gone, how much faster a cloudburst takes it away, and how often somebody looks for such blood. */
const BLOOD_SECONDS = 70;
const RINSING = 5;
const WASH_SECONDS = 1;
/** Share of a reaction after which the same one can start again. */
const REPEAT_SHARE = 0.7;
/**
 * Remembers what hits have done to every target, without drawing anything: the marks on its surface, how worn
 * down it is, what a soldier does because of it. Everything that shows a match can read it.
 */
export class HitState {
    /** Seconds of the match. */
    now = 0;
    /** The same for blood, which rain makes older. */
    private washed = 0;
    private targets = new Map<object, TargetState>();
    private count = 0;
    /** When somebody looked for old blood last. */
    private looked = 0;
    constructor(private limits: HitLimits) { }
    get markCount(): number {
        return this.count;
    }
    get size(): number {
        return this.targets.size;
    }
    setLimits(limits: HitLimits): void {
        this.limits = limits;
        for (const state of this.targets.values()) {
            this.trim(state, limits.marksPerTarget);
        }
        this.trimAll(limits.marksInTotal);
    }
    /** @param rain 0..1 */
    update(dt: number, rain = 0): void {
        this.now += dt;
        this.washed += dt * (1 + rain * RINSING);
        for (const state of this.targets.values()) {
            if (!state.isBusy) {
                continue;
            }
            state.shocked = Math.max(0, state.shocked - dt);
            state.burning = Math.max(0, state.burning - dt);
            state.sickness = Math.max(0, state.sickness - dt * RECOVERY);
            const { reaction, repair } = state;
            if (reaction && this.now - reaction.born >= reaction.seconds) {
                state.reaction = undefined;
            }
            if (repair && this.now >= repair.until) {
                state.repair = undefined;
            }
        }
        if (this.now - this.looked >= WASH_SECONDS) {
            this.looked = this.now;
            this.wash(BLOOD_SECONDS);
        }
    }
    /** Takes away the blood that is older than some seconds. */
    wash(seconds: number): void {
        for (const { marks } of this.targets.values()) {
            for (let i = marks.length - 1; i >= 0; i--) {
                if (marks[i].kind === MarkKind.Blood && this.washed - (marks[i].bled ?? 0) >= seconds) {
                    marks.splice(i, 1);
                    this.count--;
                }
            }
        }
    }
    /** Undefined for what was never hit. */
    find(target: object): TargetState | undefined {
        return this.targets.get(target);
    }
    open(target: object): TargetState {
        let state = this.targets.get(target);
        if (!state) {
            state = new TargetState();
            this.targets.set(target, state);
        }
        return state;
    }
    /** Adds a mark. The least important old one makes room for it. */
    mark(target: object, mark: Omit<HitMark, "born">): HitMark | undefined {
        const { marksPerTarget, marksInTotal } = this.limits;
        if (marksPerTarget < 1 || marksInTotal < 1) {
            return undefined;
        }
        const state = this.open(target);
        this.trim(state, marksPerTarget - 1);
        this.trimAll(marksInTotal - 1);
        const made = mark.kind === MarkKind.Blood ? { ...mark, born: this.now, bled: this.washed } : { ...mark, born: this.now };
        state.marks.push(made);
        this.count++;
        return made;
    }
    /** Takes away the marks that repairs have reached: the share that is left follows the health that is missing. */
    mend(target: object, health: number): HitMark[] {
        const state = this.targets.get(target);
        if (!state) {
            return [];
        }
        const missing = 100 - state.health;
        const share = health >= 100 || missing <= 0 ? 0 : Math.min(1, (100 - health) / missing);
        state.health = health;
        state.listFront *= share;
        state.listRight *= share;
        const mended = state.marks.splice(0, state.marks.length - Math.floor(state.marks.length * share));
        this.count -= mended.length;
        const place = mended[mended.length - 1] ?? state.repair?.place ?? state.marks[0];
        state.repair = place && { place, until: this.now + REPAIR_SECONDS };
        return mended;
    }
    /** Starts a reaction unless he is busy with a stronger one or has just begun with the same. */
    react(target: object, reaction: Omit<RunningReaction, "born">): boolean {
        const state = this.open(target);
        const running = state.reaction;
        if (running && (running.kind > reaction.kind || (running.kind === reaction.kind && this.now - running.born < running.seconds * REPEAT_SHARE))) {
            return false;
        }
        state.reaction = { ...reaction, born: this.now };
        return true;
    }
    /** Takes all marks away. @returns How many there were */
    clean(target: object): number {
        const count = this.targets.get(target)?.marks.splice(0).length ?? 0;
        this.count -= count;
        return count;
    }
    forget(target: object): void {
        const state = this.targets.get(target);
        if (state) {
            this.count -= state.marks.length;
            this.targets.delete(target);
        }
    }
    clear(): void {
        this.targets.clear();
        this.count = 0;
    }
    [Symbol.iterator](): IterableIterator<[object, TargetState]> {
        return this.targets.entries();
    }
    private trim(state: TargetState, most: number): void {
        while (state.marks.length > most) {
            let least = 0;
            state.marks.forEach(({ kind }, i, marks) => {
                if (kind < marks[least].kind) {
                    least = i;
                }
            });
            state.marks.splice(least, 1);
            this.count--;
        }
    }
    private trimAll(most: number): void {
        for (const state of this.targets.values()) {
            if (this.count <= most) {
                return;
            }
            this.trim(state, Math.max(0, state.marks.length - (this.count - most)));
        }
    }
}
/** Whether both views can show it as something flat. */
export function isFlat(mark: HitMark): mark is HitMark<FlatKind> {
    return mark.kind < MarkKind.Cable && !FINE.has(mark.kind);
}
export function isLoose(mark: HitMark): mark is HitMark<LooseKind> {
    return mark.kind >= MarkKind.Cable;
}
export function getCondition(health: number): Condition {
    return health > 75 ? Condition.Healthy : health > 50 ? Condition.Worn : health > 25 ? Condition.Damaged : Condition.Dying;
}
/** 0 to 1, how much a mark still glows. Big ones stay hot for longer. */
export function getGlow({ heat, size, born }: HitMark, now: number): number {
    return heat * Math.exp(-(now - born) / (COOLING_SECONDS * (0.6 + size)));
}
/** Reading of `HitState.now` just after a mark has begun to glow less than this. */
export function getCooling({ heat, size, born }: HitMark, glow: number): number {
    return heat > glow ? born + COOLING_SECONDS * (0.6 + size) * Math.log(heat / glow) + 0.01 : born;
}
