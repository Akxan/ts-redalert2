import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { ViewArea } from '@/engine/view3d/camera/ViewArea';
import type { PaletteTexture } from '@/engine/view3d/material/PaletteTexture';
import type { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { Figure } from '@/engine/view3d/model/Figure';
import { FigureField } from '@/engine/view3d/model/FigureField';
import { writeFigure } from '@/engine/view3d/model/figureNumbers';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { Range } from '@/engine/view3d/model/ModelPack';
import type { PoseTexture } from '@/engine/view3d/model/PoseTexture';
import type { Roster } from '@/engine/view3d/model/Roster';
import { createViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import { createLibrary, createModel, createPicture, createRandom, createSource, PARTS } from './fakes';

/** What the graphics card would be told. */
interface Call {
    /** Corners of the pack in the order in which they are drawn, as their numbers. */
    corners: number[];
    /** Numbers of the figures, the first part of the pose replaced by the matrices. */
    figures: { numbers: number[]; pose: number[] }[];
}
function createField() {
    const { models, library, released } = createLibrary();
    const palette = { texture: createPicture(), surfaces: { value: null }, team: (color: number) => color & 63 } as unknown as PaletteTexture;
    const field = new FigureField(library, palette, createViewUniforms()), area = new ViewArea();
    const camera = new THREE.OrthographicCamera(-600, 600, 400, -400, 0, 20000), focus = new THREE.Vector3();
    const inside = field as unknown as { poses: PoseTexture; numbers: PoseTexture; heapRows: PoseTexture; roster: Roster };
    let judged = 0;
    const isNear = area.isNear.bind(area);
    area.isNear = (place, radius) => {
        judged++;
        return isNear(place, radius);
    };
    const look = (x: number, z: number, turn = Math.PI / 4, zoom = 1) => {
        focus.set(x, 0, z);
        camera.position.set(x + Math.sin(turn) * 5000, 4082, z + Math.cos(turn) * 5000);
        camera.lookAt(focus);
        camera.zoom = zoom;
        camera.updateMatrixWorld();
    };
    look(0, 0);
    /** What the graphics card reads and what of it has just been handed over. */
    const upload = (texture: THREE.Texture) => {
        const ranges = texture.updateRanges.map(({ start, count }) => ({ start, count }));
        texture.clearUpdateRanges();
        texture.onUpdate?.(texture);
        return ranges;
    };
    const frame = (isDrawn = true) => {
        judged = 0;
        const versions = [inside.numbers, inside.poses, inside.heapRows, inside.roster].map(({ uniform }) => uniform.value.version);
        area.update(camera, focus);
        field.update(area, camera.zoom);
        const now = [inside.numbers, inside.poses, inside.heapRows, inside.roster].map(({ uniform }) => uniform.value.version);
        const [numbers, poses, heap, roster] = now.map((version, i) => version !== versions[i]);
        const ranges = isDrawn ? [inside.numbers, inside.poses, inside.heapRows].map(({ uniform }) => upload(uniform.value)) : [];
        return { judged, numbers, poses, heap, roster, ranges };
    };
    const meshes = () => (field.group.children as THREE.Mesh[]).filter((mesh) => mesh.visible);
    return { field, models, library, released, area, camera, focus, look, frame, meshes, inside };
}
/** Draws a mesh as three.js does and reads the lists as the vertex shader does. */
function draw(mesh: THREE.Mesh, { poses, numbers, roster }: ReturnType<typeof createField>['inside'], hasMultiDraw = true) {
    const solid = mesh.userData.solid as SolidMaterial, { uFirst } = solid.surface.uniforms, { geometry } = mesh, index = geometry.index!, texel = geometry.getAttribute('aTexel').array;
    const calls: Call[] = [], lists = roster.uniform.value.image.data as unknown as Uint32Array, rows = numbers.uniform.value.image.data as Float32Array, matrices = poses.uniform.value.image.data as Float32Array;
    const read = (kind: number, count: number, type: number, place: number, figures: number) => {
        expect(type).toBe(index.array instanceof Uint32Array ? 5125 : 5123);
        const first = place / index.array.BYTES_PER_ELEMENT, start = lists[uFirst.value + kind];
        calls.push({
            corners: Array.from({ length: count }, (_, i) => texel[index.array[first + i] * 2]),
            figures: Array.from({ length: figures }, (_, i) => {
                const at = lists[start + i] * 12, values = [...rows.subarray(at, at + 20)], [slot] = values.splice(18, 1);
                return { numbers: values, pose: [...matrices.subarray(slot * 12, (slot + PARTS) * 12)] };
            }),
        });
    };
    let count = 0, kind = -1;
    const extension = {
        multiDrawElementsInstancedWEBGL(mode: number, counts: Int32Array, _0: number, type: number, places: Int32Array, _1: number, figures: Int32Array, _2: number, drawn: number) {
            expect(mode).toBe(4);
            count++;
            for (let i = 0; i < drawn; i++) {
                read(i, counts[i], type, places[i], figures[i]);
            }
        },
    };
    const gl = {
        TRIANGLES: 4, UNSIGNED_INT: 5125, UNSIGNED_SHORT: 5123,
        drawElementsInstanced(_mode: number, corners: number, type: number, place: number, figures: number) {
            count++;
            read(kind, corners, type, place, figures);
        },
    };
    const setValue = (_gl: unknown, name: string, value: number) => {
        expect(name).toBe('uKind');
        kind = value;
    };
    const renderer = {
        getContext: () => gl, extensions: { has: () => hasMultiDraw, get: () => extension }, info: { update() { } },
        properties: { get: () => ({ currentProgram: { getUniforms: () => ({ setValue }) } }) },
    } as unknown as THREE.WebGLRenderer;
    expect((geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(0);
    mesh.onAfterRender(renderer, undefined!, undefined!, geometry, solid.surface, undefined!);
    return { calls, count };
}
/** Who should be seen, found out as simply as possible: every figure on its own in every frame. */
function describeFigure(figure: Figure, zoom: number, area: ViewArea, isNear: ViewArea['isNear']) {
    const { model, scale } = figure, [x0, y0, z0, x1, y1, z1] = model.def.bounds, radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
    const middle = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).multiplyScalar(scale).applyQuaternion(figure.turn).add(figure.place);
    const isInView = figure.isVisible && !figure.isReplaced && isNear.call(area, middle, (radius + (y1 - y0) * 1.05) * scale);
    const reach = (figure.reach ?? radius * scale) * zoom, numbers = new Float32Array(20);
    writeFigure(numbers, 0, figure, 0, reach > 13, !!model.source.base);
    const values = [...numbers];
    values.splice(18, 1);
    return { isInView, isCoated: reach > 40, state: model.def.states?.[figure.state] ? figure.state : '', numbers: values };
}
/** The corners that a model shows, as their numbers. */
const listCorners = ({ source: { index, attributes } }: LoadedModel, [first, count]: Range) =>
    Array.from({ length: count }, (_, i) => attributes.aTexel.array[index.array[first + i] * 2]);

describe('FigureField', () => {
    test('shows at every moment what a look at each figure in each frame would show', () => {
        const random = createRandom(7), pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
        const { field, models, library, area, camera, look, frame, meshes, inside } = createField(), isNear = ViewArea.prototype.isNear, alive: Figure[] = [];
        const names = [...models.keys()], base = library.get('A1')!, picture = createPicture();
        const cut = ['trunk', 'crown'].map((name, i) => createModel(name, createSource(60 + i * 9, base.source.picture, base.source), 40, { '': [0, 33 + i * 3] }));
        const paint = () => createModel('coat', createSource(24, picture, undefined, 3), 30, { '': [0, 24] });
        const worn = new Map<Figure, LoadedModel>();
        let x = 0, z = 0, turn = 0.8, zoom = 1, seen = 0;
        const poses = new Map<Figure, number[]>();
        for (let step = 0; step < 400; step++) {
            for (let i = random() * 6; i > 1; i--) {
                const figure = random() < 0.2 ? field.show(pick(cut)) : field.add(pick(names), Math.floor(random() * 60))!;
                figure.place.set((random() - 0.5) * 6000, random() * 200, (random() - 0.5) * 6000);
                alive.push(figure);
            }
            for (let i = random() * 12; i > 1 && alive.length; i--) {
                const figure = pick(alive), what = Math.floor(random() * 12);
                if (what === 0) {
                    figure.place.x += 40;
                }
                else if (what === 1) {
                    figure.face(random() * 6);
                }
                else if (what === 2) {
                    figure.isVisible = !figure.isVisible;
                }
                else if (what === 3) {
                    figure.isReplaced = !figure.isReplaced;
                }
                else if (what === 4) {
                    figure.state = pick(['', 'broken', 'unknown']);
                }
                else if (what === 5) {
                    figure.pose.shift(1, random() * 10, 0, 0);
                    figure.pose.compute();
                }
                else if (what === 6) {
                    figure.scale = 0.2 + random() * 2;
                }
                else if (what === 7) {
                    figure.rust = random();
                    figure.snow = random();
                    figure.built = random();
                }
                else if (what === 8) {
                    figure.reach = random() < 0.5 ? undefined : random() * 60;
                }
                else if (what === 9 && !figure.model.source.base) {
                    const old = worn.get(figure);
                    figure.coats = undefined;
                    worn.delete(figure);
                    if (old) {
                        field.forget(old);
                    }
                    else {
                        const coat = paint();
                        figure.coats = [coat];
                        worn.set(figure, coat);
                    }
                }
                else if (what === 10) {
                    alive.splice(alive.indexOf(figure), 1);
                    field.remove(figure);
                    const old = worn.get(figure);
                    if (old) {
                        field.forget(old);
                    }
                }
                else {
                    figure.heat = random();
                }
            }
            if (random() < 0.5) {
                x += (random() - 0.5) * 300;
                z += (random() - 0.5) * 300;
            }
            if (random() < 0.05) {
                turn = random() * 6;
            }
            if (random() < 0.1) {
                zoom = 0.3 + random() * 3;
            }
            look(x, z, turn, zoom);
            frame(random() < 0.8);
            // Pack, first corner and number of corners -> who shows them, in the order in which they came.
            const wanted = new Map<string, Call['figures']>(), add = (kind: string, figure: Call['figures'][number]) => wanted.set(kind, [...wanted.get(kind) ?? [], figure]);
            for (const figure of alive) {
                const { isInView, isCoated, state, numbers } = describeFigure(figure, camera.zoom, area, isNear);
                expect(figure.isInView).toBe(isInView);
                if (isInView) {
                    const pose = [...figure.hasOwnPose ? figure.pose.matrices : poses.get(figure) ?? restOf(figure)], { model } = figure, { source } = model;
                    add(`${source.base ? 'cut' : source.picture.id} ${listCorners(model, model.range(state, 'detail'))}`, { numbers, pose });
                    for (const coat of isCoated && figure.coats || []) {
                        add(`${coat.source.picture.id} ${listCorners(coat, coat.def.range)}`, { numbers, pose });
                    }
                }
            }
            const shown = new Map<string, Call['figures']>();
            for (const mesh of meshes()) {
                const { uPicture } = (mesh.userData.solid as SolidMaterial).surface.uniforms, isCut = 'PIECE' in (mesh.userData.solid as SolidMaterial).surface.defines!;
                const { calls, count } = draw(mesh, inside, step % 2 === 0);
                expect(count).toBe(step % 2 === 0 ? 1 : calls.length);
                for (const { corners, figures } of calls) {
                    const kind = `${isCut ? 'cut' : uPicture.value.id} ${corners}`;
                    // All coats have the same corners here, and each has its own call.
                    shown.set(kind, [...shown.get(kind) ?? [], ...figures]);
                    seen += figures.length;
                }
            }
            const sorted = (map: Map<string, Call['figures']>) => [...map].map(([kind, figures]) => [kind, figures.map((figure) => JSON.stringify(figure)).sort()]).sort(([a], [b]) => (a < b ? -1 : 1));
            expect(sorted(shown)).toEqual(sorted(wanted));
        }
        // The comparison has had something to compare.
        expect(seen).toBeGreaterThan(5000);
        expect(alive.length).toBeGreaterThan(300);
    });
    test('who came first is drawn first, whatever happens to him', () => {
        const { field, frame, meshes, inside } = createField(), figures = Array.from({ length: 5 }, () => field.add('A2')!);
        figures.forEach((figure, i) => (figure.rust = i / 10));
        frame();
        figures[1].state = 'broken';
        figures[3].isVisible = false;
        frame();
        figures[1].state = '';
        figures[3].isVisible = true;
        frame();
        const [{ figures: shown }] = draw(meshes()[0], inside).calls;
        expect(shown.map(({ numbers }) => Math.round(numbers[8] * 10))).toEqual([0, 1, 2, 3, 4]);
    });
    test('what rests is no work at all', () => {
        const { field, frame } = createField(), random = createRandom(3);
        for (let i = 0; i < 3000; i++) {
            field.add(`A${i % 6}`)!.place.set((random() - 0.5) * 20000, 0, (random() - 0.5) * 20000);
        }
        frame();
        expect(frame()).toEqual({ judged: 0, numbers: false, poses: false, heap: false, roster: false, ranges: [[], [], []] });
    });
    test('one who moves among thousands is the only one that is looked at and handed over', () => {
        const { field, frame } = createField(), random = createRandom(3), figures = Array.from({ length: 3000 }, () => field.add('B3')!);
        figures.forEach((figure) => figure.place.set((random() - 0.5) * 20000, 0, (random() - 0.5) * 20000));
        figures[70].place.set(0, 0, 0);
        frame();
        figures[70].place.x += 3;
        const { judged, numbers, poses, roster, ranges } = frame();
        expect({ judged, numbers, poses, roster }).toEqual({ judged: 1, numbers: true, poses: false, roster: false });
        expect(ranges[0].length).toBe(1);
        expect(ranges[0][0].count).toBe(24);
        // Somebody whom one does not see is not handed over at all.
        const away = figures.find(({ isInView }) => !isInView)!;
        away.place.y += 1;
        expect(frame()).toEqual({ judged: 1, numbers: false, poses: false, heap: false, roster: false, ranges: [[], [], []] });
    });
    test('setting a figure to what it is already is no change', () => {
        const { field, frame } = createField(), figure = field.add('A4')!;
        figure.place.set(5, 6, 7);
        figure.face(1);
        figure.soot = 0.5;
        frame();
        figure.place.set(5, 6, 7);
        figure.face(1);
        figure.soot = 0.5;
        figure.isVisible = true;
        expect(frame().judged).toBe(0);
        figure.soot = 0.6;
        expect(frame().judged).toBe(1);
    });
    test('when the view moves, whole cells of the map are judged at once', () => {
        const { field, frame, look } = createField(), random = createRandom(5);
        for (let i = 0; i < 4000; i++) {
            field.add('A1')!.place.set((random() - 0.5) * 30000, 0, (random() - 0.5) * 30000);
        }
        frame();
        look(10, 10);
        const { judged } = frame();
        expect(judged).toBeGreaterThan(0);
        expect(judged).toBeLessThan(400);
    });
    test('all models of a pack are one draw call, and nobody in view is none', () => {
        const { field, frame, look, meshes, inside } = createField();
        for (let i = 0; i < 60; i++) {
            const figure = field.add(`${i % 2 ? 'A' : 'B'}${i % 6}`)!;
            figure.place.set(i * 8 - 240, 0, 0);
            figure.state = i % 5 ? '' : 'broken';
        }
        frame();
        expect(meshes().length).toBe(2);
        expect(meshes().map((mesh) => draw(mesh, inside).count)).toEqual([1, 1]);
        expect(meshes().reduce((sum, mesh) => sum + draw(mesh, inside).calls.length, 0)).toBe(12);
        look(9000, 9000);
        frame();
        expect(meshes().length).toBe(0);
        // The scene is no longer for it: one object per pack, however many models there are.
        expect(field.group.children.length).toBe(2);
    });
    test('a frame that was not drawn takes nothing with it', () => {
        const { field, frame } = createField(), figures = Array.from({ length: 300 }, () => field.add('A3')!);
        frame();
        figures[0].rust = 0.5;
        frame(false);
        figures[200].rust = 0.5;
        expect(frame().ranges[0].map(({ count }) => count)).toEqual([24, 24]);
        figures[0].rust = 0.6;
        expect(frame().ranges[0].length).toBe(1);
    });
    test('marks on a figure leave nothing behind when they are gone', () => {
        const { field, frame, meshes, inside } = createField(), figure = field.add('B5')!, picture = createPicture();
        const kinds = () => meshes().map((mesh) => draw(mesh, inside).calls.length);
        for (let i = 0; i < 200; i++) {
            const coat = createModel('coat', createSource(900, picture, undefined, 3), 30, { '': [0, 900] });
            figure.coats = [coat];
            frame();
            expect(kinds()).toEqual([1, 1]);
            figure.coats = undefined;
            field.forget(coat);
        }
        frame();
        expect(kinds()).toEqual([1]);
        const shapes = [...(field as unknown as { shapes: Map<unknown, { size: number; geometry: THREE.BufferGeometry }> }).shapes.values()];
        expect(shapes.map(({ size }) => size)).toEqual([0]);
        // Two hundred of them have had room for as many as were there at the same time.
        expect(shapes[0].geometry.index!.count).toBe(16384);
    });
    test('a mark that is forgotten while somebody wears it comes back', () => {
        const { field, frame, meshes, inside } = createField(), figure = field.add('B5')!, coat = createModel('coat', createSource(9, createPicture(), undefined, 3), 30, { '': [0, 9] });
        figure.coats = [coat];
        frame();
        field.forget(coat);
        frame();
        expect(meshes().map((mesh) => draw(mesh, inside).calls.map(({ figures }) => figures.length))).toEqual([[1], [1]]);
    });
    test('weak devices get the big shapes of the same models', () => {
        const { field, frame, meshes, inside } = createField();
        field.add('A0');
        field.add('A5');
        frame();
        const count = () => draw(meshes()[0], inside).calls.map(({ corners }) => corners.length);
        expect(count()).toEqual([30, 45]);
        field.simple = true;
        frame();
        expect(count()).toEqual([3, 3]);
        field.simple = false;
        frame();
        expect(count()).toEqual([30, 45]);
    });
    test('gives everything back at the end', () => {
        const { field, frame, released, models } = createField(), gone: string[] = [];
        field.add('A0');
        field.add('B5')!.coats = [createModel('coat', createSource(9, createPicture(), undefined, 3), 30, { '': [0, 9] })];
        frame();
        field.group.children.forEach((mesh) => (mesh as THREE.Mesh).geometry.addEventListener('dispose', () => gone.push('geometry')));
        field.dispose();
        expect(gone.length).toBe(3);
        expect(field.group.children.length).toBe(0);
        expect(released).toEqual([models.get('A0')!.source.picture, models.get('B0')!.source.picture]);
        expect(field.size).toBe(0);
    });
});
const rests = new Map<LoadedModel, number[]>();
/** The matrices of a model that does not move: every part at its pivot. */
function restOf({ model }: Figure): number[] {
    let rest = rests.get(model);
    if (!rest) {
        rest = [];
        let x = 0, y = 0;
        for (const { pivot } of model.def.parts) {
            x += pivot[0];
            y += pivot[1];
            rest.push(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, 0);
        }
        rests.set(model, rest);
    }
    return rest;
}
