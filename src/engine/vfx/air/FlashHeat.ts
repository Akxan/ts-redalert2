import { Surface } from "../core/GroundModel";
import { ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import type { AirSource } from "./AirField";
/** Fireballs from this radius on shine so hot that whatever they light begins to smoke. World units. */
export const GLARING = 700;
/** Radii of the fireball between which that is seen: nearer everything is gone at once, further out it only gets warm. */
const RING = [0.9, 5.2] as const;
/** Radii at which something smokes with its full strength. */
const SCORCHING = 2.2;
/** Places that smoke at the most, and how often one on the screen is looked for. */
const PLACES = 72;
const TRIES = 4;
/** Puffs per second of one place, seconds until it smokes, and for how long it goes on when the front has gone past. */
const PUFFS = 6;
const CHARRING = 0.15;
const AFTER = 3;
const LEFT = 0.4;
/** The front tears off so many puffs at once and throws them this fast. World units per second. */
const TORN = 3;
const TORN_SPEED = [700, 1500] as const;
/** World units between two looks for something that keeps the light off, how many of them, and height of the fireball in radii. */
const LOOK = 140;
const LOOKS = 5;
const HIGH = 0.5;
/** Half the size of a place, world units. */
const HALF = 34;
interface Place {
    x: number; y: number; z: number;
    /** From the middle of the explosion. */
    far: number;
    heat: number;
    type: ParticleType;
    isTorn: boolean;
}
/**
 * The light of a nuclear fireball arrives long before its pressure. Grass, paint and wood begin to smoke in it, snow and puddles steam, all on
 * the side towards the light. Then the front comes, tears the smoke off and carries it away, as in the films of the tests.
 */
export class FlashHeat {
    private readonly places: Place[] = [];
    private readonly smoke: ParticleType;
    private source?: Readonly<AirSource>;
    private x = 0;
    private z = 0;
    private front = 0;
    private age = 0;
    constructor(private readonly ctx: VfxContext) {
        const { kit, palette } = ctx;
        this.smoke = new ParticleType({
            sprite: kit.sprites.puff, palettes: [palette.row("steam"), palette.row("smoke")], life: [0.7, 1.6], drag: 1.3, wind: 0.9, jitter: 40, gravity: -50,
            coverage: [0.55, 0.5, 0.35, 0.15], priority: 0,
        });
    }
    /** A great explosion goes off. */
    light(source: Readonly<AirSource>): void {
        const { ctx: { ground, random, view, kit, amount }, places } = this, { x, y, z, radius, front } = source;
        this.source = source;
        this.x = x;
        this.z = z;
        this.front = front;
        this.age = places.length = 0;
        const most = amount(PLACES);
        for (let i = most * TRIES; i > 0 && places.length < most; i--) {
            const angle = random.next() * Math.PI * 2, far = radius * random.range(...RING), px = x + Math.cos(angle) * far, pz = z + Math.sin(angle) * far;
            const floor = ground.groundY(px, pz), top = ground.roofY(px, pz), py = Math.max(floor, top);
            if (!view.contains(px, py, pz, 0) || !this.isLit(px, py + 20, pz, x, y + radius * HIGH, z)) {
                continue;
            }
            const surface = ground.surfaceAt(px, pz, py), isCold = surface === Surface.Snow || surface === Surface.Water;
            if (top <= floor && (surface === Surface.Hard || surface === Surface.Rock) && random.chance(0.7)) {
                continue;
            }
            places.push({ x: px, y: py, z: pz, far, heat: Math.min(1, (SCORCHING * radius / far) ** 2), type: isCold ? kit.steam : this.smoke, isTorn: false });
        }
    }
    /** Call it for every explosion in every frame. */
    follow(source: Readonly<AirSource>): void {
        if (source === this.source && source.x === this.x && source.z === this.z) {
            this.front = source.front;
        }
    }
    update(dt: number): void {
        const { places, ctx: { particles, random, view }, front } = this;
        if (!places.length || !dt) {
            return;
        }
        this.age += dt;
        let isOver = true;
        for (const place of places) {
            const { x, y, z, far, type } = place;
            if (front >= far && !place.isTorn) {
                place.isTorn = true;
                const dirX = (x - this.x) / far, dirZ = (z - this.z) / far;
                for (let n = 0; n < TORN && view.contains(x, y, z, 60); n++) {
                    const speed = random.range(...TORN_SPEED);
                    particles.spawn(type, x + random.spread(HALF), y + random.range(20, 100), z + random.spread(HALF), dirX * speed, random.range(0, 90), dirZ * speed, random.range(0.8, 1.4));
                }
            }
            place.heat *= place.isTorn ? Math.exp(-dt / (AFTER / 3)) : 1;
            isOver &&= place.isTorn && place.heat < 0.05;
            if (random.chance(PUFFS * place.heat * (place.isTorn ? LEFT : Math.min(1, this.age / CHARRING)) * dt)) {
                particles.spawn(type, x + random.spread(HALF), y + random.range(4, 40), z + random.spread(HALF), random.spread(14), random.range(40, 130), random.spread(14), random.range(0.6, 1.2));
            }
        }
        if (isOver) {
            places.length = 0;
            this.source = undefined;
        }
    }
    /** Hills and houses throw a shadow in that light as in any other. */
    private isLit(x: number, y: number, z: number, fromX: number, fromY: number, fromZ: number): boolean {
        const { ground } = this.ctx, dx = fromX - x, dy = fromY - y, dz = fromZ - z, far = Math.hypot(dx, dz);
        for (let i = 1; i <= LOOKS && i * LOOK < far; i++) {
            const share = (i * LOOK) / far, px = x + dx * share, pz = z + dz * share;
            if (Math.max(ground.mapY(px, pz), ground.roofY(px, pz)) > y + dy * share) {
                return false;
            }
        }
        return true;
    }
}
