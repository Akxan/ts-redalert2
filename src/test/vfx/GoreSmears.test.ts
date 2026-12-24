import { describe, expect, spyOn, test } from 'bun:test';
import { Object3D } from 'three';
import type { Hull, Smears } from '@/engine/vfx/gore/Smears';
import { createBuilding } from './fixture';
import { createGore } from './goreFixture';

const CENTER = 1024;
/** A house of two by two cells whose near corner is in the middle of the map. */
const HOUSE: [number, number][] = [[2, 2], [3, 2], [2, 3], [3, 3]];
function createScene() {
    const scene = createGore(12);
    const module = scene.module as any;
    const smears: Smears = module.smears;
    const hulls: Hull[] = [];
    module.world = Object.create(module.world, { scan: { value: { vehicles: hulls, infantry: [] } } });
    const add = spyOn((smears as any).batch, 'add');
    return {
        ...scene, smears, hulls,
        /** Where the smears are drawn: x, y, z. */
        drawn: () => {
            add.mockClear();
            scene.run(1 / 60);
            return add.mock.calls.map((call) => call.slice(3, 6) as number[]);
        },
    };
}
const createTank = (x: number, z: number) => ({ isSpawned: true, direction: 90, position: { worldPosition: { x, y: 0, z } }, isBuilding: () => false });

describe('blood behind somebody who is hit', () => {
    test('sticks to a wall that looks towards the viewer', () => {
        const { place, smears, drawn } = createScene();
        place(createBuilding(4), HOUSE, true);
        smears.spray(CENTER + 60, 80, CENTER - 80, -1, 0);
        smears.spray(CENTER - 80, 80, CENTER + 60, 0, -1);
        const [right, left] = drawn();
        expect(right[0]).toBeLessThan(CENTER);
        expect(right[0]).toBeGreaterThan(CENTER - 60);
        expect(right[2]).toBe(CENTER - 80);
        expect(left[2]).toBeLessThan(CENTER);
        expect(Math.abs(left[1] - 80)).toBeLessThanOrEqual(12);
    });

    test('but not where it could not be seen or would hang in the air', () => {
        const { place, smears } = createScene();
        const isHit = (...spray: Parameters<Smears['spray']>) => {
            smears.clear();
            smears.spray(...spray);
            return smears.count > 0;
        };
        expect(isHit(CENTER + 60, 80, CENTER - 80, -1, 0)).toBe(false);
        place(createBuilding(4), HOUSE, true);
        expect(isHit(CENTER + 60, 80, CENTER - 80, -1, 0)).toBe(true);
        expect(isHit(CENTER + 60, 80, CENTER - 80, 1, 0)).toBe(false);
        expect(isHit(CENTER + 400, 80, CENTER - 80, -1, 0)).toBe(false);
        expect(isHit(CENTER + 60, 2000, CENTER - 80, -1, 0)).toBe(false);
        expect(isHit(CENTER + 60, 80, 530, -1, 0)).toBe(false);
        expect(isHit(500, 80, CENTER - 80, 1, 0)).toBe(false);
        expect(isHit(CENTER - 80, 80, CENTER - 80, -1, 0)).toBe(false);
    });

    test('travels along with a vehicle until that shows another side or is gone', () => {
        const { hulls, smears, drawn, run } = createScene();
        const tank = createTank(CENTER, CENTER);
        hulls.push(tank);
        drawn();
        smears.spray(CENTER + 200, 80, CENTER, -1, 0);
        const [[x]] = drawn();
        expect(x).toBeGreaterThan(CENTER);
        tank.position.worldPosition.x += 300;
        expect(drawn()[0][0]).toBeCloseTo(x + 300);
        tank.direction = 170;
        run(1);
        expect(smears.count).toBe(1);
        run(1);
        expect(smears.count).toBe(0);
        smears.spray(CENTER + 500, 80, CENTER, -1, 0);
        expect(smears.count).toBe(1);
        tank.isSpawned = false;
        run(0.1);
        expect(smears.count).toBe(0);
    });

    test('is on the side of a vehicle that stands in a crater, not in the air above it', () => {
        const { hulls, shown, smears, drawn } = createScene();
        const tank = createTank(CENTER, CENTER);
        const poseObj = new Object3D();
        shown.set(tank, { getPosition: () => tank.position.worldPosition, poseObj });
        hulls.push(tank);
        drawn();
        smears.spray(CENTER + 200, 80, CENTER, -1, 0);
        const [[x, y, z]] = drawn();
        poseObj.position.set(12, -90, 0);
        poseObj.updateMatrix();
        expect(drawn()).toEqual([[x + 12, y - 90, z]]);
    });

    test('goes after a while, in the rain sooner', () => {
        const getSeconds = (rain: number) => {
            const { ctx, place, smears, run } = createScene();
            place(createBuilding(4), HOUSE, true);
            smears.spray(CENTER + 60, 80, CENTER - 80, -1, 0);
            let seconds = 0;
            for (; smears.count && seconds < 60; seconds += 0.5) {
                Object.assign(ctx.weather, { rain });
                run(0.5);
            }
            return seconds;
        };
        const dry = getSeconds(0);
        expect(dry).toBeLessThan(30);
        expect(getSeconds(1)).toBeLessThan(dry / 2);
    });

    test('is limited and belongs to the setting', () => {
        const { ctx, module, place, settings, smears } = createScene();
        place(createBuilding(4), HOUSE, true);
        const sprayOften = () => {
            for (let i = 0; i < 60; i++) {
                smears.spray(CENTER + 60, 80, CENTER - 80, -1, 0);
            }
            return smears.count;
        };
        expect(sprayOften()).toBeLessThanOrEqual(24);
        module.onQualityChange({ ...ctx.quality, maxDecals: 48 });
        expect(smears.count).toBeLessThanOrEqual(2);
        expect(sprayOften()).toBeLessThanOrEqual(2);
        settings.gore.value = false;
        expect(smears.count).toBe(0);
    });
});
