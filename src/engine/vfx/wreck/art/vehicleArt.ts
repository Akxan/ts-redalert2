import type { BodyType } from "../../core/BodyPool";
import type { SpriteRef } from "../../core/SpriteBank";
import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import { VfxRandom } from "../../core/VfxRandom";
import { drawBurntHull } from "../cut/burntHull";
import type { GameShades } from "../cut/GameShades";
import { drawFlatViews, shatterImage } from "../cut/imageCut";
import type { VoxelCloud } from "../cut/VoxelCloud";
import { drawCloud, getCenter, getGameView, getTumbleViews } from "../cut/voxelView";
import type { Steps } from "./ArtCache";
import type { ImageFile } from "./ArtSource";
import type { AtlasShare } from "./AtlasShare";
const CHUNK_VIEWS = 4;
/** Sides from which a flying turret is drawn. */
export const TURRET_VIEWS = 16;
export const HULL_SIDES = 8;
const VOXELS_PER_CHUNK = 230;
/** Voxels from one rib of a hull to the next. */
const RIB_DISTANCE = 6;
/** Pieces of a drawn vehicle are about this wide. */
const IMAGE_CHUNK = 11;
/** Makes flying bodies from cut chunks, one of them with a trail of fire. */
type BodyFactory = (sprite: SpriteRef) => { cold: BodyType; burning: BodyType };
interface VehicleModel {
    hull: VoxelCloud;
    /** With its barrel, turned to the front. */
    turret?: VoxelCloud;
}
/** A turret or the gun of a building, for flying off in one piece. Lengths are voxels, which are screen pixels. */
export interface TurretArt {
    /** The frames show it from all sides, anticlockwise from `direction` 0. */
    views: SpriteRef;
    /** Height of its middle in the space of the model. */
    middle: number;
    halfHeight: number;
}
/** Pictures cut out of one type of vehicle. Lengths are voxels. */
export interface VehicleArt {
    /** One variant per chunk, in the palette of the vehicle. */
    cold: BodyType;
    burning: BodyType;
    /** Where each chunk belongs: to the front, to the left, up. */
    centers: readonly (readonly [number, number, number])[];
    /** The chunks from this number on belong to the turret. */
    turretChunks: number;
    turret?: TurretArt;
    /** Point on the ground below the middle of the hull. */
    middle: readonly [number, number, number];
    length: number;
    height: number;
    /** Burnt remains in colours of the "master" row, seen from `HULL_SIDES` sides. None for drawn vehicles. */
    cutHull(side: number, hasTurret: boolean): Steps<SpriteRef>;
}
export function* cutVehicle(name: string, { hull, turret }: VehicleModel, shades: GameShades, share: AtlasShare,
    createBodies: BodyFactory): Steps<VehicleArt> {
    const random = VfxRandom.fromName(name);
    const hullChunks = hull.shatter(clamp(Math.round(hull.count / VOXELS_PER_CHUNK), 4, 12), random);
    yield;
    const turretChunks = turret?.shatter(clamp(Math.round(turret.count / VOXELS_PER_CHUNK), 2, 3), random) ?? [];
    const pieces = [...hullChunks, ...turretChunks];
    const paintBack = createBackPainter(random, shades);
    const getSoot = createSoot(random);
    const images: IndexedCanvas[] = [];
    for (const piece of pieces) {
        yield;
        images.push(...getTumbleViews(piece, CHUNK_VIEWS).map((view) => drawCloud(piece, view, (i, light, inside) =>
            inside ? paintBack(piece, i, light) : shades.shade(piece.colors[i], light, Math.max(piece.wear[i], getSoot(piece, i))))));
    }
    const chunks = share.store("wreck.chunks:" + name, images, CHUNK_VIEWS);
    if (!chunks) {
        return undefined;
    }
    const turretArt = turret && (yield* cutTurret(name, turret, shades, share));
    const { min, max } = hull.getBounds();
    return {
        ...createBodies(chunks), centers: pieces.map(getCenter), turretChunks: hullChunks.length,
        turret: turretArt, middle: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]], length: max[0] - min[0], height: max[2] - min[2],
        *cutHull(side, hasTurret) {
            const image = drawBurntHull(hull, hasTurret ? turret : undefined, (side * 360) / HULL_SIDES, VfxRandom.fromName(name),
                (color) => shades.getBrightness(color));
            return share.store(`wreck.hull:${name}:${side}:${hasTurret}`, [image]);
        },
    };
}
export function* cutTurret(name: string, turret: VoxelCloud, shades: GameShades, share: AtlasShare): Steps<TurretArt> {
    const images: IndexedCanvas[] = [];
    for (let i = 0; i < TURRET_VIEWS; i++) {
        yield;
        images.push(drawCloud(turret, getGameView((i * 360) / TURRET_VIEWS), (voxel, light, inside) =>
            shades.shade(turret.colors[voxel], light, inside ? 0.9 : 0.35)));
    }
    const views = share.store("wreck.turret:" + name, images);
    const { min, max } = turret.getBounds();
    return views && { views, middle: (min[2] + max[2]) / 2, halfHeight: (max[2] - min[2]) / 2 };
}
/** For the few vehicles that are images instead of voxel models. */
export function cutImageVehicle(name: string, file: ImageFile, shades: GameShades, share: AtlasShare,
    createBodies: BodyFactory): VehicleArt | undefined {
    const image = file.getImage(0);
    const pieces = shatterImage(image, IMAGE_CHUNK, VfxRandom.fromName(name), (color) => shades.shade(color, 0.45, 0.6));
    const chunks = share.store("wreck.chunks:" + name, pieces.flatMap((piece) =>
        drawFlatViews(piece.canvas, CHUNK_VIEWS, 2, shades.getMetal(0))), CHUNK_VIEWS);
    return chunks && {
        ...createBodies(chunks),
        centers: pieces.map((piece) => [0, image.width / 2 - piece.x, image.height - piece.y]),
        turretChunks: pieces.length, middle: [0, 0, 0], length: image.width, height: image.height,
        *cutHull() {
            return undefined;
        },
    };
}
/** The fire blackens most of the paint. That also tells scrap from units that still fight. */
function createSoot(random: VfxRandom): (cloud: VoxelCloud, voxel: number) => number {
    const noise = createNoise(random);
    return ({ positions }, voxel) => {
        const dirt = noise(positions[voxel * 3] * 0.2 + 70, (positions[voxel * 3 + 1] + positions[voxel * 3 + 2]) * 0.2);
        return dirt < 0.3 ? 0 : dirt < 0.6 ? 0.34 : 0.67;
    };
}
/** The back of a plate is bare metal, stiffened by ribs and black with soot in places. */
function createBackPainter(random: VfxRandom, shades: GameShades): (cloud: VoxelCloud, voxel: number, light: number) => number {
    const noise = createNoise(random);
    const isRib = (place: number) => place - Math.floor(place / RIB_DISTANCE) * RIB_DISTANCE < 1;
    return ({ positions, normals }, voxel, light) => {
        const x = positions[voxel * 3];
        const y = positions[voxel * 3 + 1];
        const z = positions[voxel * 3 + 2];
        const isWall = Math.abs(normals[voxel * 3 + 1]) > Math.abs(normals[voxel * 3 + 2]);
        const soot = noise(x * 0.17 + 30, (y + z) * 0.17);
        return shades.getMetal(light * 1.1 + (isRib(x) || isRib(isWall ? z : y) ? 1.3 : 0) - (soot > 0.55 ? 1 : 0));
    };
}
function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}
