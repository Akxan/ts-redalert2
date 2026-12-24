import { blockAt, byte, noiseAt } from './rockNoise';
/**
 * Where the face of a cliff lies. Rock is made of layers of uneven thickness, each of them split into blocks, and as a
 * whole it leans back from its foot to its edge. Everything here is a function of the place on the map alone, so that
 * two walls that share a corner agree about it.
 */
export interface Column {
    /** Place on the edge of the upper tile. */
    x: number;
    z: number;
    /** Unit vector in which the rock reaches out. */
    ox: number;
    oz: number;
    high: number;
    /** Height of the ground in front of the wall. */
    low: number;
    /** Height at which the rock itself has its foot: there or deeper. */
    base: number;
    /** World units that it may reach out. */
    room: number;
    /** 1 in the middle of a wall, less towards an end that stands free. */
    strength: number;
    /** 1 at a corner that sticks out, 0 where the wall is straight. */
    corner: number;
}
/** World units that rock may reach out over a tile of rock, which nobody can enter, and where soldiers and tanks pass right below the wall. */
export const ROOM_ON_ROCK = 205, ROOM_AT_WAY = 26;
/** Thickness of the layers from the edge down, then again from the start. */
const LAYERS = [44, 68, 34, 77, 52, 31, 83, 58, 40];
/** What each of them stands out further than the one above it, besides the lean of the whole wall. */
const STEPS = [0, 7, -5, 9, -3, 6, -4, 4, -2];
/** Heights within a layer at which the mesh has a row, and what the rock recedes there: the edges of old stone are worn. */
export const ROWS_FINE = [[0.06, 5], [0.45, -0.5], [0.85, 0.5], [0.965, 6]] as const;
export const ROWS_COARSE = [[0.08, 2], [0.92, 2]] as const;
/** Earth with roots between the turf and the rock: least, and how much more there is in some places. */
const SOIL = [5, 24] as const;
/** The foot of the rock goes on below the ground: there may be a crater or a slope. */
export const BURIED = 130;
/** Layers that a wall of a height shows. */
export function countLayers(height: number): number {
    let count = 0;
    for (let below = height - SOIL[0]; below > 0; count++) {
        below -= LAYERS[count % LAYERS.length] * 0.85;
    }
    return Math.max(1, count);
}
const swing = (value: number) => value * 2 - 1;
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** World units in front of the wall where its noise is read: around a corner that sticks out every direction has its own place. */
const SEED_WAY = 40;
/** What both walls at a column know about the rock there. */
export class Profile {
    /** Offsets of the layers from the edge of the tile, from the top down. */
    readonly outs: number[] = [];
    /** Height of the upper side of each layer, and of the lower side of the last one. */
    readonly tops: number[] = [];
    readonly seedX: number;
    readonly seedZ: number;
    /** How far the turf reaches over the edge, and how deep it hangs there. */
    readonly turf: number;
    readonly drop: number;
    readonly foot: number;
    /** 1 for a high wall, less for a low one and towards a free end. */
    private readonly size: number;
    /** How far the blocks stand out differently: 1 where there is much room. */
    private readonly rough: number;
    /** Radius that a corner has at least. No rock breaks with a sharp edge from its top to its foot. */
    private readonly round: number;
    constructor(readonly column: Column, count: number) {
        const { x, z, ox, oz, high, base, room, strength, corner } = column;
        const sx = (this.seedX = x + ox * SEED_WAY), sz = (this.seedZ = z + oz * SEED_WAY);
        const height = high - base, size = (this.size = clamp(height / 260, 0, 1) * strength);
        // The edge itself runs in bays and noses, where nobody walks below it. The wall leans back to there from its foot.
        const nose = noiseAt(sx + 2111, sz + 97, 5300, 1), fringe = noiseAt(sx + 611, sz + 1297, 1300, 1);
        // The more room there is, the freer runs the rock. Two walls that meet have the same room at their corner.
        const open = clamp((room - ROOM_AT_WAY) / (0.6 * ROOM_ON_ROCK - ROOM_AT_WAY), 0, 1);
        // Corners stand on a broad foot.
        const edge = Math.min(room * 0.8, mix((2 + 9 * nose + 9 * fringe) * Math.min(1, room / ROOM_AT_WAY), 4 + 74 * nose * nose + 27 * fringe + 14 * corner, open));
        const reach = edge + (room - edge) * mix(0.35 + 0.4 * noiseAt(sx, sz, 2300, 0), 0.24 + 0.36 * noiseAt(sx, sz, 3900, 0) + 0.3 * corner, open);
        // Ribs that stand out and hollows between them.
        const rib = swing(noiseAt(sx + 5300, sz + 1700, 2900, 1)), share = mix(0.2, 1, open);
        this.rough = mix(0.45, 1, open) * size;
        this.round = (0.42 + 0.3 * fringe) * room * corner;
        this.foot = reach * size;
        this.turf = Math.max(edge, this.round) * size;
        this.drop = (4 + 6 * fringe) * Math.min(1, height / 90);
        const deep = noiseAt(sx + 4177, sz + 2903, 2700, 1);
        let top = high - (this.drop + SOIL[0] + SOIL[1] * deep * deep) * Math.min(1, height / 60);
        for (let layer = 0; layer < count; layer++) {
            this.tops.push(top);
            const wave = swing(noiseAt(sx + layer * 977, sz + layer * 431, 4700, 0)), thick = LAYERS[layer % LAYERS.length], next = top - thick * (1 + 0.3 * wave);
            const up = clamp(((top + next) / 2 - base) / Math.max(1, height), 0, 1), lean = (reach - edge) * Math.pow(1 - up, 1.25);
            const own = 15 * swing(noiseAt(sx + layer * 1471, sz + layer * 613, 3700, 1)) + STEPS[layer % STEPS.length];
            const out = clamp(edge - 5 + lean + share * (own + rib * 24 * Math.sqrt(1 - up)), Math.max(1, this.round), room);
            // The turf covers the uppermost layer. From behind the wall its rock would stand up above the edge.
            this.outs.push(layer ? out * size : Math.min(out * size, this.turf - 2));
            top = next;
        }
        this.tops.push(top);
    }
    /**
     * Distance of the face from the edge of the tile.
     * @param worn What the rock recedes at this row
     */
    outAt(layer: number, y: number, worn: number): number {
        const { seedX: x, seedZ: z, size, column } = this, block = blockAt(x, y, z, layer);
        // Now and then a block has broken out.
        const own = byte(block, 3) < 0.1 ? -20 : 9 * swing(byte(block, 2));
        const rough = swing(noiseAt(x + y * 0.83, z - y * 0.71, 790, 0)) * 5 + swing(noiseAt(x - y * 1.3, z + y * 1.1, 470, 1)) * 3;
        return clamp(this.outs[layer] + own * this.rough + (rough - worn) * size, Math.max(0.5, this.round * size * 0.8), layer ? column.room : Math.max(0.5, this.turf - 1));
    }
    heightAt(layer: number, share: number): number {
        return this.tops[layer + 1] + (this.tops[layer] - this.tops[layer + 1]) * share;
    }
    /** Distance of the face at a height. */
    faceAt(y: number): number {
        let layer = 0;
        while (layer < this.outs.length - 1 && y < this.tops[layer + 1]) {
            layer++;
        }
        return this.outs[layer];
    }
    /** How far the layer below stands out in front of this one. */
    ledgeBelow(layer: number): number {
        return this.outs[layer + 1] - this.outs[layer];
    }
}
