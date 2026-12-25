import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { AnimationState } from '@/engine/Animation';
import { SequenceType } from '@/game/art/SequenceType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { PersonSkin } from '@/engine/view3d/things/PersonSkin';
import { findPersonScale } from '@/engine/view3d/things/proportions';
import type { Remains } from '@/engine/view3d/things/Remains';
import type { Movement } from '@/engine/vfx/hits/body/movement';
import { getModel, hasPeople } from '../vfx/dollFixture';
import { FINISHED } from './finishedPacks';
import { createWardrobe } from './skinFixture';

const DT = 1 / 30;
/** A soldier on level ground who looks to -x and stands at ease. */
const enter = (name = 'GI', unitName = '') => {
    const wardrobe = createWardrobe({ has: () => true, get: getModel });
    const unit = {
        name: unitName, id: 4, stance: StanceType.None, zone: ZoneType.Ground, healthTrait: { health: 100 }, warpedOutTrait: { isActive: () => false },
        direction: 90, isDestroyed: false, owner: { color: { asHex: () => 0xff0000 } },
    };
    const posWrap = new THREE.Object3D(), poseObj = new THREE.Object3D(), animation = { getCurrentFrame: () => 0, getState: () => AnimationState.RUNNING, props: {} };
    const drawn = {
        objectArt: { imageName: name }, posWrap, poseObj, get3DObject: () => posWrap, rise: 0, duck: 0,
        currentSequenceParams: { type: SequenceType.Ready }, animRunner: { animation },
        movement: undefined as Movement | undefined, modelStride: undefined as number | undefined,
    };
    const skin = new PersonSkin(wardrobe, unit, drawn, {} as Remains);
    let time = 0;
    /** @param walked World units along the way he looks @param movement What the effects want his body to do */
    const pass = (seconds: number, { walked = 0, movement }: { walked?: number; movement?: Movement } = {}) => {
        for (let i = 0, count = Math.max(1, Math.round(seconds / DT)); i < count; i++) {
            posWrap.position.x -= walked / count;
            drawn.movement = movement;
            time += DT;
            skin.update({ time, dt: DT, tick: 0, progress: 0 });
        }
        return skin.model!;
    };
    const find = (point: string) => skin.model!.locate(point, new THREE.Vector3())!;
    pass(1);
    return { unit, drawn, skin, pass, find };
};

describe.skipIf(!hasPeople)('a soldier of the 3D view', () => {
    test('plays the movement of an effect once and goes back to that of the match', () => {
        const { pass, find, drawn } = enter(), standing = find('head').y;
        pass(0.5, { movement: { clip: 'Down', share: 1 } });
        expect(find('head').y).toBeLessThan(standing * 0.4);
        expect(drawn.movement).toBeUndefined();
        pass(1);
        expect(find('head').y).toBeCloseTo(standing, 0);
    });

    test('turns to where the effect wants him to look', () => {
        const { pass } = enter();
        // At first he looks to -x.
        expect(Math.abs(pass(DT).angle)).toBeCloseTo(Math.PI);
        expect(pass(1, { movement: { heading: 0 } }).angle).toBeCloseTo(Math.PI / 2);
        expect(Math.abs(pass(1).angle)).toBeCloseTo(Math.PI);
    });

    test('rolls to the side by his girth and never into the ground', () => {
        const { pass, find } = enter();
        const roll = (angle: number) => {
            const { place } = pass(DT, { movement: { clip: 'Prone', share: 0, roll: angle } });
            return { aside: place.z, wound: find('wound').y };
        };
        pass(0.5, { movement: { clip: 'Prone', share: 0 } });
        const [flat, half, round] = [0, Math.PI, Math.PI * 2].map(roll);
        expect(flat.aside).toBeCloseTo(0);
        expect(Math.abs(round.aside)).toBeWithin(20, 60);
        expect(half.aside).toBeCloseTo(round.aside / 2, 0);
        expect([flat, half, round].every(({ wound }) => wound > -1)).toBe(true);
        expect(round.wound).toBeCloseTo(flat.wound, 0);
    });

    test('goes down with his knees, not into the ground, where he slips', () => {
        const { pass, find, drawn } = enter(), { x, y } = find('head');
        drawn.duck = 0.2;
        const figure = pass(DT);
        expect(find('head').y).toBeWithin(y * 0.55, y * 0.92);
        expect(Math.abs(find('head').x - x)).toBeLessThan(25);
        expect(figure.place.y).toBe(0);
    });

    test('flashes as brightly as the hit has cost him health', () => {
        const flashes = [2, 20, 90].map((lost) => {
            const { unit, pass } = enter();
            unit.healthTrait.health -= lost;
            return [pass(DT).flash, pass(0.3).flash];
        });
        expect(flashes.map(([, later]) => later)).toEqual([0, 0, 0]);
        expect(flashes[0][0]).toBeLessThan(0.03);
        expect(flashes[1][0]).toBeWithin(0.1, 0.2);
        expect(flashes[2][0]).toBeCloseTo(0.45);
    });

    test('makes steps as long as his way and stands when he does not get on', () => {
        const { pass, drawn } = enter(), round = getModel('GI').clip('Walk')!.way! * findPersonScale(getModel('GI'));
        drawn.currentSequenceParams = { type: SequenceType.Walk };
        pass(1, { walked: round * 1.25 });
        expect(drawn.modelStride).toBeCloseTo(0.25);
        pass(1, { walked: round / 2 });
        expect(drawn.modelStride).toBeCloseTo(0.75);
        pass(0.5);
        expect(drawn.modelStride).toBeUndefined();
    });

    test.skipIf(!FINISHED.some(({ name }) => name === 'ZBRUTE'))('is one of the dead with a model of his own, whoever lends him his pictures', () => {
        const living = enter('GI', 'E1'), dead = enter('GI', 'ZBRUTE');
        living.pass(0.1);
        dead.pass(0.1);
        expect(living.skin.model!.model.def).toBe(getModel('GI').def);
        expect(dead.skin.model!.model.def).toBe(getModel('ZBRUTE').def);
        // He digs himself out: below the ground at first, at his full height in the end.
        const height = (share: number) => {
            dead.pass(0.1, { movement: { clip: 'Rise', share } });
            return dead.find('head').y;
        };
        const deep = height(0.02);
        expect(deep).toBeLessThan(40);
        expect(height(0.98)).toBeGreaterThan(deep + 60);
    });
});
