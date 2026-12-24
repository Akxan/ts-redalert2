import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { AirSource } from "../../air/AirSource";
import { HitMaterial } from "../../combat/ImpactFx";
import type { VfxWorld } from "../../core/VfxContext";
import type { Blast, BlastKind } from "../../core/VfxSignals";
import { findTree, type Spot } from "../lookAround";
import type { SoundTools } from "../SoundTools";
import { cross, SOUND_SPEED, type Ear } from "./Ear";
import { RUSHES, type GroundAnswers, type Rush } from "./groundAnswer";
import { FLAG, GRITTY, type LooseThings } from "./LooseThings";
/** Blast powers: weaker ones only crack, from the second on it is a wave and no longer a push, from the third on it does not end for seconds. */
const FAINTEST = 0.25;
const HEAVY = 2.5;
const NUCLEAR = 8;
/** Fire burns more slowly than explosives, sparks hardly push: share of their power that moves the air. Gas moves nothing. */
const SOFT: Partial<Record<BlastKind, number>> = { fire: 0.6, electric: 0.45, toxic: 0 };
/** From this power on one hears the air run back, and the street or the hills answer. */
const PULLING = 0.8;
/** Seconds after the push. */
const PULL_LATER = [0.25, 0.1] as const;
const NUCLEAR_PULL = 3.4;
/** Share of roofs and of cliffs in the view from which on they throw it back, and seconds until that arrives. */
const STREET = { share: 0.08, seconds: [0.1, 0.26] } as const;
const HILLS = { share: 0.03, seconds: [0.4, 1.2] } as const;
/** World units around a heavy explosion in which it hurts the ears, and seconds until these are as before: after a heavy one, after a nuclear one. */
const HURTING = 900;
const DEAF_SECONDS = [2.2, 5] as const;
/** Fronts that are followed at the same time, and what answers to one of them: usually, and to a nuclear bomb. */
const MOST = 24;
const ANSWERS = [5, 12] as const;
/** Seconds a front may be unknown to the air before it counts as over. */
const PATIENCE = 0.2;
/** World units in which something is in the middle of the explosion itself and has other worries. */
const INSIDE = 110;
/** World units around it in which a tree is looked for, and how high its crown is. */
const WOODS = 1500;
const CROWN = 90;
/** Middle of a wall over the ground. */
const CHEST = 40;
/** Names of the houses that belong to nobody: they have more windows than sheet metal. */
const HOUSE = /^(CA|CITY)/i;
/** World units around a heavy gun in which it shakes the panes. */
const GUN_REACH = 1000;
/** Ground that an explosion throws up in clods, from which power on, how close to it that has to be, and seconds until they come down again. */
const EARTHY: ReadonlySet<Rush> = new Set<Rush>(["rushGrass", "rushTrees", "rushSand"]);
const DIGGING = 0.5;
const CLOSE_TO_IT = 120;
const FALLING = [0.4, 0.13] as const;
/** Hertz that are left when wet earth falls into mud. */
const MUDDY = 2400;
type Answer = "house" | "hall" | "armour" | "tree" | "mast" | "flag";
interface Target extends Spot {
    answer: Answer;
    /** World units from the middle of the explosion. */
    far: number;
    object?: { isSpawned: boolean };
}
interface Wave extends Spot {
    power: number;
    age: number;
    /** World units it has come, what the air says in this frame, how far it will get, and how strong it is by now. */
    front: number;
    next: number;
    reach: number;
    strength: number;
    /** What stands in its way, nearest first. Undefined until the air knows it. */
    targets?: Target[];
    /** The ear is still waiting for the front of a nuclear bomb. */
    isAwaited: boolean;
}
/**
 * The front of an explosion. The bang is a sound of the game. Here comes what the air does: a push, and what stands in its way answers
 * at the moment when the front that one sees gets there: panes, sheet metal, crowns, wires. Then the air runs back, and streets and hills
 * throw the bang back.
 */
export class Fronts {
    scan?: VfxWorld["scan"];
    private waves: Wave[] = [];
    private isPrepared = false;
    constructor(private tools: SoundTools, private ear: Ear, private answers: GroundAnswers, private things: LooseThings) { }
    /** @param blast With what it has hit, if that is known */
    blast(blast: Blast & { material?: HitMaterial }): void {
        const { x, y, z, kind, material } = blast, power = blast.power * (SOFT[kind] ?? 1);
        if (power < FAINTEST) {
            return;
        }
        const isNuclear = kind === "nuke" || power >= NUCLEAR, { voices } = this.tools;
        if (isNuclear) {
            // They are loaded while the front is still on its way.
            voices.prepare("nukeWave");
            voices.prepare("nukePull");
        }
        else {
            this.push({ x, y, z }, power);
            if (!this.isPrepared) {
                voices.prepare("blastWave");
                this.isPrepared = true;
            }
        }
        if (kind === "shell" && power >= DIGGING && material !== HitMaterial.Metal) {
            this.throwEarth({ x, y, z }, power);
        }
        if (this.waves.length < MOST) {
            this.waves.push({ x, y, z, power, age: 0, front: 0, next: Infinity, reach: 0, strength: 1, isAwaited: isNuclear });
        }
    }
    /** A heavy gun shakes the panes around it. @param strength 1 = as a tank that blows up */
    shoot({ x, z }: Spot, strength: number): void {
        const { voices, ctx: { random } } = this.tools;
        for (const house of this.scan?.buildings ?? []) {
            const place: Spot = house.position.worldPosition, far = Math.hypot(place.x - x, place.z - z);
            if (far < GUN_REACH && house.isSpawned && random.chance(0.5)) {
                const loudness = strength * (1 - far / GUN_REACH);
                voices.play(HOUSE.test(house.name) ? "paneRattle" : "sheetJolt", place, 0.7 * loudness, { delay: (far + this.ear.getDistance(x, z)) / SOUND_SPEED });
                return;
            }
        }
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { waves, tools: { ctx: { air } } } = this;
        if (!waves.length) {
            return;
        }
        for (const wave of waves) {
            wave.age += seconds;
            wave.next = Infinity;
        }
        air.forEachBlast(this.visit);
        for (let i = waves.length - 1; i >= 0; i--) {
            const wave = waves[i], isKnown = wave.next < Infinity;
            if (isKnown) {
                const targets = (wave.targets ??= this.findTargets(wave));
                wave.front = wave.next;
                while (targets.length && targets[0].far <= wave.front) {
                    this.answer(wave, targets.shift()!);
                }
            }
            const isOver = !isKnown && wave.age > PATIENCE;
            if (wave.isAwaited) {
                this.hearWave(wave, isOver);
            }
            if (isOver || (wave.targets?.length === 0 && !wave.isAwaited)) {
                waves.splice(i, 1);
            }
        }
    }
    /** The air itself, at the place of the explosion: later and duller the further away it is. */
    private push(place: Spot, power: number): void {
        const { voices, surroundings: { roofs, cliffs }, ctx: { random, quality } } = this.tools, { delay, tone } = this.ear.getWay(place.x, place.z);
        if (power >= HEAVY) {
            voices.play("blastWave", place, Math.min(1.2, 0.5 + 0.14 * power), { delay, tone });
            if (this.ear.getDistance(place.x, place.z) < HURTING) {
                this.tools.desk.deafen(DEAF_SECONDS[0]);
            }
        }
        else {
            voices.play("airPush", place, Math.min(1.2, 0.45 + 0.35 * power), { delay, tone, pitch: 1.15 - 0.12 * power });
        }
        if (power < PULLING || quality.tier <= EffectsQuality.Low) {
            return;
        }
        const loudness = Math.min(1.2, 0.45 + 0.2 * power);
        voices.play("airPull", place, loudness, { delay: delay + PULL_LATER[0] + PULL_LATER[1] * power, tone, pitch: 1.1 - 0.08 * power });
        if (roofs > STREET.share) {
            voices.play("echoStreet", place, loudness * Math.min(1, 0.5 + 2 * roofs), { delay: delay + random.range(...STREET.seconds) });
        }
        if (cliffs > HILLS.share) {
            voices.play("echoHills", place, loudness * Math.min(1, 0.5 + 4 * cliffs), { delay: delay + random.range(...HILLS.seconds) });
        }
    }
    /** The fountain of earth that one sees comes down again: thuds, and then it patters. */
    private throwEarth(place: Spot, power: number): void {
        const { voices, ctx: { ground, terrain } } = this.tools, { x, y, z } = place, rush = RUSHES[this.answers.at(x, z)];
        if (!EARTHY.has(rush) || y - ground.mapY(x, z) > CLOSE_TO_IT) {
            return;
        }
        const { delay, tone = Infinity } = this.ear.getWay(x, z), isSandy = rush === "rushSand", dull = Math.min(tone, terrain.mudAt(x, z) > 0.5 ? MUDDY : Infinity);
        voices.play("earthRain", place, Math.min(1.2, 0.5 + 0.3 * power) * (isSandy ? 0.7 : 1), {
            delay: delay + FALLING[0] + FALLING[1] * Math.min(4, power), pitch: (isSandy ? 1.25 : 1.1) - 0.06 * Math.min(4, power), tone: dull < Infinity ? dull : undefined,
        });
    }
    private findTargets({ x, z, reach, isAwaited }: Wave): Target[] {
        const { scan, things, tools: { ctx, ctx: { random } } } = this, targets: Target[] = [];
        const add = (place: Spot, answer: Answer, object?: Target["object"]): void => {
            const far = Math.hypot(place.x - x, place.z - z);
            if (far > INSIDE && far < reach) {
                targets.push({ x: place.x, y: place.y, z: place.z, far, answer, object });
            }
        };
        scan?.buildings.forEach((building) => FLAG.test(building.name) || add(building.position.worldPosition, HOUSE.test(building.name) ? "house" : "hall", building));
        scan?.vehicles.forEach((vehicle) => vehicle.rules?.organic || add(vehicle.position.worldPosition, "armour", vehicle));
        const mast = things.findMast(x, z, reach), flag = things.findFlag(x, z, reach);
        if (mast) {
            add(mast, "mast");
        }
        if (flag) {
            add(flag, "flag");
        }
        const wide = Math.min(reach, WOODS), tree = findTree(ctx, () => ({ x: x + random.spread(wide), z: z + random.spread(wide) }));
        if (tree) {
            add(tree, "tree");
        }
        const most = ANSWERS[isAwaited ? 1 : 0];
        // Of too many the nearest ones, and of those of a nuclear bomb a few from everywhere: all that is close to it is gone.
        while (targets.length > most) {
            targets.splice(isAwaited ? random.int(0, targets.length - 1) : indexOfFarthest(targets), 1);
        }
        return targets.sort((a, b) => a.far - b.far);
    }
    /** Finds the front of each explosion in the air. Several can start at one place, theirs is the next one that has not fallen back. */
    private visit = ({ x, z, front, reach, strength }: Readonly<AirSource>): void => {
        for (const wave of this.waves) {
            if (Math.abs(wave.x - x) < 1 && Math.abs(wave.z - z) < 1 && front >= wave.front && front < wave.next) {
                wave.next = front;
                wave.reach = reach;
                wave.strength = strength;
            }
        }
    };
    /** The front arrives at something. */
    private answer(wave: Wave, { x, y, z, answer, object }: Target): void {
        const { ear, things, tools: { voices, ctx: { air, ground, terrain, random } } } = this;
        if (object && !object.isSpawned) {
            return;
        }
        const place = { x, y, z }, shock = Math.max(air.shockAt(x, ground.mapY(x, z) + CHEST, z), 0.3 * wave.strength);
        const loudness = Math.min(1.2, Math.sqrt(shock) * (0.6 + 0.3 * wave.power)), { delay, tone } = ear.getWay(x, z);
        switch (answer) {
            case "house":
            case "hall":
                if (random.chance(answer === "house" ? 0.75 : 0.35)) {
                    voices.play("paneRattle", place, loudness, { delay, tone });
                }
                else {
                    voices.play("sheetJolt", place, loudness, { delay, tone });
                }
                if (random.chance(0.15)) {
                    voices.play("doorSlam", place, loudness, { delay: delay + random.range(0.1, 0.45), tone });
                }
                voices.play("dustFall", place, 0.8 * loudness, { delay: delay + random.range(0.4, 1.1), tone });
                break;
            case "armour":
                if (GRITTY.has(RUSHES[this.answers.at(x, z)]) || RUSHES[this.answers.at(x, z)] === "rushGrass") {
                    voices.play("gritOnSheet", place, loudness, { delay: delay + random.range(0.05, 0.3), tone });
                }
                break;
            case "tree": {
                const crown = { x, y: ground.groundY(x, z) + CROWN, z }, isSnowy = ground.isSnowy || terrain.snowAt(x, z) > 0.3;
                voices.play(isSnowy ? "snowSlide" : "crownBlast", crown, loudness, { delay, tone });
                if (random.chance(0.35 * wave.power)) {
                    voices.play("branch", crown, 0.8 * loudness, { delay: delay + random.range(0.05, 0.3), tone });
                }
                if (!isSnowy && things.hasLeaves) {
                    // What it has torn off sails down.
                    voices.play("leaves", crown, 0.7 * loudness, { delay: delay + random.range(0.9, 2), tone });
                }
                break;
            }
            case "mast":
                things.shake(undefined, place, loudness, delay, tone);
                break;
            case "flag":
                things.shake(place, undefined, loudness, delay, tone);
        }
    }
    /** A nuclear bomb is heard when its front has come to the ear. Beyond its reach the sound runs on alone. */
    private hearWave(wave: Wave, isOver: boolean): void {
        const far = this.ear.getDistance(wave.x, wave.z);
        if (wave.front < far && !isOver) {
            return;
        }
        const { tone } = cross(far), delay = Math.max(0, far - wave.front) / SOUND_SPEED, { voices } = this.tools;
        voices.play("nukeWave", wave, 1, { delay, tone });
        voices.play("nukePull", wave, 1, { delay: delay + NUCLEAR_PULL, tone });
        if (!isOver) {
            this.tools.desk.deafen(DEAF_SECONDS[1]);
        }
        wave.isAwaited = false;
    }
}
function indexOfFarthest(targets: readonly Target[]): number {
    let index = 0;
    for (let i = 1; i < targets.length; i++) {
        index = targets[i].far > targets[index].far ? i : index;
    }
    return index;
}
