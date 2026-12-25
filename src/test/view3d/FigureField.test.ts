import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { ViewArea } from '@/engine/view3d/camera/ViewArea';
import type { PaletteTexture } from '@/engine/view3d/material/PaletteTexture';
import type { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import { FigureField } from '@/engine/view3d/model/FigureField';
import { IronShell } from '@/engine/view3d/model/IronShell';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { Level } from '@/engine/view3d/model/ModelPack';
import { Phase } from '@/engine/view3d/phase/Phase';
import type { ViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { createMachine } from '../vfx/pieceFixture';

const RANGES: Record<Level, [number, number]> = { core: [0, 6], detail: [6, 12], fine: [18, 18] };
/** Pixels of the picture per pixel of the game on a screen that shows two for one. */
const SHARP = 2;
const open: FigureField[] = [];
afterEach(() => open.splice(0).forEach((field) => field.dispose()));

const createTank = (name = 'TANK'): LoadedModel => ({ ...createMachine(name, [['body', undefined, [0, 0, 0], { half: [100, 30, 50] }]]), range: (_state, level = 'detail') => RANGES[level] });
/** Looks at the middle of the map from above. */
function look(): ViewArea {
    const camera = new THREE.OrthographicCamera(-800, 800, 450, -450), area = new ViewArea();
    camera.position.set(0, 1000, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    area.update(camera, new THREE.Vector3());
    return area;
}
function setup(models = [createTank()]) {
    const palette = { team: () => 0, texture: new THREE.DataTexture(), surfaces: { value: null } } as unknown as PaletteTexture;
    const field = new FigureField(palette, { uTime: { value: 0 } } as ViewUniforms), area = look();
    open.push(field);
    models.forEach((model) => field.show(model));
    const draw = (zoom: number, sharpness = SHARP) => {
        field.update(area, zoom, sharpness);
        return listDrawn(field).map((mesh) => findLevel(mesh, false));
    };
    return { field, draw, area };
}
/** Hidden things only wait there with their shaders. */
const listDrawn = ({ group }: FigureField) => group.children.filter(({ visible }) => visible) as THREE.Mesh[];
/** What `three` draws of it, asked in the moment in which it reads that. */
function findLevel(mesh: THREE.Mesh, isShadow: boolean): string | undefined {
    const { surface, shadow } = mesh.userData.solid as SolidMaterial;
    mesh.onBeforeRender(undefined as never, undefined as never, undefined as never, mesh.geometry, isShadow ? shadow : surface, undefined as never);
    const { start, count } = mesh.geometry.drawRange;
    return Object.entries(RANGES).find(([, range]) => range[0] === start && range[1] === count)?.[0];
}

describe('the models on the map', () => {
    test('show their finest things from near on, and keep them until one has gone back a little', () => {
        const { field, draw } = setup();
        field.setFinest('fine');
        const zooms = [1, 1.6, 1.9, 2, 1.85, 1.76, 1.72, 1.5, 1.76];
        const levels = zooms.map((zoom) => draw(zoom)[0]);
        expect(levels.slice(0, 5)).toEqual(['detail', 'detail', 'fine', 'fine', 'fine']);
        expect(levels.slice(7, 8)).toEqual(['detail']);
        // Between the two points it depends on where one comes from.
        const between = 1.75 * 0.97;
        draw(2);
        const back = draw(between)[0];
        draw(1);
        expect([back, draw(between * 0.98)[0]]).toEqual(['fine', 'detail']);
    });

    test('need twice the zoom for that where the screen has half as many pixels', () => {
        const { field, draw } = setup();
        field.setFinest('fine');
        expect([2, 3.2, 3.8, 4].map((zoom) => draw(zoom, 1)[0])).toEqual(['detail', 'detail', 'fine', 'fine']);
    });

    test('change one after the other and not all at once', () => {
        const { field, draw } = setup(Array.from({ length: 24 }, (_, i) => createTank(`TANK${i}`)));
        field.setFinest('fine');
        draw(1);
        const counts: number[] = [];
        for (let zoom = 1.6; zoom < 1.9; zoom += 0.02) {
            counts.push(draw(zoom).filter((level) => level === 'fine').length);
        }
        expect([counts[0], counts.at(-1)]).toEqual([0, 24]);
        expect(counts.filter((count) => count > 0 && count < 24).length).toBeGreaterThan(4);
    });

    test('show their big shapes only while they are as small as people from far away, and not at the same moment', () => {
        const people = Array.from({ length: 12 }, (_, i): LoadedModel => ({ ...createMachine(`MAN${i}`, [['body', undefined, [0, 0, 0], { half: [15, 50, 15] }]]), range: (_state, level = 'detail') => RANGES[level] }));
        const { field, draw } = setup(people);
        field.setFinest('fine');
        expect([...new Set(draw(0.9, 1))]).toEqual(['core']);
        const counts = [1.05, 1.1, 1.15, 1.2, 1.25].map((zoom) => draw(zoom, 1).filter((level) => level === 'detail').length);
        expect([...counts].sort((a, b) => a - b)).toEqual(counts);
        expect(counts.some((count) => count > 0 && count < 12)).toBe(true);
        expect([...new Set(draw(1.4, 1))]).toEqual(['detail']);
    });

    test('people in a crowd do so from nearer already, machines beside them do not', () => {
        const soldier = createMachine('GI', [['body', undefined, [0, 0, 0], { half: [15, 50, 15] }]]);
        soldier.def.kind = 'person';
        const { field, draw } = setup([{ ...soldier, range: (_state, level = 'detail') => RANGES[level] }, createTank()]);
        field.setFinest('fine');
        expect(draw(2, 1)).toEqual(['detail', 'detail']);
        field.isCrowded = true;
        expect(draw(2, 1).sort()).toEqual(['core', 'detail']);
        expect(draw(3, 1)).toEqual(['detail', 'detail']);
    });

    test('a giant does so at the same moment as people do', () => {
        const giant = createMachine('ZBOSS', [['body', undefined, [0, 0, 0], { half: [45, 100, 45] }]]);
        giant.def.kind = 'person';
        const { field, draw } = setup([{ ...giant, range: (_state, level = 'detail') => RANGES[level] }]);
        field.setFinest('fine');
        field.isCrowded = true;
        expect([2.3, 3].map((zoom) => draw(zoom, 1)[0])).toEqual(['core', 'detail']);
    });

    test('never show more than the device can draw, however near they are', () => {
        const { field, draw } = setup();
        expect([1, 4].map((zoom) => draw(zoom)[0])).toEqual(['detail', 'detail']);
        field.setFinest('core');
        expect([1, 4].map((zoom) => draw(zoom)[0])).toEqual(['core', 'core']);
        expect(field.simple).toBe(true);
        // Somebody turns the quality up in the middle of a match.
        field.setFinest('fine');
        expect([4, 1].map((zoom) => draw(zoom)[0])).toEqual(['fine', 'detail']);
    });

    test('throw the shadow of their big shapes alone', () => {
        const { field, draw } = setup();
        field.setFinest('fine');
        draw(2);
        const [mesh] = listDrawn(field);
        expect([true, false, true, false].map((isShadow) => findLevel(mesh, isShadow))).toEqual(['core', 'fine', 'core', 'fine']);
        draw(1);
        expect([true, false].map((isShadow) => findLevel(mesh, isShadow))).toEqual(['core', 'detail']);
    });

    test('keep one level for a picture of them', () => {
        const { field, draw } = setup();
        for (const level of ['core', 'detail', 'fine'] as const) {
            field.fix(level);
            expect([0.5, 4].map((zoom) => draw(zoom)[0])).toEqual([level, level]);
        }
        field.fix();
        expect(draw(4)[0]).toBe('detail');
    });

    test('look the same while they are built, below iron and on their way through time', () => {
        const model = createTank(), { field, draw } = setup([]);
        field.setFinest('fine');
        const [work, iron, phase] = [field.show(model), field.show(model), field.show(model)];
        work.work = { values: new Float32Array(model.def.parts.length * 12), slot: -1, needsUpload: true };
        iron.iron = new IronShell(0, 60, 20);
        phase.phase = new Phase(model.def, 1);
        expect([1, 2, 1].map((zoom) => draw(zoom))).toEqual(['detail', 'fine', 'detail'].map((level) => [level, level, level]));
        field.setFinest('core');
        expect(draw(2)).toEqual(['core', 'core', 'core']);
    });

    test('are only drawn where one can see them', () => {
        const { field, area, draw } = setup(), aside = field.show(createTank('ASIDE'));
        aside.place.set(3000, 0, 0);
        draw(1);
        expect([field.size, listDrawn(field).length, aside.isInView]).toEqual([2, 1, false]);
        aside.place.set(700, 0, 0);
        field.update(area, 1);
        expect([listDrawn(field).length, aside.isInView]).toEqual([2, true]);
    });
});
