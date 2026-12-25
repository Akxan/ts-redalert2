import { EffectsQuality, type QualityProfile, type QualityTier } from "@/performance/quality/VisualQuality";
import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import type { Flow } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import { PowderLayer } from "./PowderLayer";
import { SNOW_CELL, type SnowField } from "./SnowField";
/** Balls of powder at once by quality level. The fewer there are, the more snow each of them carries and the larger it is. */
const MOST: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 26, [EffectsQuality.Low]: 60, [EffectsQuality.Medium]: 130, [EffectsQuality.High]: 260, [EffectsQuality.Ultra]: 420,
};
const LARGEST = Math.max(...Object.values(MOST));
/** Every ball asks for the air in one of so many frames, in between it goes on as it was. */
const TURNS = 3;
/** How fast it takes on the speed of the air, per second: coarse grains, and the finest. Large balls take longer. */
const GRIP = [4.2, 11] as const;
const SLOW_GRIP = 0.3;
/** World units per second at which snow sinks in calm air: the finest, a haze that hangs there for long, and coarse grains, 0.6 to 2.6 m/s. */
const SINKING = [32, 135] as const;
/** World units per second by which it spreads, in calm air and with every unit of its speed. */
const SPREADING = 17;
const TORN_APART = 0.075;
const WIDEST = 340;
/** Speed in world units per second from which on nothing stays on the ground, and share of what is near it that settles in a second. */
const SETTLING = 330;
const SETTLED = 0.42;
/** Seconds between two layers that a ball lays down, and how much thicker they lie there: what falls is loose, what was taken had settled. */
const LAYER_SECONDS = 0.4;
const FOUND = 1.35;
/** Share that is lost to the wide air in a second. */
const LOST = 0.045;
/** Swirls in fast air, as a share of its speed. They live on for some seconds when it is calm again, and mix the cloud. */
const SWIRL = 0.17;
const SWIRL_SECONDS = 4.5;
const LASTING_SWIRL = 0.3;
/** How much air a ball that slows down pushes up, compared with its own size: coarse and fine snow. */
const CLIMB = [0.35, 2.6] as const;
const FASTEST_CLIMB = 460;
/** Snow of one cell that makes a ball of 100 units as thick as it gets. */
const THICK = 1.9;
/** Thinner than this nobody sees it. */
const THINNEST = 0.012;
const APPEAR_SECONDS = 0.22;
/** What runs over the ground is flat: how high it is at least, compared with its width. As it rises it gets round, and then a curtain that hangs down. */
const FLATTEST = 0.27;
const HIGHEST = 1.5;
/** Seconds of its flight that a ball is drawn out along, and how thin it is as long as it is fast: a veil, no heap. */
const DRAWN = 0.15;
const MOST_DRAWN = 250;
const VEIL_SPEED = 1100;
const VEIL = 0.5;
/** From the ground to the sun. A ball looks for others between it and the sun: that makes one cloud of all of them, with a bright and a dark side. */
const { x: SUN_X, y: SUN_Y, z: SUN_Z } = SUN_DIRECTION;
/** Balls that do so in a frame, and seconds in which it is seen. */
const SHADED = 12;
const SHADE_SECONDS = 0.35;
/** World units after which the numbers of the lumps begin anew. */
const LUMPS = 2048;
const wrap = (at: number): number => at - Math.floor(at / LUMPS) * LUMPS;
const flow: Flow = { x: 0, y: 0, z: 0 };
/**
 * Fine snow in the air. It goes along with whatever moves the air, is torn to veils where that is fast, climbs where the air has to
 * slow down, hangs there as a heap of cloud, sinks and lies down again as a new layer.
 */
export class PowderCloud {
    readonly layer = new PowderLayer(LARGEST, 4, 2.6);
    private limit = 0;
    /** Slots in use lie below this one. A slot keeps its place in the picture, or clouds that overlap would jump. */
    private end = 0;
    private free = 0;
    private living = 0;
    private turn = 0;
    private number = 0;
    private readonly x = new Float32Array(LARGEST);
    private readonly y = new Float32Array(LARGEST);
    private readonly z = new Float32Array(LARGEST);
    private readonly vx = new Float32Array(LARGEST);
    private readonly vy = new Float32Array(LARGEST);
    private readonly vz = new Float32Array(LARGEST);
    private readonly airX = new Float32Array(LARGEST);
    private readonly airY = new Float32Array(LARGEST);
    private readonly airZ = new Float32Array(LARGEST);
    private readonly floor = new Float32Array(LARGEST);
    private readonly radius = new Float32Array(LARGEST);
    /** Snow in it, 1 = all that lay on one cell. 0 = the slot is free. */
    private readonly mass = new Float32Array(LARGEST);
    /** Snow that has come down and is not laid on the ground yet, and the age at which that happens. */
    private readonly due = new Float32Array(LARGEST);
    private readonly next = new Float32Array(LARGEST);
    private readonly age = new Float32Array(LARGEST);
    private readonly look = new Float32Array(LARGEST);
    /** Where it came from, as the classic view sees it: balls from the same place have the same lumps, so that they make one cloud. */
    private readonly fromU = new Float32Array(LARGEST);
    private readonly fromV = new Float32Array(LARGEST);
    /** 0 = coarse grains .. 1 = the finest dust. */
    private readonly fine = new Float32Array(LARGEST);
    /** How fast the air ran there when it was asked last, and speed of the swirls that it has left in the ball. */
    private readonly blew = new Float32Array(LARGEST);
    private readonly stir = new Float32Array(LARGEST);
    /** 0..1, how much of the cloud is between it and the sun, now and as it was found last. */
    private readonly shade = new Float32Array(LARGEST);
    private readonly found = new Float32Array(LARGEST);
    private shaded = 0;
    constructor(private readonly ctx: VfxContext, private readonly field: SnowField) {
        ctx.root.add(this.layer.shade, this.layer.mesh);
        this.applyQuality(ctx.quality);
    }
    get count(): number {
        return this.living;
    }
    /** 0..1, how much room there is for more. */
    get room(): number {
        return 1 - this.living / this.limit;
    }
    /** How much more snow a ball has to carry on this device than on the best one. */
    get coarseness(): number {
        return LARGEST / this.limit;
    }
    applyQuality({ tier }: QualityProfile): void {
        this.limit = MOST[tier];
        this.layer.hasShade = tier >= EffectsQuality.Medium;
        for (let i = this.limit; i < this.end; i++) {
            this.remove(i);
        }
        this.end = Math.min(this.end, this.limit);
    }
    /**
     * Snow leaves the ground or whatever it lay on.
     * @param mass 1 = all that lay on one cell of the field
     * @returns False if there is no room for it
     */
    lift(x: number, y: number, z: number, vx: number, vy: number, vz: number, mass: number, radius = 34 + 13 * Math.sqrt(mass)): boolean {
        const i = this.findSlot();
        if (i < 0) {
            return false;
        }
        this.living++;
        this.end = Math.max(this.end, i + 1);
        this.free = i + 1;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.vx[i] = this.airX[i] = vx;
        this.vy[i] = this.airY[i] = vy;
        this.vz[i] = this.airZ[i] = vz;
        this.floor[i] = this.ctx.ground.groundY(x, z);
        this.radius[i] = radius;
        this.mass[i] = mass;
        this.due[i] = this.age[i] = this.stir[i] = 0;
        this.blew[i] = Math.hypot(vx, vz);
        this.next[i] = LAYER_SECONDS * (0.5 + this.ctx.random.next());
        this.look[i] = this.number = (this.number + 1) % 97;
        this.fromU[i] = wrap((x - z) * Math.SQRT1_2);
        this.fromV[i] = Math.floor(wrap(y * 0.866 - (x + z) * 0.354));
        this.fine[i] = (this.number * 0.618034) % 1;
        this.shade[i] = this.found[i] = -1;
        return true;
    }
    update(dt: number): void {
        if (!this.living) {
            return;
        }
        const { x, y, z, vx, vy, vz, airX, airY, airZ, floor, radius, mass, due, next, age, fine, shade, found } = this, seen = 1 - Math.exp(-dt / SHADE_SECONDS);
        this.turn = (this.turn + 1) % TURNS;
        this.findShade();
        for (let i = 0; i < this.end; i++) {
            if (mass[i] <= 0) {
                continue;
            }
            age[i] += dt;
            if (i % TURNS === this.turn) {
                this.feel(i, dt * TURNS);
            }
            const take = 1 - Math.exp(-dt * (GRIP[0] + (GRIP[1] - GRIP[0]) * fine[i]) / (1 + SLOW_GRIP * radius[i] / 100));
            vx[i] += (airX[i] - vx[i]) * take;
            vy[i] += (airY[i] - SINKING[1] + (SINKING[1] - SINKING[0]) * fine[i] - vy[i]) * take;
            vz[i] += (airZ[i] - vz[i]) * take;
            x[i] += vx[i] * dt;
            y[i] += vy[i] * dt;
            z[i] += vz[i] * dt;
            const speed = Math.hypot(vx[i], vz[i]), lowest = floor[i] + radius[i] * FLATTEST;
            if (y[i] < lowest) {
                // It cannot go into the ground, so it is pressed flat and runs on.
                y[i] += (lowest - y[i]) * Math.min(1, dt * 12);
                vy[i] = Math.max(0, vy[i]);
            }
            radius[i] = Math.min(WIDEST, radius[i] + (SPREADING + TORN_APART * speed) * dt);
            mass[i] *= 1 - LOST * dt;
            shade[i] += (Math.max(0, found[i]) - shade[i]) * seen;
            if (speed < SETTLING && y[i] - floor[i] < radius[i] * 1.25) {
                const settled = mass[i] * (1 - speed / SETTLING) * SETTLED * dt;
                mass[i] -= settled;
                due[i] += settled;
            }
            if (age[i] > next[i]) {
                next[i] += LAYER_SECONDS;
                if (due[i] > 0) {
                    this.field.drop(x[i], z[i], Math.max(SNOW_CELL * 2, radius[i] * 0.95), due[i] * FOUND);
                    due[i] = 0;
                }
            }
            if (this.getThickness(i) < THINNEST || age[i] > 38) {
                // Nobody sees the rest of it in the air any more.
                y[i] - floor[i] < radius[i] * 2 && this.field.drop(x[i], z[i], radius[i], (mass[i] + due[i]) * FOUND);
                this.remove(i);
            }
        }
        while (this.end > 0 && mass[this.end - 1] <= 0) {
            this.end--;
        }
    }
    draw(sunlight: number): void {
        const { layer, x, y, z, vx, vy, vz, floor, radius, mass, age, fromU, fromV, shade, ctx: { view, light } } = this;
        layer.sunlight = sunlight;
        layer.begin();
        for (let i = 0; i < this.end; i++) {
            if (mass[i] <= 0 || !view.contains(x[i], y[i], z[i], radius[i] / 5)) {
                continue;
            }
            const speed = Math.hypot(vx[i], vy[i], vz[i]), drawn = Math.min(1, MOST_DRAWN / (speed * DRAWN + 1)) * DRAWN;
            layer.add(x[i], y[i], z[i], radius[i], vx[i] * drawn, vy[i] * drawn, vz[i] * drawn,
                Math.min(1, this.getThickness(i)) * (1 - VEIL * Math.min(1, speed / VEIL_SPEED)) * Math.min(1, age[i] / APPEAR_SECONDS),
                light.tintAt(x[i], z[i]), fromV[i] + age[i] / 40, floor[i], Math.min(HIGHEST, Math.max(FLATTEST, (y[i] - floor[i]) / radius[i] * 1.05)), Math.max(0, shade[i]), fromU[i]);
        }
        layer.end();
    }
    /** 0..1, how much snow is in the air around a place: 1 = one does not see one's own hands. */
    thicknessAt(x: number, y: number, z: number): number {
        let sum = 0;
        if (this.living) {
            for (let i = 0; i < this.end; i++) {
                if (this.mass[i] > 0) {
                    const reach = this.radius[i], far = Math.hypot(this.x[i] - x, (this.y[i] - y) * 0.8, this.z[i] - z);
                    if (far < reach) {
                        sum += Math.min(1, this.getThickness(i)) * (1 - far / reach);
                    }
                }
            }
        }
        return 1 - Math.exp(-1.6 * sum);
    }
    clear(): void {
        this.mass.fill(0);
        this.end = this.free = this.living = 0;
        this.layer.begin();
        this.layer.end();
    }
    dispose(): void {
        this.clear();
        this.layer.dispose();
    }
    /** The air at the place of a ball, for the next frames. */
    private feel(i: number, seconds: number): void {
        const { x, y, z, airX, airY, airZ, floor, radius, age, look, fine, blew, stir, ctx: { air, ground } } = this;
        const before = blew[i];
        air.at(x[i], y[i], z[i], flow);
        const fast = blew[i] = Math.hypot(flow.x, flow.z), high = y[i] - floor[i], turn = age[i] * 2.3 + look[i] * 1.7;
        // Air that runs out along the ground and gets slower has to go somewhere: up. That builds the wall at the edge of a wash.
        const climb = before > fast ? Math.min(FASTEST_CLIMB, (1 - fast / before) / seconds * Math.min(high + radius[i], 260) * (CLIMB[0] + (CLIMB[1] - CLIMB[0]) * fine[i])) : 0;
        const swirl = stir[i] = Math.max(stir[i] * Math.exp(-seconds / SWIRL_SECONDS), fast * LASTING_SWIRL), wide = Math.max(fast * SWIRL, swirl * 0.55);
        airX[i] = flow.x + Math.cos(turn * 0.43) * wide;
        airY[i] = flow.y + climb + Math.sin(turn * 0.6) * wide * 0.6;
        airZ[i] = flow.z + Math.sin(turn * 0.37 + 2) * wide;
        // In front of a wall it stops and climbs.
        const aheadX = x[i] + flow.x * 0.14, aheadZ = z[i] + flow.z * 0.14;
        if (fast > 60 && ground.roofY(aheadX, aheadZ) > y[i]) {
            airX[i] *= 0.2;
            airZ[i] *= 0.2;
            airY[i] += 0.35 * fast;
        }
        floor[i] = Math.max(ground.groundY(x[i], z[i]), ground.roofY(x[i], z[i]));
    }
    /** A few balls look for what is between them and the sun. */
    private findShade(): void {
        const { x, y, z, radius, mass, found, end } = this;
        for (let step = Math.min(SHADED, end); step > 0; step--) {
            const i = this.shaded = (this.shaded + 1) % end;
            if (mass[i] <= 0) {
                continue;
            }
            let sum = 0;
            for (let other = 0; other < end; other++) {
                if (mass[other] <= 0 || other === i) {
                    continue;
                }
                const wayX = x[other] - x[i], wayY = y[other] - y[i], wayZ = z[other] - z[i], ahead = wayX * SUN_X + wayY * SUN_Y + wayZ * SUN_Z;
                if (ahead > 0) {
                    const reach = radius[other], aside = (wayX * wayX + wayY * wayY + wayZ * wayZ - ahead * ahead) / (reach * reach);
                    if (aside < 1) {
                        sum += Math.min(1, this.getThickness(other)) * (1 - aside) * Math.min(1, ahead / reach);
                    }
                }
            }
            found[i] = 1 - Math.exp(-0.55 * sum);
        }
    }
    private getThickness(i: number): number {
        const size = this.radius[i] / 100;
        return this.mass[i] * THICK / (size * size);
    }
    private findSlot(): number {
        if (this.living >= this.limit) {
            return -1;
        }
        const { mass, limit } = this;
        for (let step = 0; step < limit; step++) {
            const i = (this.free + step) % limit;
            if (mass[i] <= 0) {
                return i;
            }
        }
        return -1;
    }
    private remove(i: number): void {
        if (this.mass[i] > 0) {
            this.mass[i] = 0;
            this.living--;
        }
    }
}
