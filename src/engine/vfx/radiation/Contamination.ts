import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, type Texture } from "three";
import { landPoison } from "../terrain/paint/LandPoison";
const TILE = 256;
/** Match seconds in which the poison gets from the middle of a site to its edge, and in which its light wells up where it is. */
const SPREAD_SECONDS = 1.7;
const WELL_UP_SECONDS = 0.8;
/** Half of the full level looks like more than half of the light: whoever goes in there still dies. */
const GLARE = 0.55;
/** Light of the least that a site has at its edge: the poison gets there last. In so many surges. */
const LEAST_GOAL = 0.12;
const SURGES = 3;
/** Share of the full light that goes out per second: the match lowers its level in steps, this is as fast as they are. */
const FADING = 0.034;
/** Seconds in which light goes out where the match takes all of it at once. */
const LAST_SECONDS = 5;
/** The land dies by what it has taken in: share per second at the edge of a site, and what the full light adds. */
const WITHERING = 0.075;
const SCORCHING = 0.42;
/** How dead the land gets where there is hardly any poison, and what the level adds. */
const LEAST_DEAD = 0.42;
const MORE_DEAD = 1.7;
/** Around a site the land is ill: the cells around one of its cells and how ill they get, and the share per second. */
const NEAR = [-2, -1, 0, 1, 2];
const BELT = NEAR.flatMap((y) => NEAR.map((x) => ({ x, y, ill: 0.46 - 0.16 * Math.hypot(x, y) }))).filter(({ x, y, ill }) => ill > 0.03 && (x || y));
const SICKENING = 0.045;
/** Seconds that dead land lies there after the last light, and in which something grows on it again. */
const REST_SECONDS = 170;
const HEAL_SECONDS = 260;
/** Seconds in which a wave of light has run through a place. */
const SURGE_SECONDS = 1.5;
/** Shortest time between two steps: nobody sees more of them. */
const STEP = 1 / 30;
/** A cell that radiation has reached. All shares 0 to 1. */
export interface PoisonedCell {
    readonly index: number;
    /** Middle of the cell. */
    readonly x: number;
    readonly z: number;
    /** Random number of the cell. */
    readonly chance: number;
    /** One of a few cells, evenly spread, that stand for all around them. */
    readonly isVent: boolean;
    /** What the match says, 1 = as deadly as it gets. */
    level: number;
    /** What is seen of it. */
    glow: number;
    dead: number;
    healed: number;
    /** Seconds until what the match says has got here. */
    delay: number;
    /** Seconds that the last wave of light has been here for, less than 0 on its way. */
    surge: number;
    rest: number;
    /** How ill the land gets by what glows in the nearest cell of a site, and that cell. */
    ill: number;
    source?: PoisonedCell;
}
/**
 * What radiation does to the land: the light in it and the death that it leaves. The match knows a level per tile that drops
 * in steps. This lets the poison run out from the middle, glow, go out, and the land heal after a long time.
 */
export class Contamination {
    /** Cells with light in them. */
    readonly hot: PoisonedCell[] = [];
    /** Sum of the light of all cells. */
    total = 0;
    /** Goes up whenever a cell begins or ends to glow. */
    version = 0;
    /** Goes up whenever a cell is added or dropped. */
    layout = 0;
    private readonly texture: DataTexture;
    private readonly picture: Uint8Array<ArrayBuffer>;
    private readonly cells = new Map<number, PoisonedCell>();
    private due = 0;
    /** Levels by cell: what the match knows, and what the dead have spat there. The stronger one counts. */
    private readonly rays = new Map<number, number>();
    private readonly acid = new Map<number, number>();
    /** @param floor Heights of the land, see `uPoisonFloor` */
    constructor(private readonly width: number, private readonly height: number, floor: Texture) {
        this.picture = new Uint8Array(width * height * 4);
        this.texture = new DataTexture(this.picture, width, height, RGBAFormat, UnsignedByteType);
        this.texture.magFilter = this.texture.minFilter = LinearFilter;
        landPoison.setPicture(this.texture, floor, width, height);
    }
    /** Every cell that has something of it, also those that are only ill, dead or healing. */
    get all(): Iterable<PoisonedCell> {
        return this.cells.values();
    }
    /** Nothing of it is seen anywhere. */
    get isClean(): boolean {
        return this.cells.size === 0;
    }
    /** What the radiation of the match says. @param level 0 to 1 */
    set(rx: number, ry: number, level: number): void {
        this.note(this.rays, rx, ry, level);
    }
    /** The same for something else that lies there and is as bad: acid. */
    soak(rx: number, ry: number, level: number): void {
        this.note(this.acid, rx, ry, level);
    }
    private note(levels: Map<number, number>, rx: number, ry: number, level: number): void {
        const { width, height } = this, index = rx + ry * width;
        if (rx < 0 || ry < 0 || rx >= width || ry >= height) {
            return;
        }
        if (level > 0) {
            levels.set(index, level);
        }
        else {
            levels.delete(index);
        }
        this.fill(rx, ry, Math.max(this.rays.get(index) ?? 0, this.acid.get(index) ?? 0));
    }
    private fill(rx: number, ry: number, level: number): void {
        const { width, cells } = this, index = rx + ry * width;
        const goal = Math.min(1, Math.max(0, level)) ** GLARE;
        let cell = cells.get(index);
        if (!cell && !goal) {
            return;
        }
        cell ??= this.add(rx, ry);
        if (goal && !cell.level && !cell.glow) {
            this.sicken(rx, ry, cell);
        }
        if (goal > cell.level + 0.01) {
            // More of it comes from the middle, where the level is highest, in a few surges.
            const way = surging((1 - goal) / (1 - LEAST_GOAL)) * SPREAD_SECONDS;
            cell.delay = cell.glow > 0.02 ? Math.min(way, 0.3) : way;
            cell.surge = -way;
        }
        cell.level = goal;
    }
    /** @param dt Match seconds */
    update(dt: number): void {
        this.due += dt;
        if (!this.cells.size || this.due < STEP) {
            return;
        }
        const seconds = this.due, { hot, picture, cells } = this;
        this.due = 0;
        this.total = hot.length = 0;
        let hasChanged = false;
        for (const cell of cells.values()) {
            const { glow } = cell;
            this.step(cell, seconds);
            this.version += +(glow > 0 !== cell.glow > 0);
            if (cell.glow > 0) {
                hot.push(cell);
                this.total += cell.glow;
            }
            const at = cell.index * 4, wave = cell.surge > 0 && cell.surge < SURGE_SECONDS ? swell(cell.surge / SURGE_SECONDS) * (0.4 + 0.6 * cell.level) : 0;
            hasChanged = write(picture, at, cell.glow) || hasChanged;
            hasChanged = write(picture, at + 1, cell.dead) || hasChanged;
            hasChanged = write(picture, at + 2, cell.healed) || hasChanged;
            hasChanged = write(picture, at + 3, wave) || hasChanged;
            if (!cell.dead && !cell.level && !cell.glow && !cell.source?.level) {
                cells.delete(cell.index);
                this.layout++;
            }
        }
        if (hasChanged) {
            this.texture.needsUpdate = true;
        }
        landPoison.isPoisoned = cells.size > 0;
        landPoison.isHot = hot.length > 0;
    }
    /** The texture has to be sent once more. */
    invalidate(): void {
        this.texture.needsUpdate = true;
    }
    clear(): void {
        this.cells.clear();
        this.layout++;
        this.picture.fill(0);
        this.texture.needsUpdate = true;
        this.total = this.hot.length = 0;
        this.version++;
        landPoison.isPoisoned = landPoison.isHot = false;
    }
    dispose(): void {
        this.clear();
        this.texture.dispose();
        landPoison.clear();
    }
    private add(rx: number, ry: number): PoisonedCell {
        const index = rx + ry * this.width, chance = Math.abs(Math.sin(rx * 127.1 + ry * 311.7) * 43758.5453) % 1;
        const cell: PoisonedCell = {
            index, x: (rx + 0.5) * TILE, z: (ry + 0.5) * TILE, chance, isVent: (rx * 3 + ry * 5) % 11 === 0, level: 0, glow: 0, dead: 0, healed: 0, delay: 0, surge: SURGE_SECONDS, rest: 0, ill: 0,
        };
        this.cells.set(index, cell);
        this.layout++;
        landPoison.include(cell.x, cell.z);
        return cell;
    }
    /** What stands beside a site gets ill too, though nobody dies there. */
    private sicken(rx: number, ry: number, source: PoisonedCell): void {
        const { width, height, cells } = this;
        for (const { x, y, ill } of BELT) {
            const nearX = rx + x, nearY = ry + y;
            if (nearX < 0 || nearY < 0 || nearX >= width || nearY >= height) {
                continue;
            }
            const cell = cells.get(nearX + nearY * width) ?? this.add(nearX, nearY);
            // The nearest one counts, or the last one that still glows.
            if (ill > cell.ill || !cell.source?.level) {
                cell.ill = ill;
                cell.source = source;
            }
        }
    }
    private step(cell: PoisonedCell, dt: number): void {
        const { level } = cell;
        cell.surge = Math.min(SURGE_SECONDS, cell.surge + dt);
        if (cell.delay > 0) {
            cell.delay -= dt;
        }
        else if (level > cell.glow) {
            cell.glow = Math.min(level, cell.glow + dt * (0.12 + level) / WELL_UP_SECONDS);
        }
        if (level < cell.glow) {
            const gap = cell.glow - level;
            cell.glow = Math.max(level, cell.glow - dt * Math.max(FADING, gap > 0.3 ? gap / LAST_SECONDS : 0));
        }
        const { glow } = cell;
        if (glow > 0) {
            const goal = Math.min(1, LEAST_DEAD + MORE_DEAD * glow);
            if (cell.dead < goal) {
                cell.dead = Math.min(goal, cell.dead + dt * (WITHERING + SCORCHING * glow));
            }
            cell.healed = Math.max(0, cell.healed - dt * (WITHERING + SCORCHING * glow));
            cell.rest = 0;
        }
        else if (cell.source?.glow) {
            if (cell.dead < cell.ill) {
                cell.dead = Math.min(cell.ill, cell.dead + dt * SICKENING);
            }
            cell.healed = Math.max(0, cell.healed - dt * SICKENING);
            cell.rest = 0;
        }
        else if ((cell.rest += dt) > REST_SECONDS) {
            cell.healed += dt / HEAL_SECONDS;
            if (cell.healed >= 1) {
                cell.healed = cell.dead = 0;
            }
        }
    }
}
/** Seconds as a share of the whole time, by the share of the way: it halts before each surge. */
function surging(way: number): number {
    const part = Math.min(1, way) * SURGES, surge = Math.min(SURGES - 1, Math.floor(part));
    return (surge + 0.4 * (part - surge)) / SURGES;
}
/** Comes fast and ebbs away. */
function swell(share: number): number {
    return share < 0.18 ? share / 0.18 : (1 - (share - 0.18) / 0.82) ** 2;
}
function write(picture: Uint8Array, at: number, share: number): boolean {
    const byte = Math.round(share * 255);
    if (picture[at] === byte) {
        return false;
    }
    picture[at] = byte;
    return true;
}
