import * as THREE from 'three';
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { ArmorType } from '@/game/type/ArmorType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { WATER_DROP } from '@/engine/view3d/ground/waterShader';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { MaterialKind, POSITION_STEP, type Range } from '@/engine/view3d/model/ModelPack';
import { findPersonScale } from '@/engine/view3d/things/proportions';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { cutPerson, type BodyPart } from '@/engine/vfx/gore/cutPerson';
import { Limb } from '@/engine/vfx/gore/figureCutter';
import { LimbPieces } from '@/engine/vfx/gore/LimbPieces';
import { Preparation } from '@/engine/vfx/gore/Preparation';
import type { Soldier } from '@/engine/vfx/gore/readCasualty';
import type { Look, SoldierArt } from '@/engine/vfx/gore/SoldierArt';
import { markPiece, Surface } from '@/engine/vfx/wreck/skin/SkinModel';
import { createGore, createSoldier } from './goreFixture';
import { createDolphin, createPerson } from './personFixture';
import { createPlaces, FakeModels } from './pieceFixture';
import { createSea, createSwimmer, TILE } from './seaFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});
const RED = 0xff0000;
const isFlesh = (mark: number) => mark >= markPiece(Surface.Flesh, 0) && mark < markPiece(Surface.Flesh, 0) + 32;

interface Corner {
    at: THREE.Vector3;
    normal: THREE.Vector3;
    mark: number;
    kind: number;
}
function read(model: LoadedModel, part: BodyPart): Corner[] {
    const { source: { attributes: { position, aPart, aNormal }, index } } = model, [first, count] = model.def.states![part] as Range;
    return Array.from({ length: count }, (_, i) => index.array[first + i]).map((vertex) => ({
        at: new THREE.Vector3().fromBufferAttribute(position, vertex).multiplyScalar(POSITION_STEP),
        normal: new THREE.Vector3().fromBufferAttribute(aNormal, vertex), mark: aPart.array[vertex * 4 + 3], kind: aPart.array[vertex * 4 + 1],
    }));
}
const measure = (corners: readonly Corner[]) => new THREE.Box3().setFromPoints(corners.map(({ at }) => at));

describe('a person in pieces', () => {
    const person = createPerson('GI'), pieces = cutPerson(person);

    test('is cut once, into everything that can come off', () => {
        expect(cutPerson(person)).toBe(pieces);
        const parts: BodyPart[] = ['head', 'torso', 'armL', 'armR', 'legL', 'legR', 'foreL', 'foreR', 'shinL', 'shinR', 'upper', 'lower', 'limp', 'limp2', 'over'];
        expect(Object.keys(pieces.def.states!).sort()).toEqual([...parts].sort());
        expect(pieces.def.parts).toHaveLength(1);
    });
    test('every piece is where it belongs', () => {
        const head = measure(read(pieces, 'head')), leg = measure(read(pieces, 'legR')), shin = measure(read(pieces, 'shinR'));
        expect(head.min.y).toBeGreaterThan(75);
        expect(head.max.y).toBeCloseTo(103, -1);
        expect(leg.max.y).toBeLessThan(62);
        expect(leg.min.z).toBeGreaterThan(-3);
        expect(shin.max.y).toBeLessThan(leg.max.y - 12);
        const upper = measure(read(pieces, 'upper')), lower = measure(read(pieces, 'lower'));
        expect(upper.max.y).toBeGreaterThan(95);
        expect(upper.min.y).toBeGreaterThan(30);
        // The bone sticks out.
        expect(lower.max.y).toBeLessThan(80);
    });
    test('nobody holds his gun any more', () => {
        // The gun reaches 25 units to the front, an arm that hangs down does not.
        expect(measure(read(pieces, 'armR')).max.x).toBeLessThan(18);
    });
    test('the wounds are open and look outwards', () => {
        for (const part of ['head', 'torso', 'armL', 'legR', 'foreR', 'upper', 'lower'] as const) {
            const wound = read(pieces, part).filter(({ mark, kind }) => isFlesh(mark) && kind === MaterialKind.None);
            expect(wound.length).toBeGreaterThan(60);
        }
        const neck = read(pieces, 'head').filter(({ mark, kind }) => isFlesh(mark) && kind === MaterialKind.None);
        const down = neck.reduce((sum, { normal }) => sum + normal.y, 0) / neck.length;
        expect(down).toBeLessThan(-0.2);
        // Nothing is torn off somebody who is only limp.
        expect(read(pieces, 'limp').some(({ mark }) => isFlesh(mark))).toBe(false);
    });
    test('one who hangs over an edge lets his arms hang down in front of him', () => {
        const hanging = measure(read(pieces, 'over')), standing = measure(read(pieces, 'upper'));
        expect(hanging.max.x).toBeGreaterThan(standing.max.x + 12);
        expect(hanging.min.y).toBeGreaterThan(30);
    });
    test('an animal lies the way it has died, and has no halves of a person', () => {
        const dolphin = cutPerson(createDolphin()), limp = measure(read(dolphin, 'limp'));
        expect(dolphin.def.states!.over).toBeUndefined();
        expect(dolphin.def.states!.armL).toBeUndefined();
        // Without the way down.
        expect(limp.getCenter(new THREE.Vector3()).y).toBeCloseTo(4, 0);
    });
});

describe('limbs of the 3D view', () => {
    function createLimbs() {
        const { places, source } = createPlaces({ GI: createPerson('GI'), CHARRED: createPerson('CHARRED') });
        const ctx = { models: places, random: new VfxRandom(5), palette: { ownerOf: (row: number) => (row === 7 ? RED : undefined) } } as unknown as VfxContext;
        return { limbs: new LimbPieces(ctx), source, places };
    }
    test('are as large as whoever lost them', () => {
        const { limbs, source } = createLimbs();
        const head = limbs.make('gi', Limb.Head, RED)!;
        head.show(0, 0, 0);
        const [figure] = source.figures;
        expect(figure.state).toBe('head');
        expect(figure.scale).toBeCloseTo(findPersonScale(createPerson('GI')));
        expect(figure.soot).toBe(0);
        head.remove();
        expect(source.figures.size).toBe(0);
    });
    test('know from their picture whose they are, and what burnt', () => {
        const { limbs, source } = createLimbs();
        limbs.makeFor({ name: 'gore:GI:limbs' }, 7, Limb.LeftLeg, false, false)!.show(0, 0, 0);
        expect([...source.figures][0].soot).toBe(0);
        // Colours of nobody are those of the fire.
        limbs.makeFor({ name: 'gore:GI:limbs' }, 3, Limb.LeftLeg, false, false)!.show(0, 0, 0);
        const [, burnt] = source.figures;
        expect(burnt.soot > 0.3 || burnt.model.name.includes('CHARRED')).toBe(true);
        expect(limbs.makeFor({ name: 'standIn' }, 7, Limb.Head, false, false)).toBeUndefined();
        expect(limbs.makeFor({ name: 'gore:NOBODY:limbs' }, 7, Limb.Head, false, false)).toBeUndefined();
    });
    test('stay pictures in the classic view', () => {
        const { limbs, places } = createLimbs();
        places.source = undefined;
        expect(limbs.make('GI', Limb.Head, RED)).toBeUndefined();
    });
});

test('soldiers and crews are cut one by one before anybody dies', () => {
    const steps: string[] = [], look = { name: 'GI' } as Look, limbs = { isShown: false, prepare: (name: string) => steps.push(name) };
    const art = { last: () => steps.push('last'), limbs: () => steps.push('limbs') };
    const preparation = new Preparation(art as unknown as SoldierArt, limbs as unknown as LimbPieces, ['CONS', 'INIT'], () => look);
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 10; i++) {
            const { length } = steps;
            preparation.update(0.1, [{} as Soldier]);
            expect(steps.length - length).toBeLessThan(2);
        }
    };
    run(3);
    expect(steps).toEqual(['last', 'limbs', 'GI']);
    limbs.isShown = true;
    run(3);
    expect(steps).toEqual(['last', 'limbs', 'GI', 'CONS', 'INIT']);
});

const PEOPLE = Object.fromEntries(['GI', 'CONS', 'INIT', 'ENGINEER', 'SEAL', 'CIVA', 'CHARRED'].map((name) => [name, createPerson(name)]));
const TANK = { armor: ArmorType.Heavy, strength: 400, primary: '120mm', techLevel: 2 };
const SHELL = { rules: { damage: 90 }, warhead: { rules: { infDeath: InfDeathType.ExplodeAlt } } };
const BULLETS = { rules: { damage: 15 }, warhead: { rules: { bullets: true, infDeath: InfDeathType.Gunfire } } };

function createCrewed() {
    const scene = createGore(), source = new FakeModels(PEOPLE);
    scene.ctx.models.source = source;
    // The effects notice that the view has changed.
    scene.run(0.05);
    const vehicle: any = {
        name: 'HTNK', isSpawned: true, deathType: DeathType.Normal, direction: 90, rules: TANK, position: { worldPosition: { x: 1024, y: 0, z: 1024 } },
        owner: { color: { asHex: () => 0x2f6fd8 }, country: { side: 1 } },
        isInfantry: () => false, isTechno: () => true, isBuilding: () => false, isAircraft: () => false, isVehicle: () => true,
    };
    const states = () => [...source.figures].map(({ state }) => state);
    return { ...scene, source, vehicle, states };
}

describe('crews of the 3D view', () => {
    test('come out of a burst tank as limbs of real people', () => {
        const { ctx, kill, run, source, states, vehicle } = createCrewed();
        Object.assign(ctx.random, { state: 77 });
        ctx.signals.blast.emit({ x: 1024, y: 24, z: 1024, power: 1, kind: 'shell' });
        kill(vehicle, { weapon: SHELL });
        run(0.2);
        const limbs = states().filter((state) => /^(head|torso|upper|lower|arm|fore|leg|shin)/.test(state));
        expect(limbs.length).toBeGreaterThan(4);
        expect([...source.figures].some(({ model }) => model.name === 'CONS' || model.name === 'CHARRED')).toBe(true);
    });
    test('one hangs over the edge of the hatch, bends down more and more and is gone when he falls', () => {
        for (let i = 0; i < 8; i++) {
            const { ctx, kill, run, source, vehicle } = createCrewed();
            Object.assign(ctx.random, { state: 77 + i });
            kill(vehicle, { weapon: BULLETS });
            const find = () => [...source.figures].find(({ state }) => state === 'over');
            for (let step = 0; step < 20 && !find(); step++) {
                run(0.1);
            }
            const body = find();
            if (!body) {
                continue;
            }
            const lean = () => new THREE.Vector3(0, 1, 0).applyQuaternion(body.turn).y, before = lean();
            run(1.5);
            expect(find()).toBe(body);
            expect(lean()).toBeLessThan(before - 0.5);
            run(20);
            expect(find()).toBeUndefined();
            return;
        }
        throw new Error('nobody hung there');
    });
    test('a soldier who is blown up leaves his own limbs', () => {
        const { ctx, kill, run, states } = createCrewed();
        const victims = Array.from({ length: 6 }, (_, i) => createSoldier(3 + (i % 3), 3 + Math.floor(i / 3), { infDeathType: InfDeathType.Explode }));
        victims.forEach((victim) => ctx.signals.blast.emit({ ...victim.position.worldPosition, power: 1, kind: 'shell' }));
        victims.forEach((victim) => kill(victim, { weapon: SHELL }));
        run(0.3);
        expect(states().filter((state) => /^(head|torso|upper|lower|arm|fore|leg|shin)/.test(state)).length).toBeGreaterThan(3);
    });
});

describe('a dolphin of the 3D view', () => {
    function createDying() {
        const sea = createSea(), dolphin = createDolphin(), source = new FakeModels({ DLPH: dolphin }), animal = createSwimmer('DLPH', 12, 20);
        const alive = source.show(dolphin);
        alive.place.set(12 * TILE, -WATER_DROP, 20 * TILE);
        alive.scale = 0.9;
        Object.assign(source, { find: (thing: object) => (thing === animal ? alive : undefined) });
        sea.ctx.models.source = source;
        sea.kill(animal);
        // The match takes it away.
        source.remove(alive);
        return { ...sea, source };
    }
    test('beats about, turns over, goes down and comes up again', () => {
        const { hasFailed, pieces, run, source } = createDying();
        run(0.5);
        const [figure] = source.figures;
        expect(figure.scale).toBe(0.9);
        expect(figure.place.y).toBeCloseTo(-WATER_DROP);
        run(3.6);
        expect(figure.isVisible).toBe(false);
        run(2.4);
        expect(figure.isVisible).toBe(true);
        run(1);
        // The water has taken it over.
        expect(source.figures.has(figure)).toBe(false);
        expect(pieces.filter(({ solid, isFlesh }) => solid && isFlesh).length).toBeGreaterThan(0);
        const carcass = [...source.figures].find(({ state }) => state.startsWith('limp'))!;
        expect(carcass.scale).toBe(0.9);
        expect(Math.abs(carcass.place.y + WATER_DROP)).toBeLessThan(25);
        expect(hasFailed()).toBe(false);
        run(140);
        expect([...source.figures].some(({ state }) => state.startsWith('limp'))).toBe(false);
    });
    test('leaves nothing behind when the view changes or the option for blood goes', () => {
        const { ctx, hasFailed, run, settings, source } = createDying();
        run(1);
        ctx.models.source = undefined;
        run(1);
        ctx.models.source = new FakeModels({});
        run(6);
        expect(hasFailed()).toBe(false);
        expect(source.figures.size).toBeGreaterThan(0);
        const other = createDying();
        settings.gore.value = false;
        other.settings.gore.value = false;
        other.run(8);
        expect(other.source.figures.size).toBe(0);
    });
});
