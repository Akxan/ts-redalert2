import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import type { FigureField } from '@/engine/view3d/model/FigureField';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { POSITION_STEP, type AnimDef, type ModelDef } from '@/engine/view3d/model/ModelPack';
import type { PieceSink } from '@/engine/view3d/things/site/PiecePen';
import { Sites } from '@/engine/view3d/things/site/Sites';
import { SideType } from '@/game/SideType';
import { BuildStatus } from '@/game/gameobject/Building';

/** A part that is a box: its size along the three axes, and the middle of its lower side. */
export interface BoxPart {
    name: string;
    size: [number, number, number];
    at: [number, number, number];
    parent?: number;
    rise?: number;
}
/** Colour of the palette that everything has. */
export const PAINT = 45;

/** A model that consists of boxes, as if it came from a pack. */
export function createModel(name: string, boxes: BoxPart[], foundation?: [number, number], anims?: Record<string, AnimDef>): LoadedModel {
    const position: number[] = [], part: number[] = [], index: number[] = [], places: [number, number, number][] = [];
    boxes.forEach(({ size: [dx, dy, dz], at, parent = -1 }, i) => {
        places.push(at);
        const first = position.length / 4;
        for (let corner = 0; corner < 8; corner++) {
            position.push((corner & 1 ? dx : -dx) / 2 / POSITION_STEP, (corner & 2 ? dy : 0) / POSITION_STEP, (corner & 4 ? dz : -dz) / 2 / POSITION_STEP, 0);
            part.push(i, 0, 0, 0);
        }
        // Two triangles for every side, seen from outside.
        for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3]]) {
            index.push(...[a, b, c, a, c, d].map((k) => first + k));
        }
        void parent;
    });
    const parts = boxes.map(({ name, at, parent = -1, rise }) => ({ name, parent, rise, pivot: at.map((v, axis) => v - (parent < 0 ? 0 : places[parent][axis])) as [number, number, number] }));
    const corners = boxes.flatMap(({ size: [dx, dy, dz], at: [x, y, z] }) => [[x - dx / 2, y, z - dz / 2], [x + dx / 2, y + dy, z + dz / 2]]);
    const least = [0, 1, 2].map((axis) => Math.min(...corners.map((c) => c[axis]))), most = [0, 1, 2].map((axis) => Math.max(...corners.map((c) => c[axis])));
    const def = { kind: 'building', range: [0, index.length], bounds: [...least, ...most], foundation, parts, anims } as ModelDef;
    const picture = new THREE.DataTexture(null, 1, 1, THREE.RGFormat);
    const source = {
        pack: { name: 'test', index: { version: 1, atlas: [1, 1], vertices: position.length / 4, indices: index.length, models: {} } }, picture, findColor: () => PAINT,
        attributes: {
            position: new THREE.BufferAttribute(new Int16Array(position), 4), aPart: new THREE.BufferAttribute(new Uint8Array(part), 4),
            aTexel: new THREE.BufferAttribute(new Uint16Array(position.length / 2), 2),
        },
        index: new THREE.BufferAttribute(new Uint16Array(index), 1),
    };
    return {
        name, def, source: source as unknown as LoadedModel['source'], clip: () => undefined, range: () => def.range,
        tops: Float32Array.from(boxes, ({ at, size }) => at[1] + size[1]),
    };
}
/** A house with everything that a building can have. */
export function createHouseModel(name = 'GATEST'): LoadedModel {
    return createModel(name, [
        { name: 'base', size: [760, 16, 760], at: [0, 0, 0] },
        { name: 'hall', size: [560, 260, 420], at: [0, 16, 0] },
        { name: 'door', size: [120, 120, 12], at: [0, 16, 212], parent: 1 },
        { name: 'chimney', size: [70, 150, 70], at: [-160, 276, 0] },
        { name: 'dish', size: [150, 60, 150], at: [130, 276, 0] },
        { name: 'flag', size: [60, 40, 4], at: [200, 336, 0] },
    ], [3, 3], { dish: { kind: 'spin', part: 4, axis: [0, 1, 0], turnsPerSecond: 0.2 } });
}
export function createGunModel(name = 'NATEST'): LoadedModel {
    return createModel(name, [
        { name: 'base', size: [200, 14, 200], at: [0, 0, 0] },
        { name: 'socket', size: [130, 60, 130], at: [0, 14, 0] },
        { name: 'turret', size: [120, 50, 100], at: [0, 74, 0] },
    ], [1, 1]);
}
export function createFigure(model: LoadedModel): Figure {
    const figure = new Figure(model, 7, 3);
    figure.isInView = true;
    figure.slot = 0;
    return figure;
}
export interface Piece { kind: number; paint: number; x: number; y: number; z: number; long: number; high: number; wide: number }
/** Remembers the pieces of one picture. */
export class PieceList implements PieceSink {
    readonly list: Piece[] = [];
    add(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number): void {
        this.list.push({ kind, paint, x, y, z, long, high, wide });
    }
    take(): Piece[] {
        return this.list.splice(0);
    }
}
/** All building sites of a match, without anything that draws them. */
export function createSites(ticks = 54) {
    const released: Figure[] = [], removed: Figure[] = [];
    const field = {
        sites: {
            release: (figure: Figure) => {
                released.push(figure);
                figure.work = undefined;
                figure.built = 1;
            },
        },
    };
    const sites = new Sites(field as unknown as FigureField, { texture: new THREE.DataTexture() } as any, { uPixel3: { value: new THREE.Vector2(6, 12) } } as any);
    sites.ticks = ticks;
    const wardrobe: any = { sites, isBeginning: false, figures: { remove: (figure: Figure) => removed.push(figure) }, make: () => undefined };
    return { sites, wardrobe, released, removed };
}
/** A building of a match, as far as the work on it asks for. */
export function createUnit(options: Record<string, unknown> = {}): any {
    return {
        id: 42, name: 'GATEST', tile: { rx: 10, ry: 12 }, owner: { country: { side: SideType.GDI }, color: { asHex: () => 0xff0000 } }, rules: {}, art: {},
        buildStatus: BuildStatus.BuildUp, isDestroyed: false, getFoundation: () => ({ width: 3, height: 3 }), ...options,
    };
}
