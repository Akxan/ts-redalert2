import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { House } from '@/engine/vfx/garrison/House';
import { WindowFx } from '@/engine/vfx/garrison/WindowFx';
import { addDustColors } from '@/engine/vfx/wreck/death/fabric';
import { UnitProfiles } from '@/engine/vfx/traffic/UnitProfile';
import { planHouse, type HousePlan } from '@/engine/view3d/garrison/plan';
import { Figure } from '@/engine/view3d/model/Figure';
import { ModelLibrary, type LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { Cover, createClimate } from '@/engine/view3d/things/Cover';
import { addPainted, FINISHED, readPaint } from '../view3d/finishedPacks';
import { getModel, hasPeople } from './dollFixture';
import { createGore } from './goreFixture';
import { FakeModels } from './pieceFixture';

const TILE = 256, STEP = 1 / 30;
const findPack = (id: string) => FINISHED.find(({ models }) => models.includes(id))?.name;

function plan(model: LoadedModel): HousePlan {
    const steps = planHouse(model, true, readPaint(model));
    for (;;) {
        const { done, value } = steps.next();
        if (done) {
            return value as HousePlan;
        }
    }
}
/** A house in the middle of a meadow, and soldiers whom the match has just taken into it. */
function createHouse(name: string) {
    const library = new ModelLibrary();
    addPainted(library, findPack(name)!);
    const scene = createGore(24), { ctx } = scene, source = new FakeModels({ GI: getModel('GI') });
    ctx.models.source = source;
    addDustColors(ctx.palette);
    scene.run(0.05);
    Object.assign(ctx.view, { contains: () => true });
    const known = plan(library.get(name)!), figure = new Figure(known.model, 1, 0), units: any[] = [];
    figure.place.set(10 * TILE, 0, 10 * TILE);
    figure.isVisible = true;
    const owner = { color: { asHex: () => 0x2f6fd8 }, country: { side: 0 } };
    const building: any = {
        id: 5, name, isSpawned: true, owner, healthTrait: { health: 100 }, rules: {}, position: { worldPosition: figure.place },
        garrisonTrait: { units, isOccupied: () => units.length > 0 }, isBuilding: () => true,
    };
    const house = new House(ctx as any, new WindowFx(ctx as any), { follow() { }, leave() { } }, building, known, 'wood', figure.place, true);
    let time = 0;
    const run = (seconds: number) => {
        for (let left = seconds; left > 0; left -= STEP) {
            house.update(STEP, time += STEP, Math.floor(time * 15), figure);
        }
    };
    const enter = (x: number, z: number) => {
        const person: any = {
            id: 100 + units.length, name: 'E1', isSpawned: false, isDestroyed: false, art: { imageName: 'GI' }, owner, rules: {},
            position: { worldPosition: new THREE.Vector3(x, 0, z) }, isInfantry: () => true, isBuilding: () => false, isVehicle: () => false, isAircraft: () => false,
        };
        units.push(person);
        const body = source.make('GI')!;
        body.place.set(x, 0, z);
        house.receive(person, { figure: body, angle: 0, cover: new Cover(createClimate(), false), press: { press() { } } } as any, new UnitProfiles().get(person), 0);
    };
    /** The match puts everybody out at once, on places of its own. */
    const empty = () => {
        const people = units.splice(0).map((person: any, i) => {
            const at = new THREE.Vector3((11.5 + i % 3) * TILE, 0, (12.5 + Math.floor(i / 3)) * TILE);
            person.position = { worldPosition: at };
            person.isSpawned = true;
            const drawn: any = { getPosition: () => at, get3DObject: () => ({ visible: true }), poseObj: new THREE.Object3D(), rise: 0 };
            house.release(person, drawn, new UnitProfiles().get(person), false);
            return drawn;
        });
        return people;
    };
    return { house, units, run, enter, empty, parts: house as any };
}

describe('a house that soldiers hold', () => {
    for (const name of ['CAHSE01', 'CAFARM01', 'CAEUR1', 'CABUNK01']) {
        test.skipIf(!hasPeople || !findPack(name))(`${name} takes everybody in through its door, whatever side they come from`, () => {
            for (const [dx, dz] of [[4, 4], [-0.5, 1], [1, -0.5], [2, 3.5]]) {
                const { run, enter, parts } = createHouse(name);
                for (let i = 0; i < 5; i++) {
                    enter((10 + dx) * TILE + i * 30, (10 + dz) * TILE - i * 24);
                    run(0.3);
                }
                run(14);
                expect(parts.comers).toHaveLength(0);
                expect(parts.doors.every(({ share }: { share: number }, i: number) => share < 1 || parts.stronghold.isInDoorway(i))).toBe(true);
                expect(parts.stronghold.men.length).toBeGreaterThan(1);
            }
        });
        test.skipIf(!hasPeople || !findPack(name))(`${name} lets everybody out again, and then they stand where the match has them`, () => {
            const { run, enter, empty, parts } = createHouse(name);
            for (let i = 0; i < 5; i++) {
                enter(12 * TILE + i * 30, 13 * TILE);
            }
            run(16);
            const people = empty();
            for (let i = 0; i < 300 && parts.goers.length; i++) {
                run(STEP);
                people.forEach((drawn) => (drawn.movement = undefined));
            }
            expect(parts.goers).toHaveLength(0);
            expect(parts.stronghold.men).toHaveLength(0);
            expect(people.map(({ poseObj: { position } }) => position.length())).toEqual([0, 0, 0, 0, 0]);
        });
    }
});
