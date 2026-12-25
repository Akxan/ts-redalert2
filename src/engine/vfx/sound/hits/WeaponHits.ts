import { HitMaterial } from "../../combat/ImpactFx";
import type { Blast, Place, Shot, Strike } from "../../core/VfxSignals";
import { HitSource } from "../../hits/HitSource";
import type { SmallFabric } from "../../wreck/death/fabric";
import type { SingleName } from "../levels";
import type { SoundTools } from "../SoundTools";
import { getBed, type Bed } from "./bed";
import { getRuin } from "./ruins";
import type { Salvo } from "./Salvo";
/** What is heard of a hit: the recording, and how loud and how high it is played. */
type Sound = readonly [name: SingleName, loudness?: number, pitch?: number];
/** Units have armour, buildings of steel are clad in sheets. */
type Target = "armor" | "sheet" | "stone" | "wood" | "sand" | "glass";
/** Glass left out: every bullet makes the same star in it, and what is heavier breaks the pane, which `Blows` tells. */
type Row = Readonly<Record<Exclude<Target, "glass">, Sound> & { glass?: Sound }>;
const PANE: Sound = ["shotGlass"];
const TARGETS: Readonly<Record<SmallFabric, Target>> = { steel: "sheet", concrete: "stone", wood: "wood", sand: "sand" };
const BULLET: Row = { armor: ["shotArmor"], sheet: ["shotSheet"], stone: ["shotStone"], wood: ["shotWood"], sand: ["shotSand", 1.1, 0.9] };
/** Splinters, of flak or of something that blew up beside the target. */
const SPLINTERS: Row = {
    armor: ["fragArmor"], sheet: ["fragArmor", 0.9, 0.82], stone: ["fragStone"], wood: ["shotWood", 1.2, 0.9], sand: ["shotSand", 1.3, 0.85],
};
/** What bursts on the outside: a boom inside of the target. */
const CHARGE: Row = {
    armor: ["hullBoom"], sheet: ["shellSheet", 1.1, 0.85], stone: ["shellStone", 1.1, 0.85], wood: ["shellWood", 1.1, 0.88], sand: ["shotSand", 1.6, 0.68],
};
/** What each kind of weapon does to each kind of target. Flames and rays that nobody hears arrive are missing. */
const ROWS: Partial<Record<HitSource, Row>> = {
    [HitSource.Rifle]: BULLET,
    [HitSource.MachineGun]: { ...BULLET, armor: ["shotArmor", 1.1, 0.94], stone: ["shotStone", 1.1, 0.95] },
    [HitSource.Sniper]: { armor: ["shotArmor", 1.35, 0.85], sheet: ["shotSheet", 1.3, 0.85], stone: ["shotStone", 1.35, 0.86], wood: ["shotWood", 1.3, 0.88], sand: ["shotSand", 1.2, 0.82] },
    [HitSource.Flak]: SPLINTERS,
    [HitSource.Autocannon]: { armor: ["autoArmor"], sheet: ["shellSheet", 0.6, 1.25], stone: ["fragStone", 1.2, 0.85], wood: ["shotWood", 1.4, 0.8], sand: ["shotSand", 1.4, 0.78] },
    [HitSource.Shell]: { armor: ["shellArmor"], sheet: ["shellSheet"], stone: ["shellStone"], wood: ["shellWood"], sand: ["shotSand", 1.5, 0.7] },
    [HitSource.Artillery]: CHARGE,
    [HitSource.Rocket]: CHARGE,
    [HitSource.Bomb]: CHARGE,
    [HitSource.Blast]: CHARGE,
    [HitSource.Torpedo]: { ...CHARGE, armor: ["hullDeep"], sheet: ["hullDeep", 0.9, 1.1] },
    [HitSource.Beam]: { armor: ["beamMetal"], sheet: ["beamMetal", 1, 0.88], stone: ["beamStone"], wood: ["beamStone", 0.8, 1.1], sand: ["beamStone", 0.8, 0.9] },
    [HitSource.Tesla]: { armor: ["arcMetal"], sheet: ["arcMetal", 1, 0.88], stone: ["fragStone", 0.9, 1.1], wood: ["woodBreak", 0.8, 1.1], sand: ["sandPuff", 1.2] },
    [HitSource.Bite]: { armor: ["clawMetal"], sheet: ["clawMetal", 1, 0.85], stone: ["kickStone", 1.6], wood: ["woodPlank", 0.9], sand: ["sandPuff"] },
    [HitSource.Saw]: { armor: ["sawMetal"], sheet: ["sawMetal", 1, 0.9], stone: ["kickStone", 1.6], wood: ["woodPlank", 0.9], sand: ["sandPuff"] },
    [HitSource.Sound]: { armor: ["hullDeep", 0.6, 1.2], sheet: ["groanSteel", 1.4], stone: ["wallCrack"], wood: ["groanWood", 1.4], sand: ["sandPuff"] },
};
/** A shell that armour throws off. */
const GLANCE: Sound = ["shellGlance"];
const GROUND: Readonly<Record<Bed, Sound>> = {
    hard: ["shotStone", 0.9], rock: ["shotStone", 0.95, 1.08], soil: ["shotEarth"], sand: ["shotSand"], snow: ["shotSnow"], mud: ["shotMud"], water: ["shotWater"],
    ice: ["shotStone", 0.9, 1.3],
};
const BULLETS: ReadonlySet<HitSource | undefined> = new Set([HitSource.Rifle, HitSource.MachineGun, HitSource.Sniper]);
/** The cracks that a hard hit leaves, some moments later. */
const AFTERWARDS: Partial<Record<Target, SingleName>> = { stone: "wallCrack", wood: "groanWood", sheet: "groanSteel" };
/** Force from which on a wall gives such an answer, and how often. */
const HARD = 0.5;
const ANSWERS = 0.4;
/** Share of the bullets seen to fly on that one hears whistle. */
const WHISTLES = 0.6;
/** Bullets land around the place that they were meant for, within these world units. */
const AROUND = 260;
/** Seconds for which a hit is known: the last bullets of a burst belong to the same target. */
const MEMORY = 0.5;
const MOST = 24;
interface Known extends Place {
    row: Row;
    target: Target;
    force: number;
    isBlocked: boolean;
    isBullet: boolean;
    /** Somebody has made a sound for it already. */
    isHeard: boolean;
    age: number;
}
/** Something has arrived, but not yet what it has hit. */
interface Waiting extends Place {
    material: HitMaterial;
    /** Of the explosion, 0 for a bullet. */
    power: number;
    isNew: boolean;
}
/** What shots do to armour, walls and the ground. Every weapon sounds different on every material. */
export class WeaponHits {
    private known: Known[] = [];
    private waiting: Waiting[] = [];
    constructor(private tools: SoundTools, private salvo: Salvo) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { known } = this;
        if (this.waiting.length) {
            this.waiting = this.waiting.filter((one) => !this.settle(one));
        }
        for (let i = known.length - 1; i >= 0; i--) {
            const one = known[i];
            if (!one.isHeard && one.age > 0) {
                // Nobody has seen its bullets: they went into the air behind an aircraft.
                this.hit(one, one);
            }
            one.age += seconds;
            if (one.age > MEMORY) {
                known.splice(i, 1);
            }
        }
    }
    clear(): void {
        this.known.length = this.waiting.length = 0;
    }
    /** @returns False for what is not known here: flesh, and what only scratches */
    strike({ x, y, z, force, isBlocked, material, source, isSplash, fabric }: Strike): boolean {
        const row = isSplash ? SPLINTERS : source !== undefined && ROWS[source];
        const isBullet = !isSplash && BULLETS.has(source), isPane = material === "glass" && isBullet;
        if (!row || (!fabric && !isPane && material !== "metal")) {
            return false;
        }
        const target = isPane ? "glass" : fabric ? TARGETS[fabric] : "armor";
        const known: Known = { x, y, z, row, target, force, isBlocked, isBullet, isHeard: false, age: 0 };
        if (this.known.length < MOST) {
            this.known.push(known);
        }
        if (!isBullet) {
            this.hit(known, known);
            if (isSplash && target === "armor" && force > HARD) {
                this.tools.voices.play("hullBoom", known, 0.35 + 0.3 * force, { pitch: 1.1 });
            }
        }
        if (fabric && force > HARD) {
            // It may soon come down.
            getRuin(fabric).forEach((name) => this.tools.voices.prepare(name));
        }
        return true;
    }
    /** One bullet arrives. */
    shot({ x, y, z, material, isDeflected }: Shot): void {
        const place = { x, y, z };
        if (material === HitMaterial.Ground) {
            const { random } = this.tools.ctx;
            this.play(GROUND[getBed(this.tools.ctx, x, y, z)], place, random.range(0.75, 1.1), 1, true);
        }
        else if (this.waiting.length < MOST) {
            this.waiting.push({ ...place, material, power: 0, isNew: true });
        }
        if (isDeflected && this.tools.ctx.random.chance(WHISTLES)) {
            this.whistle(place, 1);
        }
    }
    /** A shell bursts. What it does to the ground is told by `Downpour`. */
    blast({ x, y, z, power, material }: Blast & { material?: HitMaterial }): void {
        if (material && this.waiting.length < MOST) {
            this.waiting.push({ x, y, z, material, power, isNew: true });
        }
    }
    /** @returns Whether its sound was made. It waits for one frame, because the target may be reported after the shot */
    private settle(one: Waiting): boolean {
        const isBullet = !one.power;
        const known = this.known.find((other) => other.isBullet === isBullet && Math.hypot(other.x - one.x, other.z - one.z) < AROUND);
        if (known) {
            known.isHeard = true;
            if (isBullet) {
                this.hit(one, known);
            }
            return true;
        }
        if (one.isNew) {
            one.isNew = false;
            return false;
        }
        // A tree, a wreck, something in its way, or it has destroyed its target.
        const target = this.guessTarget(one);
        const row = isBullet ? BULLET : ROWS[one.power < 0.5 ? HitSource.Shell : HitSource.Blast]!;
        const heft = Math.sqrt(one.power);
        this.play(row[target] ?? PANE, one, isBullet ? 0.85 : Math.min(1.3, 0.7 + 0.25 * heft), isBullet ? 1 : 1.08 - 0.1 * heft, isBullet);
        return true;
    }
    private guessTarget({ x, z, material }: Waiting): Target {
        return material === HitMaterial.Wood ? "wood" : material === HitMaterial.Stone ? "stone" : this.tools.ctx.ground.hasRoof(x, z) ? "sheet" : "armor";
    }
    private hit({ x, y, z }: Place, known: Known): void {
        const { voices, ctx: { random } } = this.tools;
        const { row, target, force, isBlocked, isBullet } = known;
        const sound = row[target] ?? PANE, isGlance = isBlocked && sound[0] === "shellArmor";
        known.isHeard = true;
        this.play(isGlance ? GLANCE : sound, { x, y, z }, (0.65 + 0.6 * force) * (isBlocked ? 0.8 : 1), (1.12 - 0.22 * force) * (isBlocked && !isGlance ? 1.12 : 1), isBullet);
        const answer = AFTERWARDS[target];
        if (answer && force > HARD && !isBullet && random.chance(ANSWERS)) {
            voices.play(answer, { x, y, z }, 0.5 + 0.5 * force, { delay: random.range(0.12, 0.4) });
        }
        if (isGlance && random.chance(WHISTLES)) {
            this.whistle({ x, y, z }, 1.2);
        }
    }
    private play([name, share = 1, height = 1]: Sound, place: Place, loudness: number, pitch: number, isBullet: boolean): void {
        const rest = isBullet ? this.salvo.join(name, place) : 1;
        if (rest > 0) {
            this.tools.voices.play(name, place, share * loudness * rest, { pitch: height * pitch });
        }
    }
    /** It flies on and turns over itself. */
    private whistle(place: Place, loudness: number): void {
        const { voices, ctx: { random } } = this.tools;
        voices.play("ricochet", place, loudness * random.range(0.7, 1.1), { delay: random.range(0.01, 0.04) });
    }
}
