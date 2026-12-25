import * as THREE from "three";
import { waver } from "../../core/fireLight";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { LifeStage } from "../../life/LifeStage";
import type { WarLight } from "../WarLight";
import type { WarSprites } from "../warSprites";
import type { Direction, Horizon } from "./Horizon";
const MAX_FLARES = 2;
/** Height above the ground where a flare opens its parachute, and the speed at which it sinks. */
const HEIGHT = 1050;
const SINKING = 42;
const SECONDS = 21;
/** Share of the wind. */
const DRIFT = 0.4;
const OPENING_SECONDS = 0.5;
/** World units that it lights up, and how much brighter it makes a dark night. */
const RADIUS = 1900;
const BRIGHTNESS = 0.62;
const COLOR = new THREE.Vector3(1, 0.93, 0.7);
/** Its light wavers around this share of its strength. */
const SHINE = 0.88;
interface Flare {
    x: number;
    y: number;
    z: number;
    age: number;
    phase: number;
}
/** Star shells: they burn on a small parachute, sway in the wind and turn the night into day around them. */
export class Flares {
    private flares: Flare[] = [];
    private front: Direction = { x: 0, y: 1 };
    constructor(private ctx: VfxContext, private light: WarLight, private stage: LifeStage, private horizon: Horizon, private sprites: WarSprites) { }
    get count(): number {
        return this.flares.length;
    }
    /** One opens over the side of the view where the front is, and drifts across it. */
    launch(): void {
        const { ctx, front, horizon } = this;
        const { random, view, ground, kit, particles, wind } = ctx;
        if (this.flares.length >= MAX_FLARES) {
            return;
        }
        horizon.project(front);
        const middle = horizon.look(view.halfWidth * (front.x * 0.4 + random.spread(0.4)),
            view.halfHeight * (front.y * 0.4 + random.spread(0.3)) - HEIGHT / PIXEL_RISE / 2);
        const x = middle.x - wind.x * DRIFT * SECONDS * 0.4;
        const z = middle.z - wind.z * DRIFT * SECONDS * 0.4;
        const y = ground.groundY(x, z) + HEIGHT * random.range(0.85, 1.1);
        this.flares.push({ x, y, z, age: 0, phase: random.next() * 6 });
        for (let i = 0; i < 6; i++) {
            particles.spawn(kit.wisp, x, y, z, random.spread(120), random.range(-40, 60), random.spread(120));
        }
    }
    update(dt: number): void {
        const { ctx, flares, light, stage, sprites } = this;
        const { random, wind, ground, kit, particles, palette, view } = ctx;
        for (let i = flares.length - 1; i >= 0; i--) {
            const flare = flares[i];
            flare.age += dt;
            flare.x += wind.x * DRIFT * dt;
            flare.z += wind.z * DRIFT * dt;
            flare.y -= SINKING * dt;
            const floor = ground.groundY(flare.x, flare.z);
            if (flare.age >= SECONDS || flare.y < floor + 60) {
                flares.splice(i, 1);
                continue;
            }
            const sway = Math.sin(flare.age * 1.3 + flare.phase) * 34;
            const x = flare.x + sway;
            const z = flare.z - sway;
            const burning = Math.min(1, flare.age / OPENING_SECONDS, (SECONDS - flare.age) / 2.5);
            const flicker = SHINE * waver(flare.age, flare.phase);
            light.shine(x, z, RADIUS * (0.7 + 0.3 * burning), COLOR, BRIGHTNESS * burning * flicker);
            if (!view.contains(x, flare.y, z, 80)) {
                continue;
            }
            stage.solid.add(sprites.parachute, sway > 0 ? 1 : 0, palette.row("master"), x, flare.y + 90, z, 1, 0, 1, NEUTRAL_TINT, 400);
            stage.glow.add(kit.sprites.glow[0], 0, palette.row("gold"), x, flare.y, z, 1, 0, burning * flicker, NEUTRAL_TINT, 400);
            if (random.chance(dt * 7)) {
                particles.spawn(kit.ember, x, flare.y - 10, z, random.spread(20), -60, random.spread(20));
            }
            if (random.chance(dt * 4)) {
                particles.spawn(kit.wisp, x, flare.y + 30, z, 0, 40, 0);
            }
        }
    }
}
