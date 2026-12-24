import { PIXEL_RISE } from "../core/SpriteBatch";
import { getBeamColors, getLightColor, type BeamColors } from "./beamColors";
import { hash } from "./beams";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { getSparkRow } from "./electricity";
import { strokeArc, strokeBeside } from "./strokeShapes";
/** Half of the width of a coil at its foot and below its ball, in pixels. */
const COIL_FOOT = 11;
const COIL_NECK = 7;
function strokeCoilArc({ front }: Stage, base: Point, up: number, height: number, seed: number, colors: BeamColors): void {
    const width = (at: number) => COIL_FOOT + (COIL_NECK - COIL_FOOT) * (at / height);
    const next = Math.min(height, up + 7 + hash(seed) * 8);
    const side = hash(seed, 1) < 0.5 ? -1 : 1;
    strokeArc(front, base, side * width(up), up, (hash(seed, 2) < 0.6 ? side : -side) * width(next), next, seed, colors);
}
/**
 * A coil gathers its charge: arcs climb up to the ball, which glows brighter and brighter.
 * @param height Pixels from the foot to the ball
 * @param progress 0 to 1
 * @param color 0xRRGGBB
 */
export function drawCoilCharge(stage: Stage, base: Point, height: number, progress: number, color: number, dt: number): void {
    const colors = getBeamColors(color);
    const { ctx, beat, kinds } = stage;
    const { kit, palette, random, particles } = ctx;
    const arcs = 1 + Math.floor(progress * 4 * stage.detail);
    for (let i = 0; i < arcs; i++) {
        const seed = Math.floor((beat + i) / 2) * 11 + i * 41;
        const reach = Math.min(1, progress * 1.25);
        strokeCoilArc(stage, base, height * (reach * 0.55 + hash(seed, 5) * 0.4 * reach), height, seed, colors);
    }
    const ball = { x: base.x, y: base.y + height * PIXEL_RISE, z: base.z };
    if (progress > 0.25) {
        const flicker = (beat & 1) === 0 ? 0.15 : 0;
        stage.image(kit.sprites.glow[progress > 0.7 ? 1 : 0], 0, palette.row(getLightColor(color)), ball, 1, 0.35 + progress * 0.45 - flicker, 34, true);
    }
    if (progress > 0.55) {
        const seed = beat * 7;
        const angle = hash(seed) * Math.PI * 2;
        strokeArc(stage.front, ball, 0, 0, Math.cos(angle) * 15, Math.sin(angle) * 12, seed, colors);
        if (random.chance(dt * 14 * stage.detail)) {
            particles.spawn(kinds.spark, ball.x, ball.y, ball.z, random.spread(200), random.range(0, 200), random.spread(200), 1,
                getSparkRow(stage, color));
        }
    }
}
const RAYS = 11;
/** A crystal draws in light from all sides. */
export function drawPrismCharge(stage: Stage, crystal: Point, progress: number, color: number): void {
    const { ctx, front, beat, sprites } = stage;
    const { kit, palette } = ctx;
    const colors = getBeamColors(color);
    const rays = Math.ceil(RAYS * stage.detail);
    const reach = 30 - progress * 8;
    for (let ray = 0; ray < rays; ray++) {
        const flight = (progress * 3.4 + hash(ray)) % 1;
        const angle = ((ray + hash(ray, 1) * 0.6) / rays) * Math.PI * 2 + progress * 0.7;
        const outer = reach * (1 - flight * flight);
        const inner = Math.max(2, outer - 4 - flight * 6);
        const x = Math.cos(angle);
        const y = Math.sin(angle) * 0.8;
        strokeBeside(front, crystal, x * outer, y * outer, x * inner, y * inner, 1,
            flight > 0.6 ? colors.core : flight > 0.25 ? colors.light : colors.bright, flight < 0.15 ? 0.5 : 1);
    }
    stage.image(kit.sprites.glow[progress > 0.6 ? 1 : 0], 0, palette.row(getLightColor(color)), crystal, 1, 0.25 + progress * 0.5, 34, true);
    const frame = Math.min(sprites.glint.frames - 1, Math.floor(progress * 3) + (beat & 1));
    stage.image(sprites.glint, frame, palette.row("electric"), crystal, 1, 1, 36);
}
/** Arcs that run along a coil: down it when a rest of the charge drains, up it when it is fed. In rain the hot metal steams. */
export class CoilAfterglow implements Act {
    private age = 0;
    /**
     * @param height Pixels from the foot to the ball
     * @param color 0xRRGGBB
     */
    constructor(private base: Point, private height: number, private color: number, private seconds: number = 0.7,
        private climbs: boolean = false) { }
    play(stage: Stage, dt: number): boolean {
        this.age += dt;
        const progress = this.age / this.seconds;
        if (progress >= 1) {
            return false;
        }
        const { base, height } = this;
        const { ctx, beat } = stage;
        const place = this.climbs ? progress : 1 - progress;
        for (let i = 0; i < (progress < 0.6 ? 2 : 1); i++) {
            const seed = beat * 5 + i * 23;
            strokeCoilArc(stage, base, height * Math.max(0, place * 0.9 - hash(seed, 3) * 0.1), height, seed, getBeamColors(this.color));
        }
        const { particles, random, weather } = ctx;
        if (weather.rain > 0.1 && random.chance(dt * 8 * stage.detail)) {
            particles.spawn(stage.kinds.vapor, base.x, base.y + height * PIXEL_RISE * random.range(0.4, 0.9), base.z, random.spread(50), 40,
                random.spread(50));
        }
        return true;
    }
}
