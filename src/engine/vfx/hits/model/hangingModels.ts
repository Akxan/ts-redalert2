import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { RAMP_START, type RampName } from "@/engine/view3d/model/MasterPalette";
import { MaterialKind, POSITION_STEP, Surface, SURFACE_SHIFT } from "@/engine/view3d/model/ModelPack";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Area, MarkPicture } from "./MarkPicture";
/** World units: a piece of a cable, and a curtain. */
const CABLE = { length: 24, radius: 1.5 };
const CURTAIN = { width: 30, length: 54, fold: 3.2 };
/** Of a curtain on the way of its lower edge in the wind, 255 = like a flag. */
const FLUTTER = 90;
/** Colours that curtains have. */
const CLOTHS: readonly RampName[] = ["cream", "teal", "terracotta"];
const RUBBER = Surface.Rubber << SURFACE_SHIFT | MaterialKind.None, FABRIC = Surface.Cloth << SURFACE_SHIFT | MaterialKind.None, COPPER = MaterialKind.Metal;
/** Rows of points from top to bottom, a sheet between them. */
interface Sheet {
    readonly rows: readonly (readonly THREE.Vector3[])[];
    readonly area: Area;
    readonly kind: number;
    /** 0 to 255, how far the wind moves its lower edge. */
    readonly sway?: number;
    /** One sees both of its sides. */
    readonly isOpen?: boolean;
}
/** What only hangs and never lies around: pieces of a cable, the last one with its bare wires. They hang from their origin. */
export function createCable(picture: MarkPicture, random: VfxRandom): { piece: LoadedModel; end: LoadedModel } {
    const rubber = findArea(picture, "asphalt"), copper = findArea(picture, "copper"), { length, radius } = CABLE;
    const wires = Array.from({ length: 4 }, (): Sheet => {
        const aside = random.spread(3), out = random.spread(3), long = length * random.range(0.45, 0.8);
        return { rows: tube(0.45, [0, -length * 0.5, 0], [aside * 0.5, -length * 0.5 - long * 0.6, out * 0.5], [aside, -length * 0.5 - long, out]), area: copper, kind: COPPER };
    });
    return {
        piece: buildModel("HITS_CABLE", picture, [{ rows: tube(radius, [0, 0, 0], [0.7, -length * 0.5, -0.5], [0, -length, 0]), area: rubber, kind: RUBBER }]),
        end: buildModel("HITS_CABLE_END", picture, [{ rows: tube(radius, [0, 0, 0], [0, -length * 0.55, 0]), area: rubber, kind: RUBBER }, ...wires]),
    };
}
/** Torn curtains in several colours. They hang from the middle of their upper edge, seen along the z axis. */
export function createCurtains(picture: MarkPicture, random: VfxRandom): LoadedModel[] {
    const { width, length, fold } = CURTAIN, columns = 9, steps = 6;
    return CLOTHS.map((ramp, number) => {
        // The rags of the lower edge.
        const ends = Array.from({ length: columns }, () => random.range(0.72, 1.05));
        const rows = Array.from({ length: steps }, (_, step) => ends.map((end, column) => {
            const down = step / (steps - 1), across = column / (columns - 1) - 0.5;
            return new THREE.Vector3(across * width * (1 - 0.12 * down), -down * length * (1 + (end - 1) * down), Math.sin(column * 2.1 + number) * fold * (0.4 + 0.6 * down));
        }));
        return buildModel(`HITS_CURTAIN${number}`, picture, [{ rows, area: findArea(picture, ramp), kind: FABRIC, sway: FLUTTER, isOpen: true }]);
    });
}
function findArea(picture: MarkPicture, ramp: RampName): Area {
    return picture.findPaint(RAMP_START[ramp]);
}
/** Four sides along a line, closed at its end. */
function tube(radius: number, ...line: readonly (readonly [number, number, number])[]): THREE.Vector3[][] {
    const rows = line.map(([x, y, z]) => Array.from({ length: 5 }, (_, i) => new THREE.Vector3(x + Math.cos(i * Math.PI / 2) * radius, y, z + Math.sin(i * Math.PI / 2) * radius)));
    const [x, y, z] = line[line.length - 1];
    return [...rows, rows[0].map(() => new THREE.Vector3(x, y, z))];
}
function buildModel(name: string, { texture }: MarkPicture, sheets: readonly Sheet[]): LoadedModel {
    const places: number[] = [], normals: number[] = [], texels: number[] = [], marks: number[] = [], indices: number[] = [], n = new THREE.Vector3(), side = new THREE.Vector3(), box = new THREE.Box3();
    for (const { rows, area, kind, sway = 0, isOpen } of sheets) {
        for (let row = 1; row < rows.length; row++) {
            for (let column = 1; column < rows[row].length; column++) {
                const corners = [[row - 1, column - 1], [row, column - 1], [row, column], [row - 1, column]] as const, [a, b, c, d] = corners.map(([r, i]) => rows[r][i]);
                n.subVectors(c, a).cross(side.subVectors(d, b)).normalize();
                if (!Number.isFinite(n.x) || !n.lengthSq()) {
                    continue;
                }
                for (const way of isOpen ? [1, -1] : [-1]) {
                    const first = places.length / 4;
                    corners.forEach(([r, i]) => {
                        const { x, y, z } = rows[r][i];
                        box.expandByPoint(rows[r][i]);
                        places.push(Math.round(x / POSITION_STEP), Math.round(y / POSITION_STEP), Math.round(z / POSITION_STEP), 0);
                        normals.push(n.x * way * 127, n.y * way * 127, n.z * way * 127, 0);
                        texels.push(area.x + 0.5 + i / (rows[r].length - 1) * (area.width - 1), area.y + 0.5 + r / (rows.length - 1) * (area.height - 1));
                        marks.push(0, kind, Math.round(sway * (r / (rows.length - 1)) ** 1.5), 0);
                    });
                    indices.push(...(way > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((corner) => first + corner));
                }
            }
        }
    }
    const { min, max } = box, range: [number, number] = [0, indices.length], parts = new THREE.BufferAttribute(new Uint8Array(marks), 4);
    parts.gpuType = THREE.IntType;
    return {
        name, def: { kind: "prop", bounds: [min.x, min.y, min.z, max.x, max.y, max.z], parts: [{ name: "piece", parent: -1, pivot: [0, 0, 0] }], range }, tops: new Float32Array([max.y]), clip: () => undefined, range: () => range,
        source: {
            pack: { name, index: { version: 1, atlas: [texture.image.width, texture.image.height], vertices: places.length / 4, indices: indices.length, models: {} } }, picture: texture, index: new THREE.BufferAttribute(new Uint16Array(indices), 1),
            attributes: {
                position: new THREE.BufferAttribute(new Int16Array(places), 4), aPart: parts, aNormal: new THREE.BufferAttribute(new Int8Array(normals), 4, true), aTexel: new THREE.BufferAttribute(new Float32Array(texels), 2),
            },
        },
    };
}
