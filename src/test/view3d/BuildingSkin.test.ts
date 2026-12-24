import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { DamageType } from '@/engine/renderable/entity/building/DamageType';
import type { Lamps } from '@/engine/view3d/light/Lamps';
import { Figure } from '@/engine/view3d/model/Figure';
import type { FigureField } from '@/engine/view3d/model/FigureField';
import type { LoadedModel, ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { BuildingSkin } from '@/engine/view3d/things/BuildingSkin';
import { FigureTarget } from '@/engine/view3d/things/FigureTarget';
import { Wardrobe } from '@/engine/view3d/things/Skin';
import { createMachine } from '../vfx/pieceFixture';

const FULL_HEALTH = 100;
/** A house with sandbags for the windows that nobody sees as long as it is empty. */
const createHouse = (def: Partial<LoadedModel['def']> = {}) => createMachine('CAHSE01', [
    ['body', undefined, [0, 0, 0], { half: [200, 100, 150], at: [0, 100, 0] }],
    ['garrison', 'body', [0, 100, 150], { half: [60, 10, 8] }],
], def);

/** @param house What the pack holds, absent: it is still on its way */
function build(house?: LoadedModel) {
    const models = new Map(house && [['CAHSE01', house]]), ordered: string[] = [], roofs: (number | undefined)[] = [];
    const library = {
        has: () => true, get: (name: string) => models.get(name),
        need: (names: string[]) => (ordered.push(...names), Promise.resolve()),
    } as unknown as ModelLibrary;
    const figures = { show: (model: LoadedModel) => new Figure(model, 1, 0), remove: () => { }, team: () => 0 } as unknown as FigureField;
    const wardrobe = new Wardrobe(figures, library, { add: () => { } } as unknown as Lamps, { reliefAt: () => 0, waterAt: () => 0 }, { press: () => { }, pressAlong: () => { }, roll: () => { } });
    const soldiers = { isOccupied: () => soldiers.count > 0, count: 0 };
    const unit = {
        art: { imageName: 'CAHSE01' }, tile: { rx: 10, ry: 20 }, healthTrait: { health: FULL_HEALTH }, warpedOutTrait: { isActive: () => false }, garrisonTrait: soldiers,
        owner: { isNeutral: true, color: { asHex: () => 0xff0000 } }, getFoundation: () => ({ width: 2, height: 2 }),
    };
    const wrap = new THREE.Object3D(), picture = new THREE.Object3D(), spriteWrap = new THREE.Object3D();
    const drawn = {
        spriteWrap, poseObj: new THREE.Object3D(), intersectTarget: [picture], get3DObject: () => wrap, powered: true, currentAnimType: AnimationType.IDLE,
        animObjects: new Map(), animations: new Map(), pipOverlay: { setRoof: (height?: number) => { roofs.push(height); } },
        computeDamageType: (health: number) => health > 50 ? DamageType.NORMAL : health > 0 ? DamageType.CONDITION_YELLOW : DamageType.DESTROYED,
    };
    const skin = new BuildingSkin(wardrobe, unit, drawn);
    let time = 0;
    const pass = () => {
        time += 0.1;
        skin.update({ time, dt: 0.1, tick: 0, progress: 0 });
        if (skin.model) {
            skin.model.isInView = true;
        }
        return skin.model;
    };
    /** Is the second part drawn? What is hidden has shrunk to a point. */
    const showsSandbags = () => pass()!.pose.matrices.subarray(12, 24).some((value, i) => i % 4 !== 3 && value !== 0);
    return { unit, soldiers, drawn, skin, pass, showsSandbags, models, ordered, roofs, picture };
}

describe('a building of the 3D view', () => {
    test('shows sandbags in its windows while soldiers are inside', () => {
        const { soldiers, unit, showsSandbags } = build(createHouse());
        expect(showsSandbags()).toBe(false);
        soldiers.count = 3;
        expect(showsSandbags()).toBe(true);
        unit.healthTrait.health = 40;
        expect(showsSandbags()).toBe(true);
        soldiers.count = 0;
        expect(showsSandbags()).toBe(false);
    });

    test('has none of them left as a ruin', () => {
        const { soldiers, unit, showsSandbags } = build(createHouse({ states: { ruin: [0, 36] } }));
        soldiers.count = 1;
        expect(showsSandbags()).toBe(true);
        unit.healthTrait.health = 0;
        expect(showsSandbags()).toBe(false);
    });

    test('carries its bar at its own roof only if it is as high as in life', () => {
        const drawn = build(createHouse()), real = build(createHouse({ real: true }));
        [drawn, real].forEach(({ pass }) => pass());
        expect(drawn.roofs).toEqual([undefined]);
        expect(real.roofs.map((height) => Math.round(height!))).toEqual([200]);
        real.skin.takeOff();
        expect(real.roofs.at(-1)).toBeUndefined();
    });

    test('keeps its picture until its model has arrived, and the mouse meets what one sees', () => {
        const { pass, drawn, models, ordered, picture, skin } = build();
        for (let i = 0; i < 5; i++) {
            expect(pass()).toBeUndefined();
        }
        // It is ordered once and not in every frame.
        expect(ordered).toEqual(['CAHSE01']);
        expect([drawn.spriteWrap.visible, drawn.intersectTarget]).toEqual([true, [picture]]);
        models.set('CAHSE01', createHouse());
        expect(pass()!.model.name).toBe('CAHSE01');
        expect(drawn.spriteWrap.visible).toBe(false);
        expect(drawn.intersectTarget).toHaveLength(1);
        expect(drawn.intersectTarget[0]).toBeInstanceOf(FigureTarget);
        skin.takeOff();
        expect([drawn.spriteWrap.visible, drawn.intersectTarget]).toEqual([true, [picture]]);
    });
});
