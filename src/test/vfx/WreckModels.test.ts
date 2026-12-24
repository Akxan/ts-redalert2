import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { FigureField } from '@/engine/view3d/model/FigureField';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { Range } from '@/engine/view3d/model/ModelPack';
import { BurningCrew } from '@/engine/vfx/wreck/pieces/BurningCrew';
import { NumberTable } from '@/engine/vfx/wreck/skin/NumberTable';
import { cutSkin } from '@/engine/vfx/wreck/skin/SkinMesh';
import { createSkinModel, type SkinnedSolid } from '@/engine/vfx/wreck/skin/SkinModel';
import { createSkinPart, readSkin } from '@/engine/vfx/wreck/skin/skinPart';
import { shatterSolid } from '@/engine/vfx/wreck/solid/carve';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { sortBlades, skinMachine } from '@/engine/vfx/wreck/skin/machineSkin';
import { skinShell } from '@/engine/vfx/wreck/skin/shellSkin';
import type { Part } from '@/engine/vfx/wreck/solid/Solid';
import { VOXEL } from '@/engine/vfx/wreck/units';
import { EventType } from '@/game/event/EventType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { createMachine, createModel, boxCorners, FakeModels } from './pieceFixture';
import { createPerson } from './personFixture';
import { createHouse, createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const createTank = () => createMachine('TANK', [
    ['hull', undefined, [0, 0, 0], { half: [70, 14, 34], at: [0, 34, 0] }],
    ['turret', 'hull', [6, 48, 0], { half: [28, 10, 22], at: [0, 10, 0] }],
    ['barrel', 'turret', [28, 10, 0], { half: [34, 3, 3], at: [34, 0, 0] }],
    ['trackL0', 'hull', [0, 0, 0], { half: [68, 12, 6], at: [0, 12, -34] }],
    ['trackR0', 'hull', [0, 0, 0], { half: [68, 12, 6], at: [0, 12, 34] }],
    ...[-40, 0, 40].flatMap((x, i) => [-1, 1].map((side) => [`wheel${side < 0 ? 'L' : 'R'}${i}`, 'hull', [x, 12, side * 42], { half: [11, 11, 4] }] as [string, string, [number, number, number], { half: [number, number, number] }])),
], { kind: 'vehicle' });
const createCopter = () => createMachine('COPTER', [
    ['body', undefined, [0, 0, 0], { half: [60, 20, 18], at: [0, 20, 0] }, { half: [45, 6, 6], at: [-100, 30, 0] }],
    ['rotor', 'body', [10, 42, 0], { half: [6, 4, 6], at: [0, 4, 0] }],
    ['rotorBlades', 'rotor', [0, 8, 0], { half: [40, 1, 4], at: [50, 0, 0] }, { half: [40, 1, 4], at: [-50, 0, 0] }, { half: [4, 1, 40], at: [0, 0, 50] }, { half: [4, 1, 40], at: [0, 0, -50] }],
], {
    kind: 'aircraft', anims: {
        rotor: { kind: 'spin', part: 1, axis: [0, 1, 0], turnsPerSecond: 5, blades: { part: 2, count: 4, from: [1, 0, 0], radius: 90, width: 8, root: 0.1, tip: 0.9 } },
    },
});
/** Two cells wide and deep and 220 high, with a chimney. Models of buildings begin at the north corner. */
const createHall = () => createMachine('HALL', [
    ['body', undefined, [0, 0, 0], { half: [200, 110, 200], at: [256, 110, 256] }],
    ['chimney', 'body', [120, 220, 120], { half: [18, 60, 18], at: [0, 60, 0] }],
], { kind: 'building' });

function finish<T>(steps: Generator<unknown, T, unknown>): NonNullable<T> {
    for (;;) {
        const { done, value } = steps.next();
        if (done) {
            return value as NonNullable<T>;
        }
    }
}
/** World units from its lowest to its highest triangle along an axis of the solid. */
function getReach({ solid: { places }, center }: Part, axis: 0 | 1 | 2): [number, number] {
    const own = Array.from({ length: places.length / 3 }, (_, i) => (places[i * 3 + axis] + [center.x, center.y, center.z][axis]) * VOXEL);
    return [Math.min(...own), Math.max(...own)];
}
/** A match whose objects are shown as models. */
function createMatch(models: Record<string, LoadedModel>, options: Parameters<typeof createWreckScene>[0] = {}) {
    const figures = new Map<object, Figure>(), source = new FakeModels(models);
    Object.assign(source, { find: (thing: object) => figures.get(thing) });
    const scene = createWreckScene(options);
    scene.ctx.models.source = source;
    scene.run(0.05);
    const own = (name: string) => [...source.figures].filter(({ model }) => model.source.base && model.name.startsWith(name));
    return {
        ...scene, source,
        put: (thing: object, name: string, x: number, y: number, z: number, angle = 0) => {
            const figure = source.make(name)!;
            figure.place.set(x, y, z);
            figure.face(angle);
            figure.rust = 0.3;
            figures.set(thing, figure);
            return figure;
        },
        /** The pieces that were cut out of a model. */
        own,
        everything: () => [...source.figures].filter(({ model }) => model.source.base),
    };
}

describe('a machine that is cut out of its model', () => {
    test('comes apart where a real one does', () => {
        const art = finish(skinMachine(createTank(), { scale: 1, isPlain: false }));
        expect(getReach(art.hull, 0)[1]).toBeLessThan(72);
        expect(getReach(art.hull, 2)[1]).toBeLessThan(50);
        expect(getReach(art.turret!, 2)).toEqual([expect.closeTo(48, -1), expect.closeTo(68, -1)]);
        expect(art.pivot).toMatchObject({ x: expect.closeTo(6 / VOXEL, 1), z: expect.closeTo(48 / VOXEL, 1) });
        expect(getReach(art.gun!.part, 0)[1]).toBeGreaterThan(90);
        expect(art.gun!.hinge.x).toBeCloseTo(34 / VOXEL, 1);
        expect(art.hasTracks).toBe(true);
        expect(art.wheels).toHaveLength(6);
        expect(art.rotors).toHaveLength(0);
    });

    test('has a rotor whose blades fly off one by one', () => {
        const art = finish(skinMachine(createCopter(), { scale: 1, isPlain: false })), [rotor] = art.rotors;
        expect(art.rotors).toHaveLength(1);
        expect(rotor.axis).toEqual([0, expect.closeTo(0), 1]);
        expect(rotor.blades).toMatchObject({ count: 4, turnsPerSecond: 5 });
        const blades = sortBlades(rotor.blades!, rotor.axis);
        expect(blades).toHaveLength(4);
        const middles = blades.map(({ center: { x, y } }) => [Math.round((x * VOXEL - 10) / 50), Math.round((y * VOXEL) / 50)].map((value) => value + 0));
        expect(new Set(middles.map(String))).toEqual(new Set(['1,0', '-1,0', '0,1', '0,-1']));
    });
});

const shell = { obj: undefined, weapon: undefined };
describe('wrecks of the 3D view', () => {
    test('a tank bursts into pieces of itself, and nothing of them stays for ever', () => {
        const { source, put, own, everything, kill, run } = createMatch({ TANK: createTank() });
        const tank = createObject('Vehicle', 12, 12), figure = put(tank, 'TANK', 12 * TILE, 0, 12 * TILE, 0.7);
        kill(tank, shell);
        run(0.3);
        expect(own('TANK').length).toBeGreaterThan(0);
        // What was there is still itself: as rusty, and in its place.
        const [hull] = own('TANK').sort((a, b) => b.model.source.index.count - a.model.source.index.count);
        expect(hull.rust).toBeGreaterThan(0.2);
        expect(Math.hypot(hull.place.x - figure.place.x, hull.place.z - figure.place.z)).toBeLessThan(120);
        run(6);
        for (const { place, scale } of everything()) {
            expect(scale).toBeGreaterThan(0);
            expect(place.y).toBeLessThan(400);
            expect(place.y).toBeGreaterThan(-60);
        }
        source.figures.delete(figure);
        run(260, 20);
        expect(everything()).toHaveLength(0);
        expect(source.figures.size).toBe(0);
    });

    test('what glows stays free of the snow that covers the rest', () => {
        const { source: { climate }, put, everything, kill, run } = createMatch({ TANK: createTank() });
        const tank = createObject('Vehicle', 12, 12);
        put(tank, 'TANK', 12 * TILE, 0, 12 * TILE);
        climate.snow = climate.snowfall = 1;
        kill(tank, shell);
        run(1);
        // Whatever lies around it, new things begin clean.
        expect(everything().every(({ snow }) => snow < 0.1)).toBe(true);
        run(24);
        const snowOf = (isWanted: (heat: number) => boolean) => everything().filter(({ heat }) => isWanted(heat)).map(({ snow }) => snow);
        expect(Math.max(...snowOf((heat) => heat < 0.02))).toBeGreaterThan(0.1);
        expect(Math.max(0, ...snowOf((heat) => heat > 0.3))).toBeLessThan(0.08);
        run(90);
        expect(Math.max(...everything().map(({ snow }) => snow))).toBeGreaterThan(0.6);
    });

    test('vehicles push a hull out of their way, soldiers do not', () => {
        const { ctx, put, kill, run, tools } = createMatch({ TANK: createTank() }, { seed: 9 }), tank = createObject('Vehicle', 12, 12);
        put(tank, 'TANK', 12 * TILE, 0, 12 * TILE, 0.4);
        kill(tank, shell);
        run(9);
        const [hull] = [...tools.solids.landed].sort((a: any, b: any) => b.voxels - a.voxels), { body } = hull, start = { x: body.x, z: body.z };
        const size = { front: 70, rear: 70, side: 38, top: 70 };
        // The deepest point of the hull inside a vehicle.
        const measure = (x: number, z: number) => {
            let deepest = 0;
            for (let i = 0; i < body.support.length; i += 3) {
                const [px, pz] = [0, 6].map((row) => body.rotation[row] * body.support[i] + body.rotation[row + 1] * body.support[i + 1] + body.rotation[row + 2] * body.support[i + 2]);
                deepest = Math.max(deepest, Math.min(size.front - Math.abs(body.x + px - x), size.side - Math.abs(body.z + pz - z)));
            }
            return deepest;
        };
        const drive = (mass: number) => {
            let worst = 0;
            for (let way = -260; way < 420; way += 4) {
                const x = start.x + way, z = start.z + 9;
                ctx.bodies.meet({ x, y: 0, z, dirX: 1, dirZ: 0, vx: 200, vz: 0 }, size, mass);
                worst = Math.max(worst, measure(x, z));
                run(0.02, 50);
            }
            return worst;
        };
        drive(1);
        expect(Math.hypot(body.x - start.x, body.z - start.z)).toBeLessThan(1);
        expect(drive(45)).toBeLessThan(9);
        // Off to the side on which it was, and not far away.
        expect(body.z).toBeLessThan(start.z - 20);
        expect(body.x).toBeGreaterThan(start.x);
        expect(body.x).toBeLessThan(start.x + 420);
        run(3);
        expect(body.isAsleep).toBe(true);
        expect(Math.abs(hull.bottom)).toBeLessThan(8);
    });

    test('the pictures of the wreck are left to the classic view', () => {
        const { ctx, source, put, own, kill, run } = createMatch({ TANK: createTank() });
        const tank = createObject('Vehicle', 12, 12);
        put(tank, 'TANK', 12 * TILE, 0, 12 * TILE);
        kill(tank, shell);
        run(0.4);
        expect(own('TANK').length).toBeGreaterThan(0);
        ctx.models.source = undefined;
        run(0.3);
        ctx.models.source = source;
        run(4);
        expect(ctx.models.isShown).toBe(true);
    });

    test('a helicopter falls with a rotor that runs down, and breaks its blades on the ground', () => {
        const { source, put, own, run, events, module } = createMatch({ COPTER: createCopter() }, {
            match: { renderableManager: { getRenderableByGameObject: () => ({ poseObj: { visible: true }, isLeftToWreck: false, crashElsewhere() { this.isLeftToWreck = true; } }), createTransientAnim: () => { } } },
        });
        (module as any).aircraft.fates.choose = () => 'hardLanding';
        const craft = createObject('Aircraft', 12, 12, {
            name: 'SHAD', isCrashing: true, direction: 90, rules: { strength: 175, locomotor: LocomotorType.Jumpjet, explosion: ['BOOM'] },
            art: { isVoxel: true, remapable: true, paletteType: 0, imageName: 'copter' },
        });
        Object.assign(craft.position.worldPosition, { y: 520 });
        put(craft, 'COPTER', 12 * TILE, 520, 12 * TILE);
        events.dispatch({ type: EventType.ObjectCrashing, gameObject: craft } as any);
        run(0.4);
        const early = source.whirls.splice(0);
        expect(early.length).toBeGreaterThan(10);
        // A share of the full speed.
        expect(early[0].speed).toBeGreaterThan(0.9);
        for (let i = 0; i < 80 && own('COPTER').some(({ place }) => place.y > 90); i++) {
            run(0.1);
        }
        const late = source.whirls.splice(0);
        expect(late.at(-1)?.speed ?? 0).toBeLessThan(0.75 * early[0].speed);
        run(1.5);
        source.whirls.length = 0;
        run(0.2);
        // Nothing turns on the ground any more.
        expect(source.whirls).toHaveLength(0);
        expect(own('COPTER').length).toBeGreaterThan(1);
    });
});

describe('buildings of the 3D view', () => {
    test('are cut into walls, floors and what stands on the roof', () => {
        const art = finish(skinShell(createHall(), { footprint: { width: 512, depth: 512 }, core: 'stone', isPlain: false }));
        // Its lowest floor stays on the ground when everything above it falls.
        expect(art.floor!.solid.half[2]).toBeLessThan(0.1);
        expect(getReach(art.floor!, 0)[1] - getReach(art.floor!, 0)[0]).toBeGreaterThan(200);
        expect(art.height * VOXEL).toBeCloseTo(220, -1);
        expect(art.spires).toHaveLength(1);
        expect(art.spires[0].foot.z * VOXEL).toBeCloseTo(220, -1);
        // The middle of the footprint is the origin.
        expect(getReach(art.whole, 0).map(Math.abs)).toEqual([expect.closeTo(200, -1), expect.closeTo(200, -1)]);
        const [low, high] = getReach(art.inside!, 2);
        expect(low).toBeGreaterThan(-5);
        expect(high).toBeLessThan(220);
    });

    test('fall as blocks of themselves, leave a heap and are gone in the end', () => {
        const { ctx, source, put, own, everything, kill, run, module } = createMatch({ HALL: createHall() });
        const seen = new Set<string>(), { solids } = (module as any).tools;
        const house = createHouse(12, 12);
        const figure = put(house, 'HALL', 12 * TILE, 0, 12 * TILE);
        kill(house, shell);
        run(0.5);
        expect(own('HALL').length).toBeGreaterThan(4);
        expect(own('HALL').every(({ rust }) => rust > 0.2)).toBe(true);
        for (let i = 0; i < 40; i++) {
            run(0.2);
            own('HALL').forEach(({ model, state }) => seen.add(model.name + state));
            for (const { place } of everything()) {
                expect(place.y).toBeLessThan(700);
                expect(Number.isFinite(place.x + place.y + place.z)).toBe(true);
            }
        }
        expect(seen.size).toBeGreaterThan(4);
        source.figures.delete(figure);
        run(260, 20);
        expect(solids.count).toBe(0);
        expect(everything()).toHaveLength(0);
        expect(ctx.models.isShown).toBe(true);
    });

    test('survive a change of the view in the middle of their fall', () => {
        const { ctx, source, put, own, kill, run } = createMatch({ HALL: createHall() });
        const house = createHouse(12, 12);
        put(house, 'HALL', 12 * TILE, 0, 12 * TILE);
        kill(house, shell);
        run(0.6);
        expect(own('HALL').length).toBeGreaterThan(0);
        // The other view takes all its figures along.
        ctx.models.source = undefined;
        source.figures.clear();
        run(0.5);
        expect(source.figures.size).toBe(0);
        ctx.models.source = source;
        run(3);
        expect(ctx.bodies.count).toBeGreaterThanOrEqual(0);
    });
});

describe('a burning crew of the 3D view', () => {
    const PEOPLE = Object.fromEntries(['CONS', 'GI', 'INIT', 'CIVA'].map((name) => [name, createPerson(name)]));

    test('runs, falls, gets black and goes into the ground', () => {
        const { ctx, source, tools, run } = createMatch(PEOPLE), crew: BurningCrew = tools.crew;
        crew.bailOut(12 * TILE, 12 * TILE, 0.5, 0xff0000);
        run(0.3);
        expect(source.figures.size).toBe(1);
        const [man] = source.figures, start = man.place.clone(), { soot } = man;
        expect(man.scale).toBeLessThan(1);
        expect(soot).toBeGreaterThan(0.3);
        run(1.5);
        expect(man.place.distanceTo(start)).toBeGreaterThan(80);
        run(6);
        const lies = man.place.clone();
        expect(man.soot).toBeGreaterThan(0.9);
        run(20);
        expect(man.place.distanceTo(lies)).toBe(0);
        run(34);
        expect(source.figures.size === 0 || man.place.y < lies.y).toBe(true);
        run(3);
        expect(source.figures.size).toBe(0);
        expect(crew.count).toBe(0);
        expect(ctx.models.isShown).toBe(true);
    });

    test('is gone with the option for blood, and after a change of the view nobody removes what is not there', () => {
        const { ctx, source, tools, run } = createMatch(PEOPLE), crew: BurningCrew = tools.crew, { gore } = ctx.source.settings;
        crew.bailOut(12 * TILE, 12 * TILE, 0.5);
        run(0.2);
        gore.value = false;
        expect(source.figures.size).toBe(0);
        gore.value = true;
        crew.bailOut(12 * TILE, 12 * TILE, 0.5);
        run(0.2);
        source.figures.clear();
        ctx.models.source = undefined;
        run(1);
        // He goes on as a picture.
        expect(crew.count).toBe(1);
        run(20);
        expect(crew.count).toBe(0);
    });
});

describe('the line around a figure', () => {
    /** Numbers of the outlines that a field draws, 0 = none. */
    function findLines(zoom: number, sizes: readonly number[], reach?: number): number[] {
        const box = (half: number) => createModel(`BOX${half}`, boxCorners({ half: [half, half, half] }));
        const uniform = () => ({ value: 0 });
        const field = new FigureField({ team: () => 3, texture: new THREE.DataTexture() } as any,
            { uTime: uniform(), uWind: uniform(), uClimate: uniform(), uFrost: uniform() } as any);
        const figures = sizes.map((half) => Object.assign(field.show(box(half)), { reach }));
        field.update({ isNear: () => true } as any, zoom);
        expect(figures.every(({ isInView }) => isInView)).toBe(true);
        // The group also holds an empty mesh that makes the shader of the building sites ready.
        return field.group.children.filter(({ visible }) => visible).map((mesh: any) => mesh.geometry.getAttribute('aLook').getY(0));
    }

    test('is left out for things of a few pixels, as soon as they are that small', () => {
        const [small, large] = findLines(1, [4, 40]);
        expect(small).toBe(0);
        expect(large).toBeGreaterThan(0);
        expect(findLines(4, [4, 40])[0]).toBeGreaterThan(0);
        // A cut piece says how large it is, its model has the size of the whole.
        expect(findLines(1, [40], 5)).toEqual([0]);
    });
});

describe('a model in small triangles', () => {
    const cutHall = () => finish(cutSkin(createHall(), { frame: { axes: [0, 0, -1, -1, 0, 0, 0, 1, 0], offset: [0, 0, 0], scale: 1 }, edge: 40, most: 4000 }));

    test('has no long edges and no gaps, and keeps its surface', () => {
        const { count, corners, points, beside, areas } = cutHall();
        let longest = 0;
        for (let edge = 0; edge < count * 3; edge++) {
            const a = corners[edge] * 3, b = corners[edge % 3 === 2 ? edge - 2 : edge + 1] * 3;
            longest = Math.max(longest, Math.hypot(points[a] - points[b], points[a + 1] - points[b + 1], points[a + 2] - points[b + 2]) * VOXEL);
            // Boxes are closed, so there is something beyond every edge, and it knows about this side too.
            expect(beside[edge]).toBeGreaterThanOrEqual(0);
            expect([...beside.subarray(beside[edge] * 3, beside[edge] * 3 + 3)]).toContain(Math.floor(edge / 3));
        }
        expect(longest).toBeLessThan(180);
        const boxes = 2 * (400 * 400 + 2 * 400 * 220) + 2 * (36 * 36 + 2 * 36 * 120);
        expect(areas.reduce((sum, area) => sum + area, 0) * VOXEL ** 2).toBeCloseTo(boxes, -3);
    });

    test('pieces share its vertices and show the thickness of the wall only where they broke', () => {
        const mesh = cutHall(), { solid } = createSkinPart(readSkin(mesh, 'stone'));
        const whole = createSkinModel([solid as SkinnedSolid]);
        expect(whole.source.index.count).toBe(mesh.count * 3);
        const parts = shatterSolid(solid, 12, new VfxRandom(3), 0).map((part) => part.solid as SkinnedSolid), broken = createSkinModel(parts);
        const ranges = Object.values(broken.def.states!) as Range[], { aNormal: { array: normals }, position: { array: places } } = broken.source.attributes;
        expect(ranges).toHaveLength(parts.length);
        ranges.forEach(([first, count], i) => {
            expect(first).toBe(i ? ranges[i - 1][0] + ranges[i - 1][1] : 0);
            // Six vertices for every edge that has lost its neighbour.
            const own = parts[i].skin.triangles.length * 3;
            expect(count).toBeGreaterThan(own);
            expect((count - own) % 6).toBe(0);
            for (let vertex = (first + own) * 4; vertex < (first + count) * 4; vertex += 4) {
                expect(Math.hypot(normals[vertex], normals[vertex + 1], normals[vertex + 2])).toBeGreaterThan(120);
                expect(places[vertex + 1]).toBeGreaterThan(-40);
            }
        });
    });

    test('its table finds every number again', () => {
        const table = new NumberTable(4), known = new Map<string, number>(), random = new VfxRandom(11);
        for (let i = 0; i < 5000; i++) {
            const [a, b, c] = [random.int(-40, 40), random.int(-9, 9), random.int(-4, 4)], key = `${a},${b},${c}`;
            expect(table.get(a, b, c)).toBe(known.get(key) ?? -1);
            if (i % 3) {
                expect(table.add(a, b, c, i)).toBe(known.get(key) ?? -1);
                known.has(key) || known.set(key, i);
            }
            else {
                table.set(a, b, c, i);
                known.set(key, i);
            }
        }
    });
});

describe('many things that die in the same moment', () => {
    const createStreet = () => {
        const match = createMatch({ HALL: createHall(), TANK: createTank() });
        const houses = [9, 16, 23].map((rx) => createHouse(rx, 12)), tanks = [8, 12, 16, 20, 24].map((rx) => createObject('Vehicle', rx, 24));
        houses.forEach((house, i) => match.put(house, 'HALL', (9 + i * 7) * TILE, 0, 12 * TILE));
        tanks.forEach((tank, i) => match.put(tank, 'TANK', (8 + i * 4) * TILE, 0, 24 * TILE, i));
        const own = [...match.source.figures];
        return { ...match, houses, tanks, copies: () => [...match.source.figures].filter((figure) => !figure.model.source.base && !own.includes(figure)), figures: own };
    };

    test('begin to break one after the other, and until then they stand there as they were', () => {
        const { houses, tanks, kill, run, copies, figures, everything } = createStreet();
        [...houses, ...tanks].forEach((thing) => kill(thing, shell));
        expect(copies()).toHaveLength(7);
        for (const copy of copies()) {
            const same = figures.find(({ place, model }) => place.equals(copy.place) && model === copy.model)!;
            expect(copy).toMatchObject({ rust: 0.3, state: same.state, team: same.team });
            expect(copy.turn.equals(same.turn)).toBe(true);
        }
        // The first frame has enough to do with the first one.
        for (const count of [7, 6, 5, 2, 0]) {
            run(1 / 60);
            expect(copies()).toHaveLength(count);
        }
        expect(new Set(everything().map(({ model }) => model.name.slice(0, 4)))).toEqual(new Set(['HALL', 'TANK']));
    });

    test('go on in the classic view if that is chosen meanwhile', () => {
        const { houses, kill, run, ctx } = createStreet();
        houses.forEach((house) => kill(house, shell));
        ctx.models.source = undefined;
        run(3);
    });
});
