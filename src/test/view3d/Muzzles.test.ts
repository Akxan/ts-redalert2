import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import type { RenderableManager } from '@/engine/RenderableManager';
import { Figure } from '@/engine/view3d/model/Figure';
import { findMuzzle, findWindow } from '@/engine/view3d/things/muzzles';
import type { Wardrobe } from '@/engine/view3d/things/Skin';
import { SkinKeeper } from '@/engine/view3d/things/SkinKeeper';
import { createMachine } from '../vfx/pieceFixture';

const BOX = { half: [20, 10, 20] as [number, number, number] };
/** Two guns, and a second turret that takes the place of the first one. */
const TRUCK = createMachine('TRUCK', [['body', undefined, [0, 0, 0], BOX], ['turret', 'body', [0, 40, 0], BOX], ['turret1', 'body', [0, 40, 0], BOX]], {
    anims: { turretNo: { kind: 'frames', parts: [1, 2], seconds: 1 } },
    points: { muzzle: { part: 1, at: [[100, 0, -20], [100, 0, 20]] }, muzzle1: { part: 2, at: [[80, 20, 0]] }, missile: { part: 0, at: [[0, 10, -60], [0, 10, 60]] } },
});
/** Four holes, one on every side. */
const BUNKER = createMachine('BUNKER', [['body', undefined, [128, 0, 128], { half: [100, 30, 100] }]], {
    kind: 'building', points: { muzzle: { part: 0, at: [[100, 60, 0], [0, 60, 100], [-100, 60, 0], [0, 60, -100]] } },
});
const HOUSE = createMachine('HOUSE', [['body', undefined, [256, 0, 256], { half: [200, 80, 200] }]], {
    kind: 'building', points: { window: { part: 0, at: [[200, 80, -90], [200, 80, 90], [190, 160, 0], [0, 80, 200], [-200, 80, 0]] }, muzzle: { part: 0, at: [[0, 0, 0]] } },
});
const place = (model: typeof TRUCK, x = 1000, z = 500) => {
    const figure = new Figure(model, 1, 0);
    figure.place.set(x, 0, z);
    return figure;
};
const round = (point?: THREE.Vector3Like) => point && [point.x, point.y, point.z].map((value) => Math.round(value) + 0);

describe('the muzzle of a model', () => {
    test('is the end of the barrel next to the one of the match', () => {
        const figure = place(TRUCK);
        expect(round(findMuzzle(figure, { x: 1060, y: 50, z: 512 }, false))).toEqual([1100, 40, 520]);
        expect(round(findMuzzle(figure, { x: 1060, y: 50, z: 488 }, false))).toEqual([1100, 40, 480]);
        figure.face(Math.PI / 2);
        figure.scale = 2;
        expect(round(findMuzzle(figure, { x: 1010, y: 50, z: 400 }, false))).toEqual([1040, 80, 300]);
    });

    test('belongs to the turret that is shown', () => {
        const figure = place(TRUCK);
        figure.pose.choose('turretNo', 1);
        figure.pose.compute();
        expect(round(findMuzzle(figure, { x: 1060, y: 50, z: 512 }, false))).toEqual([1080, 60, 500]);
    });

    test('is a rail for missiles if there is one', () => {
        expect(round(findMuzzle(place(TRUCK), { x: 1020, y: 30, z: 530 }, true))).toEqual([1000, 10, 560]);
        expect(round(findMuzzle(place(BUNKER), { x: 1200, y: 30, z: 628 }, true))).toEqual([1228, 60, 628]);
    });

    test('is not taken for another weapon that is far away from it', () => {
        expect(findMuzzle(place(TRUCK), { x: 880, y: 120, z: 500 }, false)).toBeUndefined();
        expect(findMuzzle(place(TRUCK), { x: 880, y: 120, z: 500 }, false, Infinity)).toBeDefined();
    });
});

test('a garrison fires out of the windows on the side of its target', () => {
    const figure = place(HOUSE, 0, 0), shots = Array.from({ length: 20 }, (_, i) => round(findWindow(figure, { x: 2000, z: 256, y: 0 }, i / 20))!);
    expect([...new Set(shots.map(String))].sort()).toEqual(['446,160,256', '456,80,166', '456,80,346']);
    expect(round(findWindow(figure, { x: 256, y: 0, z: -4000 }, 0.99))).toEqual([456, 80, 166]);
    expect(findWindow(place(BUNKER), { x: 0, y: 0, z: 0 }, 0.5)).toBeUndefined();
});

describe('the 3D view tells where a shot starts', () => {
    /** @param thing Of the match */
    const setUp = (thing: Record<string, any>, figure?: Figure) => {
        const renderables = { observe: () => () => { } } as unknown as RenderableManager;
        const keeper = new SkinKeeper({} as Wardrobe, renderables, {});
        spyOn(keeper, 'find').mockImplementation((other) => (other === thing ? figure : undefined));
        const muzzle = { x: 1128, y: 0, z: 628 };
        return { renderables, keeper, muzzle, locate: () => renderables.locateMuzzle?.(thing, muzzle, false) };
    };
    const error = spyOn(console, 'error').mockImplementation(() => { });
    afterEach(() => error.mockClear());
    const at = (x: number, z: number) => ({ currentTarget: { getWorldCoords: () => ({ x, y: 0, z }) } });

    test('a bunker fires out of the hole on the side of its target', () => {
        for (const [target, hole] of [[at(3000, 628), [1228, 60, 628]], [at(1128, -3000), [1128, 60, 528]]] as const) {
            const { locate, muzzle } = setUp({ isBuilding: () => true, attackTrait: target }, place(BUNKER));
            expect(locate()).toBe(true);
            expect(round(muzzle)).toEqual([...hole]);
        }
    });

    test('everybody who asks about the same shot of a garrison gets the same window', () => {
        const { locate, muzzle, keeper } = setUp({ id: 7, isBuilding: () => true, garrisonTrait: {}, attackTrait: at(3000, 256) }, place(HOUSE, 0, 0));
        const windows = Array.from({ length: 30 }, (_, tick) => {
            keeper.update({ time: 0, dt: 0, tick, progress: 0 });
            const both = [0, 1].map(() => locate() && String(round(muzzle)));
            expect(both[0]).toBe(both[1]);
            return both[0];
        });
        expect(new Set(windows).size).toBe(3);
    });

    test('nothing changes for what is shown as a picture and after the view is closed', () => {
        const { locate, muzzle, keeper, renderables } = setUp({ isBuilding: () => false });
        expect([locate(), muzzle]).toEqual([false, { x: 1128, y: 0, z: 628 }]);
        keeper.dispose();
        expect(renderables.locateMuzzle).toBeUndefined();
    });

    test('an error does not end the match', () => {
        const { locate } = setUp({ isBuilding: () => { throw new Error('gone'); } }, place(TRUCK));
        expect(locate()).toBe(false);
        expect(error).toHaveBeenCalledTimes(1);
        expect(locate()).toBeUndefined();
    });
});
