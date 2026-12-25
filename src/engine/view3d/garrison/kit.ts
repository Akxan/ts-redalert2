import * as THREE from 'three';
import type { LoadedModel, LoadedPack } from '../model/ModelLibrary';
import { GLOW_INDEX, RAMP_START } from '../model/MasterPalette';
import { MaterialKind, POSITION_STEP, type ModelDef, type PartDef, type Range } from '../model/ModelPack';
import { halve } from '../model/readPicture';
import { hash } from '../things/hash';
/** Length of the rows of bags and of the planks, and how high one row is. */
const BAGS_LENGTH = 36;
const PLANK_LENGTH = 40;
export const BAG_HEIGHT = 7;
/** Height of a banner that is not shortened. */
const BANNER_LENGTH = 44;
/** Height of the pole on the roof, and size of its flag. */
export const MAST_HEIGHT = 124;
const FLAG = { length: 84, height: 54 };
const WIDTH = 128;
const HEIGHT = 64;
/** Places in the picture: x, y, width, height. */
type Area = readonly [x: number, y: number, width: number, height: number];
const BACK: Area = [0, 0, 32, 20], FLOOR: Area = [0, 20, 32, 16], SIDE: Area = [32, 0, 16, 20], TOP: Area = [48, 0, 16, 16], GLASS: Area = [48, 16, 8, 8];
const BAG: Area = [0, 40, 12, 6], BAG_TOP: Area = [0, 46, 12, 6], BAG_END: Area = [12, 40, 6, 6], PLANK: Area = [0, 54, 24, 4], EDGE: Area = [0, 58, 24, 2];
const CURTAIN: Area = [32, 20, 12, 24], ALLIED: Area = [64, 0, 14, 22], SOVIET: Area = [80, 0, 14, 22], SOOT: Area = [96, 0, 32, 32], BLOOD: Area = [64, 24, 16, 28];
const GLOW: Area = [32, 46, 16, 16], SPOT: Area = [50, 46, 12, 8], MAST: Area = [57, 16, 2, 28], ALLIED_FLAG: Area = [80, 32, 24, 15], SOVIET_FLAG: Area = [104, 32, 24, 15];
/** A corner in the frame of a part: x points out of the wall, y up, and -z to the right of who looks at the wall. */
type Corner = readonly number[];
/** Pieces of a model that soldiers bring along, all with one picture. Vertices as they go to the graphics card. */
export class KitMesh {
    private readonly parts: PartDef[] = [];
    private readonly position: number[] = [];
    private readonly part: number[] = [];
    private readonly normal: number[] = [];
    private readonly texel: number[] = [];
    private readonly index: number[] = [];
    private facing = { nx: 1, nz: 0 };
    /** Moves, stretches and tilts what is drawn, within the frame of its part. */
    private readonly at = { x: 0, y: 0, z: 0, sizeX: 1, sizeY: 1, sizeZ: 1, cos: 1, sin: 0 };
    get count(): number {
        return this.index.length;
    }
    /**
     * Everything from now on belongs to a new part.
     * @param facing Unit vector out of the wall
     * @returns Its number
     */
    begin(name: string, x = 0, y = 0, z = 0, facing: Readonly<{ nx: number; nz: number }> = { nx: 1, nz: 0 }): number {
        this.facing = facing;
        this.fit();
        return this.parts.push({ name, parent: -1, pivot: [x, y, z].map((v) => Math.round(v / POSITION_STEP) * POSITION_STEP) as unknown as PartDef['pivot'] }) - 1;
    }
    fit(x = 0, y = 0, z = 0, sizeX = 1, sizeY = 1, sizeZ = 1, turnX = 0): this {
        Object.assign(this.at, { x, y, z, sizeX, sizeY, sizeZ, cos: Math.cos(turnX), sin: Math.sin(turnX) });
        return this;
    }
    /**
     * A flat piece. Corners as one sees them: lower left, lower right, upper right, and upper left if it has four.
     * @param sway 0..1 how far the lower and the upper edge follow the wind
     */
    quad(corners: readonly Corner[], area: Area, kind = MaterialKind.ByRamp, sway: readonly [low: number, high: number] = [0, 0]): void {
        this.draw(corners, area, kind, [sway[0], sway[0], sway[1], sway[1]]);
    }
    /** A piece of cloth. @param sway The same for its left and its right edge */
    strip(corners: readonly Corner[], area: Area, sway: readonly [left: number, right: number]): void {
        this.draw(corners, area, MaterialKind.ByRamp, [sway[0], sway[1], sway[1], sway[0]]);
    }
    /** All that was drawn, as a model. */
    finish(name: string, range: Range = [0, this.count], source = this.pack()): LoadedModel {
        const { parts } = this, bounds: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (let i = 0; i < this.part.length; i += 4) {
            for (let axis = 0; axis < 3; axis++) {
                const v = this.position[i + axis] * POSITION_STEP + parts[this.part[i]].pivot[axis];
                bounds[axis] = Math.min(bounds[axis], v);
                bounds[axis + 3] = Math.max(bounds[axis + 3], v);
            }
        }
        const def: ModelDef = { kind: 'prop', real: true, range, bounds, parts };
        return { name, def, tops: new Float32Array(parts.length), clip: () => undefined, range: () => def.range, source };
    }
    /** What several models may share. */
    pack(): LoadedPack {
        const parts = new THREE.BufferAttribute(new Uint8Array(this.part), 4), vertices = this.part.length / 4;
        parts.gpuType = THREE.IntType;
        return {
            pack: { name: 'garrison', index: { version: 1, atlas: [WIDTH, HEIGHT], vertices, indices: this.count, models: {} } },
            picture: getPicture(), index: new THREE.BufferAttribute(vertices > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1),
            attributes: {
                position: new THREE.BufferAttribute(new Float32Array(this.position), 4), aPart: parts,
                aNormal: new THREE.BufferAttribute(new Int8Array(this.normal), 4, true), aTexel: new THREE.BufferAttribute(new Uint16Array(this.texel), 2),
            },
        };
    }
    private draw(corners: readonly Corner[], [x, y, width, height]: Area, kind: MaterialKind, sway: readonly number[]): void {
        const { facing: { nx: outX, nz: outZ }, at } = this, first = this.position.length / 4, part = this.parts.length - 1;
        const places = corners.map(([px, py, pz]) => {
            const right = pz * at.sizeZ, up = py * at.sizeY, ox = at.x + px * at.sizeX, oz = at.z + up * at.sin + right * at.cos;
            return [ox * outX - oz * outZ, at.y + up * at.cos - right * at.sin, ox * outZ + oz * outX];
        });
        const [a, b] = places, d = places[places.length - 1];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, length = Math.hypot(nx, ny, nz) || 1;
        places.forEach(([px, py, pz], i) => {
            this.position.push(px / POSITION_STEP, py / POSITION_STEP, pz / POSITION_STEP, 0);
            this.part.push(part, kind, Math.round(sway[i] * 255), 0);
            this.normal.push(nx / length * 127, ny / length * 127, nz / length * 127, 0);
            this.texel.push(i === 0 || i === 3 ? x : x + width, i < 2 ? y + height : y);
        });
        for (let i = 2; i < corners.length; i++) {
            this.index.push(first, first + i - 1, first + i);
        }
    }
}
/** The dark room behind an opening. The part begins at its sill, and `x` is where the pane was. */
export function drawRoom(mesh: KitMesh, x: number, y: number, z: number, depth: number, height: number, width: number): void {
    const none = MaterialKind.None;
    mesh.fit(x, y, z, depth, height, width);
    mesh.quad([[-1, 0, 0.5], [-1, 0, -0.5], [-1, 1, -0.5], [-1, 1, 0.5]], BACK, none);
    mesh.quad([[0, 0, 0.5], [0, 0, -0.5], [-1, 0, -0.5], [-1, 0, 0.5]], FLOOR, none);
    mesh.quad([[-1, 1, 0.5], [-1, 1, -0.5], [0, 1, -0.5], [0, 1, 0.5]], TOP, none);
    mesh.quad([[0, 0, 0.5], [-1, 0, 0.5], [-1, 1, 0.5], [0, 1, 0.5]], SIDE, none);
    // The other wall is the same in a mirror: its picture begins at the window too.
    mesh.quad([[-1, 0, -0.5], [0, 0, -0.5], [0, 1, -0.5], [-1, 1, -0.5]], [SIDE[0] + SIDE[2], SIDE[1], -SIDE[2], SIDE[3]], none);
}
/** The same room in the light of a fire. */
export function drawGlow(mesh: KitMesh, x: number, y: number, z: number, depth: number, height: number, width: number): void {
    const none = MaterialKind.None;
    mesh.fit(x, y, z, depth, height, width);
    mesh.quad([[-0.98, 0.02, 0.49], [-0.98, 0.02, -0.49], [-0.98, 0.98, -0.49], [-0.98, 0.98, 0.49]], GLOW, none);
    mesh.quad([[0, 0.02, 0.49], [-0.98, 0.02, 0.49], [-0.98, 0.98, 0.49], [0, 0.98, 0.49]], GLOW, none);
    mesh.quad([[-0.98, 0.02, -0.49], [0, 0.02, -0.49], [0, 0.98, -0.49], [-0.98, 0.98, -0.49]], GLOW, none);
}
/** Splinters that stick in the frame: from which edge, where on it, how wide and how long, in shares of the window. */
export function drawShards(mesh: KitMesh, x: number, height: number, width: number): void {
    const add = (a: Corner, b: Corner, c: Corner) => mesh.quad([a, b, c].map(([along, up]) => [0, up, -along]), GLASS, MaterialKind.None);
    mesh.fit(x, 0, 0, 1, height, width);
    add([-0.5, 0], [-0.22, 0], [-0.5, 0.3]);
    add([-0.22, 0], [-0.06, 0], [-0.17, 0.12]);
    add([0.18, 0], [0.5, 0], [0.5, 0.17]);
    add([0.5, 0.17], [0.5, 0.42], [0.39, 0.22]);
    add([-0.5, 0.62], [-0.38, 0.8], [-0.5, 1]);
    add([-0.5, 1], [-0.3, 0.86], [-0.14, 1]);
    add([0.1, 1], [0.2, 0.9], [0.3, 1]);
    add([0.3, 1], [0.41, 0.74], [0.5, 1]);
}
/** What is left of a curtain hangs down from there. */
export function drawCurtain(mesh: KitMesh, x: number, y: number, z: number): void {
    mesh.fit(x, y, z).quad([[0, -22, 5.5], [0.6, -24, -5.5], [0, 0, -7], [0, 0, 7]], CURTAIN, MaterialKind.ByRamp, [0.09, 0]);
}
/** One or two rows of sandbags on a sill of this width. */
export function drawBags(mesh: KitMesh, rows: number, width: number): void {
    const size = width / BAGS_LENGTH * 0.98;
    mesh.fit(-4, 0, 0, 1, 1, size);
    drawBag(mesh, -9.2, 17.6, 1.2);
    drawBag(mesh, 9, 18.2, 0);
    if (rows > 1) {
        mesh.fit(-4.6, BAG_HEIGHT - 0.6, 0, 1, 1, size);
        drawBag(mesh, 0.8, 18, 0.6);
        drawBag(mesh, -13.6, 9.4, -0.6);
        drawBag(mesh, 14, 8.8, 0.9);
    }
}
/** A sandbag lies along the wall, thick in its middle and flat at its ends. @param out World units before its place */
function drawBag(mesh: KitMesh, along: number, length: number, out: number): void {
    // Its section from the lower front edge over the top to the back, and how much of it is left at the ends.
    const section = [[5.4, 0.2], [7, 3], [5.6, 6.2], [1, BAG_HEIGHT], [-5.4, 6]], ends = [[-0.5, 0.62], [-0.34, 1], [0.34, 1], [0.5, 0.62]];
    const spot = (ring: number, i: number) => {
        const [share, thick] = ends[ring], [x, y] = section[i], middle = BAG_HEIGHT * 0.42;
        return [out + x * (0.6 + 0.4 * thick), middle + (y - middle) * thick, -(along + share * length)];
    };
    for (let ring = 0; ring < 3; ring++) {
        const [x, y, width, height] = BAG, from = x + (ends[ring][0] + 0.5) * width, wide = (ends[ring + 1][0] - ends[ring][0]) * width;
        for (let i = 0; i < 4; i++) {
            const area: Area = i < 2 ? [from, y + height * (1 - (i + 1) / 2), wide, height / 2] : [from, BAG_TOP[1] + BAG_TOP[3] * (1 - (i - 1) / 2), wide, BAG_TOP[3] / 2];
            mesh.quad([spot(ring, i), spot(ring + 1, i), spot(ring + 1, i + 1), spot(ring, i + 1)], area);
        }
    }
    for (const ring of [0, 3]) {
        const face = [0, 1, 2, 3].map((i) => spot(ring, i)), order = ring ? [0, 3, 2, 1] : [3, 0, 1, 2];
        mesh.quad(order.map((i) => face[i]), BAG_END);
    }
}
/** A plank in front of a window, its middle at this height. @param tilt Radians */
export function drawPlank(mesh: KitMesh, height: number, length: number, tilt: number): void {
    const x = 1.7, y = 4.4, z = PLANK_LENGTH / 2;
    mesh.fit(2, height, 0, 1, 1, length / PLANK_LENGTH, tilt);
    mesh.quad([[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]], PLANK);
    mesh.quad([[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]], PLANK);
    mesh.quad([[x, y, z], [x, y, -z], [-x, y, -z], [-x, y, z]], EDGE);
    mesh.quad([[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]], EDGE);
    mesh.quad([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [PLANK[0], PLANK[1], 2, 4]);
    mesh.quad([[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]], [PLANK[0] + 20, PLANK[1], 2, 4]);
}
/** The colours of the owner, hung out below a sill that has so much wall below it. */
export function drawBanner(mesh: KitMesh, isSoviet: boolean, below: number): void {
    const area = isSoviet ? SOVIET : ALLIED;
    mesh.fit(0, -4, 0, 1, Math.min(1, below / BANNER_LENGTH));
    mesh.quad([[1.2, -44, 13.5], [1.2, -44, -13.5], [2.6, 0, -13.5], [2.6, 0, 13.5]], area, MaterialKind.ByRamp, [0.07, 0]);
    // One sees through between it and the wall from the side.
    mesh.quad([[1.2, -44, -13.5], [1.2, -44, 13.5], [2.6, 0, 13.5], [2.6, 0, -13.5]], area, MaterialKind.ByRamp, [0.07, 0]);
}
/** What a fire in the room leaves on the wall above the window. The part begins at the upper edge of the window. */
export function drawSoot(mesh: KitMesh, height: number, width: number): void {
    mesh.fit(0, 0, 0, 1, height, width).quad([[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]], SOOT, MaterialKind.None);
}
/** What runs down below the sill. */
export function drawBlood(mesh: KitMesh, height: number): void {
    mesh.fit(0, 0, 0, 1, height).quad([[0.7, -1, 14], [0.7, -1, -14], [0.7, 0, -14], [0.7, 0, 14]], BLOOD, MaterialKind.None);
}
/** Single things that move on their own. */
export interface KitProps {
    /** A flag on a pole, its foot at the origin. The cloth points along x. */
    readonly allied: LoadedModel;
    readonly soviet: LoadedModel;
    /** The spot that a torch throws on a wall, which looks along x. */
    readonly spot: LoadedModel;
}
let props: KitProps | undefined;
/** They are made once and stay. */
export function getKitProps(): KitProps {
    if (!props) {
        const mesh = new KitMesh();
        mesh.begin('mast');
        drawFlag(mesh, ALLIED_FLAG);
        const allied = mesh.count;
        drawFlag(mesh, SOVIET_FLAG);
        const soviet = mesh.count;
        mesh.quad([[0, -8, 12], [0, -8, -12], [0, 8, -12], [0, 8, 12]], SPOT, MaterialKind.None);
        const pack = mesh.pack();
        props = {
            allied: mesh.finish('GARRISON_ALLIED', [0, allied], pack), soviet: mesh.finish('GARRISON_SOVIET', [allied, soviet - allied], pack),
            spot: mesh.finish('GARRISON_SPOT', [soviet, mesh.count - soviet], pack),
        };
    }
    return props;
}
function drawFlag(mesh: KitMesh, area: Area): void {
    const r = 1.7, top = MAST_HEIGHT, sides = [[r, r], [r, -r], [-r, -r], [-r, r]];
    sides.forEach(([x, z], i) => {
        const [toX, toZ] = sides[(i + 1) % 4];
        mesh.quad([[x, 0, z], [toX, 0, toZ], [toX, top, toZ], [x, top, z]], MAST);
    });
    // The further from the pole, the more it hangs and the more it gives way to the wind.
    const strips = 4, at = (i: number) => ({ x: r + FLAG.length * i / strips, y: -7 * (i / strips) ** 2, sway: (i / strips) ** 1.3 * 0.62 }), high = top - 3, low = high - FLAG.height;
    for (let i = 0; i < strips; i++) {
        const a = at(i), b = at(i + 1), wide = area[2] / strips, front: Area = [area[0] + wide * i, area[1], wide, area[3]], back: Area = [front[0] + wide, front[1], -wide, front[3]];
        const flutter = (mirror: boolean) => mirror ? [b.sway, a.sway] as const : [a.sway, b.sway] as const;
        mesh.strip([[a.x, low + a.y, 0.2], [b.x, low + b.y, 0.2], [b.x, high + b.y, 0.2], [a.x, high + a.y, 0.2]], front, flutter(false));
        mesh.strip([[b.x, low + b.y, -0.2], [a.x, low + a.y, -0.2], [a.x, high + a.y, -0.2], [b.x, high + b.y, -0.2]], back, flutter(true));
    }
}
let picture: THREE.DataTexture | undefined;
function getPicture(): THREE.DataTexture {
    return picture ??= drawPicture();
}
/** The picture of all that, tone by tone: index of the palette, then how soon the weather gets there and how much sky is above it. */
function drawPicture(): THREE.DataTexture {
    const full = new Uint8Array(WIDTH * HEIGHT * 2);
    /** @param tone Gets the place in the area and a number by chance, and gives the index, 0 = nothing */
    const paint = ([left, top, width, height]: Area, open: number, tone: (x: number, y: number, chance: number) => number) => {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const at = ((top + y) * WIDTH + left + x) * 2, chance = hash(left + x, top + y, 3);
                full[at] = tone(x, y, chance);
                full[at + 1] = Math.floor(hash(left + x, top + y, 7) * 16) << 4 | open;
            }
        }
    };
    const { timber, wood, glass, sand, cloth, red, white, gold, orange } = RAMP_START;
    // Walls get less light the further they are from the window: dark plaster, then nothing but the dark.
    const dim = (light: number, chance: number) => [2, 9, 3, 10, 48, 48][Math.max(0, Math.min(5, Math.floor(light * 6 + chance * 0.9 - 0.2)))];
    paint(BACK, 0, (x, y, chance) => {
        const isDoor = x > 21 && x < 28 && y > 5, isPicture = x > 5 && x < 12 && y > 4 && y < 10;
        return isDoor ? (x === 22 || x === 27 || y === 6 ? timber : 1) : isPicture ? (x === 6 || x === 11 || y === 5 || y === 9 ? wood + 1 : 5) : dim(0.8 - Math.abs(y - 13) / 22 - Math.abs(x - 15.5) / 40, chance);
    });
    paint(FLOOR, 0, (x, y, chance) => x % 5 === 4 ? 9 : y > 9 ? timber + (chance > 0.7 ? 1 : 0) : y > 4 ? (chance > 0.4 ? timber : wood) : (chance > 0.6 ? wood : 9));
    paint(SIDE, 0, (x, y, chance) => dim(0.95 - x / 22 - Math.abs(y - 12) / 40, chance));
    paint(TOP, 0, (_x, y, chance) => dim(y / 26, chance));
    paint(GLASS, 0, (x, y) => (x + y) % 7 === 0 ? glass + 7 : (x + y) % 7 === 1 ? glass + 5 : glass + 2);
    paint(BAG, 12, (x, y, chance) => y === 5 ? sand + 1 : x === 0 || x === 11 ? sand + 1 : sand + (y < 2 ? 4 : 3) - (chance > 0.72 ? 1 : 0));
    paint(BAG_TOP, 15, (x, y, chance) => x === 0 || x === 11 ? sand + 2 : sand + (y === 2 && x % 2 ? 3 : 5) - (chance > 0.7 ? 1 : 0));
    paint(BAG_END, 10, (x, y, chance) => Math.hypot(x - 2.5, y - 2.5) < 1.2 ? sand + 1 : sand + 2 + (chance > 0.6 ? 1 : 0));
    paint(PLANK, 12, (x, y, chance) => (x === 2 || x === 21) && (y === 1 || y === 2) ? 5 : y === 3 ? timber + 2 : timber + 4 - (chance > 0.66 ? 1 : 0) + (y === 0 ? 1 : 0));
    paint(EDGE, 15, (_x, _y, chance) => timber + (chance > 0.5 ? 5 : 4));
    paint(CURTAIN, 2, (x, y, chance) => {
        const torn = 17 + 5 * hash(x >> 1, 1, 5);
        return y > torn ? 0 : y === 0 ? cloth + 2 : cloth + [6, 5, 3, 4, 6, 7, 5, 3, 4, 6, 5, 3][x] - (chance > 0.8 ? 1 : 0);
    });
    // Tones of the player: 16 is the brightest, 31 the darkest.
    const flag = (emblem: number, edge: number) => (x: number, y: number, chance: number) => {
        const isTorn = y > 19 && hash(x >> 1, 2, 9) > (22 - y) / 3;
        return isTorn ? 0 : isStar(x - 6.5, y - 8.5, 4.6) ? emblem : y < 1 || y === 18 ? edge : 20 + [0, 1, 2, 3, 2, 1, 0, 0, 1, 2, 3, 2, 1, 1][x] + (chance > 0.85 ? 1 : 0);
    };
    paint(ALLIED, 8, flag(white + 6, white + 4));
    paint(SOVIET, 8, flag(gold + 4, gold + 2));
    paint(SOOT, 15, (x, y, chance) => {
        // Thick above the window, then thinner and thinner, but never pointed: the smoke has spread along the wall.
        const height = (31 - y) / 31, across = Math.abs(x - 15.5) / (13.2 + 2.6 * Math.min(1, height * 2.5)), cloud = hash(x >> 2, y >> 2, 11) * 0.34 + hash(x >> 1, 6, 11) * 0.2;
        const thick = (1.32 - height * 1.12 - cloud) * (1 - across ** 5);
        return across > 1 || thick < chance * 0.62 + 0.1 ? 0 : thick > 0.78 ? (chance > 0.4 ? 9 : 2) : thick > 0.5 ? 10 : 11;
    });
    paint(BLOOD, 15, (x, y, chance) => {
        const run = hash(x, 4, 13), length = 5 + run * run * 23, wide = Math.abs(x - 7.5) < 5 + chance * 2;
        return y > length || !wide || (y > 3 && run < 0.35) ? 0 : y < 3 && chance > 0.3 ? red + 2 : y > length - 2 ? red + 1 : red + (chance > 0.6 ? 2 : 1);
    });
    // Hot and bright below, dark under the ceiling.
    paint(GLOW, 0, (x, y, chance) => {
        const heat = y / 15 * 0.9 + hash(x >> 1, 3, 17) * 0.35 + chance * 0.15 - 0.12;
        return heat > 0.95 ? GLOW_INDEX.flame : heat > 0.68 ? GLOW_INDEX.fire : heat > 0.45 ? orange + 3 : heat > 0.28 ? orange + 1 : orange;
    });
    paint(SPOT, 0, (x, y, chance) => {
        const way = Math.hypot((x - 5.5) / 6, (y - 3.5) / 4);
        return way < 0.45 ? GLOW_INDEX.hot : way < 0.75 ? (chance > 0.2 ? sand + 6 : wood + 4) : way < 1 && chance > 0.35 ? wood + 3 : 0;
    });
    paint(MAST, 15, (x, y, chance) => y < 1 ? gold + 4 : x ? 34 : chance > 0.8 ? 36 : 37);
    // The hoist is at its left edge.
    const cloths = (emblem: number, stripe: number) => (x: number, y: number, chance: number) => {
        const isTorn = x > 21 && hash(y, 2, 19) > (24 - x) / 3;
        return isTorn ? 0 : isStar(x - 11.5, y - 7.3, 5.2) ? emblem : x < 2 ? stripe : (y < 1 || y > 13) && stripe !== emblem ? stripe
            : 19 + [0, 0, 1, 2, 2, 1][x % 6] + (chance > 0.86 ? 1 : 0);
    };
    paint(ALLIED_FLAG, 12, cloths(white + 7, white + 6));
    paint(SOVIET_FLAG, 12, cloths(gold + 5, gold + 3));
    const picture = new THREE.DataTexture(full, WIDTH, HEIGHT, THREE.RGFormat, THREE.UnsignedByteType);
    picture.mipmaps = [{ data: full, width: WIDTH, height: HEIGHT }, { data: halve(full, WIDTH, HEIGHT) as Uint8Array<ArrayBuffer>, width: WIDTH >> 1, height: HEIGHT >> 1 }];
    picture.minFilter = THREE.NearestMipmapNearestFilter;
    picture.magFilter = THREE.NearestFilter;
    picture.generateMipmaps = false;
    picture.unpackAlignment = 1;
    picture.needsUpdate = true;
    picture.name = 'garrison';
    return picture;
}
/** A star with five points around the middle, one of them up. */
function isStar(x: number, y: number, size: number): boolean {
    const angle = Math.atan2(x, -y), turn = Math.PI * 2 / 5, part = Math.abs(((angle % turn) + turn * 1.5) % turn - turn / 2) / (turn / 2);
    return Math.hypot(x, y) < size * (0.42 + 0.58 * (1 - part));
}
