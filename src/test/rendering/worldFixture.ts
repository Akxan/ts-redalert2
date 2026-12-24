import * as THREE from 'three';
import { Palette } from '../../data/Palette';
import { ShpFile } from '../../data/ShpFile';
import { ShpImage } from '../../data/ShpImage';
import { Color } from '../../util/Color';
import { TileCollection } from '../../game/map/TileCollection';
import { TerrainType } from '../../engine/type/TerrainType';

/** Everything the world renderer reads from the player's files, drawn by code. */
export type Random = () => number;
export function seeded(seed: number): Random {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const TILE_WIDTH = 60, TILE_HEIGHT = 30;
type Rgb = [number, number, number];
function ramp(stops: Rgb[], count: number): Color[] {
    return Array.from({ length: count }, (_, i) => {
        const position = (i / Math.max(1, count - 1)) * (stops.length - 1);
        const index = Math.min(stops.length - 2, Math.floor(position));
        const f = position - index;
        const mix = (channel: number) => Math.round(stops[index][channel] * (1 - f) + stops[index + 1][channel] * f);
        return new Color(mix(0), mix(1), mix(2));
    });
}
/** 0 transparent, 16-31 house colour, then ramps of 32: earth, grass, steel, fire, water, sand, grey. */
export function createPalette(house: Rgb = [200, 40, 30]): Palette {
    const grey = ramp([[8, 8, 8], [250, 250, 250]], 16);
    const colors = [
        ...grey,
        ...ramp([[house[0], house[1], house[2]], [house[0] >> 3, house[1] >> 3, house[2] >> 3]], 16),
        ...ramp([[36, 23, 12], [141, 102, 41], [220, 191, 125]], 32),
        ...ramp([[21, 26, 14], [57, 71, 31], [127, 150, 64]], 32),
        ...ramp([[46, 58, 68], [102, 118, 127], [232, 239, 233]], 32),
        ...ramp([[58, 13, 5], [243, 121, 15], [255, 251, 224]], 32),
        ...ramp([[7, 20, 43], [47, 118, 189], [169, 222, 247]], 32),
        ...ramp([[64, 41, 15], [185, 143, 71], [219, 232, 238]], 32),
        ...ramp([[18, 17, 15], [119, 114, 106], [203, 199, 189]], 32),
    ].slice(0, 256);
    while (colors.length < 256) {
        colors.push(new Color(0, 0, 0));
    }
    return new Palette({ colors });
}
const EARTH = 32, GRASS = 64, STEEL = 96, ROCK = 224;

interface FakeTmpImage {
    x: number;
    y: number;
    extraX: number;
    extraY: number;
    extraWidth: number;
    extraHeight: number;
    hasExtraData: boolean;
    tileData: Uint8Array;
    extraData?: Uint8Array;
    height: number;
    terrainType: number;
    rampType: number;
    radarLeft: THREE.Color;
}
function drawDiamond(random: Random, base: number): Uint8Array {
    const data = new Uint8Array((TILE_WIDTH * TILE_HEIGHT) / 2);
    for (let i = 0; i < data.length; i++) {
        data[i] = base + Math.floor(10 + random() * 6);
    }
    return data;
}
/** Tall pictures reach above and to the left of their cell, like cliff faces in retail tile sets. */
function createTileImage(random: Random, base: number, tall: number, left: number, rampType: number): FakeTmpImage {
    const image: FakeTmpImage = {
        x: 0, y: 0, extraX: -left, extraY: -tall, extraWidth: 0, extraHeight: 0, hasExtraData: tall > 0,
        tileData: drawDiamond(random, base), height: 0, terrainType: TerrainType.Default, rampType,
        radarLeft: new THREE.Color(0.4, 0.4, 0.3),
    };
    if (tall > 0) {
        image.extraWidth = TILE_WIDTH + left;
        image.extraHeight = tall + TILE_HEIGHT / 2;
        image.extraData = new Uint8Array(image.extraWidth * image.extraHeight);
        for (let y = 0; y < image.extraHeight; y++) {
            for (let x = 0; x < image.extraWidth; x++) {
                const jagged = 6 + Math.floor(8 * Math.abs(Math.sin(x * 0.4)));
                if (y >= jagged && random() > 0.08) {
                    image.extraData[y * image.extraWidth + x] = ROCK + 5 + ((x >> 2) % 5) * 3 + Math.floor(random() * 4);
                }
            }
        }
    }
    return image;
}
export class FakeTileSets {
    readonly files: Array<{ images: FakeTmpImage[]; blockWidth: number; blockHeight: number }> = [];
    constructor(random: Random) {
        const add = (image: FakeTmpImage) => this.files.push({ images: [image], blockWidth: TILE_WIDTH, blockHeight: TILE_HEIGHT });
        for (let i = 0; i < 24; i++) {
            add(createTileImage(random, i < 14 ? GRASS : EARTH, 0, 0, 0));
        }
        for (let i = 0; i < 8; i++) {
            add(createTileImage(random, EARTH, 15, 0, 1 + (i % 4)));
        }
        for (let i = 0; i < 8; i++) {
            add(createTileImage(random, GRASS, 45 + 15 * (i % 4), i % 2 ? 30 : 0, 0));
        }
    }
    getTile(tileNum: number) {
        const file = this.files[tileNum];
        return file && { getTmpFile: () => file, getAnimation: () => undefined as undefined };
    }
    getTileImage(tileNum: number) {
        return this.files[tileNum].images[0];
    }
    isCliffTile() {
        return false;
    }
    isHighBridgeBoundaryTile() {
        return false;
    }
}
export type Relief = 'natural' | 'rough';
/** Same cell order as MapFile.readTiles. 'rough' puts many cells of equal view depth over each other. */
export function createTiles(width: number, height: number, tileSets: FakeTileSets, random: Random, relief: Relief): TileCollection {
    const plateaus = Array.from({ length: Math.ceil((width * height) / 260) }, () => ({
        x: random() * 2 * width, y: random() * 2 * height, r: 4 + random() * 9, z: random() < 0.6 ? 4 : 8,
    }));
    const levelAt = (dx: number, dy: number) => {
        let level = 0;
        for (const p of plateaus) {
            if ((dx - p.x) ** 2 + (dy - p.y) ** 2 < p.r * p.r) {
                level = Math.max(level, p.z);
            }
        }
        return level;
    };
    const tiles = [];
    for (let row = 0; row < height; row++) {
        for (let dx = 0; dx <= 2 * width - 2; dx++) {
            const dy = 2 * row + (dx % 2);
            const rx = (dx + dy) / 2 + 1;
            const ry = dy - rx + width + 1;
            let z: number, tileNum: number;
            if (relief === 'rough') {
                z = [0, 0, 1, 3, 3, 4, 6, 7][Math.floor(random() * 8)];
                tileNum = Math.floor(random() * tileSets.files.length);
            }
            else {
                z = levelAt(dx, dy);
                const below = levelAt(dx, dy + 2);
                tileNum = below < z ? 32 + Math.floor(random() * 8) : Math.floor(random() * 24);
                if (below > z && z === 0 && random() < 0.3) {
                    tileNum = 24 + Math.floor(random() * 8);
                }
            }
            tiles.push({ rx, ry, dx, dy, z, tileNum, subTile: 0 });
        }
    }
    return new TileCollection(tiles as any, tileSets as any, { cliffBackImpassability: 0 } as any, () => 0);
}
export function createShp(width: number, height: number, frames: number, draw: (x: number, y: number, frame: number) => number, name: string): ShpFile {
    const file = new ShpFile();
    file.filename = name;
    for (let frame = 0; frame < frames; frame++) {
        const data = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                data[y * width + x] = draw(x, y, frame);
            }
        }
        file.addImage(new ShpImage(data, width, height, 0, 0));
    }
    return file;
}
const insideDiamond = (x: number, y: number) => Math.abs(x - 29.5) / 30 + Math.abs(y - 14.5) / 15 <= 1;
/** Frame 0 is clear, 15 black, the rest darkens toward shrouded neighbours. */
export function createShroudFile(): ShpFile {
    return createShp(TILE_WIDTH, TILE_HEIGHT, 47, (x, y, frame) => {
        if (!frame || !insideDiamond(x, y)) {
            return 0;
        }
        if (frame === 15) {
            return 1;
        }
        const u = (x / 60 + y / 30) - 0.5, v = (y / 30 - x / 60) + 0.5;
        let light = 1;
        if (frame < 32) {
            if (frame & 1 || frame >= 16) light = Math.min(light, v * 2.2);
            if (frame & 2 || frame >= 24) light = Math.min(light, (1 - u) * 2.2);
            if (frame & 4) light = Math.min(light, (1 - v) * 2.2);
            if (frame & 8) light = Math.min(light, u * 2.2);
        }
        else {
            light = Math.min(1, 0.5 + Math.abs(u - 0.5) + (frame % 5) * 0.08);
        }
        return Math.max(1, Math.min(128, Math.round(light * 126) + 1));
    }, 'shroud.shp');
}
/** Second half of the frames is the shadow, as in unit and terrain art. */
export function createSpriteFile(name: string, width: number, height: number, poses: number, random: Random, base = STEEL): ShpFile {
    const wobble = random() * 6;
    const body = (x: number, y: number, frame: number) => {
        const cx = width / 2 + Math.sin(frame + wobble) * width * 0.06;
        const half = (0.16 + 0.24 * Math.sin((y / height) * Math.PI)) * width;
        return y > height * 0.12 && y < height * 0.72 && Math.abs(x - cx) < half;
    };
    return createShp(width, height, poses * 2, (x, y, frame) => {
        if (frame < poses) {
            if (!body(x, y, frame)) {
                return 0;
            }
            return (x + y) % 9 < 3 ? 16 + ((x + y + frame) % 14) : base + 6 + ((x * 3 + y * 5 + frame) % 22);
        }
        const dx = (x - width * 0.6) / (width * 0.32), dy = (y - height * 0.66) / (height * 0.12);
        return dx * dx + dy * dy < 1 ? 1 : 0;
    }, name);
}
/** Stacked boxes with one normal per face, close to the size of a meshed voxel body. */
export function createVoxelGeometry(random: Random, boxes: number, size: THREE.Vector3): THREE.BufferGeometry {
    const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
    for (let i = 0; i < boxes; i++) {
        const box = new THREE.BoxGeometry(size.x * (0.3 + random() * 0.7), size.y * (0.3 + random() * 0.7), size.z * (0.2 + random() * 0.5), 2, 2, 1);
        box.translate((random() - 0.5) * size.x * 0.4, (random() - 0.5) * size.y * 0.4, size.z * random() * 0.5);
        const offset = positions.length / 3;
        const shade = (random() < 0.35 ? 16 + Math.floor(random() * 14) : STEEL + Math.floor(random() * 30)) / 255;
        positions.push(...box.getAttribute('position').array);
        normals.push(...box.getAttribute('normal').array);
        for (let j = 0; j < box.getAttribute('position').count; j++) {
            colors.push(shade, 0, 0);
        }
        indices.push(...Array.from(box.index!.array, (index) => index + offset));
        box.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
    geometry.computeBoundingBox();
    return geometry;
}
export function createVoxelFile(random: Random, boxes: number) {
    const section = (name: string, size: THREE.Vector3, count: number, height: number) => ({
        name,
        transfMatrix: new THREE.Matrix4().makeTranslation(0, 0, height),
        geometry: createVoxelGeometry(random, count, size),
    });
    return {
        sections: [
            section('body', new THREE.Vector3(34, 20, 9), boxes, 2),
            section('turret', new THREE.Vector3(16, 14, 7), Math.ceil(boxes / 2), 10),
        ],
    };
}
