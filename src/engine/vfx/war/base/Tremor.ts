import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { Bases, Post } from "./Bases";
/** Weaker explosions shake nothing. */
const LEAST_POWER = 0.6;
/** World units up to which a building feels an explosion as strong as that of a tank. */
const REACH = 1100;
/** Seconds until there is new dust on a roof. */
const REST = 2.2;
/** A shock of this strength cuts the power for a moment, and the lamps flicker for so many seconds. */
const POWER_CUT = 0.45;
const FLICKER = 0.9;
const place: Point = { x: 0, y: 0, z: 0 };
interface Shock {
    time: number;
    strength: number;
}
/** Explosions and heavy guns shake dust and crumbs off the roofs around them and make the lamps there flicker. */
export class Tremor {
    private shocks = new WeakMap<object, Shock>();
    private time = 0;
    constructor(private ctx: VfxContext, private bases: Bases) { }
    update(dt: number): void {
        this.time += dt;
    }
    /** How bright a lamp on this building is, 0 to 1. */
    getLamp(building: object): number {
        const shock = this.shocks.get(building);
        const age = shock ? this.time - shock.time : FLICKER;
        return age < FLICKER && shock!.strength > POWER_CUT && Math.sin(age * 23) + Math.sin(age * 37) > 0.2 ? 0.12 : 1;
    }
    shake(x: number, y: number, z: number, power: number): void {
        if (power < LEAST_POWER || !this.ctx.view.contains(x, y, z, 200)) {
            return;
        }
        const reach = REACH * Math.sqrt(power);
        for (const post of this.bases.find((building) => (this.shocks.get(building)?.time ?? -REST) + REST <= this.time)) {
            const { site } = post.facade;
            const distance = Math.hypot(site.x - x, site.z - z) - (site.tilesX + site.tilesY) * 64;
            if (distance < reach) {
                const strength = Math.min(1.5, power) * (1 - Math.max(0, distance) / reach);
                this.shocks.set(post.building, { time: this.time, strength });
                this.drop(post, strength);
            }
        }
    }
    private drop({ facade }: Post, strength: number): void {
        const { random, particles, kit, palette } = this.ctx;
        const { outline } = facade;
        const pale = palette.row("smoke");
        for (let n = this.ctx.amount((6 + outline.width * 0.12) * strength); n > 0; n--) {
            const column = random.int(outline.left + 3, outline.right - 3);
            if (!outline.has(column)) {
                continue;
            }
            facade.place(column, outline.topAt(column) + random.int(4, 14), place);
            particles.spawn(random.chance(0.6) ? kit.wisp : kit.dust, place.x + 8, place.y, place.z + 8,
                random.range(0, 40), random.range(-130, -30), random.range(0, 40), 1, random.chance(0.5) ? pale : -1);
            if (random.chance(0.4)) {
                particles.spawn(kit.chip, place.x + 12, place.y, place.z + 12, random.range(10, 90), random.range(-20, 90), random.range(10, 90), 1, pale);
            }
        }
    }
}
