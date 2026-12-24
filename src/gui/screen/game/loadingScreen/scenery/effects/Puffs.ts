import { Noise } from '@/gui/screen/mainMenu/backdrop/Noise';
import { Random } from '@/gui/screen/mainMenu/backdrop/Random';
import { mixed, type Layer } from '../Layer';
interface Stamp {
    size: number;
    /** 1..8 from dark to light, 0 outside. */
    tones: Uint8Array;
    /** The moment when the pixel dissolves, 0..255. */
    ends: Uint8Array;
}
interface Ball {
    x: number;
    y: number;
    z: number;
    r: number;
}
/** Tones of a puff. */
export const PUFF_TONES = 8;
/** Balls of smoke made of smaller balls, lit from one side. Every size is painted once and kept. */
export class Puffs {
    private readonly stamps = new Map<number, Stamp>();
    private readonly kinds: Ball[][];
    private readonly noise: Noise;
    private readonly light: readonly number[];
    /** @param light Direction towards the light: right, up, towards the viewer */
    constructor(seed: number, light: readonly [number, number, number], kinds = 5) {
        const random = new Random(seed), length = Math.hypot(...light);
        this.noise = new Noise(random);
        this.light = light.map((v) => v / length);
        this.kinds = Array.from({ length: kinds }, () => {
            // One large ball, a few middle ones around it, small ones only at the rim.
            const balls: Ball[] = [{ x: 0, y: 0, z: 0, r: 0.76 }], turn = random.next() * 6.283;
            for (const [count, near, far, small, large] of [[5, 0.34, 0.52, 0.34, 0.52], [7, 0.68, 0.8, 0.13, 0.25]]) {
                for (let i = 0; i < count; i++) {
                    const a = turn + ((i + random.range(-0.3, 0.3)) / count) * 6.283, away = random.range(near, far);
                    balls.push({ x: Math.cos(a) * away, y: Math.sin(a) * away, z: random.range(-0.05, 0.22), r: random.range(small, large) });
                }
            }
            return balls;
        });
    }
    /**
     * @param gone 0 whole .. 1 dissolved
     * @param tones Eight colours, dark to light
     * @param share 0..256 opacity
     * @param step Nothing is painted where the plane is nearer than this step of depth
     * @param shift Tones by which the whole puff is lighter or darker
     */
    draw(layer: Layer, x: number, y: number, radius: number, kind: number, tones: Uint32Array, gone = 0, share = 256, step = 0, shift = 0): void {
        const r = Math.round(radius);
        if (r < 1 || gone >= 1) {
            return;
        }
        const stamp = this.stampOf(r, Math.abs(kind) % this.kinds.length), { size } = stamp, left = Math.round(x) - (size >> 1), top = Math.round(y) - (size >> 1), limit = gone * 256;
        layer.touch(left, top, left + size, top + size);
        const x0 = Math.max(0, layer.x - left), x1 = Math.min(size, layer.x + layer.width - left), { pixels, depth } = layer;
        for (let j = Math.max(0, layer.y - top); j < Math.min(size, layer.y + layer.height - top); j++) {
            const to = (top + j - layer.y) * layer.width + left - layer.x;
            for (let i = x0; i < x1; i++) {
                const from = j * size + i, tone = stamp.tones[from];
                if (!tone || stamp.ends[from] < limit || (step && depth[to + i] && depth[to + i] < step)) {
                    continue;
                }
                const value = tones[shift ? Math.max(0, Math.min(PUFF_TONES - 1, tone - 1 + shift)) : tone - 1];
                pixels[to + i] = share >= 256 ? value : mixed(pixels[to + i], value, share);
            }
        }
    }
    private stampOf(r: number, kind: number): Stamp {
        const key = kind * 1000 + r;
        let stamp = this.stamps.get(key);
        if (!stamp) {
            this.stamps.set(key, stamp = this.paint(r, this.kinds[kind], kind));
        }
        return stamp;
    }
    private paint(r: number, balls: Ball[], kind: number): Stamp {
        const size = r * 2 + 1, tones = new Uint8Array(size * size), ends = new Uint8Array(size * size), [lx, ly, lz] = this.light;
        // Soft lumps of a few pixels on every ball, so that no tone draws a ring.
        const lumps = Math.min(2.6, r / 7), rough = Math.min(1, r / 12);
        const lump = (i: number, j: number): number => Math.abs(this.noise.at(i / r * lumps + kind * 7 + 20, j / r * lumps + 3, 64) - 0.5) + Math.abs(this.noise.at(i / r * lumps * 1.9 + 9, j / r * lumps * 1.9 + kind * 5, 64) - 0.5) * 0.35;
        for (let j = 0; j < size; j++) {
            for (let i = 0; i < size; i++) {
                const wobble = this.noise.fbm(i / r * 2.1 + kind * 9, j / r * 2.1 + 5, 2) - 0.5;
                const x = (i - r) / (r + 0.35) + wobble * 0.2, y = (r - j) / (r + 0.35) + wobble * 0.15;
                let best = -Infinity, second = -Infinity, nx = 0, ny = 0, nz = 1;
                for (const b of balls) {
                    const dx = x - b.x, dy = y - b.y, h = b.r * b.r - dx * dx - dy * dy;
                    if (h <= 0) {
                        continue;
                    }
                    const up = Math.sqrt(h), z = b.z + up;
                    if (z > best) {
                        second = best;
                        best = z;
                        nx = dx / b.r;
                        ny = dy / b.r;
                        nz = up / b.r;
                    }
                    else if (z > second) {
                        second = z;
                    }
                }
                if (best === -Infinity) {
                    continue;
                }
                const here = lump(i, j), slopeX = lump(i + 1, j) - here, slopeY = here - lump(i, j + 1), steep = rough * r / lumps * 0.34;
                // The small balls give the relief, the place in the whole puff the light and the dark side.
                const whole = x * lx + y * ly + Math.sqrt(Math.max(0, 1 - x * x - y * y)) * lz * 0.6;
                const crease = second > -Infinity ? Math.max(0, 0.1 - (best - second)) * 1.1 : 0;
                const lit = 0.31 + (nx * lx + ny * ly + nz * lz) * 0.22 + whole * 0.44 + wobble * 0.12 - crease + Math.max(-0.17, Math.min(0.17, (slopeX * lx + slopeY * ly) * steep));
                tones[j * size + i] = 1 + Math.max(0, Math.min(PUFF_TONES - 1, Math.floor(lit * PUFF_TONES)));
                const edge = Math.min(1, Math.hypot(x, y));
                ends[j * size + i] = Math.max(1, Math.min(255, (0.25 + this.noise.fbm(i / r * 3.3 + kind * 5, j / r * 3.3 + 31, 3) * 0.95 - edge * 0.4) * 255));
            }
        }
        return { size, tones, ends };
    }
}
