import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { ClipDef } from '@/engine/view3d/model/ModelPack';
import { boxCorners, createModel, turnOutwards, type Box } from './pieceFixture';

/** Name, name of the parent, place of the joint relative to that of the parent, and a box relative to the joint. */
type Bone = [name: string, parent: string | undefined, pivot: [number, number, number], half: Box['half'], at: [number, number, number]];
const BONES: Bone[] = [
    ['hips', undefined, [0, 50, 0], [6, 5, 10], [0, 0, 0]],
    ['chest', 'hips', [0, 5, 0], [7, 15, 12], [0, 16, 0]],
    ['head', 'chest', [1, 32, 0], [6, 8, 6], [0, 8, 0]],
    ['armL', 'chest', [0, 23, -14], [3, 8, 3], [0, -8, 0]],
    ['armR', 'chest', [0, 23, 14], [3, 8, 3], [0, -8, 0]],
    ['foreL', 'armL', [0, -17, 0], [3, 8, 3], [0, -8, 0]],
    ['foreR', 'armR', [0, -17, 0], [3, 8, 3], [0, -8, 0]],
    ['weapon', 'foreR', [4, -14, 0], [15, 2, 1.5], [6, 0, 0]],
    ['thighL', 'hips', [0, 0, -7], [4, 12, 4], [0, -12, 0]],
    ['thighR', 'hips', [0, 0, 7], [4, 12, 4], [0, -12, 0]],
    ['shinL', 'thighL', [0, -24, 0], [3.5, 11.5, 3.5], [0, -11.5, 0]],
    ['shinR', 'thighR', [0, -24, 0], [3.5, 11.5, 3.5], [0, -11.5, 0]],
    ['footL', 'shinL', [0, -23, 0], [6, 2, 3], [3, -2, 0]],
    ['footR', 'shinR', [0, -23, 0], [6, 2, 3], [3, -2, 0]],
];
const DOLPHIN: Bone[] = [
    ['back', undefined, [0, 4, 0], [30, 14, 14], [0, 0, 0]],
    ['head', 'back', [33, 1, 0], [16, 10, 10], [16, 0, 0]],
    ['tail0', 'back', [-28, 0, 0], [13, 9, 9], [-13, 0, 0]],
    ['fluke', 'tail0', [-26, 0, 0], [8, 2, 28], [-8, 0, 0]],
];

function build(name: string, bones: readonly Bone[], bounds: LoadedModel['def']['bounds']): LoadedModel {
    const parts = bones.map(([part, parent, pivot]) => ({ name: part, parent: parent ? bones.findIndex(([other]) => other === parent) : -1, pivot }));
    // `createModel` takes the joint away again.
    const corners = bones.flatMap(([, , pivot, half, at]) => boxCorners({ half, at: [0, 1, 2].map((axis) => at[axis] + pivot[axis]) as [number, number, number] }));
    const model = turnOutwards(createModel(name, corners, parts, (triangle) => Math.floor(triangle / 12)));
    return { ...model, def: { ...model.def, bounds } };
}
/** Somebody who stands upright and looks along +x, with a gun in the right hand. 109 units high. */
export function createPerson(name: string): LoadedModel {
    const model = build(name, BONES, [-7, 0, -17, 25, 103, 17]);
    return { ...model, def: { ...model.def, kind: 'person' } };
}
/** It turns on its back and sinks when it dies. */
export function createDolphin(name = 'DLPH'): LoadedModel {
    const still = [0, 0, 0, 1], count = DOLPHIN.length;
    const clip: ClipDef = {
        seconds: 3, loop: false,
        frames: [0, 1, 2, 3, 4].map((i) => [0, -15 * i, 0, Math.sin((i / 8) * Math.PI), 0, 0, Math.cos((i / 8) * Math.PI), ...Array.from({ length: count - 1 }, () => still).flat()]),
    };
    const model = build(name, DOLPHIN, [-70, -10, -28, 65, 18, 28]);
    return { ...model, clip: (wanted) => (/Die/.test(wanted) ? clip : undefined), def: { ...model.def, kind: 'animal' } };
}
