import { STORM, type Flow } from "../../terrain/paint/LandAir";
/** Places along one side of the map. It lies around the middle of the view and repeats itself beyond. */
const SIZE = 512;
/** World units per place. */
const PLACE = 32;
const REACH = SIZE * PLACE;
/** Places along one side of a block, the piece that sleeps and wakes as one. */
const BLOCK = 16;
const BLOCKS = SIZE / BLOCK;
const BLOCK_UNITS = BLOCK * PLACE;
/** Air is asked for at corners that are so many places apart, in between it changes evenly. */
const COARSE = 2;
const CORNERS = BLOCK / COARSE + 1;
/** Seconds between two looks at a block, on slow computers too, the longest time that one of them makes up for, and blocks per frame. */
const EVERY = 0.09;
const SELDOM = 0.2;
const LONGEST = 0.45;
const MOST_BLOCKS = 48;
/** World units per second of air that begins to push water over the ground, and that begins to dry its film. */
const PUSHES = 360;
const DRIES = 230;
/** Share of the water that a storm drives on per second, and how many places far. */
const PUSH_RATE = 5.5;
const HOP = 3;
/** Seconds until water has run back into a place that was blown empty, and until what was heaped up has run away. */
const RETURN_SECONDS = 13;
const SETTLE_SECONDS = 4.5;
/** Share by which neighbours even out per second. */
const LEVELLING = 2.2;
/** Lowest and highest change of the level, in units of the level of the puddles (0.3 = the land is full of them). */
const LOWEST = -0.34;
const HIGHEST = 0.13;
/** Seconds in which a storm blows the film off a road, until it is as wet as the rest again, and how much of that heavy rain does in a second. */
const DRY_SECONDS = 1.6;
const MOIST_SECONDS = 42;
const REWET = 0.3;
/** Seconds until thrown water has dried on dry ground. */
const DAMP_SECONDS = 48;
/** World units per second at which air that rises in a tornado sucks a puddle dry, and in how many seconds. */
const SUCKING = 700;
const SUCKED_SECONDS = 0.7;
/** Share of the water that the front of an explosion turns to spray, and places that it throws the rest. */
const SPRAYED = 0.45;
const THROW = 7;
/** What is less than this is nothing. */
const FAINT = 0.004;
const RAYS = 256;
/** Bytes per unit of the level and of the film in the picture. The byte of 0 is that of the picture. */
export const LEVEL_BYTES = 360;
export const FILM_BYTES = 127;
const wrap = (i: number): number => i & (SIZE - 1);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const blockAt = (column: number, row: number) => (row & (BLOCKS - 1)) * BLOCKS + (column & (BLOCKS - 1));
const blockOf = (column: number, row: number) => blockAt(Math.floor(column / BLOCK), Math.floor(row / BLOCK));
/** Whoever adds the wind at a place on the ground to `flow`. */
export type AirAt = (x: number, z: number, flow: Flow) => void;
/** What the sky does to the water on the ground. */
export interface Moisture {
    /** Level of the puddles on untouched ground, see `getPuddleLevel`. */
    puddles: number;
    rain: number;
    wetness: number;
    /** 0 to 1, in frost no water runs back. */
    thawed: number;
}
/** Who shows it: two free channels of a picture with half as wide places. See `PressField`. */
export interface BlownPicture {
    /** @param level, film Bytes that count from the 0 of the picture */
    lay(column: number, row: number, level: number, film: number): void;
}
/**
 * What moving air has done to the water on the ground: driven it out of the puddles and heaped it up around them, blown the
 * film off wet roads, thrown water onto dry ones. The puddles themselves are only computed from the weather, so this is
 * where they remember it. The water runs together again, and what is at rest costs nothing.
 */
export class BlownWater {
    readonly uniforms = { uBlownOn: { value: 0 } };
    readonly moisture: Moisture = { puddles: 0, rain: 0, wetness: 0, thawed: 1 };
    picture?: BlownPicture;
    /** For slow computers: everything is looked at less often. */
    isSparing = false;
    /** Change of the level. Film: 1 = soaked by what was thrown there, -1 = blown dry. */
    private readonly level = new Float32Array(SIZE * SIZE);
    private readonly film = new Float32Array(SIZE * SIZE);
    /** What comes in from other places until a place is looked at again. */
    private readonly gain = new Float32Array(SIZE * SIZE);
    /** The square of the land that a block shows, in blocks, NaN = none. When it was looked at, and when air was last said to blow there. */
    private readonly columns = new Float32Array(BLOCKS * BLOCKS).fill(NaN);
    private readonly rows = new Float32Array(BLOCKS * BLOCKS).fill(NaN);
    private readonly seen = new Float64Array(BLOCKS * BLOCKS);
    private readonly blownAt = new Float64Array(BLOCKS * BLOCKS).fill(-1);
    /** Blocks that are not at rest. */
    private readonly used: number[] = [];
    private cursor = 0;
    private time = 0;
    private seed = 1;
    /** What the camera looks at. */
    private focusX = 0;
    private focusZ = 0;
    /** Air does not dry the ground evenly in all directions. */
    private readonly rays = new Float32Array(RAYS);
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    /** Air at the corners of the block that is looked at. */
    private readonly airX = new Float32Array(CORNERS * CORNERS);
    private readonly airY = new Float32Array(CORNERS * CORNERS);
    private readonly airZ = new Float32Array(CORNERS * CORNERS);
    constructor() {
        for (let i = 0; i < RAYS; i++) {
            const turn = (i / RAYS) * Math.PI * 2;
            this.rays[i] = clamp(0.5 + 0.36 * Math.sin(turn * 9 + 2.4 * Math.sin(turn * 2)) + 0.3 * Math.sin(turn * 17 + 3 * Math.sin(turn * 5 + 1)));
        }
    }
    /** Number of blocks that are not as the weather has left them. */
    get stirred(): number {
        return this.used.length;
    }
    /** What the camera looks at. Call it before all others: what is too far from there is not kept. */
    look(x: number, z: number): void {
        this.focusX = x;
        this.focusZ = z;
    }
    /** Air blows over this part of the land. Call it in every frame in which it does. */
    wake(x: number, z: number, reach: number): void {
        const fromColumn = Math.floor((x - reach) / BLOCK_UNITS), toColumn = Math.min(Math.floor((x + reach) / BLOCK_UNITS), fromColumn + BLOCKS - 1);
        const fromRow = Math.floor((z - reach) / BLOCK_UNITS), toRow = Math.min(Math.floor((z + reach) / BLOCK_UNITS), fromRow + BLOCKS - 1);
        for (let row = fromRow; row <= toRow; row++) {
            for (let column = fromColumn; column <= toColumn; column++) {
                // The corners of the square are out of reach.
                const nearX = Math.max(0, Math.abs((column + 0.5) * BLOCK_UNITS - x) - BLOCK_UNITS / 2), nearZ = Math.max(0, Math.abs((row + 0.5) * BLOCK_UNITS - z) - BLOCK_UNITS / 2);
                if (nearX * nearX + nearZ * nearZ < reach * reach) {
                    const block = this.open(column, row);
                    if (block >= 0) {
                        this.blownAt[block] = this.time;
                    }
                }
            }
        }
    }
    /** Water comes down on the ground, 1 = a square metre is soaked. */
    wet(x: number, z: number, amount: number): void {
        const atX = x / PLACE - 0.5, atZ = z / PLACE - 0.5, column = Math.floor(atX), row = Math.floor(atZ);
        for (let part = 0; part < 4; part++) {
            const right = part & 1, down = part >> 1;
            if (this.open(Math.floor((column + right) / BLOCK), Math.floor((row + down) / BLOCK)) >= 0) {
                const i = wrap(row + down) * SIZE + wrap(column + right), share = Math.abs(1 - right - (atX - column)) * Math.abs(1 - down - (atZ - row));
                this.film[i] = Math.min(1, this.film[i] + amount * share);
            }
        }
    }
    /** Change of the level of the puddles at a place, in units of that level. */
    levelAt(x: number, z: number): number {
        const at = this.used.length ? this.find(x, z) : -1;
        return at < 0 ? 0 : this.level[at];
    }
    /** What there is of the film of water besides that of the weather: 1 = soaked, -1 = blown dry. */
    filmAt(x: number, z: number): number {
        const at = this.used.length ? this.find(x, z) : -1;
        return at < 0 ? 0 : this.film[at];
    }
    /** Fire has touched the ground: nothing is left there but steam. */
    boil(x: number, z: number, radius: number): void {
        const toRow = Math.floor((z + radius) / PLACE - 0.5), toColumn = Math.floor((x + radius) / PLACE - 0.5);
        for (let row = Math.ceil((z - radius) / PLACE - 0.5); row <= toRow; row++) {
            for (let column = Math.ceil((x - radius) / PLACE - 0.5); column <= toColumn; column++) {
                const dx = (column + 0.5) * PLACE - x, dz = (row + 0.5) * PLACE - z, dried = 1.7 * (1 - Math.hypot(dx, dz) / (radius * (0.7 + 0.6 * this.rays[turnOf(dx, dz)])));
                if (dried > 0 && this.open(Math.floor(column / BLOCK), Math.floor(row / BLOCK)) >= 0) {
                    const i = wrap(row) * SIZE + wrap(column);
                    this.level[i] = Math.min(this.level[i], LOWEST * Math.min(1, dried));
                    this.film[i] = Math.min(this.film[i], -Math.min(1, dried));
                }
            }
        }
    }
    /**
     * The front of an explosion has run from one distance to the next: it throws the water of all puddles in between away from it.
     * @param strength 0 to 1
     * @param way 1 = outwards, less than 0 = with the air that is drawn back
     */
    sweep(x: number, z: number, fromFar: number, toFar: number, strength: number, way: number): void {
        const { level, film, rays, focusZ, moisture: { puddles } } = this, most = REACH / 2 - BLOCK_UNITS;
        const toRow = Math.floor((Math.min(focusZ + most, z + toFar)) / PLACE - 0.5);
        for (let row = Math.ceil(Math.max(focusZ - most, z - toFar) / PLACE - 0.5); row <= toRow; row++) {
            const dz = (row + 0.5) * PLACE - z, wide = Math.sqrt(Math.max(0, toFar * toFar - dz * dz)), hole = Math.sqrt(Math.max(0, fromFar * fromFar - dz * dz));
            // Two pieces of the ring lie in every row, one where nothing is cut out of it.
            for (let side = hole ? 0 : 1; side < 2; side++) {
                const start = side ? x + (hole || -wide) : x - wide, end = side ? x + wide : x - hole;
                for (let column = Math.ceil(start / PLACE - 0.5); (column + 0.5) * PLACE < end; column++) {
                    if (this.open(Math.floor(column / BLOCK), Math.floor(row / BLOCK)) < 0) {
                        continue;
                    }
                    const i = wrap(row) * SIZE + wrap(column), dx = (column + 0.5) * PLACE - x, far = Math.max(1, Math.hypot(dx, dz)), ray = rays[turnOf(dx, dz)];
                    const moved = Math.max(0, puddles + level[i]) * Math.min(0.9, strength * (0.7 + 0.9 * ray)), hop = way * (1 + THROW * strength * (0.5 + ray)) / far;
                    level[i] = Math.max(LOWEST, level[i] - moved);
                    this.give(column + Math.round(dx * hop), row + Math.round(dz * hop), moved * (1 - SPRAYED));
                    film[i] = Math.max(-1, film[i] - strength * Math.max(0, way) * (0.25 + ray));
                }
            }
        }
    }
    /** @param dt Seconds */
    update(dt: number, airAt: AirAt): void {
        const { used } = this, every = this.isSparing ? SELDOM : EVERY;
        this.time += dt;
        // Those that woke up together take turns, or every now and then one frame would have to do all the work.
        for (let left = Math.min(MOST_BLOCKS, Math.ceil((used.length * dt) / every) + 1), looks = used.length; left > 0 && looks > 0 && used.length; looks--) {
            this.cursor = (this.cursor + 1) % used.length;
            const block = used[this.cursor], age = this.time - this.seen[block];
            if (this.isFar(this.columns[block], this.rows[block])) {
                this.close(block);
            }
            else if (age >= every) {
                left--;
                this.seen[block] = this.time;
                this.step(block, Math.min(LONGEST, age), airAt);
            }
        }
        this.uniforms.uBlownOn.value = used.length ? 1 : 0;
    }
    clear(): void {
        while (this.used.length) {
            this.close(this.used[this.used.length - 1]);
        }
        this.uniforms.uBlownOn.value = 0;
    }
    private step(block: number, dt: number, airAt: AirAt): void {
        const { level, film, gain, flow, rays, moisture: { puddles, rain, wetness, thawed } } = this;
        const left = this.columns[block] * BLOCK, top = this.rows[block] * BLOCK, isBlown = this.time - this.blownAt[block] < 3 * SELDOM;
        const back = 1 - Math.exp(-dt * thawed / RETURN_SECONDS), settled = 1 - Math.exp(-dt * thawed / SETTLE_SECONDS), even = Math.min(0.8, LEVELLING * dt * thawed);
        const moist = dt * (1 / MOIST_SECONDS + REWET * rain), damp = dt / DAMP_SECONDS;
        let isAwake = isBlown;
        if (isBlown) {
            this.feel(left, top, airAt);
        }
        for (let row = 0; row < BLOCK; row++) {
            for (let column = 0; column < BLOCK; column++) {
                const x = left + column, z = top + row, at = wrap(z) * SIZE, i = at + wrap(x);
                let push = 0, drying = 0, sucked = 0, hopX = 0, hopZ = 0;
                if (isBlown) {
                    this.read(column, row);
                    const { x: blowX, y: rising, z: blowZ } = flow, speed = Math.sqrt(blowX * blowX + blowZ * blowZ);
                    if (speed > DRIES) {
                        const force = clamp((speed - PUSHES) / (STORM - PUSHES)), hop = (0.6 + HOP * force) / speed;
                        push = 1 - Math.exp(-dt * PUSH_RATE * force);
                        hopX = blowX * hop;
                        hopZ = blowZ * hop;
                        drying = dt / DRY_SECONDS * clamp((speed - DRIES) / (0.65 * STORM)) * (0.1 + 1.6 * rays[turnOf(blowX, blowZ)]) * (1 - 0.45 * rain);
                    }
                    sucked = rising > SUCKING / 4 ? 1 - Math.exp(-dt / SUCKED_SECONDS * Math.min(1.5, rising / SUCKING)) : 0;
                }
                const sides = level[at + wrap(x - 1)] + level[at + wrap(x + 1)] + level[wrap(z - 1) * SIZE + wrap(x)] + level[wrap(z + 1) * SIZE + wrap(x)];
                let value = level[i] + gain[i], wet = film[i] + (rain < 0.5 ? gain[i] * 5 : 0);
                gain[i] = 0;
                if (sucked) {
                    value -= Math.max(0, puddles + value) * sucked;
                }
                if (push) {
                    const moved = Math.max(0, puddles + value) * push;
                    if (moved > FAINT / 4) {
                        value -= moved;
                        // Rounded up or down by chance, or the water would only run along rows and columns.
                        this.give(x + Math.floor(hopX + this.roll()), z + Math.floor(hopZ + this.roll()), moved * 0.93);
                    }
                }
                value += (sides / 4 - value) * even;
                value -= value * (value < 0 ? back : settled);
                level[i] = value = Math.abs(value) < FAINT ? 0 : Math.min(HIGHEST, Math.max(LOWEST, value));
                wet = drying ? wet - drying : wet > 0 ? Math.max(0, wet - damp) : Math.min(0, wet + moist);
                film[i] = wet = Math.min(1, Math.max(-1, wet));
                isAwake ||= value !== 0 || wet > 0 || wet < 0 && wetness > 0.05;
            }
        }
        if (isAwake) {
            this.paint(block);
        }
        else {
            this.close(block);
        }
    }
    /** Asks for the air at the corners of a block. */
    private feel(left: number, top: number, airAt: AirAt): void {
        const { flow, airX, airY, airZ } = this;
        for (let row = 0, i = 0; row < CORNERS; row++) {
            for (let column = 0; column < CORNERS; column++, i++) {
                flow.x = flow.y = flow.z = 0;
                airAt((left + column * COARSE) * PLACE, (top + row * COARSE) * PLACE, flow);
                airX[i] = flow.x;
                airY[i] = flow.y;
                airZ[i] = flow.z;
            }
        }
    }
    /** The air at one of its places, to `flow`. */
    private read(column: number, row: number): void {
        const { flow, airX, airY, airZ } = this, atX = (column + 0.5) / COARSE, atZ = (row + 0.5) / COARSE;
        const i = Math.floor(atZ) * CORNERS + Math.floor(atX), right = atX % 1, down = atZ % 1;
        const a = (1 - right) * (1 - down), b = right * (1 - down), c = (1 - right) * down, d = right * down;
        flow.x = airX[i] * a + airX[i + 1] * b + airX[i + CORNERS] * c + airX[i + CORNERS + 1] * d;
        flow.y = airY[i] * a + airY[i + 1] * b + airY[i + CORNERS] * c + airY[i + CORNERS + 1] * d;
        flow.z = airZ[i] * a + airZ[i + 1] * b + airZ[i + CORNERS] * c + airZ[i + CORNERS + 1] * d;
    }
    /** Shows a block, smoothly from place to place. */
    private paint(block: number): void {
        const { picture, level, film } = this;
        const left = this.columns[block] * BLOCK, top = this.rows[block] * BLOCK;
        for (let row = top; picture && row < top + BLOCK; row++) {
            for (let down = -1; down <= 1; down += 2) {
                const near = wrap(row) * SIZE, far = wrap(row + down) * SIZE;
                for (let column = left; column < left + BLOCK; column++) {
                    const a = wrap(column);
                    for (let right = -1; right <= 1; right += 2) {
                        const b = wrap(column + right);
                        picture.lay(column * 2 + (right + 1) / 2, row * 2 + (down + 1) / 2,
                            Math.round((9 * level[near + a] + 3 * (level[near + b] + level[far + a]) + level[far + b]) * LEVEL_BYTES / 16),
                            Math.round((9 * film[near + a] + 3 * (film[near + b] + film[far + a]) + film[far + b]) * FILM_BYTES / 16));
                    }
                }
            }
        }
    }
    /** Lets water run to a place that belongs to another block, maybe. */
    private give(column: number, row: number, amount: number): void {
        if (this.open(Math.floor(column / BLOCK), Math.floor(row / BLOCK)) >= 0) {
            this.gain[wrap(row) * SIZE + wrap(column)] += amount;
        }
    }
    /** @returns The block that shows this square of the land, -1 if another square needs it */
    private open(column: number, row: number): number {
        const block = blockAt(column, row), known = this.columns[block];
        if (!Number.isNaN(known)) {
            return known === column && this.rows[block] === row ? block : -1;
        }
        if (this.isFar(column, row)) {
            return -1;
        }
        this.columns[block] = column;
        this.rows[block] = row;
        this.seen[block] = this.time;
        this.blownAt[block] = -1;
        this.used.push(block);
        return block;
    }
    /** The land lies as the weather has left it, or nobody looks at it any more. */
    private close(block: number): void {
        const { level, film, gain, used } = this;
        const left = wrap(this.columns[block] * BLOCK), top = wrap(this.rows[block] * BLOCK);
        for (let row = top; row < top + BLOCK; row++) {
            const start = row * SIZE + left;
            level.fill(0, start, start + BLOCK);
            film.fill(0, start, start + BLOCK);
            gain.fill(0, start, start + BLOCK);
        }
        this.paint(block);
        this.columns[block] = this.rows[block] = NaN;
        const at = used.indexOf(block), last = used.pop()!;
        if (last !== block) {
            used[at] = last;
        }
    }
    /** @returns Index of a place that somebody has stirred, -1 for all others */
    private find(x: number, z: number): number {
        const column = Math.floor(x / PLACE), row = Math.floor(z / PLACE), block = blockOf(column, row);
        return this.columns[block] === Math.floor(column / BLOCK) && this.rows[block] === Math.floor(row / BLOCK) ? wrap(row) * SIZE + wrap(column) : -1;
    }
    private isFar(column: number, row: number): boolean {
        const most = REACH / 2 - BLOCK_UNITS;
        return Math.abs((column + 0.5) * BLOCK_UNITS - this.focusX) > most || Math.abs((row + 0.5) * BLOCK_UNITS - this.focusZ) > most;
    }
    /** Dice of its own, 0 to 1. */
    private roll(): number {
        this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0;
        return (this.seed >>> 8) / 0x1000000;
    }
}
/** Number of the ray that a direction belongs to. */
const turnOf = (x: number, z: number) => Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * RAYS) % RAYS;
/** One battlefield at a time, so one ground. */
export const blownWater = new BlownWater();
