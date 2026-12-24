import { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import type { AirField } from "../../air/AirField";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { Bases, Post } from "../base/Bases";
import type { SmokeColumns } from "./SmokeColumns";
/** Seconds between two looks, and how long the smoke goes on after the last one that found a fire. */
const LOOK_SECONDS = 1;
const SECONDS = 5;
/** Tiles along the side of a building that burns like a tank. */
const USUAL_SIDE = 3;
const PIXELS_PER_UNIT = 15 / 256;
interface Smoke {
    size: number;
    soot: number;
    /** Part of all columns that may be there before. */
    share: number;
}
/** World units of the fire below its roof, and how hot it is compared with a house in full flames. */
const HEAT = 110;
const POWER = 0.6;
const LIGHT: Smoke = { size: 0.6, soot: 0.3, share: 0.4 };
const HEAVY: Smoke = { size: 1.1, soot: 0.95, share: 0.8 };
/** Smoke above buildings that still stand: thin and pale when they are damaged, thick and black when they are close to their end. */
export class BurningHouses {
    private clock = 0;
    constructor(private columns: SmokeColumns, private bases: Bases, private air: AirField) { }
    update(dt: number): void {
        this.clock += dt;
        if (this.clock < LOOK_SECONDS) {
            return;
        }
        this.clock = 0;
        const burning = this.bases.look(({ healthTrait }) => !!healthTrait && healthTrait.level !== HealthLevel.Green);
        for (const post of burning) {
            const { size, soot, share } = post.building.healthTrait?.level === HealthLevel.Red ? HEAVY : LIGHT;
            const { tilesX, tilesY } = post.facade.site;
            const scale = Math.min(1.5, Math.max(0.7, Math.sqrt(tilesX * tilesY) / USUAL_SIDE));
            const roof = findRoof(post);
            this.columns.keep({ ...roof, size: size * scale, soot, seconds: SECONDS }, share);
            this.air.heat(post, roof.x, roof.y, roof.z, HEAT * size * scale, POWER * size * size, SECONDS);
        }
    }
}
/** The place on the roof that the player sees, but above the middle of the building and not at its front wall. */
function findRoof({ top, facade: { site } }: Post): { x: number; y: number; z: number } {
    const depth = Math.min(site.tilesX, site.tilesY) * 128;
    return { x: top.x - depth, y: Math.max(site.y, top.y - 2 * depth * PIXELS_PER_UNIT * PIXEL_RISE), z: top.z - depth };
}
