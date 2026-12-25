import { TheaterType } from "@/engine/TheaterType";
import type { VfxWorld } from "../../core/VfxContext";
import type { SingleName } from "../levels";
import { MAST, type Spot } from "../lookAround";
import type { SoundTools } from "../SoundTools";
import { RUSHES, type GroundAnswers, type Rush } from "./groundAnswer";
/** Share of a storm below which nothing stirs, and from which on something breaks. */
const STILL = 0.16;
const BREAKING = 0.75;
/** World units around a mast in which its wires are, and how often these are heard there. */
const SPAN = 420;
const WIRES = 0.45;
/** Share of these cases in which a loose cable slaps against the mast instead. */
const SLAPS = 0.35;
/** Flags of the map. Close to one nothing else is heard. World units, and how high it flies. */
export const FLAG = /^CA\w+FGL$/i;
const AT_FLAG = 200;
const FLYING = 160;
/** Height of a crown over the ground. */
const CROWN = 90;
/** Ground that is thrown against what stands on it, and world units around a vehicle in which it hits its armour. */
export const GRITTY: ReadonlySet<Rush> = new Set<Rush>(["rushGrit", "rushSand"]);
const AT_ARMOUR = 150;
/** What the air finds on each ground. The more often it stands there the more often it is heard. */
const FOUND: Partial<Record<Rush, readonly SingleName[]>> = {
    rushRoof: ["sheetRattle", "clothFlap", "gritOnSheet", "sheetRattle", "shutterBang", "gritOnSheet", "doorSlam"],
    rushTrees: ["leafSwirl", "leafSwirl", "treeCreak"],
    rushGrit: ["paperFlutter", "paperFlutter", "canRoll", "leafSwirl"],
    rushGrass: ["leafSwirl", "leafSwirl", "paperFlutter"],
    rushSand: ["paperFlutter"],
};
/** What is heard when it is over, and how loud. */
const RESTING: Partial<Record<Rush, readonly [SingleName, number]>> = {
    rushRoof: ["dustFall", 0.8], rushTrees: ["leaves", 0.7], rushGrit: ["dustFall", 0.6], rushGrass: ["leafSwirl", 0.45], rushSand: ["dustFall", 0.7],
    rushWater: ["splashSmall", 0.4], rushSnow: ["snowSlide", 0.5],
};
const LEAVES: ReadonlySet<SingleName> = new Set<SingleName>(["leafSwirl", "leaves"]);
const RUBBISH: ReadonlySet<SingleName> = new Set<SingleName>(["paperFlutter", "canRoll"]);
/** Trees and houses in the view from which on there are leaves and paper about. */
const WOODED = 0.01;
const TOWN = 0.03;
/** Something of the match that stays where it stands. */
interface Pole {
    name?: string;
    isSpawned: boolean;
    position: { worldPosition: Spot };
}
/** Things that hang, lie or stand loosely. Where moving air meets them each of them answers in its own way, and when it calms down they come to rest. */
export class LooseThings {
    scan?: VfxWorld["scan"];
    private masts: readonly Pole[] = [];
    private flags: readonly Pole[] = [];
    constructor(private tools: SoundTools, private answers: GroundAnswers) { }
    connect({ game, scan }: VfxWorld): void {
        const objects: Pole[] = game?.getWorld?.()?.getAllObjects() ?? [];
        this.scan = scan;
        this.masts = objects.filter(({ name }) => MAST.test(name ?? ""));
        this.flags = objects.filter(({ name }) => FLAG.test(name ?? ""));
    }
    /** Something there is moved. @param force Speed of the air, 1 = a storm */
    stir(x: number, z: number, force: number): void {
        const { answers, tools: { voices, ctx: { ground, random } } } = this, rush = RUSHES[answers.at(x, z)];
        if (force < STILL || !rush) {
            return;
        }
        const loudness = Math.min(1.15, 0.3 + 0.9 * force), options = { delay: random.range(0, 0.25) };
        const mast = this.findMast(x, z, SPAN), flag = this.findFlag(x, z, AT_FLAG);
        if (flag || (mast && random.chance(WIRES))) {
            this.shake(flag, mast, loudness, options.delay);
            return;
        }
        const isArmour = GRITTY.has(rush) && !!this.findArmour(x, z, AT_ARMOUR);
        const name = isArmour ? "gritOnSheet" : rush === "rushTrees" && force > BREAKING && random.chance(0.35) ? "branch" : this.pick(FOUND[rush]);
        if (name) {
            const y = rush === "rushRoof" ? ground.roofY(x, z) : ground.mapY(x, z) + (rush === "rushTrees" ? CROWN : 0);
            voices.play(name, { x, y, z }, loudness, options);
        }
    }
    /** The air there has calmed down. @param loudness It had before */
    settle(x: number, z: number, loudness: number): void {
        const { answers, tools: { voices, ctx: { ground, random } } } = this, rush = RUSHES[answers.at(x, z)], rest = rush && RESTING[rush];
        if (rest && !(LEAVES.has(rest[0]) && !this.hasLeaves)) {
            voices.play(rest[0], { x, y: ground.mapY(x, z), z }, Math.min(1, loudness) * rest[1], { delay: random.range(0.1, 0.5) });
        }
    }
    /** The cloth of a flag flaps, wires hum, and now and then a rope slaps against its pole. @param delay Seconds */
    shake(flag: Spot | undefined, mast: Spot | undefined, loudness: number, delay: number, tone?: number): void {
        const { voices, ctx: { random } } = this.tools, isSlap = random.chance(SLAPS);
        if (flag) {
            voices.play(isSlap ? "ropeSlap" : "clothFlap", { ...flag, y: flag.y + FLYING }, loudness, { delay, tone });
        }
        else if (mast) {
            voices.play(isSlap ? "ropeSlap" : "wireHum", mast, loudness, { delay, tone });
        }
    }
    findMast(x: number, z: number, reach: number): Spot | undefined {
        return find(this.masts, x, z, reach);
    }
    findFlag(x: number, z: number, reach: number): Spot | undefined {
        return find(this.flags, x, z, reach);
    }
    /** One of the vehicles there. Those that are alive have no sheet metal. */
    findArmour(x: number, z: number, reach: number): Spot | undefined {
        const { scan, tools: { ctx: { random } } } = this;
        let found: Spot | undefined, count = 0;
        for (const { isSpawned, rules, position: { worldPosition: spot } } of scan?.vehicles ?? []) {
            if (isSpawned && !rules?.organic && Math.abs(spot.x - x) < reach && Math.abs(spot.z - z) < reach && random.chance(1 / ++count)) {
                found = spot;
            }
        }
        return found;
    }
    /** A mast or a flag in the view, if a random one of the map is there. */
    pickPole(): Spot | undefined {
        const { masts, flags, tools: { ctx: { random, view } } } = this, index = random.int(0, masts.length + flags.length - 1);
        const pole = masts[index] ?? flags[index - masts.length], spot = pole?.isSpawned ? pole.position.worldPosition : undefined;
        return spot && view.contains(spot.x, spot.y, spot.z, 0) ? spot : undefined;
    }
    /** Not in the winter, where they lie under the snow, and not in a desert. */
    get hasLeaves(): boolean {
        const { surroundings: { snow, trees }, ctx: { source: { theater } } } = this.tools;
        return theater !== TheaterType.Snow && theater !== TheaterType.Lunar && snow < 0.3 && trees > WOODED;
    }
    private pick(names: readonly SingleName[] | undefined): SingleName | undefined {
        if (!names) {
            return undefined;
        }
        const { surroundings, ctx: { random } } = this.tools, name = random.pick(names);
        const isThere = LEAVES.has(name) ? this.hasLeaves : !RUBBISH.has(name) || surroundings.roofs >= TOWN;
        return isThere ? name : undefined;
    }
}
function find(poles: readonly Pole[], x: number, z: number, reach: number): Spot | undefined {
    for (const { isSpawned, position: { worldPosition: spot } } of poles) {
        if (isSpawned && Math.abs(spot.x - x) < reach && Math.abs(spot.z - z) < reach) {
            return spot;
        }
    }
    return undefined;
}
