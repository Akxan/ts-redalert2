import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import type { SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { TURRET_VIEWS, type TurretArt } from "../art/vehicleArt";
import { VOXEL } from "../art/WreckArt";
import type { GroundFires } from "../fire/GroundFires";
import type { DebrisTypes } from "./DebrisTypes";
import type { PieceGroup } from "./LargePieces";
import { drawShadow, floorBelow, hitsWall, liftOverMap } from "./motion";
const MAX_TURRETS = 12;
const BOUNCE = 0.24;
/** Slower contacts end the flight. */
const REST_SPEED = 160 * PACE;
const MARK_SECONDS = 75;
export interface TurretOptions {
    art: TurretArt;
    row: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** Degrees as in the match. */
    direction: number;
}
interface Flight extends TurretOptions {
    /** In world units. */
    halfHeight: number;
    turnSpeed: number;
    /** Turns over like a coin: 0 upright, PI upside down, always comes to rest on one of the two. */
    flip: number;
    flipSpeed: number;
    clock: number;
}
/** Turrets that are blown off in one piece, turn over in the air and come down burning. */
export class ThrownTurrets implements PieceGroup {
    private flights: Flight[] = [];
    constructor(private ctx: VfxContext, private debris: DebrisTypes, private fires: GroundFires) { }
    get count(): number {
        return this.flights.length;
    }
    throwOff(options: TurretOptions): void {
        const { random } = this.ctx;
        if (this.flights.length < MAX_TURRETS) {
            const flightSeconds = (2 * options.vy) / GRAVITY;
            this.flights.push({
                ...options, halfHeight: options.art.halfHeight * VOXEL, turnSpeed: PACE * random.spread(300), flip: 0, clock: 0,
                flipSpeed: (random.int(1, 2) * Math.PI) / Math.max(0.5, flightSeconds),
            });
        }
    }
    update(dt: number): void {
        const { ground, particles } = this.ctx;
        for (let i = this.flights.length - 1; i >= 0; i--) {
            const flight = this.flights[i];
            flight.vy -= GRAVITY * dt;
            const x = flight.x + flight.vx * dt;
            const z = flight.z + flight.vz * dt;
            if (hitsWall(ground, x, flight.y, z)) {
                flight.vx *= -0.3;
                flight.vz *= -0.3;
            }
            else {
                flight.x = x;
                flight.z = z;
            }
            flight.y += flight.vy * dt;
            flight.direction += flight.turnSpeed * dt;
            flight.flip += flight.flipSpeed * dt;
            flight.clock += this.ctx.amount(1) ? dt * 34 : 0;
            for (; flight.clock >= 1; flight.clock--) {
                particles.spawn(this.debris.fireTrail, flight.x, flight.y, flight.z, flight.vx * 0.2, flight.vy * 0.2, flight.vz * 0.2);
            }
            const floor = floorBelow(ground, flight.x, flight.y, flight.z) + flight.halfHeight;
            if (flight.vy < 0 && flight.y < floor) {
                flight.y = floor;
                if (this.land(flight, floor - flight.halfHeight)) {
                    this.flights.splice(i, 1);
                }
            }
        }
    }
    draw(batch: SpriteBatch): void {
        for (const flight of this.flights) {
            const { art: { views }, x, y, z } = flight;
            const image = getTurretView(flight.direction);
            batch.add(views, image, flight.row, x, y, z, 1, 0, 1, this.ctx.light.tintAt(x, z),
                views.h[image] * 0.5 + 4 + liftOverMap(this.ctx.ground, x, y, z), 0, 1, 0.45 + 0.55 * Math.abs(Math.cos(flight.flip)));
            drawShadow(batch, this.ctx, x, y - flight.halfHeight, z, views.w[image]);
        }
    }
    /** True when it has come to rest. */
    private land(flight: Flight, floor: number): boolean {
        const { ground, decals, terrain, random } = this.ctx;
        const { x, z } = flight;
        const speed = -flight.vy;
        if (ground.isAwash(x, z, floor)) {
            this.debris.plunge(x, floor, z, 2.6);
            this.debris.hiss(x, floor, z, 2);
            return true;
        }
        this.debris.hitHard(x, floor, z, speed / PACE, "metal", 3, "turret");
        flight.flip = Math.round(flight.flip / Math.PI) * Math.PI;
        flight.flipSpeed = 0;
        flight.turnSpeed *= 0.35;
        flight.vx *= 0.45;
        flight.vz *= 0.45;
        flight.vy = speed * BOUNCE;
        if (flight.vy > REST_SPEED) {
            return false;
        }
        decals.add({
            sprite: flight.art.views, image: getTurretView(flight.direction), palette: flight.row, x, y: floor + flight.halfHeight, z,
            seconds: MARK_SECONDS,
        });
        terrain.scorch(x, z, 90, 0.5);
        this.fires.add({ x, y: floor, z, size: 0.45, seconds: random.range(6, 12), isOily: true });
        return true;
    }
}
function getTurretView(direction: number): number {
    return Math.round((((direction % 360) + 360) % 360) / (360 / TURRET_VIEWS)) % TURRET_VIEWS;
}
