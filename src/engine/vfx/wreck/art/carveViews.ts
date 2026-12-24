import type { SourceImage } from "../cut/imageCut";
import { fromDirection } from "../solid/rotation";
import { DOWN, NEAR, readAxes, RIGHT, type Axes } from "../solid/view";
import type { Steps } from "./ArtCache";
import type { ImageFile } from "./ArtSource";
import { VoxelGrid } from "./VoxelGrid";
/** Things that reach farther from their middle are not carved, it would take too long. */
const MAX_RADIUS = 48;
/** For so many pictures one may be wrong by a pixel. */
const VIEWS_PER_MISS = 8;
/** What a pixel is: next to the thing or a part of it. */
const BESIDE = 1;
const INSIDE = 2;
/** Depth of what lies right below the surface of a picture, in voxels. */
const SKIN = 1.6;
/** Voxels from a pixel to the one above it in something upright. */
const RISE = 2 / Math.sqrt(3);
const LAYERS_PER_STEP = 12;
const AROUND = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i % 3 - 1, Math.floor(i / 3) - 1] as const);
/** A thing in one of the pictures that show it from all around. */
class View {
    readonly axes: Axes;
    /** What each pixel of the file is. */
    private outline: Uint8Array;
    private depths: Float32Array;
    /**
     * @param image The middle of the file is the place on the ground where it stands
     * @param turn Degrees it is turned here, compared to the first view
     */
    constructor(private file: ImageFile, private image: SourceImage & { x: number; y: number }, turn: number) {
        this.axes = readAxes(fromDirection(turn));
        this.outline = new Uint8Array(file.width * file.height);
        this.depths = new Float32Array(file.width * file.height).fill(-Infinity);
        const { x, y, width, height, imageData } = image;
        for (let i = 0; i < width * height; i++) {
            if (imageData[i]) {
                AROUND.forEach(([right, down]) => this.mark(x + (i % width) + right, y + Math.floor(i / width) + down, right || down ? BESIDE : INSIDE));
            }
        }
    }
    /** Farthest pixel from its middle to the side, and the highest one above it. */
    getSize(): [number, number] {
        const { file, image: { x, y, width } } = this;
        return [Math.max(file.width / 2 - x, x + width - file.width / 2), file.height / 2 - y];
    }
    /** Pixel that shows a voxel, -1 outside of the file. */
    find(x: number, y: number, z: number): number {
        const { axes, file } = this;
        const right = Math.floor(file.width / 2 + axes[RIGHT] * x + axes[RIGHT + 1] * y);
        const down = Math.floor(file.height / 2 + axes[DOWN] * x + axes[DOWN + 1] * y + axes[DOWN + 2] * z);
        return right >= 0 && right < file.width && down >= 0 && down < file.height ? right + down * file.width : -1;
    }
    look(x: number, y: number, z: number): number {
        return this.outline[this.find(x, y, z)] ?? 0;
    }
    /** Notes that this voxel is there. */
    cover(x: number, y: number, z: number): void {
        const { depths } = this;
        const pixel = this.find(x, y, z);
        depths[pixel] = Math.max(depths[pixel], this.measure(x, y, z));
    }
    shows(x: number, y: number, z: number): boolean {
        return this.measure(x, y, z) > this.depths[this.find(x, y, z)] - SKIN;
    }
    /** Colour of a voxel, 0 if there is none. */
    getColor(x: number, y: number, z: number): number {
        const { file, image } = this;
        const pixel = this.find(x, y, z);
        const right = (pixel % file.width) - image.x;
        const down = Math.floor(pixel / file.width) - image.y;
        const colors = AROUND.filter(([dx, dy]) => right + dx >= 0 && right + dx < image.width && down + dy >= 0 && down + dy < image.height)
            .map(([dx, dy]) => image.imageData[right + dx + (down + dy) * image.width]);
        return image.imageData[right + down * image.width] || (colors.find((color) => color) ?? 0);
    }
    private measure(x: number, y: number, z: number): number {
        const { axes } = this;
        return axes[NEAR] * x + axes[NEAR + 1] * y + axes[NEAR + 2] * z;
    }
    private mark(x: number, y: number, value: number): void {
        const { file: { width, height }, outline } = this;
        if (x >= 0 && y >= 0 && x < width && y < height) {
            outline[x + y * width] = Math.max(outline[x + y * width], value);
        }
    }
}
/** The shape of something and its colours. */
export interface Carving {
    grid: VoxelGrid;
    filled: readonly number[];
    /** Colour of a cell at the surface that faces this direction, 0 if no picture shows it. */
    getColor(cell: number, x: number, y: number, z: number): number;
}
/**
 * Finds the shape of a thing out of pictures from all around: whatever lies within its outline in all of them.
 * @param frames Numbers of the pictures, each one turned by the same angle
 * @param first Which of the frames shows it in the direction 0
 */
export function* carveViews(file: ImageFile, frames: readonly number[], first: number): Steps<Carving> {
    const views = frames.map((_, i) => new View(file, file.getImage(frames[(i + first) % frames.length]), (i * 360) / frames.length));
    const sizes = views.map((view) => view.getSize());
    const radius = Math.ceil(Math.max(...sizes.map(([aside]) => aside)));
    const height = Math.ceil(Math.max(...sizes.map(([, up]) => up)) * RISE);
    if (radius > MAX_RADIUS || radius < 1 || height < 1) {
        return undefined;
    }
    yield;
    const grid = new VoxelGrid(radius, height);
    const filled: number[] = [];
    const misses = Math.floor(views.length / VIEWS_PER_MISS);
    for (let z = grid.bottom; z < height; z++) {
        for (let y = -radius; y <= radius; y++) {
            for (let x = -radius; x <= radius; x++) {
                if (isInside(views, misses, x, y, z)) {
                    const cell = grid.find(x, y, z);
                    grid.cells[cell] = 1;
                    filled.push(cell);
                    views.forEach((view) => view.cover(x, y, z));
                }
            }
        }
        if (z % LAYERS_PER_STEP === 0) {
            yield;
        }
    }
    return {
        grid, filled,
        getColor(cell, nx, ny, nz) {
            const { x, y, z } = grid.locate(cell);
            const showing = views.filter((view) => view.shows(x, y, z));
            const face = ({ axes }: View) => axes[NEAR] * nx + axes[NEAR + 1] * ny + axes[NEAR + 2] * nz;
            const best = showing.includes(views[0]) ? views[0] : showing.sort((a, b) => face(b) - face(a))[0];
            return best?.getColor(x, y, z) ?? 0;
        },
    };
}
function isInside(views: readonly View[], misses: number, x: number, y: number, z: number): boolean {
    let missed = 0;
    for (const view of views) {
        const pixel = view.look(x, y, z);
        if (pixel !== INSIDE && (pixel !== BESIDE || ++missed > misses)) {
            return false;
        }
    }
    return true;
}
