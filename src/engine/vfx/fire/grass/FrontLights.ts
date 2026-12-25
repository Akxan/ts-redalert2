import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { waver } from "../../core/fireLight";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { VfxContext } from "../../core/VfxContext";
import type { FireStage } from "../FireStage";
import type { BurningCells } from "./GrassFires";
/** Lights along the fronts of all grass fires for each quality tier, those of the trees not counted. */
export const FRONT_LIGHTS = [0, 0, 1, 3, 5, 10];
/** World units along one side of the squares of the map. The flames in each of them share a light. */
const SQUARE = 420;
/** So many flames make it as bright as it gets, and that bright it is then. */
const BRIGHTEST = 9;
const STRENGTH = 0.35;
/** Share of the way that a light has gone after a second, as exponents: to where the flames are, and to how bright they are. Flames come and go in every moment. */
const FOLLOWING = 1.3;
const FLARING = 1.8;
/** Pixels around the screen in which there is light, so that it is there already when the view moves. */
const MARGIN = 260;
/** Below this nobody sees it go. */
const GONE = 0.015;
interface FrontLight {
    /** Number of its square, -1 = free. */
    square: number;
    x: number;
    z: number;
    /** 0 to 1. */
    light: number;
    /** Flames in its square in this frame, and the sum of their places. */
    count: number;
    sumX: number;
    sumZ: number;
}
/**
 * The light that burning grass throws around it. It stands where the flames are and creeps along with them: when it jumped
 * with every flame that comes or goes, the black ground behind them would flicker.
 */
export class FrontLights {
    readonly lights: readonly FrontLight[] = Array.from({ length: Math.max(...FRONT_LIGHTS) }, () => ({ square: -1, x: 0, z: 0, light: 0, count: 0, sumX: 0, sumZ: 0 }));
    private limit = 0;
    constructor(private ctx: VfxContext, private cells: BurningCells) {
        this.applyQuality(ctx.quality);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.limit = FRONT_LIGHTS[tier];
        for (let i = this.limit; i < this.lights.length; i++) {
            this.lights[i].square = -1;
        }
    }
    update(dt: number): void {
        const { lights, limit, cells, ctx: { ground, view } } = this, across = Math.ceil(ground.width * 256 / SQUARE) + 1;
        for (const light of lights) {
            light.count = light.sumX = light.sumZ = 0;
        }
        for (let i = 0; i < cells.count; i++) {
            const x = cells.x[i], z = cells.z[i], light = this.find(Math.floor(x / SQUARE) + Math.floor(z / SQUARE) * across, x, z);
            if (light) {
                light.count++;
                light.sumX += x;
                light.sumZ += z;
            }
        }
        const following = 1 - Math.exp(-dt * FOLLOWING), flaring = 1 - Math.exp(-dt * FLARING);
        for (let i = 0; i < limit; i++) {
            const light = lights[i], { count } = light;
            if (light.square < 0) {
                continue;
            }
            if (count) {
                light.x += (light.sumX / count - light.x) * following;
                light.z += (light.sumZ / count - light.z) * following;
            }
            const isSeen = view.contains(light.x, ground.groundY(light.x, light.z), light.z, MARGIN);
            light.light += ((isSeen ? Math.min(1, count / BRIGHTEST) : 0) - light.light) * flaring;
            if (light.light < GONE && (!count || !isSeen)) {
                light.square = -1;
            }
        }
    }
    draw({ lights: batch }: FireStage, row: number, time: number): void {
        const { ctx: { kit, ground }, lights, limit } = this;
        for (let i = 0; i < limit; i++) {
            const { square, x, z, light } = lights[i];
            if (square >= 0 && light > GONE) {
                batch.add(kit.sprites.pool[1], 0, row, x, ground.groundY(x, z) + 10, z, 0.8, 0, STRENGTH * light * waver(time, i), NEUTRAL_TINT, 0);
            }
        }
    }
    /** The light of a square. If there is none, the next free one begins there, dark. */
    private find(square: number, x: number, z: number): FrontLight | undefined {
        const { lights, limit, ctx: { ground, view } } = this;
        let free: FrontLight | undefined;
        for (let i = 0; i < limit; i++) {
            if (lights[i].square === square) {
                return lights[i];
            }
            if (lights[i].square < 0) {
                free ??= lights[i];
            }
        }
        if (free && view.contains(x, ground.groundY(x, z), z, MARGIN)) {
            free.square = square;
            free.x = x;
            free.z = z;
            free.light = 0;
            return free;
        }
        return undefined;
    }
}
