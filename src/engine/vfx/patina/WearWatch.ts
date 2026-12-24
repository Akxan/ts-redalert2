import { wearOf, type WearSet } from "@/engine/gfx/weathering/wearOf";
import { weathering, type Wear } from "@/engine/gfx/weathering/weathering";
import { Coords } from "@/game/Coords";
import type { SceneScan } from "../core/SceneScan";
const SECONDS = 0.25;
const SOUND = 100;
/** What is shot to pieces rusts like something that has stood in the open for so many minutes. */
const DAMAGE_MINUTES = 16;
/** Repairing this share of an object makes all of it look new. */
const FULL_CLEANING = 0.7;
/** Soot that comes from outside, without any damage. */
const MOST_SOOT = 0.7;
/** How burnt something looks that is about to break down. */
const MOST_BURNT = 0.85;
/** Way in world units and turn in degrees after which about a third of the snow is left. */
const SHAKING_WAY = 350;
const SHAKING_TURN = 50;
export interface Thing {
    readonly healthTrait?: { readonly health: number };
    readonly turretTrait?: { readonly facing: number };
    readonly position: { readonly worldPosition: { readonly x: number; readonly y: number; readonly z: number } };
    getFoundation?(): { readonly width: number; readonly height: number };
}
interface Look {
    health: number;
    soot: number;
    x: number;
    z: number;
    facing: number;
}
/** Keeps the dates of what is on the screen: damage makes it older, repair cleans it, whatever moves loses its snow. */
export class WearWatch {
    private readonly looks = new WeakMap<Thing, Look>();
    private clock = SECONDS;
    /** @param onSnowfall Told how much of the snow on a thing falls down, 0 to 1 */
    constructor(private readonly scan: SceneScan, private readonly onSnowfall: (thing: Thing, share: number) => void) { }
    update(seconds: number): void {
        this.clock += seconds;
        if (this.clock < SECONDS) {
            return;
        }
        this.clock = 0;
        const { buildings, vehicles, aircraft } = this.scan;
        for (const things of [buildings, vehicles, aircraft]) {
            for (const thing of things) {
                this.follow(thing);
            }
        }
    }
    /** Soot of a fire or a blast settles on what stands within `reach` of it. */
    blacken(x: number, z: number, reach: number, strength: number): void {
        for (const things of [this.scan.buildings, this.scan.vehicles]) {
            for (const thing of things as Thing[]) {
                const { x: ownX, z: ownZ } = thing.position.worldPosition, foundation = thing.getFoundation?.();
                const size = foundation ? (Coords.LEPTONS_PER_TILE * (foundation.width + foundation.height)) / 4 : 0;
                const near = 1 - (Math.hypot(ownX - x, ownZ - z) - size) / reach;
                if (near > 0) {
                    const look = this.lookOf(thing);
                    look.soot = Math.min(MOST_SOOT, look.soot + strength * Math.min(1, near));
                    burn(wearOf(thing), look);
                }
            }
        }
    }
    private follow(thing: Thing): void {
        const health = thing.healthTrait?.health ?? SOUND, facing = thing.turretTrait?.facing ?? 0;
        const { x, z } = thing.position.worldPosition;
        const look = this.lookOf(thing), wear = wearOf(thing);
        if (health !== look.health) {
            const change = (health - look.health) / SOUND;
            look.health = health;
            grow(wear, change);
            look.soot *= 1 - Math.max(0, Math.min(1, change / FULL_CLEANING));
            burn(wear, look);
        }
        const way = Math.hypot(x - look.x, z - look.z) / SHAKING_WAY;
        const turn = Math.abs(((facing - look.facing + 540) % 360) - 180) / SHAKING_TURN;
        if (way || turn) {
            const share = Math.max(way && shakeOff(wear.body, way), shakeOff(wear.turret, way + turn));
            if (share > 0) {
                this.onSnowfall(thing, share);
            }
        }
        look.x = x;
        look.z = z;
        look.facing = facing;
    }
    private lookOf(thing: Thing): Look {
        let look = this.looks.get(thing);
        if (!look) {
            const { x, z } = thing.position.worldPosition;
            this.looks.set(thing, look = { health: SOUND, soot: 0, x, z, facing: thing.turretTrait?.facing ?? 0 });
        }
        return look;
    }
}
/** @param change Share of the health, below 0 is damage */
function grow({ body, turret }: WearSet, change: number): void {
    const now = weathering.clock.value.x;
    body.x += change < 0 ? change * DAMAGE_MINUTES : (now - body.x) * Math.min(1, change / FULL_CLEANING);
    turret.x = body.x;
}
function burn({ body, turret }: WearSet, { health, soot }: Look): void {
    body.z = turret.z = MOST_BURNT * (1 - (health / SOUND) * (1 - soot));
}
/** @returns Share of a full cover that has fallen */
function shakeOff(wear: Wear, strength: number): number {
    const { y: ground, z: fallen } = weathering.clock.value;
    const lying = Math.min(ground, fallen - wear.y), left = lying * Math.exp(-strength);
    if (left < fallen - wear.y) {
        wear.y = left > 0.02 ? fallen - left : fallen;
    }
    return lying - left;
}
