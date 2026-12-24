import * as THREE from 'three';
import type { MeshWriter } from './MeshWriter';
import { byte, dice } from './rockNoise';
interface Body {
    points: Float32Array;
    faces: number[];
}
const bodies: Body[] = [];
/** A ball of triangles whose vertices are shared. */
function bodyOf(detail: number): Body {
    if (!bodies[detail]) {
        const ball = new THREE.IcosahedronGeometry(1, detail).getAttribute('position'), known = new Map<string, number>(), points: number[] = [], faces: number[] = [];
        for (let i = 0; i < ball.count; i++) {
            const at = [ball.getX(i), ball.getY(i), ball.getZ(i)], key = at.map((value) => Math.round(value * 1000)).join();
            if (!known.has(key)) {
                known.set(key, points.length / 3);
                points.push(...at);
            }
            faces.push(known.get(key)!);
        }
        bodies[detail] = { points: new Float32Array(points), faces };
    }
    return bodies[detail];
}
/** Sides at which a boulder has broken. */
const CUTS = 8;
/** A stone that has fallen from the wall: a ball from which flat pieces have come off. */
export function addBoulder(writer: MeshWriter, x: number, y: number, z: number, radius: number, seed: number, isFine: boolean, above: number, code: number): void {
    const { points, faces } = bodyOf(isFine ? 2 : 1), first = writer.count, cuts: [number, number, number, number][] = [];
    for (let i = 0; i < CUTS; i++) {
        const own = dice(seed & 0xffff, i + 1), up = byte(own, 0) * 1.7 - 0.7, turn = byte(own, 1) * Math.PI * 2, side = Math.sqrt(Math.max(0, 1 - up * up));
        cuts.push([Math.cos(turn) * side, up, Math.sin(turn) * side, 0.56 + 0.34 * byte(own, 2)]);
    }
    const long = 0.85 + 0.4 * byte(seed, 0), flat = 0.62 + 0.3 * byte(seed, 1), turn = byte(seed, 2) * Math.PI * 2, cos = Math.cos(turn), sin = Math.sin(turn);
    for (let i = 0; i < points.length; i += 3) {
        let px = points[i], py = points[i + 1], pz = points[i + 2];
        for (const [nx, ny, nz, far] of cuts) {
            const over = px * nx + py * ny + pz * nz - far;
            if (over > 0) {
                px -= nx * over;
                py -= ny * over;
                pz -= nz * over;
            }
        }
        const wide = px * long;
        const wy = y + py * radius * flat, wx = x + (wide * cos - pz * sin) * radius, wz = z + (wide * sin + pz * cos) * radius;
        writer.addRock(wx, wy, wz, x, z, radius, above + py * radius * flat, 100, code);
    }
    for (let i = 0; i < faces.length; i += 3) {
        writer.addTriangle(first + faces[i], first + faces[i + 1], first + faces[i + 2]);
    }
}
