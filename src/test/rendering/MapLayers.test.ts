import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CellAttribute, CellStrips, CORNER_TRIANGLES, readSpriteCorners } from '../../engine/renderable/entity/map/CellStrips';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { SpriteUtils } from '../../engine/gfx/SpriteUtils';
import { Coords } from '../../game/Coords';

const VIEWPORT = { width: 800, height: 600 };
/** A square map of flat cells, 60 by 30 pixels on the screen, in the order of the file: row by row. */
function setup(size = 100) {
    const camera = WorldScene.createCamera(VIEWPORT);
    camera.updateMatrixWorld();
    const tile = SpriteUtils.createSpriteGeometry({
        camera, flat: true, align: { x: 0, y: -1 }, scale: Coords.ISO_WORLD_SCALE,
        texture: { image: { width: 60, height: 30 } } as THREE.Texture,
    });
    const corners = readSpriteCorners(tile, 'position', 3), cells = Array.from({ length: size * size }, (_, i) => ({ rx: i % size, ry: Math.floor(i / size) }));
    const positions = new Float32Array(cells.flatMap(({ rx, ry }) => {
        const { x, y, z } = Coords.tile3dToWorld(rx, ry, 0);
        return Array.from(corners, (value, i) => value + [x, y, z][i % 3]);
    }));
    const material = new THREE.MeshBasicMaterial();
    const strips = new CellStrips(camera, material, -2, {
        columns: cells.map(({ rx, ry }) => rx - ry), rows: cells.map(({ rx, ry }) => rx + ry), positions, triangles: CORNER_TRIANGLES,
    });
    const point = new THREE.Vector3();
    const isOnScreen = (cell: number) => {
        const xs: number[] = [], ys: number[] = [];
        for (let i = cell * 4; i < cell * 4 + 4; i++) {
            point.fromArray(positions, i * 3).project(camera);
            xs.push(point.x);
            ys.push(point.y);
        }
        return Math.min(...xs) < 1 && Math.max(...xs) > -1 && Math.min(...ys) < 1 && Math.max(...ys) > -1;
    };
    return {
        camera, cells, positions, strips, isOnScreen,
        /** Moves the camera to a cell and returns the numbers of the cells that are drawn, in drawing order. */
        look(rx: number, ry: number) {
            const { x, y, z } = Coords.tile3dToWorld(rx, ry, 0);
            camera.position.set(x, y, z).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), -50000);
            camera.updateMatrixWorld();
            strips.updateMatrixWorld();
            return drawnCells(strips);
        },
    };
}
function drawnCells(strips: CellStrips): number[] {
    return strips.strips.filter(({ mesh }) => mesh.visible).flatMap(({ index, mesh, cellAtSlot }) => {
        const { count } = mesh.geometry.drawRange, cells: number[] = [];
        for (let i = 0; i < count; i += CORNER_TRIANGLES.length) {
            cells.push(cellAtSlot[index.array[i] / 4]);
        }
        return cells;
    });
}
/** Values that Three.js would send to the graphics card for all strips that are drawn now. */
function upload(strips: CellStrips, name: string): number {
    let values = 0;
    for (const { mesh } of strips.strips) {
        const part = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
        if (mesh.visible && part.version) {
            values += part.updateRanges.length ? part.updateRanges.reduce((sum, { count }) => sum + count, 0) : part.array.length;
            part.clearUpdateRanges();
            part.onUploadCallback();
            part.version = 0;
        }
    }
    return values;
}

test('draws every cell on the screen and few others, with the vertices and the order of the source', () => {
    const { cells, isOnScreen, look, positions, strips } = setup();
    for (const [rx, ry] of [[50, 50], [2, 3], [97, 5], [50, 99]]) {
        const drawn = look(rx, ry), visible = cells.flatMap((_, cell) => isOnScreen(cell) ? [cell] : []);
        assert.ok(visible.length > 100);
        assert.deepEqual(visible.filter((cell) => !drawn.includes(cell)), []);
        assert.ok(drawn.length < 2000, `${drawn.length} cells for ${visible.length} visible ones`);
        for (const { cells: ownCells, mesh, cellAtSlot } of strips.strips) {
            assert.deepEqual([...ownCells], [...ownCells].sort((a, b) => a - b));
            const own = mesh.geometry.getAttribute('position').array;
            cellAtSlot.forEach((cell, slot) => assert.deepEqual([...own.slice(slot * 12, slot * 12 + 12)], [...positions.slice(cell * 12, cell * 12 + 12)]));
        }
        // Rows further down on the screen come later, as in the source.
        for (const { cells: ownCells } of strips.strips) {
            const own = drawn.filter((cell) => ownCells.includes(cell));
            assert.deepEqual(own, own.slice().sort((a, b) => a - b));
        }
    }
    const orders = strips.strips.map(({ mesh }) => mesh.renderOrder);
    assert.deepEqual(orders, orders.slice().sort((a, b) => a - b));
    assert.ok(orders.every((order) => order >= -2 && order < -1.9));
});

test('draws nothing next to the map and everything for a camera at an unknown angle', () => {
    const { camera, cells, look, strips } = setup(40);
    assert.deepEqual(look(-200, 200), []);
    look(20, 20);
    camera.rotation.y += 0.2;
    camera.updateMatrixWorld();
    strips.updateMatrixWorld();
    assert.equal(drawnCells(strips).length, cells.length);
});

test('builds its triangles again only when another part is seen or a cell appears', () => {
    const { look, strips } = setup();
    look(50, 50);
    const versions = () => strips.strips.map(({ index }) => index.version);
    const before = versions();
    look(50.2, 50.2);
    assert.deepEqual(versions(), before);
    const hidden = new Set<number>();
    strips.isCellDrawn = (cell) => !hidden.has(cell);
    const cell = 50 * 100 + 50;
    hidden.add(cell);
    strips.invalidateCell(cell);
    const drawn = look(50.2, 50.2);
    assert.ok(!drawn.includes(cell));
    assert.equal(versions().filter((version, i) => version !== before[i]).length, 1);
    hidden.clear();
    strips.invalidateCell(cell);
    assert.ok(look(50.2, 50.2).includes(cell));
    for (const other of strips.strips[strips.stripOf[cell]].cells) {
        hidden.add(other);
    }
    strips.invalidateCell(cell);
    look(50.2, 50.2);
    assert.equal(strips.strips[strips.stripOf[cell]].mesh.visible, false);
});

test('announces the blocks that are about to be drawn', () => {
    const { look, strips } = setup();
    const shown: [number, number, number][] = [];
    strips.onShow = ({ number }, first, last) => shown.push([number, first, last]);
    const drawn = look(50, 50);
    const byStrip = new Map(shown.map(([number, first, last]) => [number, { first, last }]));
    for (const cell of drawn) {
        const { first, last } = byStrip.get(strips.stripOf[cell])!;
        const block = strips.getBlock(cell);
        assert.ok(block >= first && block <= last);
    }
    shown.length = 0;
    look(50, 50);
    assert.deepEqual(shown, []);
    strips.invalidate();
    look(50, 50);
    assert.equal(shown.length, byStrip.size);
});

test('sends only the light of changed cells to the graphics card', () => {
    const { look, strips } = setup();
    const lights = new CellAttribute(strips, 'light', 3), cell = 50 * 100 + 50, neighbour = cell + 101;
    const read = (of: number) => {
        const { array } = strips.strips[strips.stripOf[of]].mesh.geometry.getAttribute('light');
        return [...array.slice(strips.slotOf[of] * 12, strips.slotOf[of] * 12 + 12)];
    };
    look(50, 50);
    lights.fill(cell, 1, 2, 3);
    lights.uploadCell(cell);
    assert.ok(upload(strips, 'light') >= 12);
    assert.deepEqual(read(cell), [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3]);
    lights.fill(neighbour, 4, 5, 6);
    lights.uploadCell(neighbour);
    assert.equal(upload(strips, 'light'), 12);
    assert.deepEqual(read(cell).slice(0, 3), [1, 2, 3]);
    assert.equal(upload(strips, 'light'), 0);
    // While a strip is out of sight nothing is uploaded, and the changes do not pile up.
    look(5, 5);
    for (let i = 0; i < 1000; i++) {
        lights.uploadCell(cell);
    }
    assert.equal(upload(strips, 'light'), 0);
    const part = strips.strips[strips.stripOf[cell]].mesh.geometry.getAttribute('light') as THREE.BufferAttribute;
    assert.ok(part.updateRanges.length <= 128);
    look(50, 50);
    assert.equal(upload(strips, 'light'), part.array.length);
});
