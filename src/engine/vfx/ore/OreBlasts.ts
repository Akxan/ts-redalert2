import { getCraterRadius } from "../combat/blastClass";
import type { VfxContext } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { WHIRL_WALL } from "../exposure/Elements";
import { TRACES, type OreKit } from "./OreKit";
/** Weaker explosions throw nothing, and higher above the ground than this they have no hold on it. */
const LEAST_POWER = 0.2;
const AIR_HEIGHT = 115;
/** A nuclear missile goes off above the ground. */
const NUCLEAR_HEIGHT = 420;
/** World units around a hit without a crater in which stones fly. */
const LEAST_RADIUS = 46;
/** Stones for the richest place: those of any hit and more with its power, and the most of one hit. */
const STONES = 14;
const MORE_STONES = 30;
const MOST_STONES = 64;
/** Grains per stone. */
const GRAINS = 2;
/** Stones that leave in one frame. */
const AT_ONCE = 12;
/** World units around a place in which a stone is looked for, and the chance that one comes out of the depth if there is none. */
const SEARCH = 44;
const FROM_BELOW = 0.85;
/** Seconds in which the match takes the ore away from the crater. */
const DIGGING = 0.7;
/** World units per second of the ring in which a nuclear missile sweeps the ground, how far it gets and how many stones it lifts. */
const WAVE_SPEED = 1900;
const WAVE_REACH = 1350;
const WAVE_STONES = 70;
const NUCLEAR = 6;
/** Seconds after which the first stones are down again. */
const FALL = [0.75, 1.35] as const;
/** Stones per second that the foot of a tornado tears out of a rich place. */
const TORN = 9;
const TAU = Math.PI * 2;
/** What a hit does to the field: for a moment the ore goes from there, and stones leave it. */
interface Hit extends Blast {
    radius: number;
    rich: number;
    left: number;
    time: number;
    /** Seconds until one hears stones coming down. */
    fall: number;
}
/** Shells, bombs, a nuclear strike and a tornado throw the stones of a field about. They fall back and lie around for a while. */
export class OreBlasts {
    private hits: Hit[] = [];
    constructor(private readonly ctx: VfxContext, private readonly ore: OreKit) {
        ctx.signals.blast.on((blast) => this.strike(blast));
    }
    update(dt: number): void {
        const { hits } = this;
        for (let i = hits.length - 1; i >= 0; i--) {
            const hit = hits[i];
            hit.time += dt;
            if (hit.time < DIGGING) {
                this.ore.field.dig(hit.x, hit.z, hit.radius, 1);
            }
            for (let n = Math.min(AT_ONCE, hit.left); n > 0; n--) {
                hit.left--;
                this.throwStone(hit);
            }
            if (hit.power >= NUCLEAR) {
                this.sweep(hit, dt);
            }
            if (hit.fall > 0 && (hit.fall -= dt) <= 0) {
                this.ctx.signals.ore.emit({ what: "fall", x: hit.x, y: hit.y, z: hit.z, strength: Math.min(1, hit.rich * (0.4 + 0.4 * Math.sqrt(hit.power))) });
            }
            if (hit.time > DIGGING && hit.left <= 0 && hit.fall <= 0 && (hit.power < NUCLEAR || hit.time * WAVE_SPEED > WAVE_REACH)) {
                hits[i] = hits[hits.length - 1];
                hits.pop();
            }
        }
        this.tear(dt);
    }
    private strike(blast: Blast): void {
        const { x, y, z, power, kind } = blast, { ctx: { ground, random }, ore } = this;
        if (power < LEAST_POWER || kind === "electric" || kind === "toxic" || y - ground.groundY(x, z) > (power < NUCLEAR ? AIR_HEIGHT : NUCLEAR_HEIGHT) || ground.floorY(x, z, y) - ground.groundY(x, z) > AIR_HEIGHT / 2) {
            return;
        }
        const radius = Math.max(LEAST_RADIUS, getCraterRadius(power, kind) * 0.9), rich = this.measure(x, z, radius * 0.6);
        if (rich < TRACES && power < NUCLEAR) {
            return;
        }
        this.hits.push({
            x, y: ground.groundY(x, z), z, power, kind, radius, rich, time: 0, fall: rich < TRACES ? 0 : random.range(...FALL),
            left: ore.isShown ? Math.min(MOST_STONES, this.ctx.amount(rich * (STONES + MORE_STONES * power) * (kind === "fire" ? 0.4 : 1))) : 0,
        });
    }
    /** How rich the ground is on the mean around a place. */
    private measure(x: number, z: number, reach: number): number {
        const { field } = this.ore;
        let sum = field.richnessAt(x, z);
        for (let i = 0; i < 6; i++) {
            sum += field.richnessAt(x + Math.cos((i / 6) * TAU) * reach, z + Math.sin((i / 6) * TAU) * reach);
        }
        return sum / 7;
    }
    private throwStone({ x, z, power, radius }: Hit): void {
        const { ctx: { random, ground }, ore } = this;
        // Out of the whole crater, more of them near its middle.
        const angle = random.next() * TAU, away = radius * 0.85 * random.next(), px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
        if (!random.chance(0.25 + ore.field.richnessAt(px, pz) * 1.5)) {
            return;
        }
        const force = Math.sqrt(power), kind = ore.kindAt(px, pz), slack = 1 - 0.45 * (away / radius);
        const speed = random.range(60, 300) * (0.5 + 0.5 * force), rise = random.range(220, 560) * (0.55 + 0.35 * force) * slack, y = ground.groundY(px, pz) + 10;
        const size = ore.pickRadius(4, 8 + 7 * Math.min(1, force)), vx = Math.cos(angle) * speed, vz = Math.sin(angle) * speed;
        // First those that lie there, then what is torn out from below them.
        if (!ore.kick(kind, px, pz, Math.max(SEARCH, radius * 0.9), vx, rise, vz, true) && random.chance(FROM_BELOW)) {
            ore.toss(kind, px, y, pz, vx, rise, vz, size);
        }
        ore.spray(kind, GRAINS, px, y, pz, Math.cos(angle) * speed * 1.3, Math.sin(angle) * speed * 1.3, rise * 1.3, 90);
    }
    /** The pressure wave of a nuclear missile sweeps loose stones along. */
    private sweep({ x, z, time }: Hit, dt: number): void {
        const { ctx: { random, ground }, ore } = this, reach = time * WAVE_SPEED;
        if (!ore.isShown || reach > WAVE_REACH) {
            return;
        }
        for (let i = this.ctx.amount((WAVE_STONES * 2 * dt * WAVE_SPEED) / WAVE_REACH); i > 0; i--) {
            const angle = random.next() * TAU, away = reach - random.next() * dt * WAVE_SPEED, px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
            if (random.chance(ore.field.richnessAt(px, pz) * 1.4)) {
                const force = 1 - 0.75 * (away / WAVE_REACH), speed = random.range(180, 460) * force;
                ore.kick(ore.kindAt(px, pz), px, pz, SEARCH, Math.cos(angle) * speed, random.range(90, 320) * force, Math.sin(angle) * speed);
                ore.spray(ore.kindAt(px, pz), 2, px, ground.groundY(px, pz), pz, Math.cos(angle) * speed * 1.4, Math.sin(angle) * speed * 1.4, 220 * force, 60);
            }
        }
    }
    /** The wind of a tornado gets hold of what lies loose. That carries it up, see `Litter` of the exposure. */
    private tear(dt: number): void {
        const { ctx: { random, ground, weather }, ore } = this, { whirl } = weather as typeof weather & { whirl?: { x: number; z: number; radius: number; strength: number } };
        if (!whirl || !ore.isShown || !random.chance(TORN * dt)) {
            return;
        }
        const angle = random.next() * TAU, away = whirl.radius * WHIRL_WALL * random.range(0.5, 1.6), x = whirl.x + Math.cos(angle) * away, z = whirl.z + Math.sin(angle) * away;
        if (random.chance(ore.field.richnessAt(x, z) * 1.5 * whirl.strength)) {
            // Against the clock, as the wind of `Elements`.
            const speed = random.range(120, 260) * whirl.strength, kind = ore.kindAt(x, z), wayX = Math.sin(angle) * speed, wayZ = -Math.cos(angle) * speed;
            ore.kick(kind, x, z, SEARCH, wayX, random.range(120, 260), wayZ);
            ore.spray(kind, 4, x, ground.groundY(x, z), z, wayX * 1.5, wayZ * 1.5, 260, 60);
        }
    }
}
