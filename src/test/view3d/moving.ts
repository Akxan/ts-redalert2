import type { Figure } from '@/engine/view3d/model/Figure';
import type { AnimDef, ModelDef } from '@/engine/view3d/model/ModelPack';
import { Pose } from '@/engine/view3d/model/Pose';

export const FRAME = 1 / 60;
/** A model of nothing but parts. `parts`: name, parent, x of the pivot. */
export function createDef(parts: [name: string, parent?: number, x?: number][], anims: Record<string, AnimDef> = {}): ModelDef {
    return { kind: 'vehicle', range: [0, 0], bounds: [-50, 0, -50, 50, 50, 50], parts: parts.map(([name, parent = -1, x = 0]) => ({ name, parent, pivot: [x, 0, 0] })), anims } as ModelDef;
}
/** Where a point of a part has gone to, seen from its pivot. */
export function look(pose: Pose, part: number, x: number, y: number, z: number): [x: number, y: number, z: number] {
    const m = pose.matrices, i = part * 12;
    return [0, 4, 8].map((row) => m[i + row] * x + m[i + row + 1] * y + m[i + row + 2] * z) as [number, number, number];
}
/** A figure that only stands somewhere. Radians: to the left, nose up, right side down. */
export function stand(figure: { turn?: object }, yaw: number, climb = 0, bank = 0): Figure {
    const turn = (x: number, y: number, z: number, angle: number) => ({ x: x * Math.sin(angle / 2), y: y * Math.sin(angle / 2), z: z * Math.sin(angle / 2), w: Math.cos(angle / 2) });
    const times = (a: ReturnType<typeof turn>, b: ReturnType<typeof turn>) => ({
        x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    });
    figure.turn = times(times(turn(0, 1, 0, yaw), turn(0, 0, 1, climb)), turn(1, 0, 0, bank));
    return figure as Figure;
}
export { Pose };
