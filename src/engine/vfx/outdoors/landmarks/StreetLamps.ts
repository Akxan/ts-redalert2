import { Vector3 } from "three";
import { Surface } from "../../core/GroundModel";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../../life/Facade";
import { getGloom } from "../../life/gloom";
import { toPlace, type Place } from "../../weather/places";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { SHINE_FRAMES } from "../sprites/houseSprites";
import { LandmarkKind, placeOnFigure, type Landmark } from "./Landmarks";
/** Darkness at which the first lamps go on, and the last ones. */
const DUSK = [0.3, 0.46] as const;
/** Seconds until a lamp is as bright as it gets. */
const WARMING_SECONDS = 2.5;
/** Pixels that a lamp shakes in a gale, and its light on the ground, and how often per second. */
const SHAKE = 1.4;
const SWEEP = 5;
const SHAKES = 6.1;
const SWEEPS = 1.3;
/** Times per second that a loose contact puts out a lamp in the strongest wind, and next to a tornado. */
const FLICKERS = 0.5;
const FAILURES = 0.8;
/** Raindrops per second that glitter below a lamp. */
const SPARKLES = 5;
/** Middle of the streak of light on wet ground, as a share of the way from the lamp to its mirror image, and its pictures per second. */
const MIRRORED = 0.72;
const RIPPLES = 8;
/** Its pieces from the lamp to the viewer. Each has its own depth, so that whoever stands in front hides it. */
const STREAK = [-1.5, -0.5, 0.5, 1.5];
const PIXEL = 256 / 30 / 2;
const spot: Point = { x: 0, y: 0, z: 0 };
const lantern = new Vector3();
const place: Place = { x: 0, z: 0 };
interface Flame {
    /** 0 to 1 */
    warmth: number;
    /** Seconds until it is back. */
    out: number;
}
/** Street lamps go on when it gets dark. In a gale they shake with their light, and a tornado puts them out for a while. */
export class StreetLamps {
    private readonly flames = new WeakMap<Landmark, Flame>();
    private readonly gold: number;
    private time = 0;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes,
        /** Share of the shaking that is left for players who want less of it. */
        private readonly motion: number) {
        this.gold = ctx.palette.row("gold");
    }
    update(dt: number, landmarks: readonly Landmark[]): void {
        this.time += dt;
        for (const lamp of landmarks) {
            if (lamp.kind === LandmarkKind.Lamp && lamp.figure) {
                this.light(lamp, dt);
            }
        }
    }
    private light(lamp: Landmark, dt: number): void {
        const { air, ctx: { random }, motion } = this;
        const { x, z, chance } = lamp;
        let flame = this.flames.get(lamp);
        if (!flame) {
            this.flames.set(lamp, flame = { warmth: 0, out: 0 });
        }
        const gloom = getGloom(this.ctx, x, z), isDark = gloom > DUSK[0] + (DUSK[1] - DUSK[0]) * chance;
        const pull = air.pullAt(x, z), force = Math.max(pull, air.galeAt(x, z));
        flame.warmth = Math.min(1, Math.max(0, flame.warmth + (isDark ? dt : -dt) / WARMING_SECONDS));
        flame.out -= dt;
        if (random.chance(FAILURES * pull * pull * dt)) {
            flame.out = random.range(3, 9);
        }
        else if (flame.out <= 0 && random.chance(FLICKERS * force * force * dt)) {
            flame.out = random.range(0.06, 0.3) / Math.max(0.2, motion);
        }
        if (flame.warmth > 0 && flame.out <= 0) {
            this.shine(lamp, flame.warmth * Math.min(1, 0.35 + gloom * 0.8), force * motion, dt);
        }
    }
    private shine(lamp: Landmark, strength: number, force: number, dt: number): void {
        const { time, gold, stage: { glow, lights }, types, ctx: { kit: { sprites }, ground, random, particles, weather, quality } } = this;
        const { chance, figure, thing } = lamp, model = this.ctx.models.find(thing), lanterns = model?.count("lamp") ?? 0;
        const damp = Math.min(1, weather.rain + weather.snowfall) * quality.weatherDensity;
        const swing = Math.sin(time * SHAKES * 6.28 + chance * 40) * SHAKE * force;
        // A model swings by itself, and its lantern with it.
        const shake = lanterns ? 0 : (viewFrame.isSolid ? swing : Math.round(swing)) * PIXEL;
        const sweep = Math.sin(time * SWEEPS * 6.28 + chance * 40) * SWEEP * force * PIXEL;
        for (let i = 0; i < (lanterns || figure!.bulbs.length); i++) {
            // The lantern of the model is not where the picture has it.
            const { x: bulbX, y, z: bulbZ } = (lanterns ? model!.locate("lamp", lantern, i) : undefined)
                ?? placeOnFigure(lamp, figure!, figure!.bulbs[i].x, figure!.bulbs[i].y, spot);
            glow.add(sprites.glow[1], 0, gold, bulbX + shake, y, bulbZ - shake, 1, 0, 0.3 * strength, NEUTRAL_TINT, 12);
            glow.add(sprites.glow[0], 0, gold, bulbX + shake, y, bulbZ - shake, 1, 0, 0.6 * strength, NEUTRAL_TINT, 13);
            if (damp > 0.1) {
                // Rain and snow around the lamp are lit as well.
                glow.add(sprites.glow[2], 0, gold, bulbX + shake, y, bulbZ - shake, 1, 0, 0.16 * damp * strength, NEUTRAL_TINT, 11);
            }
            if (random.chance(SPARKLES * weather.rain * quality.weatherDensity * strength * dt)) {
                particles.spawn(types.twinkle, bulbX + random.spread(90), y - random.range(0, 260), bulbZ + random.spread(90), 0, 0, 0, types.glint);
            }
            const footX = bulbX + sweep, footZ = bulbZ - sweep, footY = ground.groundY(footX, footZ), pool = sprites.pool[1];
            // Something flat has to be nearer by half its height, or the ground in front of its middle covers it.
            lights.add(pool, 0, gold, footX, footY, footZ, 1, 0, 0.62 * strength, NEUTRAL_TINT, pool.h[0] / 2 + 3);
            this.reflect(bulbX, y, bulbZ, footY, chance, strength);
        }
    }
    /** Wet roads and puddles show the lamp upside down. */
    private reflect(x: number, y: number, z: number, footY: number, chance: number, strength: number): void {
        const { time, gold, stage: { glow }, types: { house: { shine } }, ctx: { ground, view, weather } } = this;
        const column = view.toScreenX(x, z), row = view.toScreenY(x, 0, z) + ((y - footY) / PIXEL_RISE) * MIRRORED;
        const image = Math.floor(time * RIPPLES + chance * SHINE_FRAMES);
        for (const piece of STREAK) {
            const { x: placeX, z: placeZ } = toPlace(column, row + piece * shine.h[0], place);
            const wet = ground.poolDepth(placeX, placeZ, footY) > 0 ? 1 : ground.surfaceAt(placeX, placeZ) === Surface.Hard ? weather.wetness * (1 - weather.snow) : 0;
            if (wet > 0.15 && !ground.hasRoof(placeX, placeZ)) {
                glow.add(shine, ((image + STREAK.indexOf(piece)) % SHINE_FRAMES) + (Math.abs(piece) > 1 ? SHINE_FRAMES : 0), gold,
                    placeX, ground.groundY(placeX, placeZ), placeZ, 1, 0, 0.6 * wet * strength, NEUTRAL_TINT, shine.h[0] / 2 + 1);
            }
        }
    }
}
