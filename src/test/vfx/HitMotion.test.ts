import { afterEach, describe, expect, test } from 'bun:test';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { TerrainType } from '@/engine/type/TerrainType';
import { createPlane, createShip, createSoldier, createTank, getLean, getShift, startMotion } from './motionFixture';
import { expectNoErrors } from './wreckFixture';

afterEach(expectNoErrors);

describe('a hit', () => {
    test('throws the turret of a tank aside and its hull up, both come back', () => {
        const tank = createTank();
        const { motion, run } = startMotion([tank]);
        run(0.2);
        motion.shake(tank.unit, 1, 1);
        let turn = 0;
        let lift = 0;
        run(0.5, 60, () => {
            turn = Math.max(turn, Math.abs(tank.drawn.turret.rotation.y) + Math.abs(tank.drawn.turret.quaternion.y));
            lift = Math.max(lift, tank.drawn.poseObj.position.y);
        });
        expect(turn).toBeGreaterThan(0.02);
        expect(lift).toBeGreaterThan(1);
        run(5);
        expect(Math.abs(tank.drawn.poseObj.position.y)).toBeLessThan(0.5);
    });

    test('throws a plane to one side and down', () => {
        const plane = createPlane();
        const { motion, run } = startMotion([plane]);
        run(0.2);
        const calm = getLean(plane.drawn).angle;
        motion.shake(plane.unit, 1, 0.5);
        let lean = 0;
        let drop = 0;
        run(0.5, 60, () => {
            lean = Math.max(lean, getLean(plane.drawn).angle);
            drop = Math.min(drop, plane.drawn.poseObj.position.y);
        });
        expect(lean).toBeGreaterThan(calm + 0.03);
        expect(drop).toBeLessThan(-1);
    });
});

describe('lasting damage', () => {
    test('lets a hull lie over, on the ground and in the air', () => {
        for (const { unit, drawn, raw } of [createTank(), createPlane()]) {
            const { motion, run } = startMotion([{ unit, drawn, raw }]);
            run(0.2);
            const straight = getLean(drawn).angle;
            motion.list(unit, 0, 0.12, 0);
            run(0.2);
            expect(getLean(drawn).angle).toBeGreaterThan(straight + 0.08);
            motion.list(unit, 0, 0, 0);
            run(0.2);
            expect(getLean(drawn).angle).toBeLessThan(straight + 0.02);
        }
    });

    test('lets a ship lie deeper, a tank stays on its ground', () => {
        const [ship, tank] = [createShip({}, 12, 12), createTank({ zone: ZoneType.Ground }, 13, 12)];
        const { motion, run } = startMotion([ship, tank], (rx) => ({ terrainType: rx < 13 ? TerrainType.Water : TerrainType.Clear }));
        run(0.2);
        const before = [ship, tank].map(({ drawn }) => drawn.poseObj.position.y);
        [ship, tank].forEach(({ unit }) => motion.list(unit, 0, 0, 14));
        run(0.1);
        const [sunk, stood] = [ship, tank].map(({ drawn }, i) => before[i] - drawn.poseObj.position.y);
        expect(sunk).toBeGreaterThan(8);
        expect(Math.abs(stood)).toBeLessThan(2);
    });
});

test('a soldier is shown beside his place by whole pixels, and there again when it is over', () => {
    const soldier = createSoldier();
    const { motion, run } = startMotion([soldier]);
    run(0.2);
    const { x, y, z } = soldier.unit.position.worldPosition;
    motion.stand(soldier.unit, 18, -18, 20);
    run(0.02);
    expect(getShift(soldier.drawn).right).toBeCloseTo(4);
    motion.stand(soldier.unit, 0, 0, 0);
    run(0.05);
    expect(getShift(soldier.drawn).right).toBeCloseTo(0);
    expect(soldier.unit.position.worldPosition).toMatchObject({ x, y, z });
});
