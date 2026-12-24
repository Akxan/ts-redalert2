import { Vector3 } from "three";
import { Foliage } from "@/engine/view3d/plants/plantNature";
import { plantWind } from "@/engine/view3d/plants/plantWind";
import type { TreeSway } from "@/engine/view3d/plants/TreeSway";
import { airField } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import { crownOf, type Crown } from "./crowns";
import type { LeafBudget } from "./leafBudget";
import { LeafShape, mixColors } from "./leafKinds";
import { leafSwarm } from "./LeafSwarm";
/** World units per second of wind at its crown from which a tree loses leaves, and how that grows. */
const TEARING = 420;
const TEARING_STEP = 1000;
/** Share of its loose leaves that a tree loses in a second, in a wind that is one step above the first one. */
const TEARING_RATE = 0.12;
/** Leaves that hang loosely on one tree, and how many follow per second. */
const LOOSE = 90;
const LOOSENED = 0.35;
/** Leaves that the front of the strongest explosion shakes off one tree, whatever hangs loosely. */
const SHAKEN_OFF = 42;
/** Seconds between two leaves that fall in calm air, anywhere in the picture, and the wind that doubles their number. */
const CALM_SECONDS = 1.6;
const BREEZE = 130;
/** Trees in the picture that make up a wood: of fewer trees fewer leaves fall. */
const WOOD = 14;
/** From this wind on twigs break, this many per second and tree one step above it. */
const BREAKING = 1050;
const TWIGS = 0.5;
/** Share of the leaves that have turned already, and into what. */
const TURNED = 0.22;
const YELLOW = 0xb08a2e;
const BROWN = 0x7d5a2c;
/** What an explosion close by makes of them. */
const CHAR = 0x2b2119;
/** Seconds between two looks at who has left the picture. */
const LOOK_SECONDS = 0.25;
/** The leaves of palms are blades as well, but longer. */
const FROND = 1.7;
export interface LostTree {
    readonly sway: TreeSway;
    readonly crown: Crown;
    /** Leaves that can be torn off right now. */
    loose: number;
    /** Share of the front of an explosion that has passed already. */
    shock: number;
    /** Leaves that lie below it since the beginning, below 0 before somebody has looked. */
    below: number;
    /** Its number for `leafSwarm`. */
    readonly home: number;
    isPresent: boolean;
}
const spot = new Vector3();
/** What the wind, rotors and explosions tear off the trees, and the leaf that comes down now and then on a quiet day. */
export class TreeLoss {
    /** All trees that were ever seen. A tree keeps what it has lost. */
    readonly trees: LostTree[] = [];
    /** Those in the picture. */
    readonly present: LostTree[] = [];
    private known = new WeakMap<TreeSway, LostTree>();
    /** Pieces that may come off now. */
    private credit = 0;
    private calm = CALM_SECONDS;
    private look = 0;
    private first = 0;
    /** @param onComing A tree comes into the picture @param onGoing It has left it */
    constructor(private readonly ctx: VfxContext, private readonly onComing: (tree: LostTree) => void, private readonly onGoing: (tree: LostTree) => void) { }
    /** @param dt Seconds since the last frame */
    update(dt: number, budget: LeafBudget): void {
        this.meet();
        this.look -= dt;
        if (this.look <= 0) {
            this.look = LOOK_SECONDS;
            this.part();
        }
        // A crowd shares what there is room for.
        this.credit = Math.min(budget.flying * 0.3, this.credit + budget.flying * 0.16 * dt, budget.flying - leafSwarm.flying);
        this.tear(dt);
        this.drop(dt);
    }
    clear(): void {
        this.present.length = this.trees.length = 0;
        this.known = new WeakMap();
    }
    /**
     * Throws pieces of a crown into the air.
     * @param speed World units per second to all sides
     * @param char 0..1, how singed they are
     */
    throwOff({ sway, crown }: LostTree, count: number, speed: number, char = 0): void {
        const { random } = this.ctx, { figure } = sway;
        for (let i = 0; i < count; i++) {
            const k = random.int(0, crown.count - 1), shape = crown.shapes[k] as LeafShape, { places } = crown;
            spot.set(places[k * 3], places[k * 3 + 1], places[k * 3 + 2]).multiplyScalar(figure.scale).applyQuaternion(figure.turn);
            const high = spot.y;
            sway.moveAlong(spot.add(figure.place), high);
            const color = mixColors(turnColor(crown.colors[k], shape, random.next()), CHAR, char * random.next());
            leafSwarm.launch(shape, color, spot.x, spot.y, spot.z, sway.windX * 0.35 + random.spread(speed), sway.windY * 0.35 + random.spread(speed * 0.6),
                sway.windZ * 0.35 + random.spread(speed), random, shape === LeafShape.Blade ? FROND : 1);
        }
    }
    private meet(): void {
        const { arrived } = plantWind;
        for (const sway of arrived) {
            let tree = this.known.get(sway);
            if (!tree) {
                const crown = crownOf(sway.figure.model);
                if (!crown) {
                    continue;
                }
                this.known.set(sway, (tree = { sway, crown, loose: LOOSE, shock: 0, below: -1, home: this.trees.length, isPresent: false }));
                this.trees.push(tree);
            }
            if (!tree.isPresent) {
                tree.isPresent = true;
                this.present.push(tree);
                this.onComing(tree);
            }
        }
        arrived.length = 0;
    }
    private part(): void {
        const { present } = this;
        for (let i = present.length - 1; i >= 0; i--) {
            const tree = present[i];
            tree.loose = Math.min(LOOSE, tree.loose + LOOSENED * LOOK_SECONDS);
            if (tree.sway.seen < plantWind.frame - 2) {
                tree.isPresent = false;
                present.splice(i, 1);
                this.onGoing(tree);
            }
        }
    }
    private tear(dt: number): void {
        const { ctx: { random }, present } = this, { shaken } = plantWind;
        if (!shaken.length) {
            // Nothing passes any more.
            if (this.first) {
                this.first = 0;
                present.forEach((tree) => (tree.shock = 0));
            }
            return;
        }
        this.first++;
        for (let n = 0; n < shaken.length; n++) {
            // Not always the same ones when there is not enough for all.
            const tree = this.known.get(shaken[(n + this.first) % shaken.length]);
            if (!tree || tree.sway.figure.isReplaced) {
                continue;
            }
            const { sway, crown } = tree, { wind, figure: { place } } = sway;
            const shock = airField.shockAt(place.x, place.y + sway.tall * 0.6, place.z), jolt = Math.max(0, shock - tree.shock);
            tree.shock = Math.max(shock, tree.shock - dt * 1.5);
            if (this.credit < 1) {
                continue;
            }
            if (crown.isLeafy) {
                const force = Math.max(0, (wind - TEARING) / TEARING_STEP), torn = tree.loose * (1 - Math.exp(-dt * TEARING_RATE * force ** 3));
                const count = Math.min(random.round(torn + jolt * SHAKEN_OFF), Math.floor(this.credit));
                tree.loose = Math.max(0, tree.loose - torn);
                this.credit -= count;
                this.throwOff(tree, count, 60 + wind * 0.12, jolt > 0 ? shock * shock : 0);
            }
            if (sway.nature.foliage !== Foliage.Needles || random.chance(0.5)) {
                this.snap(tree, wind, dt, jolt);
            }
        }
    }
    /** Twigs give way as well. */
    private snap(tree: LostTree, wind: number, dt: number, jolt: number): void {
        const { random } = this.ctx, { sway, sway: { figure }, crown } = tree;
        for (let i = random.round(TWIGS * dt * Math.max(0, (wind - BREAKING) / TEARING_STEP) + 1.6 * jolt * jolt); i > 0; i--) {
            const k = random.int(0, crown.count - 1), { places } = crown;
            spot.set(places[k * 3], places[k * 3 + 1], places[k * 3 + 2]).multiplyScalar(figure.scale * 0.85).applyQuaternion(figure.turn);
            const high = spot.y;
            sway.moveAlong(spot.add(figure.place), high);
            this.credit--;
            leafSwarm.launch(LeafShape.Twig, 0x5b4a38, spot.x, spot.y, spot.z, sway.windX * 0.2, sway.windY * 0.2, sway.windZ * 0.2, random, random.range(0.8, 1.5));
        }
    }
    /** On a quiet day a leaf comes down now and then. */
    private drop(dt: number): void {
        const { present, ctx: { random } } = this;
        if (!present.length || this.credit < 1) {
            return;
        }
        this.calm -= dt * Math.min(1, present.length / WOOD) * (1 + Math.hypot(plantWind.x, plantWind.z) / BREEZE);
        if (this.calm <= 0) {
            this.calm = CALM_SECONDS * random.range(0.5, 1.5);
            const tree = random.pick(present);
            if (tree.crown.isLeafy && !tree.sway.figure.isReplaced) {
                this.credit--;
                this.throwOff(tree, 1, 14);
            }
        }
    }
}
/** Leaves do not all have the same green: some are yellow or brown long before they fall. Needles are brown when they come off by themselves. */
export function turnColor(color: number, shape: LeafShape, chance: number): number {
    if (shape === LeafShape.Petal || shape === LeafShape.Twig || chance > TURNED) {
        return color;
    }
    return mixColors(color, chance < TURNED * 0.6 ? YELLOW : BROWN, 0.45 + 1.8 * chance);
}
