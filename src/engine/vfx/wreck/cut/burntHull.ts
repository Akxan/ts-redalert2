import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { VoxelCloud } from "./VoxelCloud";
import { drawCloud, getGameView } from "./voxelView";
const { ink, smoke, earth } = INK;
const CHAR = [ink[0], ink[1], smoke[0], smoke[1], smoke[2], smoke[3], smoke[4]];
const RUST = [ink[0], smoke[0], earth[0], earth[0], earth[1], earth[1], earth[2]];
/**
 * What a fire leaves of a vehicle: the lower part of its hull, open at the top, with burnt innards.
 * Drawn in the colours of the master palette.
 * @param turret Still sits on the hull
 * @param getBrightness 0 to 1 for a colour of the model, so that wheels and panels stay visible
 */
export function drawBurntHull(hull: VoxelCloud, turret: VoxelCloud | undefined, direction: number, random: VfxRandom,
    getBrightness: (color: number) => number): IndexedCanvas {
    const noise = createNoise(random);
    const { min, max } = hull.getBounds();
    const height = max[2] - min[2];
    const limitAt = (x: number, y: number) => min[2] + Math.max(3, height * (0.24 + 0.6 * noise(x * 0.13 + 40, y * 0.13 + 40)));
    const kept: number[] = [];
    for (let i = 0; i < hull.count; i++) {
        if (hull.positions[i * 3 + 2] <= limitAt(hull.positions[i * 3], hull.positions[i * 3 + 1])) {
            kept.push(i);
        }
    }
    const innards = createInnards(min, max, random);
    const remains = VoxelCloud.join(turret ? [hull.pick(kept), innards, turret] : [hull.pick(kept), innards]);
    const { positions, colors, wear } = remains;
    const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]] as const;
    return drawCloud(remains, getGameView(direction), (i, light, inside) => {
        const x = positions[i * 3];
        const y = positions[i * 3 + 1];
        const z = positions[i * 3 + 2];
        const isInnards = i >= kept.length && i < kept.length + innards.count;
        if (inside) {
            return z > limitAt(x, y) - 1.5 ? smoke[1] : z > min[2] + 2.5 ? smoke[0] : ink[0];
        }
        const rim = !isInnards && i < kept.length && z > limitAt(x, y) - 1.1 ? 1 : 0;
        const brightness = isInnards ? 0.25 : getBrightness(colors[i]);
        const ash = noise(x * 0.2 + 15, y * 0.2 + 60) > 0.58 ? 0.8 : 0;
        const tone = Math.round(light * 3.9 - 1.3 + brightness * 2.2 + rim + ash - wear[i] * 0.6);
        const ramp = noise(x * 0.11 + 90, y * 0.11 + z * 0.12) > 0.62 ? RUST : CHAR;
        return ramp[Math.min(ramp.length - 1, Math.max(0, tone))];
    }, center);
}
/** Engine, gearbox and other lumps that become visible when the top is gone. */
function createInnards(min: readonly number[], max: readonly number[], random: VfxRandom): VoxelCloud {
    const lengthX = max[0] - min[0];
    const lengthY = max[1] - min[1];
    const boxes = Array.from({ length: Math.max(1, Math.round((lengthX * lengthY) / 130)) }, () => {
        const width = random.int(3, 6);
        const depth = random.int(2, 5);
        return {
            x: random.range(min[0] + lengthX * 0.12, max[0] - lengthX * 0.12 - width),
            y: random.range(min[1] + lengthY * 0.2, max[1] - lengthY * 0.2 - depth),
            width, depth, height: random.int(2, 4),
        };
    });
    return VoxelCloud.join(boxes.map((box) => createBox(box.x, box.y, min[2] + 1, box.width, box.depth, box.height)));
}
function createBox(left: number, side: number, bottom: number, width: number, depth: number, height: number): VoxelCloud {
    const cloud = new VoxelCloud(width * depth * height);
    let i = 0;
    for (let z = 0; z < height; z++) {
        for (let y = 0; y < depth; y++) {
            for (let x = 0; x < width; x++) {
                const top = z === height - 1;
                const normal = top ? [0, 0, 1] : [x === 0 ? -1 : x === width - 1 ? 1 : 0, y === 0 ? -1 : y === depth - 1 ? 1 : 0, 0];
                cloud.positions.set([left + x, side + y, bottom + z], i * 3);
                cloud.normals.set(normal, i * 3);
                cloud.wear[i++] = top ? 0 : 1;
            }
        }
    }
    return cloud;
}
