import { BuildStatus } from "@/game/gameobject/Building";
import { AttackState } from "@/game/gameobject/trait/AttackTrait";
import { toDrawnMuzzle } from "../../core/drawnPlace";
import type { VfxWorld } from "../../core/VfxContext";
import type { Point } from "../ScreenLine";
import { EnergyKind, getEnergyKind, getTowerTip } from "../weaponEnergy";
import type { CurrentTree } from "./CurrentTree";
import type { VoltContext } from "./tools";
/** At most so many are seen at the same time. */
export const MOST_SPARKS = 3;
/** Less rain than this does not matter to a coil. */
const LEAST_RAIN = 0.12;
/** Seconds from one discharge of a coil to the next in heavy rain. */
const PAUSE: readonly [number, number] = [2.2, 8];
/** Seconds that one takes, and pauses between its flashes. */
const SECONDS: readonly [number, number] = [0.16, 0.34];
const FLASH = 0.06;
const RADIANS = Math.PI / 180;
const TAU = Math.PI * 2;
/** Something with a charged coil, and when it lets go of some of it. */
interface Coil {
    thing: any;
    wait: number;
}
/** One discharge into the damp air. */
export interface Spark {
    readonly tip: Point;
    age: number;
    seconds: number;
    /** 1 = a Tesla coil. */
    size: number;
    seed: number;
    /** Its way changes with every flash. */
    flash: number;
    isNew: boolean;
}
/** Charged coils at rest crackle in the rain: now and then a small arc leaps off the ball and gropes for the ground. */
export class Sputter {
    readonly sparks: Spark[] = [];
    private readonly coils: Coil[] = [];
    private look = 0;
    constructor(private readonly ctx: VoltContext, private readonly world: VfxWorld) { }
    update(dt: number): void {
        const { ctx: { weather: { rain }, random }, coils, sparks } = this;
        for (let i = sparks.length - 1; i >= 0; i--) {
            const spark = sparks[i];
            if ((spark.age += dt) >= spark.seconds) {
                sparks.splice(i, 1);
                continue;
            }
            const flash = Math.floor(spark.age / FLASH);
            spark.isNew = flash !== spark.flash;
            spark.flash = flash;
        }
        if (rain < LEAST_RAIN || dt <= 0) {
            coils.length = 0;
            return;
        }
        if ((this.look -= dt) <= 0) {
            this.look = 0.5;
            this.search();
        }
        for (const coil of coils) {
            if ((coil.wait -= dt * (0.35 + 0.65 * rain)) <= 0) {
                coil.wait = random.range(...PAUSE);
                this.discharge(coil.thing);
            }
        }
    }
    /** The way of a flash: from the ball outwards, and down towards the metal below it. */
    draw({ tip, size }: Spark, tree: CurrentTree): void {
        const { random } = this.ctx;
        tree.begin(tip.x, tip.y, tip.z);
        for (let arc = random.int(2, 4); arc > 0; arc--) {
            const angle = random.next() * TAU, reach = random.range(70, 165) * size, steps = random.int(5, 8), falls = random.range(-0.15, 1.1);
            let from = 0;
            for (let step = 1; step <= steps && from >= 0; step++) {
                const way = step / steps, out = Math.sin(way * 1.9) * reach, bend = angle + random.spread(0.5);
                from = tree.climb(from, tip.x + Math.cos(bend) * out, tip.y - way * way * reach * falls + random.spread(7 * size), tip.z + Math.sin(bend) * out, 0.62 - 0.42 * way);
            }
        }
    }
    private search(): void {
        const { coils, world: { scan }, ctx: { random } } = this;
        for (let i = coils.length - 1; i >= 0; i--) {
            if (!isCharged(coils[i].thing)) {
                coils.splice(i, 1);
            }
        }
        for (const list of [scan.buildings, scan.vehicles]) {
            for (const thing of list) {
                if (coils.length < 24 && isCharged(thing) && !coils.some((coil) => coil.thing === thing)) {
                    coils.push({ thing, wait: random.range(0.3, PAUSE[1]) });
                }
            }
        }
    }
    private discharge(thing: any): void {
        const { ctx, ctx: { random, signals, kit }, world, sparks } = this;
        if (sparks.length >= MOST_SPARKS || !isCharged(thing) || !world.scan[thing.isBuilding() ? "buildings" : "vehicles"].includes(thing) || !ctx.amount(1)) {
            return;
        }
        const tip = findTip(world, thing), size = thing.isBuilding() ? 1 : 0.6;
        sparks.push({ tip, age: 0, seconds: random.range(...SECONDS), size, seed: random.next(), flash: 0, isNew: true });
        kit.flash(tip.x, tip.y, tip.z, 210 * size, "electric", 0.2, 0.9);
        kit.burst(kit.spark, ctx.amount(3 * size), tip.x, tip.y, tip.z, 110, 120, 0.6, ctx.palette.row("electric"));
        signals.sputter.emit({ ...tip, size });
    }
}
function isCharged(thing: any): boolean {
    return thing.isSpawned && getEnergyKind(thing.primaryWeapon?.rules) === EnergyKind.Electric && thing.poweredTrait?.isPoweredOn() !== false &&
        thing.attackTrait?.attackState !== AttackState.FireUp && (!thing.isBuilding() || thing.buildStatus === BuildStatus.Ready) && !thing.warpedOutTrait?.isActive();
}
function findTip(world: VfxWorld, thing: any): Point {
    const { x, y, z } = getTowerTip(thing, false), tip = { x, y, z };
    if (!thing.isBuilding()) {
        const place = thing.position.worldPosition, facing = (thing.turretTrait?.facing ?? thing.direction ?? 0) * RADIANS, forward = thing.art.primaryFireFlh?.forward ?? 0;
        tip.x = place.x + Math.sin(facing) * forward;
        tip.z = place.z + Math.cos(facing) * forward;
    }
    toDrawnMuzzle(world, thing, tip);
    return tip;
}
