import { Surface } from "../core/GroundModel";
import type { VfxWorld } from "../core/VfxContext";
import { pickPlace } from "../weather/places";
import type { SingleName } from "./levels";
import { findMachine } from "./lookAround";
import { LoopSet } from "./LoopSet";
import type { SoundTools } from "./SoundTools";
import { ramp } from "./WeatherSound";
const NAMES = ["hailThin", "hailDense", "hailRoad", "hailRoof", "hailWater"] as const;
/** Shares of the view that sound as if all of it was that way. */
const PLENTY = { hard: 0.35, roofs: 0.25, water: 0.5 } as const;
/** So little hail is only half as loud as thin hail should be. */
const FEW = 0.12;
/** Stones per second that strike close enough to be heard one by one. */
const NEAR = 7;
/** How many of them are looked for on a tank first. */
const ON_MACHINES = 0.45;
const PANES = 0.25;
const PUDDLE = 2;
/** Ice from the sky: a bed that depends on what lies in the view, and single stones that strike something. */
export class Hail {
    readonly loops: LoopSet<(typeof NAMES)[number]>;
    scan?: VfxWorld["scan"];
    constructor(private tools: SoundTools) {
        this.loops = new LoopSet(NAMES, tools, 2, ["hailRoad", "hailRoof", "hailWater"]);
    }
    listen(seconds: number): void {
        const { ctx: { random, weather: { hail } }, surroundings: { hard, roofs, water } } = this.tools;
        const { wanted } = this.loops;
        const presence = Math.sqrt(Math.min(1, hail / FEW / 2));
        const density = (ramp(hail, 0.3, 0.8) * Math.PI) / 2;
        const soft = Math.sqrt(Math.max(0, 1 - water));
        wanted.hailThin = presence * Math.cos(density) * soft;
        wanted.hailDense = presence * Math.sin(density) * soft * (0.7 + 0.3 * hail);
        wanted.hailRoad = this.getShare(hard, PLENTY.hard);
        wanted.hailRoof = this.getShare(roofs, PLENTY.roofs);
        wanted.hailWater = this.getShare(water, PLENTY.water);
        if (hail > 0 && random.chance(NEAR * hail * seconds)) {
            this.strike();
        }
    }
    private getShare(share: number, plenty: number): number {
        return Math.sqrt(this.tools.ctx.weather.hail) * Math.sqrt(Math.min(1, share / plenty));
    }
    private strike(): void {
        const { voices, ctx, ctx: { random, ground, view } } = this.tools;
        const loudness = random.range(0.35, 1.1);
        const machine = random.chance(ON_MACHINES) ? findMachine(ctx, this.scan) : undefined;
        if (machine) {
            voices.play("hailOnArmour", machine, loudness);
            return;
        }
        const { x, z } = pickPlace(view, random, 1);
        voices.play(this.getHit(x, z), { x, y: ground.groundY(x, z), z }, loudness);
    }
    private getHit(x: number, z: number): SingleName {
        const { random, ground, terrain } = this.tools.ctx;
        if (ground.hasRoof(x, z)) {
            return random.chance(PANES) ? "hailOnGlass" : "hailOnSheet";
        }
        const surface = ground.surfaceAt(x, z);
        if (surface === Surface.Water || terrain.waterAt(x, z) > PUDDLE) {
            return "hailOnWater";
        }
        return surface === Surface.Hard || surface === Surface.Rock ? "hailOnStone" : "hailOnGrass";
    }
}
