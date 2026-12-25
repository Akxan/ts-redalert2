import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { TextureParts } from '@/engine/gfx/TextureParts';
import { TerrainType } from '@/engine/type/TerrainType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { Coast } from '@/engine/vfx/terrain/water/Coast';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { WaterLayer } from '@/engine/vfx/terrain/water/WaterLayer';
import { LivingWater } from '@/engine/vfx/terrain/water/LivingWater';
import { changeShore, createShoreField, SHORE_SAMPLES, type ShoreField, type ShoreSource } from '@/engine/vfx/terrain/water/ShoreField';

const SIZE = 60;
/** A bay with an uneven bank in a square map. */
function createBay() {
    const wet = new Uint8Array(SIZE * SIZE);
    for (let i = 0; i < wet.length; i++) {
        const x = i % SIZE, y = Math.floor(i / SIZE);
        wet[i] = y > 20 + Math.round(3 * Math.sin(x / 4)) && x > 6 && !(x > 40 && x < 43 && y < 40) ? 1 : 0;
    }
    const source: ShoreSource = {
        width: SIZE, height: SIZE,
        contains: () => true,
        waterAt: (index) => wet[index],
        softnessOf: (index) => (index % SIZE < 30 ? 0.2 : 0.8),
    };
    return { wet, source, field: createShoreField(source)! };
}
const greatestGap = (one: Float32Array, other: Float32Array) => one.reduce((gap, value, i) => Math.max(gap, Math.abs(value - other[i])), 0);

describe('rock that falls into the water', () => {
    // A tongue of rubble that reaches from the bank into the bay.
    const cells = Array.from({ length: 12 }, (_, i) => 20 + (i % 3) + (22 + Math.floor(i / 3)) * SIZE);

    test('moves the bank just as if the map had been made that way', () => {
        const { wet, source, field } = createBay(), before = field.picture.slice();
        cells.forEach((index) => (wet[index] = 0));
        const box = changeShore(source, field, cells), whole = createShoreField(source)!;
        expect([field.left, field.top, field.columns, field.rows]).toEqual([whole.left, whole.top, whole.columns, whole.rows]);
        expect(greatestGap(field.picture, before)).toBe(1);
        expect(greatestGap(field.picture, whole.picture)).toBe(0);
        // A tenth of a sample is less than the eye sees of a bank.
        expect(greatestGap(field.distance, whole.distance)).toBeLessThan(6.4);
        // On the open sea nobody asks any more what the bank is like.
        const nearBank = ({ softness }: ShoreField) => softness.map((value, i) => (Math.abs(whole.distance[i]) < 2000 ? value : 0));
        expect(greatestGap(nearBank(field), nearBank(whole))).toBeLessThan(0.05);
        expect(box.columns * box.rows).toBeLessThan(500);
    });

    test('leaves the water beyond the reach of the bank alone', () => {
        const { wet, source, field } = createBay(), before = field.distance.slice();
        cells.forEach((index) => (wet[index] = 0));
        const { left, top, columns, rows } = changeShore(source, field, cells);
        const isInside = (i: number, { columns: width }: ShoreField) => {
            const x = Math.floor((i % (width * SHORE_SAMPLES)) / SHORE_SAMPLES) + field.left, y = Math.floor(i / (width * SHORE_SAMPLES * SHORE_SAMPLES)) + field.top;
            return x >= left && x < left + columns && y >= top && y < top + rows;
        };
        field.distance.forEach((value, i) => isInside(i, field) || expect(value).toBe(before[i]));
    });

    test('has no straight bank of its own: the water comes in between its stones, but never as far as the middle of a cell', () => {
        const size = 24, tongue = new Set(Array.from({ length: 48 }, (_, i) => 8 + (i % 6) + (6 + Math.floor(i / 6)) * size)), all = Array.from({ length: size * size }, (_, i) => i);
        const ground = { width: size, height: size, contains: () => true, looseOf: (index: number) => Number(tongue.has(index)), surfaceOf: () => Surface.Soil } as any;
        const coast = new Coast(ground, all.map((i) => ({ rx: i % size, ry: Math.floor(i / size), terrainType: tongue.has(i) || i < 6 * size ? TerrainType.Dirt : TerrainType.Water })), { numbers: new Uint8Array(size * size * 2) } as any);
        const left = Array.from({ length: 28 }, (_, i) => [0, 1, 2, 3].map((column) => coast.waterAt(8 + (6 + (i >> 2)) * size, column, i & 3)));
        expect(left.every(([, , third, last]) => third === 0 && last === 0)).toBe(true);
        const ways = left.map(([first, second]) => first + second);
        expect(Math.max(...ways) - Math.min(...ways)).toBeGreaterThan(0.6);
        // On the side of the land, and inside of the rubble, all stays dry.
        expect(coast.waterAt(10 + 8 * size, 0, 0)).toBe(0);
        expect(coast.waterAt(10 + 6 * size, 1, 0)).toBe(0);
    });

    test('is sent as a whole after a lost context: a part would leave the rest of the bank empty', () => {
        const { field } = createBay(), columns = field.columns * SHORE_SAMPLES, rows = field.rows * SHORE_SAMPLES;
        const shore = new THREE.DataTexture(new Uint16Array(columns * rows * 4), columns, rows, THREE.RGBAFormat, THREE.HalfFloatType);
        const layer = Object.assign(Object.create(WaterLayer.prototype), { field, shore, shoreRows: new TextureParts(shore) }), upload = () => (shore.clearUpdateRanges(), shore.onUpdate!(shore));
        const box = { left: field.left + 2, top: field.top + 2, columns: 3, rows: 1 }, water = Object.assign(new LivingWater({} as any, new THREE.Group()), { layer });
        const part = { invalidate() { }, release() { } }, terrain = Object.assign(Object.create(TerrainModule.prototype), { water, picture: part, canvas: part, grid: { turf: part } });
        upload();
        layer.sendShore(box);
        expect(shore.updateRanges).toHaveLength(SHORE_SAMPLES);
        terrain.onContextRestored();
        layer.sendShore(box);
        expect(shore.updateRanges).toEqual([]);
        upload();
        layer.sendShore(box);
        expect(shore.updateRanges).toHaveLength(SHORE_SAMPLES);
    });
});
