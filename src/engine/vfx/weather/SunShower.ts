import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { GleamLayer } from "./layers/GleamLayer";
import { Coords } from "@/game/Coords";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../core/SpriteBatch";
import { RainbowLayer, SUNK } from "./layers/RainbowLayer";
import { SteamLayer } from "./layers/SteamLayer";
import { getShare } from "./ranges";
import { toPlace, toViewPixels, type Place } from "./places";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
/** Light the bow adds at most. It must not hide a fight. */
const BRIGHTNESS = 0.4;
const FADE_SECONDS = 7;
/** The same in the 3D view, where it stands in the landscape. It is seen as long as one looks away from the sun: the share of its width that is left when one walks around it. */
const SOFT_BRIGHTNESS = 0.3;
const FACING = [0.25, 0.8] as const;
/** From the middle of the bow to where it touches the ground, compared to its radius. */
const SPREAD = Math.sqrt(1 - SUNK * SUNK);
/** Radius in pixels, compared to half the width of the view, and its limits. */
const SIZE = 1.18;
const RADII = [460, 1500] as const;
/** Wisps of steam for a million pixels of warm wet road. */
const STEAM = 190;
/** Seconds that a wisp follows the wind until it is gone, and pixels it leans to the side at most. */
const LEAN_SECONDS = 0.35;
const MAX_LEAN = 20;
/** Seconds a road stays warm in the shade, and how much faster a gale cools it. */
const COOLING_SECONDS = 70;
const WIND_CHILL = 20;
/** Rain with sun: a bow, drops and roads that shine, and steam from the warm roads afterwards. */
export class SunShower implements WeatherPart {
    private bow: RainbowLayer;
    private gleam: GleamLayer;
    private vapor: SteamLayer;
    private time = 0;
    /** 0 to 1, how much of the bow is seen, and where it stands in map pixels. */
    private shown = 0;
    private x = 0;
    private y = 0;
    /** Where the middle of its circle lies on the ground. */
    private place: Place = { x: 0, z: 0 };
    private radius = RADII[0] as number;
    /** In the 3D view: where it touches the ground, on which side of its middle that is, and the direction of its feet. */
    private foot: Place = { x: 0, z: 0 };
    private side = 1;
    private across: Place = { x: 1, z: 0 };
    /** 0 to 1, heat that the ground has stored. */
    private warmth = 0;
    constructor(private ctx: VfxContext, { shared, highest }: WeatherStage) {
        const { view, root } = ctx;
        this.bow = new RainbowLayer(shared.uNoise, Order.Bow);
        this.gleam = new GleamLayer(view, highest, shared, Order.Ice);
        this.vapor = new SteamLayer(view, highest, shared, Order.Fog);
        root.add(this.bow.mesh, this.gleam.mesh, this.vapor.mesh);
    }
    update({ dt, air, wind, ground, light, sunlight }: WeatherFrame): void {
        this.time += dt;
        const { quality, weather: { gale } } = this.ctx;
        this.updateBow(dt, quality.fogLayers > 0 ? air.rainbow * light : 0);
        this.gleam.update(this.time, quality.fogLayers > 0 ? sunlight * light : 0, ground.wetness);
        const isWarming = Math.max(sunlight, air.heat) > 0.2 && !air.snowfall && !ground.snow && gale < 0.3;
        this.warmth = Math.min(1, Math.max(0, this.warmth + (isWarming ? dt / 6 : (-dt * (1 + WIND_CHILL * gale)) / COOLING_SECONDS)));
        const steam = this.warmth * Math.min(1, ground.wetness * 3) * (1 - Math.min(1, air.rain * 1.5)) * (isWarming ? 1 : 0.4);
        const lean = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, toViewPixels(wind.x, wind.z).x * LEAN_SECONDS));
        this.vapor.update(dt, STEAM * quality.weatherDensity, quality.fogLayers > 0 ? steam : 0, lean);
    }
    dispose(): void {
        this.bow.dispose();
        this.gleam.dispose();
        this.vapor.dispose();
    }
    /** It keeps its place while it is seen. Out of view for good it comes back where the player looks. */
    private updateBow(seconds: number, strength: number): void {
        const { view, random } = this.ctx;
        if (viewFrame.isSolid) {
            this.updateStanding(seconds, strength);
            return;
        }
        if (this.shown <= 0 && strength > 0) {
            this.radius = Math.min(RADII[1], Math.max(RADII[0], view.halfWidth * SIZE));
            toPlace(view.centerX + random.pick([-1, 1]) * random.range(0.25, 0.6) * view.halfWidth,
                view.centerY + this.radius - view.halfHeight * random.range(0.45, 0.75), this.place);
        }
        const x = view.toScreenX(this.place.x, this.place.z), y = view.toScreenY(this.place.x, 0, this.place.z);
        this.x = viewFrame.isSolid ? x : Math.round(x);
        this.y = viewFrame.isSolid ? y : Math.round(y);
        const isNear = Math.abs(this.x - view.centerX) < this.radius + view.halfWidth && Math.abs(this.y - this.radius / 2 - view.centerY) < this.radius + view.halfHeight;
        const target = isNear ? strength : 0;
        this.shown += Math.sign(target - this.shown) * Math.min(Math.abs(target - this.shown), seconds / FADE_SECONDS);
        this.bow.update(this.time, this.x, this.y, this.radius, this.shown * BRIGHTNESS);
    }
    /** In the 3D view it stands across the view with one foot in it, and stays there when the camera moves and turns. */
    private updateStanding(seconds: number, strength: number): void {
        const { view, random, ground } = this.ctx, { foot, across, place } = this;
        if (this.shown <= 0 && strength > 0) {
            this.radius = Math.min(RADII[1], Math.max(RADII[0], view.halfWidth * SIZE));
            this.side = random.pick([-1, 1]);
            const x = view.centerX + this.side * random.range(0.2, 0.6) * view.halfWidth, y = view.centerY + random.range(-0.35, 0.3) * view.halfHeight;
            toPlace(x, y, foot);
            toPlace(x + 1, y, across);
            const length = Math.hypot(across.x - foot.x, across.z - foot.z);
            across.x = (across.x - foot.x) / length;
            across.z = (across.z - foot.z) / length;
            const far = this.radius * SPREAD * this.side * PIXEL_IN_WORLD;
            place.x = foot.x - across.x * far;
            place.z = foot.z - across.z * far;
        }
        const { x, z } = toViewPixelsOf(across), facing = getShare(FACING, x / Math.hypot(x, z));
        const isNear = facing > 0 && Math.abs(view.toScreenX(foot.x, foot.z) - view.centerX) < view.halfWidth + this.radius &&
            Math.abs(view.toScreenY(foot.x, 0, foot.z) - view.centerY) < view.halfHeight + this.radius;
        const target = isNear ? strength : 0;
        this.shown += Math.sign(target - this.shown) * Math.min(Math.abs(target - this.shown), seconds / FADE_SECONDS);
        this.bow.stand(place.x / Coords.LEPTONS_PER_TILE, place.z / Coords.LEPTONS_PER_TILE, across.x, across.z, ground.mapY(foot.x, foot.z) / PIXEL_RISE);
        this.bow.update(this.time, 0, 0, this.radius, this.shown * facing * SOFT_BRIGHTNESS);
    }
}
/** A direction on the ground as it is seen: how much of it goes to the right, and how much towards the viewer. */
function toViewPixelsOf({ x, z }: Place): Place {
    const seen = toViewPixels(x, z);
    return { x: seen.x, z: seen.y / viewFrame.uniforms.uGround.value.y };
}
