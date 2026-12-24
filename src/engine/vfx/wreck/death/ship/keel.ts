import * as THREE from "three";
import type { HullShape } from "./HullShape";
/** Points from one side of the hull below the keel to the other. */
const ROUND = 6;
/** How deep a ship goes, compared with half its width. */
const DEPTH = 0.62;
/** How fast the bottom rises towards the bow and the stern. */
const BOW = 0.45;
const STERN = 0.8;
/**
 * The part of a ship that nobody sees as long as it swims, with a rudder and two screws.
 * The models of the match end at the water or are open below.
 */
export function createKeel({ slices, front, rear, half }: HullShape): THREE.BufferGeometry {
    const positions: number[] = [];
    const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) =>
        positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    const depth = half * DEPTH;
    const length = front - rear;
    const rings = slices.map(({ x, half: width }) => {
        const toBow = (x - rear) / length;
        const deep = depth * Math.min(1, Math.pow((1 - toBow) * 3.2, BOW), Math.pow(toBow * 3.5 + 0.12, STERN));
        // A little narrower than the hull above, or it would show through its sides.
        return Array.from({ length: ROUND + 1 }, (_, i) => {
            const angle = (i / ROUND) * Math.PI;
            const side = Math.cos(angle);
            return [x, -deep * Math.pow(Math.sin(angle), 0.6) + 1, Math.sign(side) * Math.pow(Math.abs(side), 0.75) * width * 0.94];
        });
    });
    for (let i = 0; i + 1 < rings.length; i++) {
        for (let j = 0; j < ROUND; j++) {
            quad(rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]);
        }
    }
    // Both ends close in a point.
    const close = (ring: number[][], x: number, isBow: boolean) => {
        for (let j = 0; j < ROUND; j++) {
            const tip = [x, -1, 0];
            positions.push(...(isBow ? [...ring[j], ...ring[j + 1], ...tip] : [...ring[j + 1], ...ring[j], ...tip]));
        }
    };
    close(rings[rings.length - 1], front - 3, true);
    close(rings[0], rear + 3, false);
    const box = (x: number, y: number, z: number, sizeX: number, sizeY: number, sizeZ: number) => {
        const shape = new THREE.BoxGeometry(sizeX, sizeY, sizeZ).toNonIndexed().translate(x, y, z);
        positions.push(...shape.getAttribute("position").array);
        shape.dispose();
    };
    const sternDepth = -depth * 0.62;
    box(rear + length * 0.03, sternDepth, 0, length * 0.05, depth * 0.7, 4);
    for (const side of [-1, 1]) {
        const z = side * half * 0.38;
        box(rear + length * 0.1, sternDepth, z, length * 0.1, 4, 4);
        box(rear + length * 0.055, sternDepth, z, 4, depth * 0.62, 7);
        box(rear + length * 0.055, sternDepth, z, 4, 7, depth * 0.62);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3));
    geometry.computeVertexNormals();
    return geometry;
}
