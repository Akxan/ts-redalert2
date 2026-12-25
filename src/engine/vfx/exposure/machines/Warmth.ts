import * as THREE from "three";
import { airLens } from "../../air/AirLens";
import { Surface } from "../../core/GroundModel";
import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
import type { HullModel, Point } from "./HullModel";
/** Heat of a barrel after one shot of a tank, and seconds until it is cold. */
const SHOT_HEAT = 0.55;
const HEAVY_DAMAGE = 60;
const BARREL_SECONDS = 3.4;
/** Puffs per second of a glowing barrel, of an engine in the rain and of hot metal in water. */
const BARREL_PUFFS = 11;
const ENGINE_PUFFS = 9;
const QUENCH_PUFFS = 12;
/** Heat of a barrel at which it steams. */
const GLOWING = 0.1;
/** Heat of an engine at which rain and snow hiss on it. */
const HOT = 0.18;
/** Seconds between two puffs of exhaust in the cold. */
const EXHAUST_SECONDS = [0.16, 0.42] as const;
/** Seconds until the sun has made armour hot, and until rain has cooled it. */
const BAKE_SECONDS = 70;
const QUENCH_SECONDS = 7;
/** Heat of the air above armour in the sun, and what a running engine adds. */
const SHIMMER = [0.4, 0.7] as const;
/** Strength of the air above a barrel and above a deck in the 3D view, in pixels, and how high one sees it, world units. */
const BENT_BARREL = { power: 1.9, height: [40, 120] } as const;
const BENT_DECK = { power: 1.7, height: [70, 90] } as const;
/** Share of the way from the muzzle to the turret where a barrel is hottest, and that is half as long as its hot part. */
const HOT_PART = 0.28;
/** Size of a cloud that leaves the pipe of a model. */
const MODEL_EXHAUST = 0.7;
const spot: Point = { x: 0, y: 0, z: 0 };
const pipe = new THREE.Vector3();
/** Hot barrels, engines and sun-baked armour: they steam in rain and snow, hiss in water, and the air above them wavers in the heat. */
export class Warmth {
    private barrel = 0;
    /** What the sun has done to the armour, 0 to 1. */
    private sun: number;
    private exhaust: number;
    private wasInWater = false;
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.exhaust = craft.random.next();
        this.wasInWater = this.isInWater(craft);
        this.sun = this.wasInWater ? 0 : kit.elements.heat;
    }
    /** Whether steam comes off its barrel. */
    get isGlowing(): boolean {
        return this.barrel > GLOWING;
    }
    fire(damage: number): void {
        this.barrel = Math.min(1, this.barrel + SHOT_HEAT * Math.min(1, damage / HEAVY_DAMAGE));
    }
    update(craft: Craft, model: HullModel | undefined): void {
        const { elements, ctx: { random } } = this.kit;
        const { dt, rain, snowfall, hail, heat, cold } = elements;
        this.barrel *= Math.exp(-dt / BARREL_SECONDS);
        const moisture = Math.min(1, rain * 1.6 + snowfall + hail);
        if (this.isGlowing && model) {
            this.steamBarrel(model, moisture, dt);
        }
        if (this.barrel > 0.05 && airLens.isFine) {
            this.warmBarrel(craft);
        }
        const isInWater = this.isInWater(craft);
        const isWet = moisture > 0.05 || isInWater;
        this.sun += ((isWet ? 0 : heat) - this.sun) * (1 - Math.exp(-dt / (isWet ? QUENCH_SECONDS : BAKE_SECONDS)));
        const warmth = Math.max(craft.warmth, this.sun);
        if (warmth > HOT) {
            const puffs = isInWater && !this.wasInWater ? QUENCH_PUFFS * warmth : ENGINE_PUFFS * Math.max(craft.warmth * moisture, isWet ? this.sun : 0) * dt;
            for (let i = random.round(puffs); i > 0; i--) {
                this.hiss(craft, isInWater ? 1.6 : 1);
            }
        }
        this.wasInWater = isInWater;
        if (cold > 0.3) {
            this.breathe(craft, cold, dt);
        }
        if (heat > 0.1) {
            this.waver(craft, model, heat);
        }
    }
    private isInWater({ x, y, z }: Craft): boolean {
        return this.kit.ctx.ground.surfaceAt(x, z, y) === Surface.Water;
    }
    private steamBarrel({ barrel, turret, body }: HullModel, moisture: number, dt: number): void {
        const { ctx: { particles, random }, hiss } = this.kit;
        const part = barrel ?? turret ?? body;
        for (let i = random.round(BARREL_PUFFS * this.barrel * (0.35 + moisture) * dt); i > 0; i--) {
            const { front, tip } = part.shape;
            const { x, y, z } = part.toWorld(front - random.next() * front * 0.55, tip[1], tip[2] + 1, spot);
            particles.spawn(hiss, x, y, z, random.spread(14), random.range(20, 60), random.spread(14));
        }
    }
    /** The air above a barrel wavers along its whole length, in any weather. */
    private warmBarrel(craft: Craft): void {
        const tip = this.kit.ctx.models.find(craft.unit)?.locate("muzzle", pipe);
        if (tip) {
            const wayX = tip.x - craft.x, wayZ = tip.z - craft.z, { power, height } = BENT_BARREL;
            airLens.warm(this, tip.x - wayX * HOT_PART, tip.y, tip.z - wayZ * HOT_PART, Math.max(12, Math.hypot(wayX, wayZ) * HOT_PART), height[0] + height[1] * this.barrel, power * this.barrel);
        }
    }
    /** Steam from the deck above the engine. */
    private hiss(craft: Craft, size: number): void {
        const { ctx: { particles, random }, hiss } = this.kit;
        const { profile: { rear, side, top }, mover: { dirX, dirZ, vx, vz } } = craft;
        const back = rear * random.range(0.3, 0.9);
        const aside = random.spread(side * 0.6);
        particles.spawn(hiss, craft.x - dirX * back - dirZ * aside, craft.y + top * 0.6, craft.z - dirZ * back + dirX * aside,
            vx * 0.4 + random.spread(20) * size, random.range(20, 70) * size, vz * 0.4 + random.spread(20) * size);
    }
    /** Exhaust stands white in the cold, also when the vehicle only waits. */
    private breathe(craft: Craft, cold: number, dt: number): void {
        this.exhaust -= dt * (craft.mover.moving ? 2 : 1);
        if (this.exhaust > 0) {
            return;
        }
        const { ctx: { particles, random, models }, exhaust } = this.kit;
        // What it is late already does not count for the next one.
        this.exhaust += random.range(...EXHAUST_SECONDS) / cold;
        const { profile: { rear, side, top }, mover: { dirX, dirZ, vx, vz } } = craft;
        const push = random.range(25, 60), model = models.find(craft.unit), pipes = model?.count("exhaust") ?? 0;
        const { x, y, z } = pipes && model?.locate("exhaust", pipe, random.int(0, pipes - 1))
            || pipe.set(craft.x - dirX * rear * 0.85 - dirZ * side * 0.45, craft.y + top * 0.5, craft.z - dirZ * rear * 0.85 + dirX * side * 0.45);
        particles.spawn(exhaust, x, y, z, vx * 0.25 - dirX * push, random.range(20, 50), vz * 0.25 - dirZ * push, pipes ? MODEL_EXHAUST : 1);
    }
    private waver(craft: Craft, model: HullModel | undefined, heat: number): void {
        const { hotAir } = this.kit;
        const { profile: { rear, side, top }, mover: { dirX, dirZ }, warmth } = craft, strength = Math.min(1, heat * (SHIMMER[0] + warmth * SHIMMER[1]));
        if (airLens.isOn) {
            const { power, height } = BENT_DECK;
            airLens.warm(craft, craft.x - dirX * rear * 0.45, craft.y + top * 0.5, craft.z - dirZ * rear * 0.45, side * 0.75, height[0] + height[1] * strength, power * strength);
            return;
        }
        hotAir.add(craft.x - dirX * rear * 0.45, craft.y + top * 0.5, craft.z - dirZ * rear * 0.45, strength);
        const barrel = model?.barrel;
        if (barrel && this.barrel > 0.2) {
            const [tipX, tipY, tipZ] = barrel.shape.tip;
            const { x, y, z } = barrel.toWorld(tipX * 0.7, tipY, tipZ, spot);
            hotAir.add(x, y, z, this.barrel);
        }
    }
}
