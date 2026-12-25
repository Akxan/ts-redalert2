import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { EventType } from '@/game/event/EventType';
import type { Figure } from '@/engine/view3d/model/Figure';
import { POSITION_STEP } from '@/engine/view3d/model/ModelPack';
import { ModelPlaces } from '@/engine/vfx/core/ModelPlaces';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { MarkKind, Part, type HitMark } from '@/engine/vfx/hits/HitState';
import { HitSource } from '@/engine/vfx/hits/HitSource';
import { MarkPicture, type Area } from '@/engine/vfx/hits/model/MarkPicture';
import type { Stuff } from '@/engine/vfx/hits/model/markPainters';
import { ModelMarks } from '@/engine/vfx/hits/model/ModelMarks';
import { ModelTargets } from '@/engine/vfx/hits/model/ModelTargets';
import { WoundCoats } from '@/engine/vfx/hits/model/WoundCoats';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { createHitScene, createHouse, createSoldier, createTank } from './hitFixture';
import { createPerson } from './personFixture';
import { createMachine, createPlaces, FakeModels } from './pieceFixture';
import { expectNoErrors, restoreQuality } from './wreckFixture';

afterEach(() => {
    expectNoErrors();
    restoreQuality();
});
/** Looks along +x. Its turret stands behind the middle. */
const TANK = createMachine('TANK', [
    ['body', undefined, [0, 0, 0], { half: [100, 25, 50], at: [0, 30, 0] }],
    ['turret', 'body', [-20, 55, 0], { half: [40, 15, 30], at: [0, 15, 0] }],
    ['barrel', 'turret', [40, 15, 0], { half: [60, 4, 4], at: [60, 0, 0] }],
], { kind: 'vehicle', states: { damaged: [0, 36] } });
const HOUSE = createMachine('HOUSE', [['body', undefined, [0, 0, 0], { half: [200, 120, 200], at: [256, 120, 256] }]], { kind: 'building' });
const picture = new MarkPicture();
while (!picture.isReady) {
    picture.prepare();
}
const FRONT = { x: 100, y: 30, z: 0, nx: 1, ny: 0, nz: 0, piece: 0, part: Part.Body };
let seeds = 0;
const createMark = (more: Partial<HitMark> = {}): HitMark => ({ kind: MarkKind.Pit, size: 1, turn: 0, heat: 0, born: 0, seed: ++seeds, ...FRONT, ...more });
/** Middle of what is painted on a figure, in world units from its origin. */
const findMiddle = ({ coats = [], model: { def: { parts } } }: Figure) => {
    const { position, aPart } = coats[0].source.attributes, middle = new THREE.Vector3(), corner = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
        corner.fromBufferAttribute(position, i).multiplyScalar(POSITION_STEP);
        for (let part = aPart.array[i * 4]; part >= 0; part = parts[part].parent) {
            corner.add(new THREE.Vector3(...parts[part].pivot));
        }
        middle.add(corner);
    }
    return middle.divideScalar(position.count);
};

test('the picture of the marks has room for all of them, each in its place, painted a few per frame', () => {
    const fresh = new MarkPicture(), areas: Area[] = [];
    let frames = 0;
    for (; !fresh.isReady; frames++) {
        fresh.prepare();
    }
    expect(frames).toBeWithin(40, 240);
    for (const stuff of ['hull', 'concrete', 'steel', 'wood', 'flesh'] as Stuff[]) {
        for (let kind = MarkKind.Blood; kind <= MarkKind.Leak; kind++) {
            areas.push(...(fresh.find(kind, stuff)?.areas.flat() ?? []));
        }
    }
    const { width, height, data } = fresh.texture.image, all = [...new Set(areas)];
    expect(all.length).toBeGreaterThan(100);
    for (const [i, area] of all.entries()) {
        expect(area.x + area.width).toBeLessThanOrEqual(width);
        expect(area.y + area.height).toBeLessThanOrEqual(height);
        expect(all.slice(0, i).every((other) => area.x >= other.x + other.width || other.x >= area.x + area.width || area.y >= other.y + other.height || other.y >= area.y + area.height)).toBe(true);
        let painted = 0;
        for (let y = area.y; y < area.y + area.height; y++) {
            for (let x = area.x; x < area.x + area.width; x++) {
                painted += data![(y * width + x) * 2] ? 1 : 0;
            }
        }
        expect(painted).toBeGreaterThan(area.width * area.height * 0.04);
    }
    expect(fresh.texture.mipmaps).toHaveLength(2);
});

describe('marks on a model', () => {
    const setUp = (tier: QualityTier = EffectsQuality.High, painted = picture) => {
        const { places, source } = createPlaces({ TANK, HOUSE }), marks = new ModelMarks(places, painted);
        marks.applyQuality(getQualityProfile(tier));
        const enter = (thing: object) => {
            const figure = source.show(TANK);
            source.placed.set(thing, figure);
            return figure;
        };
        return { places, source, marks, enter };
    };

    test('lie where the hit was and move with the part that was hit', () => {
        const { marks, enter } = setUp(), [tank, other] = [{}, {}], figures = [enter(tank), enter(other)];
        marks.begin();
        marks.paint(tank, figures[0], [createMark({ y: 35, z: 20 })], 'hull', 0);
        marks.paint(other, figures[1], [createMark({ x: -20, y: 85, piece: 1, nx: 0, ny: 1 })], 'hull', 0);
        const [front, roof] = figures.map(findMiddle);
        expect([front.x, front.z].map(Math.round)).toEqual([100, 20]);
        expect(front.y).toBeWithin(31, 39);
        expect([roof.x, roof.y, roof.z].map((way) => Math.round(way) + 0)).toEqual([-20, 85, 0]);
        expect(figures.map(({ coats }) => coats![0].source.attributes.aPart.array[0])).toEqual([0, 1]);
    });

    test('wait until their picture is painted', () => {
        const fresh = new MarkPicture(), { marks, enter } = setUp(EffectsQuality.High, fresh), tank = {}, figure = enter(tank), own = [createMark()];
        marks.begin();
        marks.paint(tank, figure, own, 'hull', 0);
        expect(figure.coats).toBeUndefined();
        while (!fresh.isReady) {
            fresh.prepare();
        }
        marks.paint(tank, figure, own, 'hull', 0);
        expect(figure.coats).toHaveLength(1);
    });

    test('are only made anew when something of them has changed, and what they were is thrown away', () => {
        const { marks, enter, source } = setUp(), tank = {}, figure = enter(tank), own = [createMark({ kind: MarkKind.Hole, heat: 1 })];
        const show = (now: number) => {
            marks.begin();
            marks.paint(tank, figure, own, 'hull', now);
            return figure.coats?.[0];
        };
        const first = show(0);
        expect(first).toBeDefined();
        expect(show(0.01)).toBe(first);
        // It cools down.
        const cold = show(60);
        expect(cold).not.toBe(first);
        own.push(createMark({ z: 30 }));
        const two = show(60);
        expect(two!.source.attributes.position.count).toBeGreaterThan(cold!.source.attributes.position.count);
        figure.state = 'damaged';
        const damaged = show(60);
        expect(damaged).not.toBe(two);
        own.length = 0;
        expect(show(60)).toBeUndefined();
        expect(source.forgotten).toEqual([first!, cold!, two!, damaged!]);
    });

    test('of many things at once come one after the other', () => {
        const { marks, enter } = setUp(), tanks = Array.from({ length: 5 }, () => ({})), figures = tanks.map(enter), own = tanks.map(() => [createMark()]);
        const count = () => {
            marks.begin();
            tanks.forEach((tank, i) => marks.paint(tank, figures[i], own[i], 'hull', 0));
            return figures.filter(({ coats }) => coats).length;
        };
        expect([count(), count(), count(), count()]).toEqual([2, 4, 5, 5]);
    });

    test('keep to the limit of the quality level, there are none on the lowest one', () => {
        for (const [tier, most] of [[EffectsQuality.Minimal, 0], [EffectsQuality.Low, 16]] as const) {
            const { marks, enter } = setUp(tier), tanks = Array.from({ length: 20 }, () => ({})), figures = tanks.map(enter), own = tanks.map(() => [createMark()]);
            for (let frame = 0; frame < 15; frame++) {
                marks.begin();
                tanks.forEach((tank, i) => marks.paint(tank, figures[i], own[i], 'hull', 0));
            }
            expect([marks.size, figures.filter(({ coats }) => coats).length]).toEqual([most, most]);
        }
    });

    test('go with their target, and with the view that has shown them', () => {
        const { marks, enter, source, places } = setUp(), [tank, other] = [{}, {}], figure = enter(tank), second = enter(other);
        marks.begin();
        marks.paint(tank, figure, [createMark()], 'hull', 0);
        marks.paint(other, second, [createMark()], 'hull', 0);
        source.placed.delete(tank);
        marks.begin();
        expect([marks.size, source.forgotten.length, figure.coats]).toEqual([1, 1, undefined]);
        const next = new FakeModels({ TANK });
        places.source = next;
        marks.begin();
        // The old view has taken its things off the graphics card by itself.
        expect([marks.size, source.forgotten.length, next.forgotten.length]).toEqual([0, 1, 0]);
    });

    test('that have lost their surface in another state are not shown there', () => {
        const { marks, enter } = setUp(), tank = {}, figure = enter(tank);
        marks.begin();
        marks.paint(tank, figure, [createMark({ y: 300 })], 'hull', 0);
        expect(figure.coats).toBeUndefined();
    });
});

describe('wounds on a model', () => {
    const PERSON = createPerson('GI');
    const setUp = () => {
        const { places, source } = createPlaces({ GI: PERSON }), wounds = new WoundCoats(places, picture);
        wounds.begin();
        return { places, source, wounds, enter: () => source.show(PERSON) };
    };
    const HIT = { kind: MarkKind.Pit, y: 95, piece: undefined };

    test('are shared by all who have the same one, dry after a while and stay when somebody dies', () => {
        const { wounds, enter, source } = setUp(), [one, two, other] = [enter(), enter(), enter()];
        wounds.show(one, [createMark(HIT)], 0);
        wounds.show(two, [createMark(HIT)], 1);
        wounds.show(other, [createMark({ ...HIT, nx: -1 })], 1);
        const [fresh] = one.coats!;
        expect(two.coats).toEqual([fresh]);
        expect(other.coats![0]).not.toBe(fresh);
        wounds.begin();
        wounds.show(one, [createMark(HIT)], 60);
        expect(one.coats![0]).not.toBe(fresh);
        expect([two.coats, source.forgotten.length]).toEqual([[fresh], 0]);
        wounds.hide(two);
        expect(two.coats).toBeUndefined();
        wounds.dispose();
        expect(source.forgotten).toHaveLength(3);
    });

    test('are on the body on the side of the hit and never on the weapon', () => {
        const { wounds, enter } = setUp(), weapon = PERSON.def.parts.findIndex(({ name }) => name === 'weapon');
        for (let direction = 0; direction < 8; direction++) {
            const figure = enter(), angle = (direction / 8) * Math.PI * 2, [nx, nz] = [Math.cos(angle), Math.sin(angle)];
            wounds.begin();
            wounds.show(figure, [createMark({ ...HIT, nx, nz })], 0);
            const { x, y, z } = findMiddle(figure);
            expect(x * nx + z * nz).toBeGreaterThan(2);
            expect(y).toBeWithin(50, 90);
            expect([...figure.coats![0].source.attributes.aPart.array].filter((_, i) => i % 4 === 0)).not.toContain(weapon);
        }
    });

    test('are cut out a few per frame', () => {
        const { wounds, enter } = setUp(), figures = Array.from({ length: 4 }, enter);
        const show = () => {
            figures.forEach((figure, i) => wounds.show(figure, [createMark({ ...HIT, nx: Math.cos(i * 1.6), nz: Math.sin(i * 1.6) })], 0));
            return figures.filter(({ coats }) => coats).length;
        };
        expect(show()).toBe(2);
        wounds.begin();
        expect(show()).toBe(4);
    });
});

describe('a model as a target', () => {
    const setUp = (model = TANK) => {
        const { places, source } = createPlaces({ TANK, HOUSE }), thing = {}, figure = source.show(model), targets = new ModelTargets(places);
        source.placed.set(thing, figure);
        figure.place.set(1000, 0, 500);
        return { figure, thing, targets, source, places };
    };
    const random = () => new VfxRandom(5);

    test('is hit on the side that the shot comes from, wherever it looks to', () => {
        const { figure, targets } = setUp();
        for (const angle of [0, 1, Math.PI / 2, 4]) {
            figure.face(angle);
            for (const [dx, dz] of [[1, 0], [0, 1], [-0.6, 0.8]]) {
                const { x, z, outX, outZ } = targets.strike(figure, { x: dx, y: 0, z: dz }, { spread: 0, shift: 0 }, random())!;
                expect((x - 1000) * dx + (z - 500) * dz).toBeLessThan(-20);
                expect(outX * dx + outZ * dz).toBeLessThan(-0.4);
            }
        }
    });

    test('is hit where the shot was seen, scattered shots stay on it', () => {
        const { figure, targets } = setUp(), way = { x: 0, y: -0.18, z: 0.984 };
        const { x, y, point } = targets.strike(figure, way, { place: { x: 1060, y: 40, z: 450 }, spread: 0, shift: 0 }, random())!;
        expect([Math.round(x), Math.round(y)]).toEqual([1060, 40]);
        expect(point).toMatchObject({ piece: 0, part: Part.Body });
        const chance = random();
        for (let i = 0; i < 100; i++) {
            expect(targets.strike(figure, way, { spread: 1, shift: i % 5 * 40 }, chance)).toBeDefined();
        }
    });

    test('carries a place on its turret round when that turns', () => {
        const { figure, targets } = setUp();
        const { point, x, z } = targets.strike(figure, { x: 0, y: -1, z: 0 }, { place: { x: 1010, y: 85, z: 500 }, spread: 0, shift: 0 }, random())!;
        expect([Math.round(x), Math.round(z), point.part, point.piece]).toEqual([1010, 500, Part.Turret, 1]);
        figure.pose.turn(1, 0, 1, 0, Math.PI / 2);
        figure.pose.compute();
        const turned = targets.show(figure, point);
        expect([turned.x, turned.z].map(Math.round)).toEqual([980, 470]);
        figure.face(Math.PI);
        expect(Math.round(targets.show(figure, point).z)).toBe(530);
    });

    test('is entered where the way of a shell first meets it', () => {
        const { figure, targets } = setUp(HOUSE);
        const way = [{ x: 800, y: 900, z: 756 }, { x: 1156, y: 400, z: 756 }];
        const hole = targets.enter(figure, way, { x: 1256, y: 0, z: 756 })!;
        expect([Math.round(hole.y), hole.outY]).toEqual([240, 1]);
        expect(targets.enter(figure, [{ x: 800, y: 900, z: 756 }], { x: 900, y: 800, z: 756 })).toBeUndefined();
        expect(targets.enter(figure, [], { x: 1256, y: 0, z: 756 })).toBeUndefined();
    });

    test('is still known at the moment of its end, but not when it hides', () => {
        const { figure, thing, targets, source, places } = setUp();
        targets.keep(thing);
        source.placed.delete(thing);
        expect(targets.find(thing)).toBe(figure);
        figure.isVisible = false;
        expect(targets.find(thing)).toBeUndefined();
        figure.isVisible = true;
        places.source = undefined;
        expect(targets.find(thing)).toBeUndefined();
        expect(new ModelTargets(new ModelPlaces()).find(thing)).toBeUndefined();
    });
});

describe('hits in the 3D view', () => {
    const setUp = (objects: ReturnType<typeof createTank>[]) => {
        const scene = createHitScene(objects), source = new FakeModels({ TANK, HOUSE });
        const show = (object: object, model = TANK) => {
            const figure = source.show(model), { x, y, z } = (object as (typeof objects)[number]).position.worldPosition;
            figure.place.set(x, y, z);
            source.placed.set(object, figure);
            return figure;
        };
        const open = () => (scene.ctx.models.source = source);
        return { ...scene, source, show, open };
    };

    test('paint a vehicle and a house where they are hit', () => {
        const [tank, house] = [createTank(), createHouse(9, 9)], { strike, run, show, open, getMarks } = setUp([tank, house]);
        const [hull, wall] = [show(tank), show(house, HOUSE)], { x, z } = house.position.worldPosition;
        wall.place.set(x - 256, 0, z - 256);
        open();
        run(4);
        strike(tank, HitSource.Shell, 0.9, { dx: 1, dz: 0 });
        strike(house, HitSource.Shell, 0.9, { dx: 0, dz: -1 });
        run(0.3);
        for (const target of [tank, house]) {
            expect(getMarks(target).length).toBeGreaterThan(0);
            expect(getMarks(target).every(({ piece }) => piece !== undefined)).toBe(true);
        }
        expect(hull.coats).toHaveLength(1);
        expect(wall.coats).toHaveLength(1);
        expect(findMiddle(hull).x).toBeLessThan(-40);
    });

    test('make their marks anew when the view changes', () => {
        const tank = createTank(), { ctx, strike, run, show, open, getMarks, hits, countDots } = setUp([tank]);
        strike(tank, HitSource.Shell, 0.9);
        run(0.2);
        expect(getMarks(tank).every(({ piece }) => piece === undefined)).toBe(true);
        const figure = show(tank);
        open();
        run(4);
        expect(getMarks(tank).length).toBeGreaterThan(0);
        expect(getMarks(tank).every(({ piece }) => piece !== undefined)).toBe(true);
        expect([hits.state.find(tank)!.isOnModel, figure.coats?.length, countDots()]).toEqual([true, 1, 0]);
        ctx.models.source = undefined;
        run(0.2);
        expect(getMarks(tank).every(({ piece }) => piece === undefined)).toBe(true);
        expect(countDots()).toBeGreaterThan(0);
    });

    test('take the marks of whoever is destroyed off the graphics card', () => {
        const tank = createTank(), { events, strike, run, show, open, source } = setUp([tank]);
        show(tank);
        open();
        run(4);
        strike(tank, HitSource.Shell, 0.9);
        run(0.3);
        events.dispatch({ type: EventType.ObjectDestroy, target: tank } as any);
        expect(source.forgotten).toHaveLength(1);
    });

    test('of somebody move his whole model and not his picture', () => {
        const man = createSoldier(), { strike, run, source, open, drawn, getMarks } = setUp([man]);
        const figure = source.show(createPerson('GI')), { x, y, z } = man.position.worldPosition;
        figure.place.set(x, y, z);
        source.placed.set(man, figure);
        open();
        run(4);
        const picture = drawn.get(man), pictures = picture.frames.length;
        strike(man, HitSource.Shell, 0.9, { dx: 1, dz: 0 });
        run(0.1);
        // No recorded death: his body itself is thrown.
        const { layer } = picture.movement;
        expect(layer.act ?? layer.isTumbling).toBeTruthy();
        expect(picture.frames).toHaveLength(pictures);
        expect(getMarks(man).length).toBeGreaterThan(0);
        expect(figure.coats!.length).toBeGreaterThan(0);
        run(8);
        expect(picture.movement?.layer?.isTumbling ?? false).toBe(false);
    });
});
