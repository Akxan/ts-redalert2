import * as THREE from 'three';
import { CornerList, joinCorners, type Corner } from '@/engine/vfx/core/pieces/CornerList';
import { RAMP_START, TEAM_START, TEAM_TONES } from '../../model/MasterPalette';
import type { LoadedModel, LoadedPack } from '../../model/ModelLibrary';
import { MaterialKind, POSITION_STEP, Surface, SURFACE_SHIFT } from '../../model/ModelPack';
import type { HatchPlace } from './stations';
/** Parts of the model, in this order. */
export enum HatchPart { Ring, Lid, Lid2 }
/** Texels along the edge of the area of one colour in the picture that all hatches share, so many that none of its neighbours gets in. */
const CELL = 4;
const COLUMNS = 16;
/** Edge that the ring stands above the lid of the model it hides, and how far it reaches down into uneven roofs. */
const RIM = 3.4;
const ROOT = 7;
const RIM_WIDTH = 3.2;
const THICK = 3;
/** Corners of a round hatch. */
const ROUND = 16;
const BLACK = 2;
/** World units around a hatch in which the paint of the vehicle is looked up. */
const NEAR = 34;
/** Rust order in the upper half of a byte, how open to the sky it is in the lower one. */
const WEATHER = 0x8f;
const STEEL_PLATE = MaterialKind.Metal | (Surface.Plate << SURFACE_SHIFT);
const STEEL_CAST = MaterialKind.Metal | (Surface.Cast << SURFACE_SHIFT);
const GLASS = MaterialKind.None | (Surface.Glass << SURFACE_SHIFT);
type Point = readonly [x: number, y: number, z: number];
const known = new WeakMap<LoadedModel, Map<number, LoadedModel>>();
/**
 * The open hatch of a vehicle in its own paint: a ring that comes up around the closed lid of the model, a black hole where that was, and a lid
 * that turns on its hinge. Origin at the hatch, the hinge at its rear.
 * @param radius, height Of the ring in units of the model, without the edge around the hole
 */
export function makeHatch(model: LoadedModel, hatch: HatchPlace, radius: number, height: number): LoadedModel {
    let hatches = known.get(model);
    if (!hatches) {
        known.set(model, hatches = new Map());
    }
    let made = hatches.get(hatch.number);
    if (!made) {
        hatches.set(hatch.number, made = build(model, hatch, radius, height));
    }
    return made;
}
function build(model: LoadedModel, { number, isSplit, blocks = 0 }: HatchPlace, radius: number, height: number): LoadedModel {
    const paint = findPaint(model, number), ring = new CornerList(), lid = new CornerList(), lid2 = new CornerList();
    const inner = radius - RIM_WIDTH, top = height + RIM;
    const dark = darker(paint, 1), darkest = darker(paint, 2);
    round(ring, radius, -ROOT, radius, top - 0.8, paint, STEEL_CAST);
    round(ring, radius, top - 0.8, radius - 0.8, top, paint, STEEL_CAST);
    round(ring, radius - 0.8, top, inner, top, paint, STEEL_CAST);
    round(ring, inner, top, inner, height + 0.3, darkest, STEEL_CAST);
    round(ring, inner, height + 0.3, 0, height + 0.3, BLACK, MaterialKind.None);
    // What the commander looks through when it is closed.
    for (let i = 0; i < blocks; i++) {
        const angle = (i / blocks) * Math.PI * 2;
        box(ring, [radius + 0.4, top - 3.4, 0], [2.4, 2.6, 4.2], angle, dark, STEEL_PLATE, RAMP_START.glass + 1);
    }
    const wide = radius - 0.6;
    if (isSplit) {
        half(lid, wide, -1, paint, dark);
        half(lid2, wide, 1, paint, dark);
        for (const list of [lid, lid2]) {
            setPart(list, list === lid ? HatchPart.Lid : HatchPart.Lid2);
        }
    }
    else {
        round(lid, wide, 0, wide, THICK - 0.9, paint, STEEL_CAST, wide);
        round(lid, wide, THICK - 0.9, wide - 1.6, THICK, paint, STEEL_CAST, wide);
        round(lid, wide - 1.6, THICK, 0, THICK + 0.7, paint, STEEL_CAST, wide);
        round(lid, 0, 0, wide, 0, RAMP_START.gun + 6, STEEL_PLATE, wide);
        // A pad for the head inside, a handle outside, and the hinge.
        round(lid, 0, -1.6, wide * 0.52, -1.6, RAMP_START.asphalt + 2, MaterialKind.None, wide);
        round(lid, wide * 0.52, -1.6, wide * 0.52, 0, RAMP_START.asphalt + 1, MaterialKind.None, wide);
        box(lid, [wide + wide * 0.45, THICK + 1.6, 0], [1.1, 1.3, 5], 0, dark, STEEL_PLATE);
        box(lid, [0.6, 1.2, 0], [2.2, 2.2, 6.5], 0, dark, STEEL_PLATE);
        setPart(lid, HatchPart.Lid);
    }
    const lists = isSplit ? [ring, lid, lid2] : [ring, lid], count = lists.reduce((sum, list) => sum + list.count, 0);
    const range: [number, number] = [0, count], high = top + radius * 2 + 6, far = radius * 3;
    const parts = [
        { name: 'ring', parent: -1, pivot: [0, 0, 0] as [number, number, number] },
        { name: 'lid', parent: 0, pivot: (isSplit ? [0, top, -wide] : [-wide, top, 0]) as [number, number, number] },
    ];
    if (isSplit) {
        parts.push({ name: 'lid2', parent: 0, pivot: [0, top, wide] });
    }
    return {
        name: `${model.name}-hatch`, source: joinCorners(getPaints(), lists), tops: new Float32Array(parts.length), clip: () => undefined, range: () => range,
        def: { kind: 'prop', range, bounds: [-far, -ROOT, -far, far, high, far], parts },
    };
}
/** Marks of the vertices are written for the first part, this moves them to another one. */
function setPart({ marks }: CornerList, part: number): void {
    for (let i = 0; i < marks.length; i += 4) {
        marks[i] = part;
    }
}
/** One wing of a lid that opens to both sides. @param side -1 left, 1 right */
function half(list: CornerList, wide: number, side: number, paint: number, dark: number): void {
    const edge: [number, number][] = [];
    for (let i = 0; i <= ROUND / 2; i++) {
        const angle = (i / (ROUND / 2)) * Math.PI;
        edge.push([Math.cos(angle) * wide, Math.sin(angle) * wide * side]);
    }
    // Around the hinge at its outer side.
    const at = ([x, z]: [number, number], y: number): Point => [x, y, z - wide * side];
    const face = (points: Point[], ink: number, kind: number, isUp: boolean) => flat(list, isUp === side > 0 ? [...points].reverse() : points, ink, kind);
    face(edge.map((p) => at(p, THICK)), paint, STEEL_CAST, true);
    face(edge.map((p) => at(p, 0)), RAMP_START.gun + 6, STEEL_PLATE, false);
    for (let i = 1; i < edge.length; i++) {
        face([at(edge[i - 1], 0), at(edge[i], 0), at(edge[i], THICK), at(edge[i - 1], THICK)], paint, STEEL_CAST, true);
    }
    face([at(edge[edge.length - 1], 0), at(edge[0], 0), at(edge[0], THICK), at(edge[edge.length - 1], THICK)], dark, STEEL_CAST, true);
    box(list, [0, THICK + 1.2, -wide * 0.55 * side], [5, 1.2, 1], 0, dark, STEEL_PLATE);
    box(list, [0, 1.2, 0], [6, 2, 2], 0, dark, STEEL_PLATE);
}
/** A round wall, a floor or a slope between two edges, seen from outside or from above. */
function round(list: CornerList, r0: number, y0: number, r1: number, y1: number, ink: number, kind: number, x = 0): void {
    const at = (r: number, y: number, i: number): Point => [x + Math.cos((i / ROUND) * Math.PI * 2) * r, y, Math.sin((i / ROUND) * Math.PI * 2) * r];
    for (let i = 0; i < ROUND; i++) {
        const points = [at(r0, y0, i), at(r1, y1, i), at(r1, y1, i + 1), at(r0, y0, i + 1)];
        flat(list, r0 === 0 ? points.slice(0, 3) : r1 === 0 ? [points[0], points[1], points[3]] : points, ink, kind);
    }
}
/** @param middle Its place before it is turned around the vertical axis @param size Half of its edges @param front Colour of the side that looks out */
function box(list: CornerList, [mx, my, mz]: Point, [sx, sy, sz]: Point, angle: number, ink: number, kind: number, front?: number): void {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const at = (x: number, y: number, z: number): Point => {
        const px = mx + x * sx, pz = mz + z * sz;
        return [px * cos + pz * sin, my + y * sy, pz * cos - px * sin];
    };
    flat(list, [at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1)], front ?? ink, front === undefined ? kind : GLASS);
    flat(list, [at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1)], ink, kind);
    flat(list, [at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], ink, kind);
    flat(list, [at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], ink, kind);
    flat(list, [at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1)], ink, kind);
}
function flat(list: CornerList, points: readonly Point[], ink: number, kind: number): void {
    const u = (ink % COLUMNS + 0.5) * CELL, v = (Math.floor(ink / COLUMNS) + 0.5) * CELL;
    list.addFlat(points.map(([x, y, z]): Corner => [x, y, z, 0, 0, 0, u, v, 0]), kind, 0);
}
/** The colour that the vehicle has around the hatch. */
function findPaint({ def: { parts, points }, source, range }: LoadedModel, number: number): number {
    const place = points?.hatch, at = place?.at[number], own = place?.parts?.[number] ?? place?.part;
    const { attributes: { position, aPart, aNormal, aTexel }, index } = source, { data, width, height } = source.picture.image as { data: Uint8Array; width: number; height: number };
    const counts = new Uint16Array(256), [first, count] = range('', 'detail');
    for (let i = first; at && i < first + count; i += 3) {
        const a = index.array[i];
        if (aPart.array[a * 4] !== own || aNormal.array[a * 4 + 1] < 60) {
            continue;
        }
        const far = Math.hypot(position.array[a * 4] * POSITION_STEP - at[0], position.array[a * 4 + 2] * POSITION_STEP - at[2]);
        if (far < NEAR && Math.abs(position.array[a * 4 + 1] * POSITION_STEP - at[1]) < NEAR) {
            const b = index.array[i + 1], c = index.array[i + 2];
            const u = Math.min(width - 1, Math.floor((aTexel.array[a * 2] + aTexel.array[b * 2] + aTexel.array[c * 2]) / 3));
            const v = Math.min(height - 1, Math.floor((aTexel.array[a * 2 + 1] + aTexel.array[b * 2 + 1] + aTexel.array[c * 2 + 1]) / 3));
            counts[data[(u + v * width) * 2]]++;
        }
    }
    let best = RAMP_START.gun + 3;
    for (let ink = TEAM_START; ink < 240; ink++) {
        best = counts[ink] > (counts[best] || 0) ? ink : best;
    }
    // Neither the glass nor the black gaps around it, and nothing in the bright colour of the owner.
    return best < TEAM_START + TEAM_TONES || best >= RAMP_START.glass && best < RAMP_START.cloth || parts.length === 0 ? RAMP_START.gun + 3 : best;
}
function darker(ink: number, steps: number): number {
    return Math.max(ink & ~7, ink - steps);
}
let paints: LoadedPack | undefined;
/** A picture with an area for every colour of the palette. */
function getPaints(): LoadedPack {
    if (!paints) {
        const make = (cell: number) => {
            const width = COLUMNS * cell, data = new Uint8Array(width * width * 2);
            for (let i = 0; i < width * width; i++) {
                data[i * 2] = Math.floor(i / width / cell) * COLUMNS + Math.floor(i % width / cell);
                data[i * 2 + 1] = WEATHER;
            }
            return { data, width, height: width };
        };
        const full = make(CELL), picture = new THREE.DataTexture(full.data, full.width, full.height, THREE.RGFormat, THREE.UnsignedByteType);
        picture.name = 'paints';
        picture.mipmaps = [full, make(CELL / 2)];
        picture.minFilter = THREE.NearestMipmapNearestFilter;
        picture.magFilter = THREE.NearestFilter;
        picture.generateMipmaps = false;
        picture.unpackAlignment = 1;
        picture.needsUpdate = true;
        paints = { pack: { name: 'paints', index: { version: 1, atlas: [full.width, full.height], vertices: 0, indices: 0, models: {} } }, picture, attributes: {}, index: new THREE.BufferAttribute(new Uint16Array(0), 1) };
    }
    return paints;
}
