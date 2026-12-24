import { Surface } from '../../core/GroundModel';
import { CloudKind } from '../../core/cloudShader';
import { ParticleType } from '../../core/ParticlePool';
import type { VfxContext } from '../../core/VfxContext';
import type { FallingWall } from './findFallingWalls';
/** Ground up rock, dark to light: of a meadow, of a snowy country, of a town, of a desert. */
const DUSTS = {
    rock: [0x51483d, 0x6d6354, 0x8a7f6e, 0xa59a88, 0xbdb3a1, 0xd3cab9, 0xe7e0d2],
    snowy: [0x656c75, 0x7f8790, 0x99a1a9, 0xb2b9bf, 0xc9cfd3, 0xdee2e4, 0xf1f3f4],
    town: [0x4b4b4e, 0x666668, 0x838280, 0x9f9d99, 0xb8b5ae, 0xcfcbc3, 0xe4e0d8],
    desert: [0x6b5138, 0x89694a, 0xa6845e, 0xc09f75, 0xd6b98d, 0xe8d2a9, 0xf5e8c8],
};
/** Fresh splinters of any rock: a bullet breaks off so little that none of it is dark. */
const CHIPS = [0x8f8a82, 0xa49f97, 0xb8b3aa, 0xcac5bb, 0xdad5cb, 0xe8e4db, 0xf3f0e9];
/** In the classic view every puff has its own light and shade. Hundreds of them side by side would look like popcorn, so their shades lie closer together there: this share of the difference is left. */
const SOFT = 0.42;
const soften = (shades: readonly number[]): number[] => {
    const middle = [16, 8, 0].map((shift) => shades.reduce((sum, shade) => sum + (shade >> shift & 255), 0) / shades.length);
    return shades.map((shade) => [16, 8, 0].reduce((sum, shift, i) => sum | Math.round(middle[i] + ((shade >> shift & 255) - middle[i]) * SOFT) << shift, 0));
};
const TILE = 256;
/** Clouds that roll away from the foot of a cliff, at once and for each quality tier. */
const WAVES = [0, 0, 10, 22, 40, 60];
/** World units between two of them along the wall, and between two puffs on the way of one. */
const ALONG = 95, SPACING = 74;
/** Share of the speed that is left after a second, and the speed at which a wave has come to rest. */
const SLOWING = 0.2, CALM = 60;
/** A step in the ground that a wave does not climb, and how far ahead it looks for one, in world units. */
const STEP = 70, AHEAD = 70;
interface Wave {
    x: number;
    z: number;
    dirX: number;
    dirZ: number;
    speed: number;
    size: number;
    /** Way since the last puff. */
    due: number;
}
/** Share of the dust in a snowy country that is ground up rock and not blown up snow. */
const BARE = 0.4;
/** Puffs over each cell whose ground changes, for each quality tier, and the seconds after the event in which they come up: when it changes they are at their thickest. */
const VEILS = [0, 0, 0.7, 1.2, 1.9, 2.4], VEILED = [0.26, 0.62] as const;
/** In the classic view a cloud is a picture, whose pixels must not get coarser than that. So a large one is made of several, of this many at most. */
const FINE = 1.3, MOST_PARTS = 5;
/** World units by which they lie apart, for a cloud of size 1. */
const APART = 58;
/** What hangs in the air above a place where rock came down. */
interface Pall {
    readonly wall: FallingWall;
    left: number;
    readonly seconds: number;
    due: number;
    readonly strength: number;
}
/** Dust of rock that cracks, falls and is crushed. Everything here takes the wind along, little of it is left in the rain. */
export class RockDust {
    /** Whether clouds are drawn as pictures. */
    isClassic = false;
    private readonly jet: ParticleType;
    private readonly low: ParticleType;
    private readonly pall: ParticleType;
    private readonly crumb: ParticleType;
    private readonly thread: ParticleType;
    private readonly rows: Record<keyof typeof DUSTS, number>;
    private readonly softRows: Record<keyof typeof DUSTS, number>;
    private readonly chips: number;
    private readonly waves: Wave[] = [];
    private readonly palls: Pall[] = [];
    /** Places that are about to disappear in dust: x, z, seconds until then, strength. */
    private readonly veils: number[] = [];
    constructor(private readonly ctx: VfxContext) {
        const { palette, kit: { sprites } } = ctx, spare = palette.row('dust');
        const row = (name: keyof typeof DUSTS) => palette.addRamp(`rock:${name}`, DUSTS[name]) ?? spare;
        this.rows = { rock: row('rock'), snowy: row('snowy'), town: row('town'), desert: row('desert') };
        this.chips = palette.addRamp('rock:chips', CHIPS) ?? this.rows.rock;
        const soft = (name: keyof typeof DUSTS) => palette.addRamp(`rock:${name}:soft`, soften(DUSTS[name])) ?? this.rows[name];
        this.softRows = { rock: soft('rock'), snowy: soft('snowy'), town: soft('town'), desert: soft('desert') };
        const cloud = { sprite: sprites.puff, palettes: [this.rows.rock], cloud: CloudKind.Puff };
        // Pressed out of the joints: fast, short, thick.
        this.jet = new ParticleType({ ...cloud, life: [0.7, 1.5], drag: 3.4, wind: 0.55, jitter: 50, gravity: 12, coverage: [1, 0.9, 0.55, 0.15], priority: 1 });
        // Runs along the ground like water.
        this.low = new ParticleType({ ...cloud, life: [1.5, 3.1], drag: 1.7, wind: 0.6, jitter: 34, gravity: -5, coverage: [0.95, 0.85, 0.55, 0.28, 0], priority: 1 });
        // Rises slowly and drifts away.
        this.pall = new ParticleType({ ...cloud, life: [4.6, 8.6], drag: 0.8, wind: 0.85, jitter: 16, gravity: -7, coverage: [0.1, 0.55, 0.5, 0.36, 0.2, 0.08, 0], priority: 0 });
        this.thread = new ParticleType({ sprite: sprites.wisp, palettes: [this.rows.rock], life: [0.6, 1.2], drag: 1.4, wind: 0.5, jitter: 30, gravity: 30, coverage: [0.8, 0.6, 0.3, 0], priority: 0 });
        this.crumb = new ParticleType({
            sprite: sprites.chip, palettes: [this.rows.rock], life: [0.8, 1.7], animation: 2, gravity: 1500, ground: 3, bounce: 0.35, spin: 14, turned: true,
            coverage: [1, 1, 1, 0.4], nearer: 2, priority: 0,
        });
    }
    /** Share of the dust that rain and wet rock leave. */
    private get dry(): number {
        const { wetness, rain } = this.ctx.weather;
        return 1 - 0.8 * Math.max(wetness, rain);
    }
    /** @returns Row of the palette for dust of the rock at a place */
    rowAt(x: number, z: number): number {
        const { ground } = this.ctx, surface = ground.surfaceAt(x, z), rows = this.isClassic ? this.softRows : this.rows;
        return ground.isSnowy ? this.ctx.random.chance(BARE) ? rows.rock : rows.snowy : surface === Surface.Hard ? rows.town : surface === Surface.Sand ? rows.desert : rows.rock;
    }
    /** Dust and splinters shoot out of rock, for instance where a shell has hit it. @param outX Way out of the rock, of length 1 at most */
    burst(x: number, y: number, z: number, outX: number, outZ: number, size: number, count: number): void {
        const { random, particles, view, weather } = this.ctx, row = this.rowAt(x, z);
        if (!view.contains(x, y, z, 300)) {
            return;
        }
        for (let i = this.ctx.amount(count * this.dry); i > 0; i--) {
            const speed = random.range(60, 260) * size;
            this.cloud(this.jet, x + random.spread(26 * size), y + random.spread(26 * size), z + random.spread(26 * size),
                outX * speed + random.spread(70 * size), random.range(-20, 130) * size, outZ * speed + random.spread(70 * size), size * random.range(0.7, 1.3), row);
        }
        for (let i = this.ctx.amount(count * (weather.snow > 0.5 ? 0.8 : 1.4)); i > 0; i--) {
            const speed = random.range(80, 420) * size;
            particles.spawn(this.crumb, x, y, z, outX * speed + random.spread(170 * size), random.range(40, 460) * size, outZ * speed + random.spread(170 * size), random.chance(0.3) ? 2 : 1, row);
        }
    }
    /** A bullet hits rock: a breath of its powder, and some fine splinters. */
    powder(x: number, y: number, z: number, outX: number, outZ: number): void {
        const { random, particles, ground } = this.ctx, rows = this.isClassic ? this.softRows : this.rows;
        if (random.chance(0.8 * this.dry)) {
            this.cloud(this.jet, x + outX * 8, y, z + outZ * 8, outX * 60 + random.spread(20), random.range(5, 45), outZ * 60 + random.spread(20), random.range(0.22, 0.4), ground.isSnowy ? rows.snowy : rows.rock);
        }
        for (let i = this.ctx.amount(1.7); i > 0; i--) {
            const speed = random.range(60, 260), side = random.spread(0.9);
            particles.spawn(this.crumb, x + outX * 4, y, z + outZ * 4, (outX - outZ * side) * speed, random.range(20, 330), (outZ + outX * side) * speed, random.range(0.45, 0.8), this.chips);
        }
    }
    /** A thin thread of dust that sinks along rock. */
    wisp(x: number, y: number, z: number, vx: number, vz: number): void {
        const { random, particles } = this.ctx, row = this.rowAt(x, z);
        for (let i = this.ctx.amount(2 * this.dry); i > 0; i--) {
            particles.spawn(this.thread, x + random.spread(9), y - i * 16, z + random.spread(9), vx + random.spread(12), random.range(-95, -35), vz + random.spread(12), 1, row);
        }
    }
    /** A cloud that hangs over a place for a while, for instance where a boulder was. */
    puff(x: number, y: number, z: number, size: number): void {
        const { random, view } = this.ctx, row = this.rowAt(x, z);
        for (let i = view.contains(x, y, z, 300) ? this.ctx.amount(4 * size * this.dry) : 0; i > 0; i--) {
            this.cloud(this.pall, x + random.spread(60 * size), y + random.range(0, 60) * size, z + random.spread(60 * size), random.spread(50), random.range(20, 80), random.spread(50), size * random.range(1.2, 2.2), row);
        }
    }
    /** A stone lands. @param size About its length in world units */
    thump(x: number, y: number, z: number, size: number, speed: number): void {
        const { random, view, ground } = this.ctx, force = Math.min(1.6, speed / 420) * Math.min(1.5, size / 80);
        if (force < 0.12 || !view.contains(x, y, z, 200) || ground.isAwash(x, z)) {
            return;
        }
        const row = this.rowAt(x, z);
        for (let i = this.ctx.amount(1 + 3.2 * force * this.dry); i > 0; i--) {
            const angle = random.range(0, 2 * Math.PI), out = random.range(60, 190) * Math.sqrt(force);
            this.cloud(this.low, x + Math.cos(angle) * size * 0.3, y + 10, z + Math.sin(angle) * size * 0.3, Math.cos(angle) * out, random.range(12, 70) * force, Math.sin(angle) * out,
                (0.7 + 0.8 * force) * random.range(0.8, 1.2), row, 0.75);
        }
    }
    /**
     * A wall comes down: a wave of dust runs out from its foot, and what is ground up hangs above it for a while.
     * @param strength 1 for a whole cliff
     */
    collapse(wall: FallingWall, strength: number): void {
        const { random, quality } = this.ctx, { length, outX, outZ } = wall;
        const wanted = Math.min(Math.round(this.ctx.amount(length / ALONG) * strength), WAVES[quality.tier] - this.waves.length);
        for (let i = 0; i < wanted; i++) {
            const along = (i + random.range(0.1, 0.9)) / wanted, turn = (along - 0.5) * 1.3 + random.spread(0.28), cos = Math.cos(turn), sin = Math.sin(turn);
            this.waves.push({
                x: wall.x - outZ * along * length + outX * 40, z: wall.z + outX * along * length + outZ * 40,
                dirX: outX * cos - outZ * sin, dirZ: outZ * cos + outX * sin, speed: random.range(480, 880) * Math.sqrt(strength), size: random.range(1.5, 2.5) * Math.sqrt(strength), due: 0,
            });
        }
        this.palls.push({ wall, left: 2.6, seconds: 2.6, due: 0, strength });
    }
    /** The ground of a cell gets another surface soon: dust covers it before that. */
    veil(x: number, z: number, strength: number): void {
        const { random, quality } = this.ctx;
        for (let i = random.round(VEILS[quality.tier] * strength * this.dry); i > 0; i--) {
            this.veils.push(x + random.spread(TILE * 0.6), z + random.spread(TILE * 0.6), random.range(...VEILED), strength);
        }
    }
    /** Something falls into the sea or a lake. */
    splash(x: number, y: number, z: number, size: number, speed: number): void {
        const { kit, random, signals } = this.ctx, large = Math.min(3.2, size / 42) * Math.min(1.4, 0.5 + speed / 500);
        kit.splash(x, y, z, large);
        if (large > 1.2) {
            kit.burst(kit.droplet, this.ctx.amount(16 * large), x, y + 6, z, 150 * large, 430 * Math.min(1.8, large), 1);
            kit.burst(kit.steam, this.ctx.amount(2 * large), x, y + 20, z, 60, 160, random.range(1, 1.8));
        }
        signals.splash.emit({ x, y, z, size: large });
    }
    update(dt: number): void {
        for (let i = this.waves.length - 1; i >= 0; i--) {
            if (!this.roll(this.waves[i], dt)) {
                this.waves[i] = this.waves[this.waves.length - 1];
                this.waves.pop();
            }
        }
        for (let i = this.palls.length - 1; i >= 0; i--) {
            this.hang(this.palls[i], dt);
            if ((this.palls[i].left -= dt) <= 0) {
                this.palls.splice(i, 1);
            }
        }
        this.unveil(dt);
    }
    clear(): void {
        this.waves.length = this.palls.length = this.veils.length = 0;
    }
    private cloud(type: ParticleType, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, row: number, lifeScale = 1): void {
        const { random, particles } = this.ctx, parts = this.isClassic && size > FINE ? Math.min(MOST_PARTS, Math.ceil(Math.pow(size / FINE, 1.5))) : 1;
        if (parts === 1) {
            particles.spawn(type, x, y, z, vx, vy, vz, size, row, lifeScale);
        }
        for (let i = parts > 1 ? parts : 0; i > 0; i--) {
            particles.spawn(type, x + random.spread(APART * size), y + random.range(-0.2, 0.6) * APART * size, z + random.spread(APART * size), vx, vy, vz, FINE * random.range(0.8, 1.1), row, lifeScale * random.range(0.8, 1.15));
        }
    }
    private unveil(dt: number): void {
        const { veils, ctx: { random, ground, view } } = this;
        for (let i = veils.length - 4; i >= 0; i -= 4) {
            if ((veils[i + 2] -= dt) > 0) {
                continue;
            }
            const x = veils[i], z = veils[i + 1], y = ground.groundY(x, z), size = random.range(1.9, 2.9) * Math.sqrt(veils[i + 3]);
            if (!ground.isAwash(x, z) && view.contains(x, y, z, 300)) {
                this.cloud(this.low, x, y + 14 * size, z, random.spread(70), random.range(15, 60), random.spread(70), size, this.rowAt(x, z));
            }
            for (let k = 3; k >= 0; k--) {
                const last = veils.pop()!;
                i + k < veils.length && (veils[i + k] = last);
            }
        }
    }
    /** @returns Whether it still moves */
    private roll(wave: Wave, dt: number): boolean {
        const { ground, wind, random, view } = this.ctx, { x, z, size } = wave, y = ground.groundY(x, z);
        const isBlocked = (dirX: number, dirZ: number) => Math.max(ground.groundY(x + dirX * AHEAD, z + dirZ * AHEAD), ground.roofY(x + dirX * AHEAD, z + dirZ * AHEAD)) > y + STEP;
        if (isBlocked(wave.dirX, wave.dirZ)) {
            // It flows along whatever stands in its way.
            const side = isBlocked(-wave.dirZ, wave.dirX) ? -1 : 1;
            [wave.dirX, wave.dirZ] = [-wave.dirZ * side, wave.dirX * side];
            wave.speed *= isBlocked(wave.dirX, wave.dirZ) ? 0 : 0.7;
        }
        const step = wave.speed * dt;
        wave.x += wave.dirX * step + wind.x * 0.4 * dt;
        wave.z += wave.dirZ * step + wind.z * 0.4 * dt;
        wave.speed *= Math.pow(SLOWING, dt);
        for (wave.due += step; wave.due >= SPACING * size; wave.due -= SPACING * size) {
            if (random.chance(this.dry) && !ground.isAwash(wave.x, wave.z) && view.contains(wave.x, y, wave.z, 300)) {
                this.cloud(this.low, wave.x + random.spread(30), ground.groundY(wave.x, wave.z) + 16 * size, wave.z + random.spread(30),
                    wave.dirX * wave.speed * 0.5, random.range(8, 50), wave.dirZ * wave.speed * 0.5, size * random.range(0.75, 1.2), this.rowAt(wave.x, wave.z));
            }
        }
        return wave.speed > CALM;
    }
    private hang(pall: Pall, dt: number): void {
        const { random, view, ground } = this.ctx, { wall, strength, seconds, left } = pall, share = left / seconds;
        // Most of it at the moment when the blocks hit the ground.
        pall.due += this.ctx.amount(100) / 100 * wall.length / 260 * 5.5 * strength * this.dry * Math.sin(Math.PI * Math.min(1, (1 - share) * 1.25 + 0.08)) * dt;
        for (; pall.due >= 1; pall.due--) {
            const along = random.range(0, wall.length), out = random.range(-150, 420), x = wall.x - wall.outZ * along + wall.outX * out, z = wall.z + wall.outX * along + wall.outZ * out;
            const y = ground.groundY(x, z) + random.range(20, 190);
            if (view.contains(x, y, z, 500)) {
                this.cloud(this.pall, x, y, z, wall.outX * random.range(0, 90), random.range(18, 85), wall.outZ * random.range(0, 90), random.range(2.2, 4.4) * Math.sqrt(strength), this.rowAt(x, z));
            }
        }
    }
}
