import * as THREE from "three";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { Whirl } from "../core/VfxSignals";
import type { VfxContext, VfxFrame } from "../core/VfxContext";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import { landAir, type Flow } from "../terrain/paint/LandAir";
import { toPlace, type Place } from "../weather/places";
import { WeatherKind } from "../WeatherInfo";
/** World units per second of a wind that hardly anybody can stand in. */
const HARD_WIND = 1000;
/** A light wind pushes less than its speed makes one expect. */
const PRESSURE_CURVE = 1.5;
const MOST_PRESSURE = 1.25;
/** Speed of a wind in which loose things start to move, as for `gale` in the state of the weather. */
const LOOSE_WIND = 380;
const LOOSE_RANGE = 570;
/** How much stronger a strong wind gets in a gust, and the strength of a gust at which it has its usual speed. */
const GUST_SHARE = 0.8;
const USUAL_GUST = 0.2;
/** Below this the tornado is too weak to be seen. */
const FAINT = 0.02;
/** Share of a pixel by which nobody sees something jump. */
const UNSEEN = 0.2;
/** Seconds that may go by between two looks at a unit at most. With longer ones the springs in the wind would no longer hold. */
const LONGEST_REST = 0.08;
/** Radius of its wall as a share of its reach. */
export const WHIRL_WALL = 0.22;
/** World units per second in the wall, how that gets less further out, and the share of it that pulls inwards. */
const WHIRL_SPEED = 1700;
const WHIRL_CURVE = 1.4;
const WHIRL_PULL = 0.45;
export enum Detail {
    /** Units lean and slide, nothing more. */
    Poses = 1,
    /** With what they wear and carry, and what falls on them. */
    Gear = 2,
    Rich = 3
}
/** How hard a wind of this speed pushes, 1 = one can hardly stand. */
export function getPressure(speed: number): number {
    return Math.min(MOST_PRESSURE, Math.pow(speed / HARD_WIND, PRESSURE_CURVE));
}
/** How much of what lies loose a wind of this speed takes along, 0 to 1. */
export function getGale(speed: number): number {
    return Math.min(1, Math.max(0, (speed - LOOSE_WIND) / LOOSE_RANGE));
}
/** The weather as units feel it right now. */
export class Elements {
    /** Seconds since the last look at the unit that is looked at now. */
    dt = 0;
    time = 0;
    detail = Detail.Rich;
    /** Somebody asked for less movement on the screen: nothing is shaken. */
    steady = false;
    /** Where the wind blows, as a unit vector. */
    windX = 1;
    windZ = 0;
    /** World units per second. */
    windSpeed = 0;
    rain = 0;
    snowfall = 0;
    hail = 0;
    ice = 0;
    heat = 0;
    gale = 0;
    wetness = 0;
    sand = 0;
    /** Breath and exhaust can be seen. */
    cold = 0;
    whirl?: Readonly<Whirl>;
    /** One pixel to the right and up on the plane of the screen, and the way to the viewer as a unit vector, in world units. */
    readonly right = new THREE.Vector3(1, 0, 0);
    readonly up = new THREE.Vector3(0, 1, 0);
    readonly viewer = new THREE.Vector3(0, 0, 1);
    /** World units that are too small to be seen. 0 in the classic view, where what a unit wears is drawn anew in every frame. */
    private unseen = 0;
    /** Speed of the wind without gusts. */
    private steadySpeed = 0;
    constructor(private readonly ctx: VfxContext) { }
    applyQuality(): void {
        const { tier } = this.ctx.quality;
        this.detail = tier >= EffectsQuality.High ? Detail.Rich : tier >= EffectsQuality.Medium ? Detail.Gear : Detail.Poses;
        this.steady = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    }
    begin({ dt, time }: VfxFrame): void {
        const { ctx } = this;
        const { weather, wind, view } = ctx;
        this.dt = dt;
        this.time = time;
        this.windSpeed = Math.hypot(wind.x, wind.z);
        if (this.windSpeed > 1) {
            this.windX = wind.x / this.windSpeed;
            this.windZ = wind.z / this.windSpeed;
        }
        const { x, z } = toPlace(view.centerX, view.centerY, place);
        this.steadySpeed = this.windSpeed / (1 + GUST_SHARE * ((weather.gustAt?.(x, z) ?? USUAL_GUST) - USUAL_GUST));
        this.rain = weather.rain;
        this.snowfall = weather.snowfall;
        this.hail = weather.hail;
        this.ice = weather.ice;
        this.heat = weather.heat;
        this.gale = weather.gale;
        this.wetness = Math.max(weather.wetness, weather.rain);
        this.sand = weather.kind === WeatherKind.Sand ? weather.intensity : 0;
        this.whirl = weather.whirl && weather.whirl.strength > FAINT ? weather.whirl : undefined;
        const frosty = ctx.ground.isSnowy || weather.kind === WeatherKind.Aurora || weather.kind === WeatherKind.FreezingRain;
        this.cold = Math.min(1, Math.max(weather.snowfall * 1.5, weather.ice * 1.5, weather.snow, frosty ? 0.8 : 0));
        this.unseen = ctx.models.isShown ? (UNSEEN * PIXEL_IN_WORLD) / view.zoom : 0;
        this.lookThroughCamera();
    }
    /**
     * The wind right there in world units per second, with the gusts that run over the map and what the tornado and the rotors
     * of helicopters add.
     * @param y For what is not on the ground
     */
    airAt(x: number, z: number, air: Place, y?: number): Place {
        if (viewFrame.isSolid) {
            this.ctx.air.at(x, y ?? this.ctx.ground.groundY(x, z), z, flow);
            air.x = flow.x;
            air.z = flow.z;
            return air;
        }
        const gust = this.ctx.weather.gustAt?.(x, z) ?? USUAL_GUST;
        const speed = this.steadySpeed * (1 + GUST_SHARE * (gust - USUAL_GUST));
        air.x = this.windX * speed;
        air.z = this.windZ * speed;
        const { whirl } = this;
        if (whirl) {
            const dx = x - whirl.x;
            const dz = z - whirl.z;
            const distance = Math.hypot(dx, dz) || 1;
            const far = distance / whirl.radius;
            if (far < 1) {
                const share = far < WHIRL_WALL ? far / WHIRL_WALL : Math.pow((1 - far) / (1 - WHIRL_WALL), WHIRL_CURVE);
                const force = (WHIRL_SPEED * whirl.strength * share) / distance;
                const pull = far < WHIRL_WALL ? 0 : WHIRL_PULL;
                // Against the clock, seen from above.
                air.x += (dz - dx * pull) * force;
                air.z += (-dx - dz * pull) * force;
            }
        }
        if (landAir.isBlowing) {
            landAir.blowAlong(x, y ?? this.ctx.ground.groundY(x, z), z, air);
        }
        return air;
    }
    /**
     * Seconds until one has to look again at a unit that stands and only sways in the wind.
     * @param sway World units per second at which its top sways
     */
    restFor(sway: number): number {
        return this.whirl ? 0 : Math.min(LONGEST_REST, this.unseen / sway);
    }
    /** How close the tornado is, 0 = out of its reach and 1 = inside. */
    whirlAt(x: number, z: number): number {
        const { whirl } = this;
        if (!whirl) {
            return 0;
        }
        const far = Math.hypot(x - whirl.x, z - whirl.z) / whirl.radius;
        return far >= 1 ? 0 : whirl.strength * Math.min(1, (1 - far) / (1 - WHIRL_WALL));
    }
    /** Way of something on the screen as the sprite batches take it: radians clockwise, 0 = to the right. */
    turnOf(x: number, z: number): number {
        const { view } = this.ctx;
        return Math.atan2(view.toScreenY(x, 0, z), view.toScreenX(x, z));
    }
    /** The same for a picture that lies on the ground: seen from above and as the map lies in the classic view, the batches turn it along with the map. */
    groundTurnOf(x: number, z: number): number {
        return Math.atan2(x + z, x - z);
    }
    private lookThroughCamera(): void {
        const { quaternion } = this.ctx.source.scene.camera;
        this.right.set(PIXEL_IN_WORLD, 0, 0).applyQuaternion(quaternion);
        this.up.set(0, PIXEL_IN_WORLD, 0).applyQuaternion(quaternion);
        this.viewer.set(0, 0, 1).applyQuaternion(quaternion);
    }
}
const place: Place = { x: 0, z: 0 };
const flow: Flow = { x: 0, y: 0, z: 0 };
