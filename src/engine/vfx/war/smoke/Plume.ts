import { Fanning } from "../../air/Fanning";
import { CloudKind } from "../../core/cloudShader";
import { ParticleType } from "../../core/ParticlePool";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { getQuenching } from "../../core/quench";
import { viewFrame } from "../../core/ViewFrame";
import { landAir, type Flow } from "../../terrain/paint/LandAir";
/** Knots along a plume. */
export const KNOTS = 22;
/** Seconds between two knots, and until the smoke has lost its shape. */
const KNOT_SECONDS = 0.55;
export const LIFE = KNOT_SECONDS * (KNOTS - 1);
/** World units per second at which hot smoke leaves the fire, and the speed that is left when it has cooled down. */
const HOT_RISE = 250;
const COOL_RISE = 62;
const COOLING_SECONDS = 4;
/** Half the width at the bottom, and by how much it grows per second. */
const FOOT = 34;
const SPREAD = 21;
/** How fast the smoke takes on the speed of the wind. */
const WIND_GRIP = 1.6;
/** Share of the wind near the ground, and the height at which it blows with full strength. */
const LOW_WIND = 0.7;
const FREE_WIND = 700;
/** Winds and turns of the smoke, units per second. */
const MEANDER = 46;
/** Speed of a storm, and the share of the smoke that it tears away. */
const STORM = 480;
const TORN = 0.4;
const GROW_SECONDS = 2.5;
const FADE_SECONDS = 4;
/** A fire that has burned down smoulders on for this share of its time, and gives off that much less smoke. */
const SMOULDER_TIME = 1.3;
const SMOULDER_SMOKE = 0.5;
/** Share per second in which a fire grows to its new size, or comes down with the house that it burns in. */
const GROWTH = 1.6;
/** World units up to which an explosion as strong as that of a tank pushes smoke aside, and how fast. */
const PUSH_REACH = 760;
const PUSH_SPEED = 620;
/** World units above the ground to which smoke can be pressed down. */
const LOWEST = 30;
/** Share of the speed of the air below a rotor that carries smoke away in the classic view. More of it would tear the column apart. */
const WASHED = 0.45;
/** Per second: how fast smoke takes on moving air, and in the front of an explosion. */
const TAKE_ON = 6;
const STRUCK = 40;
/** Share per second that is torn away: in the strongest front, by fast air at a storm of this speed, and where it has been drawn apart to twice its length. */
const HOLE = 120;
const TEARING_AIR = 900;
const TEARING = 2.4;
const PARTING = 7;
/** Smoke holds together over the way that it takes between two knots and this share of its width. */
const HELD = 0.6;
/** From this share of that speed on. */
const LEAST_TEARING = 0.22;
/** Clouds that leave the column where it is torn, for each part of its density, and their size compared with its width. */
const RAGS = 8;
const RAG_SIZE = 1.1;
/** Wind that lays a column flat, how much of its rise is left then, and how much wider it gets. */
const FLATTENING = 1500;
const FLAT_RISE = 0.42;
const FLAT_SPREAD = 0.8;
/** Eddies of the wind that smoke is carried in for a while: share of its speed to both sides, and up and down. Smoke that is closer together than this moves alike. */
const EDDIES = [0.15, 0.09] as const;
const EDDY_LENGTH = 420;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** What a plume rises from. */
export interface SmokeSource {
    x: number;
    y: number;
    z: number;
    /** 1 = a burning tank. */
    size: number;
    seconds: number;
    /** 0 = pale smoke of wood, 1 = black smoke of oil. */
    soot: number;
    /** On water nothing smoulders when the flames are out. */
    isAtSea?: boolean;
}
/** Smoke that has been torn off a column goes with the air on its own: over the ground below a rotor, up at its edge and back in, around a tornado, away from a front. */
export function createRags({ palette, kit }: VfxContext): readonly [pale: ParticleType, black: ParticleType] {
    const create = (row: string) => new ParticleType({
        sprite: kit.sprites.puff, palettes: [palette.row(row)], life: [1.6, 3.6], gravity: -45, drag: 1.4, wind: 1, jitter: 110, coverage: [0.55, 1, 0.85, 0.5, 0.18], cloud: CloudKind.Puff,
    });
    return [create("smoke"), create("oil")];
}
/**
 * One column of smoke: a chain of knots that leave the fire one after the other. Heat carries them up,
 * they cool down, spread and drift away with the wind. The first knot stays at the fire as long as it burns.
 */
export class Plume {
    readonly x: Float32Array = new Float32Array(KNOTS);
    readonly y: Float32Array = new Float32Array(KNOTS);
    readonly z: Float32Array = new Float32Array(KNOTS);
    readonly vx: Float32Array = new Float32Array(KNOTS);
    readonly vy: Float32Array = new Float32Array(KNOTS);
    readonly vz: Float32Array = new Float32Array(KNOTS);
    readonly age: Float32Array = new Float32Array(KNOTS);
    readonly density: Float32Array = new Float32Array(KNOTS);
    readonly soot: Float32Array = new Float32Array(KNOTS);
    /** Number of knots, the youngest comes first. */
    count = 0;
    readonly seed: number;
    /** 0 to 1, less while something the player has to see is behind it. */
    opacity = 1;
    /** When the smoke of a knot left the fire, in seconds since it began to burn. */
    readonly born: Float32Array = new Float32Array(KNOTS);
    private phase: Float32Array = new Float32Array(KNOTS);
    /** Size of the fire when the knot left it. */
    private girth: Float32Array = new Float32Array(KNOTS);
    /** The air around it besides the steady wind, taken on a moment late. */
    private readonly ax = new Float32Array(KNOTS);
    private readonly ay = new Float32Array(KNOTS);
    private readonly az = new Float32Array(KNOTS);
    /** Where other columns and the stem of a nuclear cloud draw it to, see `SmokeColumns.gather`. */
    readonly drawX = new Float32Array(KNOTS);
    readonly drawY = new Float32Array(KNOTS);
    readonly drawZ = new Float32Array(KNOTS);
    /** 0..1, how far each has been drawn away from the smoke that left the fire after it. From 1 on nothing holds them together. */
    readonly gap = new Float32Array(KNOTS);
    private readonly fan = new Fanning();
    /** 0..1, how flat the wind lays it. */
    private flat = 0;
    private beat = 0;
    private burned = 0;
    private now = 0;
    private clock = 0;
    /** When the flames and the last smoke end. */
    private flamesEnd = 0;
    private smokeEnd = 0;
    private isQuenched = false;
    readonly source: SmokeSource;
    constructor(private ctx: VfxContext, source: SmokeSource, private readonly rags: ReturnType<typeof createRags>) {
        this.source = { ...source };
        this.seed = ctx.random.next();
        this.y[0] = source.y;
        this.girth[0] = source.size;
        this.soot[0] = source.soot;
        this.burnOn(source);
        this.release();
    }
    get isBurning(): boolean {
        return this.burned < this.smokeEnd;
    }
    /** Whether another fire can keep it going. */
    get isOpen(): boolean {
        return this.isBurning && !this.isQuenched;
    }
    get isGone(): boolean {
        return this.count === 0;
    }
    /** 0 to 1, how much smoke the fire gives off right now. */
    get strength(): number {
        const flames = Math.min(1, Math.max(0, this.flamesEnd - this.burned) / FADE_SECONDS);
        return Math.min(1, this.burned / GROW_SECONDS, Math.max(0, this.smokeEnd - this.burned) / FADE_SECONDS) *
            (SMOULDER_SMOKE + (1 - SMOULDER_SMOKE) * flames);
    }
    /** Another fire at the same place: more smoke, and for longer. */
    feed(fire: SmokeSource): void {
        this.burnOn({ ...fire, size: Math.min(4, Math.hypot(this.source.size, fire.size)) });
    }
    /** The same fire some time later. It only gets worse. */
    burnOn({ y, size, seconds, soot, isAtSea }: SmokeSource): void {
        const { source, burned } = this;
        source.y = Math.min(source.y, y);
        source.size = Math.max(source.size, size);
        source.soot = Math.max(source.soot, soot);
        this.flamesEnd = Math.max(this.flamesEnd, burned + seconds);
        this.smokeEnd = Math.max(this.smokeEnd, burned + seconds * (isAtSea ? 1 : 1 + SMOULDER_TIME));
    }
    /** Its place is needed: it burns down for good. */
    quench(): void {
        this.isQuenched = true;
        this.smokeEnd = Math.min(this.smokeEnd, this.burned + FADE_SECONDS);
    }
    /** The wave of an explosion. */
    push(x: number, y: number, z: number, power: number): void {
        const force = Math.sqrt(power);
        for (let i = 1; i < this.count; i++) {
            const dx = this.x[i] - x;
            const dz = this.z[i] - z;
            const distance = Math.hypot(dx, this.y[i] - y, dz);
            const nearness = 1 - distance / (PUSH_REACH * force);
            if (nearness > 0) {
                this.vx[i] += (dx / (distance + 1)) * nearness * force * PUSH_SPEED;
                this.vz[i] += (dz / (distance + 1)) * nearness * force * PUSH_SPEED;
            }
        }
    }
    getRadius(knot: number): number {
        return (FOOT + SPREAD * (1 + FLAT_SPREAD * this.flat) * this.age[knot]) * (0.65 + 0.35 * this.girth[knot]);
    }
    /** The next knot in a direction that is at least this far away, or the last one. */
    findKnot(from: number, step: -1 | 1, distance: number): number {
        const { x, y, z, count } = this;
        let knot = from;
        while (knot + step >= 0 && knot + step < count && Math.hypot(x[knot] - x[from], y[knot] - y[from], z[knot] - z[from]) < distance) {
            knot += step;
        }
        return knot;
    }
    update(dt: number): void {
        const { ctx, x, y, z, vx, vy, vz, age, girth, soot, source } = this;
        const { wind, weather, ground } = ctx;
        const { isSolid } = viewFrame, { seed } = this, flatten = isSolid ? Math.min(1, Math.hypot(wind.x, wind.z) / FLATTENING) : 0;
        this.burned += dt * getQuenching(weather);
        this.clock += dt;
        this.now += dt;
        this.beat ^= 1;
        this.flat += (flatten - this.flat) * Math.min(1, dt);
        if (this.isBurning) {
            this.fan.update(dt, source.x, source.y, source.z, Math.max(0.5, source.size), ctx.random);
        }
        if (this.clock >= KNOT_SECONDS) {
            this.clock -= KNOT_SECONDS;
            this.isBurning ? this.release() : this.count--;
        }
        for (let i = this.isBurning ? 1 : 0; i < this.count; i++) {
            age[i] += dt;
            const height = Math.max(0, y[i] - source.y);
            // In the 3D view the field of air knows how much of the wind is left near the ground and behind houses, see `carry`.
            const grip = isSolid ? 1 : LOW_WIND + (1 - LOW_WIND) * Math.min(1, height / FREE_WIND);
            const sway = MEANDER * Math.min(1, age[i] / 3);
            const turn = this.phase[i];
            const take = Math.min(1, WIND_GRIP * dt);
            // Neighbours have to move alike, or else the smoke gets tangled up.
            vx[i] += (wind.x * grip + Math.sin(turn * 0.6 + age[i] * 0.5) * sway - vx[i]) * take;
            vz[i] += (wind.z * grip + Math.cos(turn * 0.45 + age[i] * 0.6) * sway - vz[i]) * take;
            vy[i] = (COOL_RISE + (HOT_RISE - COOL_RISE) * Math.exp(-age[i] / COOLING_SECONDS)) * (0.8 + 0.2 * girth[i]) * (1 - (1 - FLAT_RISE) * this.flat);
            x[i] += vx[i] * dt;
            y[i] += vy[i] * dt;
            z[i] += vz[i] * dt;
            if (isSolid) {
                const far = Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1], z[i] - z[i - 1]), usual = KNOT_SECONDS * Math.hypot(vy[i], 1.5 * wind.x, 1.5 * wind.z) + HELD * this.getRadius(i);
                this.gap[i] = Math.min(1, Math.max(0, far / usual - 1));
                // What left the fire at the same time is in the same eddy: the column winds like a river.
                const eddy = Math.min(1, age[i] * 0.7) * Math.min(1, far / EDDY_LENGTH) * dt, aside = EDDIES[0] * eddy * (Math.sin(turn * 2.3 + seed * 9) + 0.6 * Math.sin(turn * 4.7 + seed * 23));
                x[i] -= wind.z * aside;
                z[i] += wind.x * aside;
                y[i] += Math.hypot(wind.x, wind.z) * EDDIES[1] * eddy * (Math.sin(turn * 3.1 + seed * 5) + 0.5 * Math.sin(turn * 5.9 + seed * 31));
                this.carry(i, dt);
            }
            else if (landAir.isBlowing) {
                this.wash(i, dt);
            }
        }
        if (this.isBurning) {
            const take = Math.min(1, GROWTH * dt);
            this.born[0] = this.now;
            this.density[0] = this.getDensity();
            girth[0] += (source.size - girth[0]) * take;
            soot[0] += (source.soot - soot[0]) * take;
            y[0] += (Math.max(source.y, ground.groundY(source.x, source.z)) - y[0]) * take;
        }
    }
    /**
     * All other air that moves takes the smoke along: gusts, a tornado, rotors, jets, the front of an explosion and what is drawn back
     * behind it. Where that is fast it tears the column, and rags of it go their own way.
     */
    private carry(i: number, dt: number): void {
        const { x, y, z, ax, ay, az, density, soot, ctx: { air, ground, particles, random } } = this;
        let lost = 0;
        // Every knot asks in every second frame.
        if ((i & 1) === this.beat) {
            // Its own fire does not lift it once more.
            const isMoved = air.extraAt(x[i], y[i], z[i], flow, true), shock = isMoved && !air.isCalm(x[i], z[i]) ? air.shockAt(x[i], y[i], z[i]) : 0;
            const step = 1 - Math.exp(-2 * dt * (shock > 0.05 ? STRUCK : TAKE_ON));
            ax[i] += (flow.x + this.drawX[i] - ax[i]) * step;
            ay[i] += (flow.y + this.drawY[i] - ay[i]) * step;
            az[i] += (flow.z + this.drawZ[i] - az[i]) * step;
            const torn = Math.hypot(ax[i], ay[i], az[i]) / TEARING_AIR;
            lost = density[i] * (1 - Math.exp(-2 * dt * (HOLE * shock * shock + TEARING * Math.max(0, torn - LEAST_TEARING) + PARTING * this.gap[i])));
            density[i] -= lost;
        }
        x[i] += ax[i] * dt;
        y[i] = Math.max(y[i] + ay[i] * dt, Math.min(y[i], ground.groundY(x[i], z[i]) + LOWEST));
        z[i] += az[i] * dt;
        if (lost > 0.004) {
            const reach = this.getRadius(i), rag = this.rags[soot[i] > 0.6 ? 1 : 0], size = (2 * RAG_SIZE * reach) / (rag.sprite.w[rag.sprite.frames >> 1] * PIXEL_IN_WORLD);
            for (let n = this.ctx.amount(RAGS * lost * this.opacity); n > 0; n--) {
                particles.spawn(rag, x[i] + random.spread(reach * 0.7), y[i] + random.spread(reach * 0.5), z[i] + random.spread(reach * 0.7),
                    ax[i] * 0.3, ay[i] * 0.2, az[i] * 0.3, size * random.range(0.6, 1.25));
            }
        }
    }
    /** Below a rotor the smoke is pressed down, and runs away over the ground. */
    private wash(i: number, dt: number): void {
        const { x, y, z, ctx: { ground } } = this;
        flow.x = flow.y = flow.z = 0;
        if (landAir.blow(x[i], y[i], z[i], flow)) {
            x[i] += flow.x * WASHED * dt;
            z[i] += flow.z * WASHED * dt;
            y[i] = Math.max(y[i] + flow.y * WASHED * dt, Math.min(y[i], ground.groundY(x[i], z[i]) + LOWEST));
        }
    }
    /** The knot at the fire sets off, and a new one takes its place. */
    private release(): void {
        const { x, y, z, vx, vy, vz, ax, ay, az, age, density, soot, girth, phase, born, gap, source } = this;
        for (const values of [x, y, z, vx, vy, vz, ax, ay, az, age, density, soot, girth, phase, born, gap]) {
            values.copyWithin(1, 0, KNOTS - 1);
        }
        ax[0] = ay[0] = az[0] = gap[0] = 0;
        x[0] = source.x;
        z[0] = source.z;
        vx[0] = this.ctx.wind.x * LOW_WIND;
        vz[0] = this.ctx.wind.z * LOW_WIND;
        vy[0] = age[0] = 0;
        phase[0] = this.burned;
        density[0] = this.getDensity();
        this.count = Math.min(KNOTS, this.count + 1);
    }
    /** A fire breathes: now and then only thin smoke comes out of it. In a storm it is thin all the time, or else it would lie over everything. */
    private getDensity(): number {
        const { x, z } = this.ctx.wind;
        const torn = TORN * Math.min(1, Math.hypot(x, z) / STORM);
        const breath = 0.8 + 0.2 * Math.sin(this.burned * 1.7 + this.seed * 6) + 0.16 * Math.sin(this.burned * 4.1 + this.seed * 17);
        // In a storm it leaves in rags, and the front of an explosion cuts it off for a moment.
        const rags = 1 - this.flat * (0.3 + 0.3 * Math.sin(this.burned * 3.1 + this.seed * 11) + 0.25 * Math.sin(this.burned * 7.3 + this.seed * 5));
        return Math.min(1, breath) * this.strength * (1 - torn) * Math.min(1, rags) * Math.min(1, this.fan.flames);
    }
}
