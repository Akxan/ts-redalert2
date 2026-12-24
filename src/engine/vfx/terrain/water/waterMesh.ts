import * as THREE from "three";
import type { GroundModel } from "../../core/GroundModel";
import { Loose } from "@/game/breach/GroundPlan";
import { SHORE_SAMPLES, type ShoreBox, type ShoreField } from "./ShoreField";
const TILE = 256;
/** Tiles along one side of a piece of the mesh. */
const CHUNK = 48;
/** Tiles that show water, and tiles that the lining of the bank can reach. */
export interface WaterTiles {
    water: number[];
    bank: number[];
}
/**
 * @param reach World units on land and on the water that belong to the bank
 * @param box Cells to look at, all of them if it is missing
 */
export function findTiles(ground: GroundModel, field: ShoreField, reach: { land: number; water: number }, box: ShoreBox = field): WaterTiles {
    const water: number[] = [];
    const bank: number[] = [];
    const stride = field.columns * SHORE_SAMPLES;
    for (let row = box.top - field.top; row < box.top - field.top + box.rows; row++) {
        for (let column = box.left - field.left; column < box.left - field.left + box.columns; column++) {
            const index = field.left + column + (field.top + row) * ground.width;
            // Broken rock in the water has a slope of its own, on which no water lies.
            if (!ground.contains(index) || ground.looseOf(index) !== Loose.None) {
                continue;
            }
            // The samples next to the tile count too: between them the distance runs across its border.
            let lowest = Infinity;
            let highest = -Infinity;
            for (let y = Math.max(0, row * SHORE_SAMPLES - 1); y <= Math.min(field.rows * SHORE_SAMPLES - 1, (row + 1) * SHORE_SAMPLES); y++) {
                for (let x = Math.max(0, column * SHORE_SAMPLES - 1); x <= Math.min(stride - 1, (column + 1) * SHORE_SAMPLES); x++) {
                    lowest = Math.min(lowest, field.distance[x + y * stride]);
                    highest = Math.max(highest, field.distance[x + y * stride]);
                }
            }
            if (highest > 0) {
                water.push(index);
            }
            if (highest > -reach.land && lowest < reach.water) {
                bank.push(index);
            }
        }
    }
    return { water, bank };
}
/** Meshes for a list of tiles, one per part of the map so that the ones out of sight are left out. */
export function createMeshes(ground: GroundModel, tiles: readonly number[], material: THREE.Material, renderOrder: number): THREE.Mesh[] {
    const chunks = new Map<number, number[]>();
    for (const index of tiles) {
        const key = Math.floor((index % ground.width) / CHUNK) + Math.floor(index / ground.width / CHUNK) * 4096;
        const chunk = chunks.get(key);
        if (chunk) {
            chunk.push(index);
        }
        else {
            chunks.set(key, [index]);
        }
    }
    return [...chunks.values()].map((chunk) => {
        const mesh = new THREE.Mesh(createGeometry(ground, chunk), material);
        mesh.renderOrder = renderOrder;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        return mesh;
    });
}
function createGeometry(ground: GroundModel, tiles: number[]): THREE.BufferGeometry {
    const positions: number[] = [];
    const indices: number[] = [];
    const heights = [0, 0, 0, 0];
    for (const index of tiles) {
        ground.corners(index, heights);
        const [near, back, right, front] = heights;
        const x = (index % ground.width) * TILE;
        const z = Math.floor(index / ground.width) * TILE;
        const first = positions.length / 3;
        positions.push(x, near, z + TILE, x + TILE, front, z + TILE, x, back, z, x + TILE, right, z);
        indices.push(first, first + 1, first + 2, first + 3, first + 2, first + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return geometry;
}
