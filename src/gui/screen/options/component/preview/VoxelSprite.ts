import { dither, PixelPicture, type Ramp } from "./PixelPicture";
import { ShadowQuality } from "@/engine/renderable/entity/unit/ShadowQuality";
interface Voxel {
    x: number;
    y: number;
    z: number;
    ramp: Ramp;
    tone: number;
}
/** A handful of boxes, seen from the same corner as the battlefield. One cell is one pixel wide. */
export class VoxelSprite {
    private readonly cells = new Map<string, Voxel>();
    constructor(private readonly originX: number, private readonly originY: number) { }
    box(x: number, y: number, z: number, length: number, width: number, height: number, ramp: Ramp, tone: number): this {
        for (let k = z; k < z + height; k++) {
            for (let j = y; j < y + width; j++) {
                for (let i = x; i < x + length; i++) {
                    this.add(i, j, k, ramp, tone);
                }
            }
        }
        return this;
    }
    ball(x: number, y: number, z: number, radius: number, ramp: Ramp, tone: number): this {
        for (let k = -radius; k <= radius; k++) {
            for (let j = -radius; j <= radius; j++) {
                for (let i = -radius; i <= radius; i++) {
                    if (i * i + j * j + k * k <= radius * radius + 1) {
                        this.add(x + i, y + j, z + k, ramp, tone + (dither(i + j, k, .5) ? 0 : -1));
                    }
                }
            }
        }
        return this;
    }
    castShadow(picture: PixelPicture, quality: ShadowQuality): void {
        if (quality === ShadowQuality.Off) {
            return;
        }
        const grid = quality === ShadowQuality.High ? 1 : 2;
        const covered = new Set<number>();
        for (const { x, y, z } of this.cells.values()) {
            const groundX = x + z * .9;
            const groundY = y - z * .5;
            const column = Math.floor((this.originX + groundX - groundY) / grid) * grid;
            const row = Math.floor((this.originY + (groundX + groundY) / 2) / grid) * grid;
            for (let dy = 0; dy < grid; dy++) {
                for (let dx = 0; dx < grid + 1; dx++) {
                    if (column + dx >= 0 && column + dx < picture.width) {
                        covered.add((row + dy) * picture.width + column + dx);
                    }
                }
            }
        }
        for (const index of covered) {
            const column = index % picture.width;
            const row = Math.floor(index / picture.width);
            if (quality !== ShadowQuality.Low || dither(column, row, .6)) {
                picture.shade(column, row, 2);
            }
        }
    }
    /** `cap` replaces the colour of the faces that look at the sky, for snow. */
    draw(picture: PixelPicture, cap?: (x: number, y: number) => Ramp | undefined): void {
        const voxels = [...this.cells.values()].sort((a, b) => a.x + a.y + a.z - b.x - b.y - b.z);
        for (const { x, y, z, ramp, tone } of voxels) {
            const column = this.originX + x - y;
            const row = this.originY + Math.floor((x + y) / 2) - z;
            const top = !this.cells.has(`${x},${y},${z + 1}`);
            const right = !top && !this.cells.has(`${x + 1},${y},${z}`);
            const snow = top ? cap?.(column, row) : undefined;
            const step = top ? 1 : right ? -1 : 0;
            picture.set(column, row, snow ? snow[3] : ramp[Math.max(0, Math.min(ramp.length - 1, tone + step))]);
        }
    }
    private add(x: number, y: number, z: number, ramp: Ramp, tone: number): void {
        this.cells.set(`${x},${y},${z}`, { x, y, z, ramp, tone });
    }
}
