import { Coords } from "@/game/Coords";
import type { Clatter, Downfall, Place } from "../../core/VfxSignals";
import type { SmallFabric } from "../../wreck/death/fabric";
import type { SoundTools } from "../SoundTools";
import { getBed } from "./bed";
import { getRuin } from "./ruins";
/** Seconds from the beginning of `treeLean` to the moment at which the crown is on the ground. */
const LEAN = 2.2;
/** Falls that take longer let one hear how the thing gives way. */
const LONG = 0.9;
/** What is seen to land may come so many seconds before or after the time that was told, and so many world units from its foot. */
const TOLERANCE = 0.5;
const NEAR = 7 * Coords.LEPTONS_PER_TILE;
const MOST = 24;
/** Size of what only a whole trunk, pole or mast makes when it lands, see `Clatter`. */
const WHOLE = 2.5;
interface Fall extends Downfall {
    left: number;
}
interface Felled extends Place {
    /** Frames since the match has reported it. */
    age: number;
}
/**
 * Houses, bridges and trees that come down: they break, groan or lean, and hit the ground in the very moment in which one sees it.
 * The time runs with the match, so nothing lands while it is paused.
 */
export class Downfalls {
    private falls: Fall[] = [];
    private felled: Felled[] = [];
    constructor(private tools: SoundTools) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        if (this.felled.length) {
            this.felled = this.felled.filter((tree) => this.wait(tree));
        }
        if (!this.falls.length) {
            return;
        }
        this.falls = this.falls.filter((fall) => {
            fall.left -= seconds;
            // One sees trees and poles land, that is more exact than any forecast.
            const isDue = fall.left <= (isUpright(fall) ? -TOLERANCE : 0);
            if (isDue && !isUpright(fall)) {
                this.land(fall, fall);
            }
            return !isDue;
        });
    }
    clear(): void {
        this.falls.length = this.felled.length = 0;
    }
    /** Something gives way. */
    begin(fall: Downfall): void {
        if (this.falls.length >= MOST) {
            return;
        }
        this.falls.push({ ...fall, left: fall.seconds });
        const { voices, ctx: { random } } = this.tools;
        const { what, fabric, seconds, size } = fall;
        const loudness = getLoudness(size);
        const pitch = getPitch(size);
        if (what === "tree") {
            voices.play("treeCrack", fall, loudness, { pitch });
            this.lean(fall, seconds, loudness, pitch);
            voices.prepare("treeLand");
            return;
        }
        if (what === "pole" || what === "sign") {
            voices.play(what === "pole" ? "woodBreak" : "metalPipe", fall, 1, { pitch: what === "pole" ? 1 : 0.8 });
            return;
        }
        const [breaks, lands, groans] = getRuin(fabric);
        voices.play(breaks, fall, loudness, { pitch });
        voices.prepare(lands);
        if (seconds > LONG) {
            voices.play(groans, fall, loudness * 1.3, { pitch: pitch * 0.9, delay: seconds * random.range(0.1, 0.25) });
        }
    }
    /** A whole trunk or pole lands. @returns Whether it was one of those that fall here */
    clatter(clatter: Clatter): boolean {
        if (!((clatter.size ?? 0) >= WHOLE)) {
            return false;
        }
        const fall = this.falls.find((one) => isUpright(one) && Math.abs(one.left) < TOLERANCE && Math.hypot(one.x - clatter.x, one.z - clatter.z) < NEAR);
        if (fall) {
            this.falls.splice(this.falls.indexOf(fall), 1);
            this.land(fall, clatter);
        }
        return !!fall;
    }
    /** The match has felled a tree. Usually one sees it fall, and `begin` tells how. */
    fell({ x, y, z }: Place): void {
        if (this.felled.length < MOST) {
            this.felled.push({ x, y, z, age: 0 });
        }
    }
    /** @param fabric Left out for the hull of a vehicle */
    creak({ x, y, z }: Place, size: number, fabric: SmallFabric = "steel"): void {
        this.tools.voices.play(getRuin(fabric)[2], { x, y, z }, Math.min(1.3, 0.7 + 0.2 * size), { pitch: 1.12 / Math.cbrt(size) });
    }
    /** @returns Whether somebody may still show how it falls */
    private wait(tree: Felled): boolean {
        if (this.falls.some(({ what, x, z }) => what === "tree" && Math.hypot(x - tree.x, z - tree.z) < Coords.LEPTONS_PER_TILE)) {
            return false;
        }
        if (tree.age++ < 1) {
            return true;
        }
        const { voices } = this.tools;
        voices.play("treeCrack", tree);
        voices.play("treeFall", tree);
        return false;
    }
    /** Branches rush through the air faster and faster, and the end of that is the landing. */
    private lean(place: Place, seconds: number, loudness: number, pitch: number): void {
        const length = LEAN / pitch;
        this.tools.voices.play("treeLean", place, loudness, { pitch, delay: Math.max(0, seconds - length), skip: Math.max(0, length - seconds) * pitch });
    }
    /** @param place Where it is on the ground now */
    private land({ what, fabric, size }: Fall, { x, y, z }: Place): void {
        const { voices, ctx, ctx: { random } } = this.tools;
        const place = { x, y, z };
        const bed = getBed(ctx, x, y, z);
        if (bed === "water") {
            // Every piece of it makes its own splash.
            return;
        }
        const isSoft = bed === "snow" || bed === "sand" || bed === "mud";
        const loudness = getLoudness(size) * (isSoft ? 0.85 : 1);
        const pitch = getPitch(size);
        if (what === "tree") {
            voices.play("treeLand", place, loudness, { pitch });
        }
        else if (what === "pole") {
            voices.play("dropLog", place, 1.3, { pitch: 0.72, tone: isSoft ? 1500 : undefined });
        }
        else if (what === "sign") {
            voices.play("metalPipe", place, 1.1, { pitch: 0.72, tone: isSoft ? 2500 : undefined });
            voices.play("dropSheet", place, 0.8, { pitch: 1.1, delay: 0.02 });
        }
        else {
            voices.play(getRuin(fabric)[1], place, loudness, { pitch });
            if (fabric === "concrete") {
                voices.play("gravelSpill", place, loudness, { delay: random.range(0.5, 1.1) });
            }
        }
    }
}
function isUpright({ what }: Downfall): boolean {
    return what === "tree" || what === "pole" || what === "sign";
}
function getLoudness(size: number): number {
    return Math.min(1.35, 0.55 + 0.45 * Math.sqrt(size));
}
/** What is larger sounds lower. */
function getPitch(size: number): number {
    return Math.min(1.25, Math.max(0.78, Math.pow(size, -0.25)));
}
