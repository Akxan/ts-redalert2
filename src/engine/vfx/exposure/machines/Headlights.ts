import { WeatherKind } from "../../WeatherInfo";
import { Surface } from "../../core/GroundModel";
import { PIXEL_IN_WORLD, SpriteFlag } from "../../core/SpriteBatch";
import type { ExposureKit } from "../ExposureKit";
import { BEAM_LENGTH, BEAM_SLICES } from "../exposureSprites";
import type { Craft } from "./Craft";
/** Light in the thickest storm, its share on snow, which would only turn white, and how fast the crew switches it on. */
const STRENGTH = 0.75;
const SNOW_SHARE = 0.45;
/** Light is added in quarters, what lies between them would show as a chequer. A little more, so that rounding does not make it less. */
const STEP = 0.255;
const SWITCH_SECONDS = 0.5;
/** Less light than this does not show. */
const FAINT = 0.05;
/** Flakes and drops per second that shine in the light. */
const FLAKES = 30;
/** Share of the width of the hull between its middle and a lamp. */
const LAMP_SIDE = 0.62;
const SIDES = [-1, 1];
/** Share of the way from the middle of the hull to its front edge. */
const NOSE = 0.96;
const SLICE = (BEAM_LENGTH / BEAM_SLICES) * PIXEL_IN_WORLD;
/** Pixels towards the viewer at which no slice sinks into the ground. */
const NEARER = 9;
/** The beam of the 3D view: how far in front of the hull it lights up the ground, how far around that place, and how bright. */
const BEAM = [{ ahead: 70, reach: 150, share: 0.8 }, { ahead: 210, reach: 250, share: 0.62 }, { ahead: 390, reach: 330, share: 0.36 }] as const;
const LAMP_RISE = 46;
const LAMP_POWER = 1.7;
/** Two short warm cones in front of a vehicle when one hardly sees anything. */
export class Headlights {
    private light = 0;
    /** Not everybody switches them on at the same moment. */
    private readonly threshold: number;
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.threshold = craft.random.range(0.35, 0.6);
    }
    /** Whether they light up something. */
    get isOn(): boolean {
        return this.light >= FAINT;
    }
    update({ x, y, z, mover: { dirX, dirZ }, profile: { front, side, middle } }: Craft): void {
        const { kit } = this;
        const { elements, ctx, sprites, rows, litFlake } = kit;
        const { dt, viewer } = elements;
        const isOn = this.getGloom() > this.threshold;
        if (!isOn && !this.isOn) {
            this.light = 0;
            return;
        }
        this.light += ((isOn ? STRENGTH : 0) - this.light) * (1 - Math.exp(-dt / SWITCH_SECONDS));
        if (!this.isOn) {
            return;
        }
        const { light } = this;
        const nose = front * NOSE;
        const isWhite = ctx.ground.surfaceAt(x + dirX * SLICE * 2, z + dirZ * SLICE * 2, y) === Surface.Snow;
        const share = 1 - (1 - SNOW_SHARE) * (isWhite ? 1 : Math.min(1, ctx.weather.snow * 1.6));
        if (kit.isSolid) {
            this.beam(x + dirX * nose, y, z + dirZ * nose, dirX, dirZ, side, share * share);
            return;
        }
        const strength = Math.ceil((light * share) / STEP) * STEP;
        const turn = elements.groundTurnOf(dirX, dirZ);
        for (const lamp of SIDES) {
            const aside = lamp * side * LAMP_SIDE;
            const lampX = x + dirX * nose - dirZ * aside;
            const lampZ = z + dirZ * nose + dirX * aside;
            for (let slice = 0; slice < BEAM_SLICES; slice++) {
                const way = (slice + 0.5) * SLICE;
                kit.shine(sprites.beam, slice, rows.sand, lampX + dirX * way, y, lampZ + dirZ * way, turn, strength, NEARER, SpriteFlag.Ground);
            }
            if (dirX * viewer.x + dirZ * viewer.z > -0.1) {
                kit.stick(sprites.glint, 1, rows.gold, lampX + dirX * 4, y + middle, lampZ + dirZ * 4, 0, false, 1, 4);
            }
        }
        const { particles, random } = ctx;
        for (let i = random.round(ctx.amount(FLAKES) * light * dt); i > 0; i--) {
            const way = random.range(0.08, 0.75);
            const across = random.spread(1) * (side * LAMP_SIDE + way * 110);
            particles.spawn(litFlake, x + dirX * (nose + way * SLICE * BEAM_SLICES) - dirZ * across, y + random.range(14, 60),
                z + dirZ * (nose + way * SLICE * BEAM_SLICES) + dirX * across);
        }
    }
    /** Light on everything in front of it, and in the drops and flakes that fall through it. @param power 0 to 1, less where the ground is white already */
    private beam(x: number, y: number, z: number, dirX: number, dirZ: number, side: number, power: number): void {
        const { kit, kit: { ctx: { particles, random, ground, weather }, elements: { dt } }, light } = this;
        for (const { ahead, reach, share } of BEAM) {
            const px = x + dirX * ahead, pz = z + dirZ * ahead;
            // It follows the ground up a slope, a wall stops it.
            kit.lamp(px, Math.max(y, Math.min(ground.groundY(px, pz), y + reach)) + LAMP_RISE + reach * 0.12, pz, reach, light * share * power * LAMP_POWER);
        }
        const falling = Math.min(1, weather.rain + weather.snowfall + weather.hail);
        for (let i = random.round(kit.ctx.amount(FLAKES) * light * falling * dt); i > 0; i--) {
            const way = random.range(0.1, 0.9) * BEAM[2].ahead, across = random.spread(1) * (side * LAMP_SIDE + way * 0.35);
            particles.spawn(kit.glimmer, x + dirX * way - dirZ * across, y + random.range(14, 80), z + dirZ * way + dirX * across, 0, -150, 0, 0.3);
        }
    }
    private getGloom(): number {
        const { ctx: { weather }, elements: { snowfall, rain } } = this.kit;
        const isDark = weather.kind === WeatherKind.Storm || weather.kind === WeatherKind.Tornado || weather.kind === WeatherKind.Hail;
        return Math.max(snowfall * (weather.kind === WeatherKind.Blizzard ? 1.2 : 0.8), isDark ? 0.4 + rain * 0.35 : 0);
    }
}
