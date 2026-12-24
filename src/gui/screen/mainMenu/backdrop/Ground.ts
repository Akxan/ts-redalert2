import { Bitmap } from "./Bitmap";
import type { Noise } from "./Noise";
import { BANK_SHIFT, BAYER8, Bank, CLEAR, EARTH, INK, OLIVE, SMOKE, STEEL } from "./Palette";
import type { Random } from "./Random";
import type { Stage } from "./Stage";
/** Depth of the ground plane noise. Chosen so that round holes look about three times wider than high. */
const DEPTH = 330;
/** Rows above the plane that heaps of earth may rise into, for a picture of 285 rows. */
const CREST = 9;
/** Grass, ash or earth. @param tone 0 dark .. 3 light */
function soil(growth: number, tone: number): number {
    return (growth > 0.6 ? OLIVE + (tone > 1 ? 1 : 0) : growth < 0.34 ? SMOKE + 1 : EARTH) + tone;
}
/**
 * The battlefield floor, painted as a plane that recedes to the ruins. Every row slides with its own speed,
 * so the bitmap is wide enough for the nearest one.
 */
export class Ground {
    readonly bitmap: Bitmap;
    /**
     * How wet the weather must be before a pixel is under water: 1 always, 255 only in a downpour, 0 never.
     */
    readonly depth: Uint8Array;
    /** First row of the bitmap. Up to `plain` it holds only the heaps along the far edge. */
    readonly top: number;
    /** First row that the ground covers from side to side. */
    readonly plain: number;
    readonly left: number;
    /** Counts changes, so that others know when to copy the floor again. */
    revision = 0;
    private readonly mass: Float32Array;
    private readonly growth: Float32Array;
    private readonly low: Float32Array;
    constructor(private readonly stage: Stage, private readonly random: Random, private readonly noise: Noise, private readonly light: number, readonly river: boolean) {
        this.plain = stage.ruins.ground - 3;
        this.top = this.plain - Math.max(3, Math.round((CREST * stage.height) / 285));
        this.left = -stage.margin(stage.factorAt(stage.height));
        const width = stage.width - this.left * 2;
        this.bitmap = new Bitmap(width, stage.height - this.top);
        this.mass = new Float32Array((width >> 1) + 1);
        this.growth = new Float32Array((width >> 1) + 1);
        this.low = new Float32Array((width >> 1) + 1);
        this.depth = new Uint8Array(width * this.bitmap.height);
    }
    *paint(): Generator<void> {
        const { stage } = this;
        this.paintCrest();
        for (let y = this.plain; y < stage.height; y++) {
            this.paintRow(y);
            if (y % 6 === 5) {
                yield;
            }
        }
        const lanes = [stage.back, stage.front];
        lanes.forEach((lane) => this.paintRuts(lane.ground + 1, lane.factor));
        for (let i = this.random.int(7, 10); i > 0; i--) {
            const y = this.random.int(stage.ruins.ground + 6, stage.shore - 4);
            this.crater(this.random.range(-20, stage.width + 20), y, this.random.range(5, 15) * stage.factorAt(y));
        }
        yield;
        this.scatter();
        if (this.river) {
            this.paintShore();
        }
    }
    /** Heaps of earth and rubble along the far edge, which would be a ruler line without them. */
    private paintCrest(): void {
        const { bitmap, stage, noise, light, plain, left } = this;
        const rows = plain - this.top;
        const factor = stage.factorAt(plain);
        const rise = Float32Array.from({ length: bitmap.width }, (_, x) => {
            const heap = (noise.fbm(x / 23, 31, 2) - 0.42) * 3 * rows;
            return Math.max(0, Math.min(rows, Math.round(heap + noise.at(x / 2.7, 47) * 2.6 - 0.6)));
        });
        for (let x = 0; x < bitmap.width; x++) {
            const facing = Math.sign((rise[x - light * 2] ?? 0) - (rise[x + light * 2] ?? 0));
            const growth = noise.fbm((x + left - stage.width / 2) / factor / 60 + 3, DEPTH / factor / 60 + 9, 2);
            for (let up = 1; up <= rise[x]; up++) {
                const grain = noise.at(x / 3, up / 1.6 + 60) > 0.55 ? 1 : 0;
                const tone = Math.min(3, Math.max(0, 1 + facing + grain + (up === rise[x] ? 1 : 0)));
                bitmap.set(x, rows - up, soil(growth, tone));
            }
        }
    }
    private paintRow(y: number): void {
        const { bitmap, stage, noise, light, mass, growth, low } = this;
        const row = y - this.top;
        const factor = stage.factorAt(y);
        const v = DEPTH / factor;
        const near = (y - this.plain) / (stage.height - this.plain);
        const half = mass.length;
        // Large shapes need only every second column, fine grain needs all of them.
        for (let i = 0; i < half; i++) {
            const u = (i * 2 + this.left - stage.width / 2) / factor;
            mass[i] = noise.fbm(u / 46 + 20, v / 46, 3);
            growth[i] = noise.fbm(u / 60 + 3, v / 60 + 9, 2);
            low[i] = noise.fbm(u / 30 + 50, v / 30 + 7, 2);
        }
        const reach = Math.max(1, Math.round(factor * 3)) * light;
        for (let column = 0; column < bitmap.width; column++) {
            const i = column >> 1;
            const u = (column + this.left - stage.width / 2) / factor;
            const grain = noise.fbm(u / 15 + 5, v / 13 + 40, 2);
            const slope = mass[Math.min(half - 1, Math.max(0, i + reach))] - mass[i];
            const dither = BAYER8[((y & 7) << 3) | (column & 7)] / 64;
            const value = 2 + (mass[i] - 0.5) * 2.2 + (grain - 0.5) * 1.5 + slope * 5 - near * 0.35 + (dither - 0.5) * 0.55;
            const tone = Math.min(3, Math.max(0, Math.floor(value)));
            const green = growth[i] + (dither - 0.5) * 0.07;
            const at = row * bitmap.width + column;
            bitmap.data[at] = soil(green, tone);
            // Puddles gather where the plane is lowest.
            const hollow = 0.47 - low[i] - (mass[i] - 0.5) * 0.15;
            this.depth[at] = hollow > 0 && y > stage.ruins.ground + 5 ? Math.max(40, Math.round(255 - hollow * 1500)) : 0;
        }
    }
    /** Tank tracks pressed into the mud. */
    private paintRuts(y: number, factor: number): void {
        const { bitmap, random } = this;
        for (const offset of [0, Math.max(2, Math.round(4 * factor))]) {
            const row = y + offset - this.top;
            let gap = 0;
            for (let x = 0; x < bitmap.width; x++) {
                if (gap <= 0 && random.chance(0.02)) {
                    gap = random.int(4, 22);
                }
                if (gap-- > 0) {
                    continue;
                }
                bitmap.set(x, row, x % 3 === 0 ? EARTH : EARTH + 1);
                if (factor > 0.9) {
                    bitmap.set(x, row + 1, x % 3 === 0 ? EARTH + 2 : EARTH);
                }
            }
        }
    }
    /** Presses a shell hole into the ground. Also used while the battle runs. */
    crater(x: number, y: number, radius: number): void {
        const { bitmap, light, random } = this;
        this.revision++;
        const cx = Math.round(x) - this.left;
        const cy = Math.round(y) - this.top;
        const rx = Math.max(3, radius);
        const ry = Math.max(1.2, radius * 0.32);
        for (let dy = -Math.ceil(ry * 1.7); dy <= Math.ceil(ry * 1.7); dy++) {
            for (let dx = -Math.ceil(rx * 1.5); dx <= Math.ceil(rx * 1.5); dx++) {
                const distance = Math.hypot(dx / rx, dy / ry);
                const px = cx + dx;
                const py = cy + dy;
                if (px < 0 || py < this.plain - this.top || px >= bitmap.width || py >= bitmap.height) {
                    continue;
                }
                const at = py * bitmap.width + px;
                if (this.depth[at] === 1) {
                    continue;
                }
                if (distance < 1) {
                    const wall = dy / ry + (dx / rx) * -light * 0.4;
                    bitmap.data[at] = wall > 0.62 ? EARTH + 2 : wall > 0.3 ? EARTH + 1 : distance < 0.55 ? INK + 1 : EARTH;
                    this.depth[at] = distance < 0.72 ? Math.max(30, Math.round(60 + distance * 130)) : 0;
                }
                else if (distance < 1.28 && dy <= 0) {
                    bitmap.data[at] = distance < 1.14 ? EARTH + 3 : EARTH + 2;
                    this.depth[at] = 0;
                }
                else if (distance < 1.5 && random.chance(0.22)) {
                    bitmap.data[at] = random.chance(0.5) ? EARTH + 2 : EARTH;
                }
            }
        }
    }
    /** Burns the ground dark. */
    scorch(x: number, y: number, radius: number): void {
        const { bitmap, random } = this;
        this.revision++;
        for (let dy = -Math.ceil(radius * 0.35); dy <= Math.ceil(radius * 0.35); dy++) {
            for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
                const distance = Math.hypot(dx / radius, dy / (radius * 0.35));
                const px = Math.round(x) + dx - this.left;
                const py = Math.round(y) + dy - this.top;
                if (distance < 0.55 + random.next() * 0.45 && px >= 0 && py >= this.plain - this.top && px < bitmap.width && py < bitmap.height && this.depth[py * bitmap.width + px] !== 1) {
                    bitmap.data[py * bitmap.width + px] = distance < 0.5 ? SMOKE : SMOKE + 1;
                }
            }
        }
    }
    stain(x: number, y: number, color: number): void {
        this.revision++;
        const px = Math.round(x) - this.left;
        const py = Math.round(y) - this.top;
        if (px >= 0 && py >= this.plain - this.top && px < this.bitmap.width && py < this.bitmap.height && this.depth[py * this.bitmap.width + px] !== 1) {
            this.bitmap.data[py * this.bitmap.width + px] = color;
        }
    }
    private scatter(): void {
        const { bitmap, stage, random, light } = this;
        const place = (): [number, number, number] => {
            const y = random.int(stage.ruins.ground + 3, stage.shore - 2);
            return [random.int(0, bitmap.width - 1), y - this.top, stage.factorAt(y)];
        };
        for (let i = 0; i < 26; i++) {
            const [x, y, size] = place();
            const width = Math.max(1, Math.round(random.range(1, 3.4) * size));
            bitmap.rect(x, y, width, 1, SMOKE + 5);
            bitmap.rect(x, y + 1, width, Math.max(1, Math.round(size)), SMOKE + 3);
            bitmap.set(light > 0 ? x : x + width - 1, y + 1, SMOKE + 1);
        }
        for (let i = 0; i < 44; i++) {
            const [x, y, size] = place();
            for (let blade = 0; blade < 3; blade++) {
                const height = Math.round(random.range(1.5, 3.5) * size);
                bitmap.line(x + blade, y, x + blade + random.int(-1, 1), y - height, OLIVE + random.int(1, 3));
            }
        }
        // Posts and wire between the lines.
        const y = stage.back.ground + 9;
        let x = random.int(0, 30);
        while (x < bitmap.width) {
            const length = random.int(3, 6);
            for (let post = 0; post < length; post++, x += 11) {
                const row = y - this.top + random.int(-1, 1);
                bitmap.line(x, row, x + random.int(-1, 1), row - 6, EARTH);
                if (post < length - 1) {
                    for (let i = 0; i < 11; i++) {
                        bitmap.set(x + i, row - 5 + Math.round(Math.sin((i / 11) * Math.PI) * 1.4), STEEL);
                        if (i % 4 === 2) {
                            bitmap.set(x + i, row - 6 + Math.round(Math.sin((i / 11) * Math.PI) * 1.4), STEEL + 1);
                        }
                    }
                }
            }
            x += random.int(50, 110);
        }
    }
    /** The river cuts off the lower edge of the field. */
    private paintShore(): void {
        const { bitmap, stage, noise, random } = this;
        for (let x = 0; x < bitmap.width; x++) {
            const edge = stage.shore - this.top + Math.round((noise.fbm(x / 34, 71, 3) - 0.5) * 9);
            for (let row = edge; row < bitmap.height; row++) {
                const at = row * bitmap.width + x;
                this.depth[at] = 1;
                bitmap.data[at] = INK + 1;
            }
            bitmap.set(x, edge - 1, EARTH);
            bitmap.set(x, edge - 2, EARTH + 1);
            bitmap.set(x, edge - 3, x % 5 === 0 ? EARTH + 3 : EARTH + 2);
            this.depth[(edge - 1) * bitmap.width + x] = 0;
            if (random.chance(0.07)) {
                const height = random.int(3, 8);
                bitmap.line(x, edge, x + random.int(-2, 2), edge - height, OLIVE + random.int(1, 2));
            }
        }
    }
    /** How much light a spot of the bitmap catches, 0 dark .. 3 light. */
    toneAt(at: number): number {
        const color = this.bitmap.data[at];
        return Math.min(3, color - (color >= EARTH ? EARTH : color >= SMOKE ? SMOKE + 1 : color >= OLIVE ? OLIVE : INK));
    }
    /** First column of a screen row, for a camera position. Heaps stand upright, so all their rows slide together. */
    offset(row: number, camera: number): number {
        return (row - this.top) * this.bitmap.width - this.left + Math.round(camera * this.stage.factorAt(Math.max(row, this.plain)));
    }
    /**
     * Copies the floor into the picture. The step from the hazy to the clear depth bank is dithered. It lies at the
     * feet of the front lane, so that units stand out dark against hazy ground.
     */
    draw(pixels: Uint8Array, camera: number): void {
        const { bitmap, stage } = this;
        const nearFrom = stage.front.ground - 10;
        const nearTo = stage.front.ground + 6;
        for (let y = this.top; y < this.plain; y++) {
            let from = this.offset(y, camera);
            let to = y * stage.width;
            for (let x = 0; x < stage.width; x++, to++, from++) {
                if (bitmap.data[from] !== CLEAR) {
                    pixels[to] = (Bank.Mid << BANK_SHIFT) | bitmap.data[from];
                }
            }
        }
        for (let y = this.plain; y < stage.height; y++) {
            let from = this.offset(y, camera);
            let to = y * stage.width;
            const share = ((y - nearFrom) / (nearTo - nearFrom)) * 64;
            for (let x = 0; x < stage.width; x++, to++, from++) {
                const bank = share <= 0 ? Bank.Mid : share >= 64 || BAYER8[((y & 7) << 3) | (x & 7)] < share ? Bank.Near : Bank.Mid;
                pixels[to] = (bank << BANK_SHIFT) | bitmap.data[from];
            }
        }
    }
}
