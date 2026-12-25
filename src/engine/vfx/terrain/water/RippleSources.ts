import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import type { SceneScan } from "../../core/SceneScan";
import type { VfxContext } from "../../core/VfxContext";
import { pickPlace } from "../../weather/places";
import { Drive, type UnitProfile, type UnitProfiles, type UnitType } from "../../traffic/UnitProfile";
import type { Ripples } from "./Ripples";
import { Touches, type Touch } from "./touches";
/** A jump of this many world units in one step is no voyage. */
const JUMP = 400;
/** World units per step below which a ship counts as lying still. */
const DRIFT = 0.4;
/** Steps until the water around a ship that stopped laps at its hull. */
const REST = 45;
/** World units per second of the gas of a jet that churns the water as much as it can, and world units by which it presses it down below a plane and below a rocket. */
const JET_STORM = 1000;
const PRESSED = [1.2, 3.4] as const;
/** Splashes that can swing at the same time. */
const MAX_SPLASHES = 16;
const SPLASH_SECONDS = 1.5;
/** Seconds of one swing of the water after a splash. */
const SWING = 0.46;
/** How deep things that swim lie in the water, 1 = a ship. */
const DRAUGHTS: Partial<Record<Drive, number>> = { [Drive.Ship]: 1, [Drive.Hover]: 0.5, [Drive.Fins]: 0.5, [Drive.Boots]: 0.3 };
interface Swimmer extends UnitType {
    zone: ZoneType;
    isSpawned: boolean;
    /** Degrees. */
    direction: number;
    position: { worldPosition: { x: number; z: number } };
}
/** Where a swimmer was in the last step. */
interface Berth {
    x: number;
    z: number;
    /** World units that it has swum. */
    way: number;
    /** Steps that it has been lying still. */
    rest: number;
    /** Radians that its swing on the swell is ahead of the others. */
    lead: number;
}
interface Splash {
    x: number;
    z: number;
    radius: number;
    height: number;
    age: number;
}
/** Lets ships, explosions, falling pieces, jets and rain act on the water. */
export class RippleSources {
    private berths = new WeakMap<object, Berth>();
    private splashes: Splash[] = Array.from({ length: MAX_SPLASHES }, () => ({ x: 0, z: 0, radius: 0, height: 0, age: SPLASH_SECONDS }));
    private next = 0;
    private readonly touches: Touches;
    constructor(private ctx: VfxContext, private ripples: Ripples, private scan: SceneScan, private profiles: UnitProfiles,
        private isWater: (x: number, z: number) => boolean) {
        this.touches = new Touches(ctx.air, (x, z) => (isWater(x, z) ? ctx.ground.mapY(x, z) : NaN), (touch) => this.tread(touch));
    }
    /** Something hits the water. @param height World units that the water gives way */
    splash(x: number, z: number, radius: number, height: number): void {
        if (this.isWater(x, z) && this.ctx.view.contains(x, 0, z, 200)) {
            Object.assign(this.splashes[this.next], { x, z, radius, height, age: 0 });
            this.next = (this.next + 1) % MAX_SPLASHES;
        }
    }
    /** @param seconds Length of a step of the field */
    step(seconds: number): void {
        for (const splash of this.splashes) {
            if (splash.age < SPLASH_SECONDS) {
                const { x, z, radius, height, age } = splash;
                const swing = Math.sin((age / SWING) * Math.PI * 2) * Math.exp(-age * 1.6);
                this.ripples.push(x, z, x, z, radius, -height * swing * 0.3, age < 0.5 ? 0.95 : 0);
                splash.age += seconds;
            }
        }
        for (const units of [this.scan.vehicles, this.scan.infantry]) {
            for (const unit of units) {
                this.follow(unit);
            }
        }
        this.touches.update();
        this.rain();
    }
    /** Gas and whirls that reach the water: white lines behind a low plane, a hole below a rocket that starts. */
    private tread({ fromX, fromZ, x, z, wide, speed, isHole }: Touch): void {
        const force = Math.min(1, speed / JET_STORM);
        this.ripples.push(fromX, fromZ, x, z, wide, -PRESSED[isHole ? 1 : 0] * force, 0.3 + 0.65 * force);
    }
    private follow(unit: Swimmer): void {
        const profile = this.profiles.get(unit);
        const draught = DRAUGHTS[profile.drive];
        if (!draught || unit.zone !== ZoneType.Water || !unit.isSpawned) {
            return;
        }
        const { x, z } = unit.position.worldPosition;
        const berth = this.berths.get(unit);
        if (!berth) {
            this.berths.set(unit, { x, z, way: 0, rest: REST, lead: this.ctx.random.range(0, 6) });
            return;
        }
        const wayX = x - berth.x;
        const wayZ = z - berth.z;
        const way = Math.hypot(wayX, wayZ);
        if (way < JUMP && this.isWater(x, z)) {
            if (way > DRIFT) {
                berth.way += way;
                berth.rest = 0;
                this.plough(berth, wayX, wayZ, profile, draught);
            }
            else {
                berth.rest++;
                this.lap(berth, unit.direction, profile, draught);
            }
        }
        berth.x = x;
        berth.z = z;
    }
    /** The bow lifts the water, the hull leaves a churned trough behind. */
    private plough(berth: Berth, wayX: number, wayZ: number, { front, rear, side }: UnitProfile, draught: number): void {
        const way = Math.hypot(wayX, wayZ);
        const dirX = wayX / way;
        const dirZ = wayZ / way;
        const force = Math.min(1, way / 14) * draught;
        this.pushAlong(berth, wayX, wayZ, dirX * front * 0.75, dirZ * front * 0.75, side * 0.5, 6 * force, 0.5 * force);
        this.pushAlong(berth, wayX, wayZ, -dirX * rear * 0.7, -dirZ * rear * 0.7, side * 0.6,
            (-4 + 7 * Math.sin(berth.way / 19)) * force, Math.min(0.4, draught) + 0.5 * force);
    }
    /** At anchor the swell lifts and lowers it, and torn foam comes and goes along the hull. */
    private lap(berth: Berth, direction: number, { drive, front, rear, side }: UnitProfile, draught: number): void {
        const swing = Math.sin(berth.lead + berth.rest * 0.09);
        const angle = (direction * Math.PI) / 180;
        const dirX = -Math.sin(angle);
        const dirZ = -Math.cos(angle);
        // Masts and rotors stand out farther than the hull.
        const radius = Math.min(side, (front + rear) * 0.14) + 16;
        const stern = Math.max(0, rear - radius);
        const length = stern + Math.max(0, front - radius);
        // A hovercraft does not touch the water.
        const foam = drive === Drive.Hover ? 0 : (1 + 0.35 * swing) * Math.min(1, berth.rest / REST);
        this.pushAlong(berth, dirX * length, dirZ * length, -dirX * stern, -dirZ * stern, radius, 0.35 * draught * swing, foam);
    }
    private pushAlong(from: Berth, wayX: number, wayZ: number, offX: number, offZ: number, radius: number, height: number, foam: number): void {
        this.ripples.push(from.x + offX, from.z + offZ, from.x + offX + wayX, from.z + offZ + wayZ, Math.max(24, radius), height, foam);
    }
    private rain(): void {
        const { random, view, weather } = this.ctx;
        for (let drops = random.round(weather.rain * 3); drops > 0; drops--) {
            const { x, z } = pickPlace(view, random, 1);
            this.ripples.push(x, z, x, z, 26, -2.2, 0);
        }
    }
}
