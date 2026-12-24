import { ParticleType } from "../core/ParticlePool";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import type { Point } from "../life/Facade";
import { getTinder } from "../weather/tinder";
import { LandmarkKind, placeInCrown, type Landmark } from "./landmarks/Landmarks";
/** `getTinder` from which things smoke before they burn. A mild day is 1. */
const DRY = 1.25;
/** Fires that are watched, the oldest is forgotten first. */
const MOST_FIRES = 24;
/** World units that the heat of a fire of size 1 reaches in the greatest drought, and where the flames end. */
const REACH = 640;
const FLAMES = 90;
/** Wisps per second and fire. */
const RATE = 5;
const TILE = 256;
interface Fire {
    readonly x: number;
    readonly z: number;
    readonly size: number;
    left: number;
}
const spot: Point = { x: 0, y: 0, z: 0 };
/** In great heat grass, fences and trees around a fire begin to smoke before the flames get there. Only smoke: what burns is up to others. */
export class Smoulder {
    private readonly fires: Fire[] = [];
    private readonly wisp: ParticleType;
    constructor(private readonly ctx: VfxContext) {
        const { kit, palette, signals } = ctx;
        this.wisp = new ParticleType({
            sprite: kit.sprites.wisp, palettes: [palette.row("steam")], life: [1, 2.2], drag: 1.8, gravity: -55, wind: 0.8, jitter: 45,
            coverage: [0.3, 0.5, 0.35, 0.12], nearer: 6, priority: 0,
        });
        signals.fire.on(({ x, z, size, seconds }) => {
            this.fires.push({ x, z, size: Math.min(2, size), left: seconds });
            if (this.fires.length > MOST_FIRES) {
                this.fires.shift();
            }
        });
    }
    update(dt: number, landmarks: readonly Landmark[]): void {
        const { fires, ctx: { random, weather, quality } } = this;
        for (let i = fires.length - 1; i >= 0; i--) {
            if ((fires[i].left -= dt) <= 0) {
                fires.splice(i, 1);
            }
        }
        const drought = Math.min(1, getTinder(weather) - DRY);
        if (drought > 0) {
            for (const fire of fires) {
                for (let i = random.round(RATE * drought * fire.size * quality.weatherDensity * dt); i > 0; i--) {
                    this.smoke(fire, drought, landmarks);
                }
            }
        }
    }
    private smoke({ x, z, size }: Fire, drought: number, landmarks: readonly Landmark[]): void {
        const { wisp, ctx: { random, particles, ground } } = this;
        const reach = FLAMES + REACH * drought * Math.sqrt(size) * random.next() ** 2, angle = random.next() * Math.PI * 2;
        const placeX = x + Math.cos(angle) * reach, placeZ = z + Math.sin(angle) * reach;
        const wood = landmarks.find((landmark) => (landmark.kind === LandmarkKind.Tree || landmark.kind === LandmarkKind.Crate) &&
            Math.abs(landmark.x - placeX) < TILE / 2 && Math.abs(landmark.z - placeZ) < TILE / 2);
        const surface = ground.surfaceAt(placeX, placeZ);
        if (wood?.figure && placeInCrown(wood, wood.figure, random, spot)) {
            particles.spawn(wisp, spot.x, spot.y, spot.z, 0, random.range(20, 60), 0);
        }
        else if ((surface === Surface.Grass || surface === Surface.Soil) && !ground.hasRoof(placeX, placeZ)) {
            particles.spawn(wisp, placeX, ground.groundY(placeX, placeZ) + 8, placeZ, 0, random.range(20, 60), 0);
        }
    }
}
