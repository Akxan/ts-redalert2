import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { ramp, type BankTraits, type Trait } from './BankTraits';
import type { BankLine } from './bankLines';
/** A bank with less of an edge than this runs out flat. */
const LEAST_EDGE = 0.14;
/** World units that the wall goes down below the land, far enough to end below the lowest water. */
const DEPTH = 52;
/**
 * Cross-section of the bank from the land to the water, as pairs of points: way towards the water, height, and direction of the face.
 * A wall in a town carries a row of kerb stones, an edge of earth begins where the meadow ends.
 */
interface Face {
    from: readonly [number, number];
    to: readonly [number, number];
    out: number;
    up: number;
}
const WALL: readonly Face[] = [
    { from: [-26, -1.5], to: [-25, 8], out: -1, up: 0.1 },
    { from: [-25, 8], to: [0, 8], out: 0, up: 1 },
    { from: [0, 8], to: [0, -DEPTH], out: 1, up: 0 },
];
const EARTH: readonly Face[] = [
    { from: [-9, -3], to: [-8, -3], out: 0, up: 1 },
    { from: [-8, -3], to: [2, 0.5], out: 0.3, up: 1 },
    { from: [2, 0.5], to: [-4, -DEPTH], out: 1, up: 0.1 },
];
const trait: Trait = { edge: 0, gravel: 0, green: 0, town: 0 };
/**
 * Walls and edges of earth where the land breaks off to the water: `position`, `aNormal`, `aRun` (way along the bank, 0..3 over
 * the three faces, share of a town, height above the land). Nothing for a map without them.
 */
export function createEdgeGeometry(lines: readonly BankLine[], traits: BankTraits, ground: GroundModel): THREE.BufferGeometry | undefined {
    const positions: number[] = [], normals: number[] = [], runs: number[] = [], indices: number[] = [];
    const between = (a: number, b: number, share: number) => a + (b - a) * share;
    for (const { count, points, normals: outs, ways } of lines) {
        const edges = new Float32Array(count), towns = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            const x = points[i * 2] - outs[i * 2] * 24, z = points[i * 2 + 1] - outs[i * 2 + 1] * 24;
            traits.at(x, z, trait);
            // The line goes on outside the map, where there is no land that could break off.
            edges[i] = ground.indexAt(x, z) < 0 ? 0 : trait.edge;
            towns[i] = ramp(trait.town, 0.4, 0.6);
        }
        let last = -1;
        for (let i = 0; i < count; i++) {
            if (Math.max(edges[Math.max(0, i - 1)], edges[i], edges[Math.min(count - 1, i + 1)]) < LEAST_EDGE) {
                last = -1;
                continue;
            }
            const x = points[i * 2], z = points[i * 2 + 1], nx = outs[i * 2], nz = outs[i * 2 + 1], town = towns[i], share = ramp(edges[i], LEAST_EDGE, 0.5);
            const level = ground.mapY(x - nx * 6, z - nz * 6), first = positions.length / 3;
            WALL.forEach((wall, face) => {
                const earth = EARTH[face];
                [[wall.from, earth.from], [wall.to, earth.to]].forEach(([one, other], end) => {
                    const height = between(other[1], one[1], town), isTop = face * 2 + end > 0 && face * 2 + end < 5;
                    // Where the edge begins and ends it sinks into the ground, deeper than the water that stands there.
                    const out = between(other[0], one[0], town) - (1 - share) * 6, up = isTop ? height * share - 10 * (1 - share) : height;
                    positions.push(x + nx * out, level + up, z + nz * out);
                    const turned = between(earth.out, wall.out, town), risen = between(earth.up, wall.up, town), length = Math.hypot(turned, risen);
                    normals.push(nx * turned / length, risen / length, nz * turned / length);
                    runs.push(ways[i], face + end, town, up);
                });
            });
            if (last >= 0) {
                for (let face = 0; face < WALL.length; face++) {
                    const a = last + face * 2, b = first + face * 2;
                    // The water lies on the left when one follows the line.
                    indices.push(a, b + 1, a + 1, a, b, b + 1);
                }
            }
            last = first;
        }
    }
    if (!indices.length) {
        return undefined;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aNormal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('aRun', new THREE.Float32BufferAttribute(runs, 4));
    geometry.setIndex(indices);
    return geometry;
}
