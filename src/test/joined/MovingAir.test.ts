import { beforeEach, describe, expect, test } from 'bun:test';
import { AirKind } from '@/engine/vfx/air/AirField';
import { AirSignals } from '@/engine/vfx/air/AirSignals';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { VfxSignals } from '@/engine/vfx/core/VfxSignals';
import { landAir, MOST_RUSHES } from '@/engine/vfx/terrain/paint/LandAir';
import { createAir, STEP } from '../vfx/airFixture';

const { uRushes, uRushForces, uRushCount } = landAir.uniforms;
const hover = { x: 900, y: 400, z: 0, floor: 0, radius: 185, power: 1 };

/** The air and what the shaders get to know of it. */
function createLand() {
    const world = createAir();
    return {
        ...world,
        run: (seconds: number, tell: () => void = () => { }) => {
            for (let time = 0; time < seconds; time += STEP) {
                world.run(STEP, tell);
                landAir.update(STEP, 0, 0);
            }
        },
    };
}

describe('The magnet of the iron curtain in the moving air', () => {
    beforeEach(() => {
        landAir.clear();
        landAir.isUsed = true;
    });
    test('takes the first place, a rotor blows on beside it, and it lets go when nobody speaks for it', () => {
        const { air, run } = createLand(), magnet = {}, rotor = {};
        run(2, () => {
            landAir.pull(magnet, 100, 200, 700, 1);
            air.wash(rotor, hover);
        });
        expect(uRushCount.value).toBe(2);
        expect(uRushes.value[0].toArray().slice(0, 3)).toEqual([100, 200, -700]);
        expect(uRushes.value[0].w).toBeGreaterThan(0.9);
        // It draws grass and dust on the ground, but it is no wind for what floats.
        expect(uRushForces.value[0].toArray()).toEqual([1, 0, 0, 1]);
        expect(uRushes.value[1].z).toBeGreaterThan(500);
        run(0.5, () => air.wash(rotor, hover));
        expect(uRushes.value[0].w).toBeGreaterThan(0.2);
        run(6, () => air.wash(rotor, hover));
        expect(uRushCount.value).toBe(1);
        expect(uRushes.value[0].x).toBeCloseTo(900, 0);
    });
    test('keeps its place among many explosions', () => {
        const { air, run } = createLand(), magnet = {};
        for (let i = 0; i < 20; i++) {
            air.blast(i * 50, 0, 0, 90);
        }
        run(0.05, () => landAir.pull(magnet, 100, 200, 700, 1));
        expect(uRushCount.value).toBe(MOST_RUSHES);
        expect(uRushes.value[0].z).toBe(-700);
        expect(uRushes.value.slice(1).every(({ w }) => w < 0)).toBeTrue();
    });
    test('is not remembered in the classic view', () => {
        const { run } = createLand();
        landAir.isUsed = false;
        run(1, () => landAir.pull({}, 0, 0, 700, 1));
        expect(uRushCount.value).toBe(0);
    });
});
describe('Time that claps together', () => {
    test('pushes the air like an explosion, but nothing gets hot', () => {
        const { air, ground, blow, run } = createAir(), signals = new VfxSignals();
        new AirSignals({ signals, ground, view: { contains: () => true } } as unknown as VfxContext, air);
        signals.gust.emit({ x: 0, y: 0, z: 0, power: 2.4, kind: 'electric' });
        expect(air.countOf(AirKind.Blast)).toBe(1);
        expect(air.countOf(AirKind.Heat)).toBe(0);
        let fastest = 0;
        run(0.3, () => (fastest = Math.max(fastest, blow(250, 0, 0).x)));
        expect(fastest).toBeGreaterThan(300);
    });
});
