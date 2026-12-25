import { afterEach, describe, expect, test } from 'bun:test';
import { BlownWater } from '@/engine/vfx/air/wet/BlownWater';
import { RainAir } from '@/engine/vfx/air/wet/RainAir';
import { Squall } from '@/engine/vfx/air/wet/Squall';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { STORM } from '@/engine/vfx/terrain/paint/LandAir';
import { createAir, METER, STEP } from './airFixture';

const X = 4000, Z = 4000, PUDDLES = 0.28;
/** Soaked land without wind, and the field of air above it. */
function createLand(rain = 0.8) {
    const world = createAir(), { air } = world, water = new BlownWater(), key = {};
    Object.assign(water.moisture, { puddles: PUDDLES, wetness: 1, rain });
    water.look(X, Z);
    const run = (seconds: number, tell?: () => void) => {
        world.run(seconds, () => {
            tell?.();
            air.forEachWash(({ x, z, reach }) => water.wake(x, z, reach * 0.72));
            air.forEachBlast(({ x, z, before, front, strength }) => water.sweep(x, z, before, front, strength, 1));
            water.update(STEP, (x, z, flow) => air.isShaken || air.sourcesAt(x, 10, z, flow));
        });
    };
    /** Means of a ring around the middle. */
    const ring = (far: number, wide = 60) => {
        let level = 0, film = 0;
        for (let i = 0; i < 360; i++) {
            const turn = (i / 360) * Math.PI * 2, at = far + wide * ((i * 0.618) % 1), x = X + Math.cos(turn) * at, z = Z + Math.sin(turn) * at;
            level += water.levelAt(x, z) / 360;
            film += water.filmAt(x, z) / 360;
        }
        return { level, film };
    };
    /** A helicopter that hovers six metres above the ground. */
    const hover = () => air.wash(key, { x: X, y: 300, floor: 0, z: Z, radius: 185, power: 1, speed: 13 * METER });
    return { ...world, water, run, ring, hover };
}
describe('water on the ground', () => {
    test('lies still in calm air and costs nothing', () => {
        const { water, run, ring } = createLand();
        run(5);
        expect(water.stirred).toBe(0);
        expect(water.uniforms.uBlownOn.value).toBe(0);
        expect(ring(200)).toEqual({ level: 0, film: 0 });
    });
    test('is driven out of the puddles below a rotor, heaped up around them, and the road gets dry', () => {
        const { run, ring, hover } = createLand();
        run(5, hover);
        const inside = ring(200), outside = [450, 550, 650, 750].map((far) => ring(far).level);
        expect(inside.level).toBeLessThan(-0.7 * PUDDLES);
        expect(inside.film).toBeLessThan(-0.4);
        expect(Math.max(...outside)).toBeGreaterThan(0.01);
    });
    test('runs together again and goes to sleep', () => {
        const { water, run, ring, hover } = createLand();
        run(5, hover);
        run(4);
        expect(ring(200).level).toBeLessThan(-0.25 * PUDDLES);
        run(30);
        expect(ring(200).level).toBeGreaterThan(-0.1 * PUDDLES);
        run(60);
        expect(water.stirred).toBe(0);
        expect(water.uniforms.uBlownOn.value).toBe(0);
    });
    test('stays where it was blown to while it freezes', () => {
        const { water, run, ring, hover } = createLand();
        run(5, hover);
        water.moisture.thawed = 0;
        run(1);
        const { level } = ring(200);
        run(20);
        expect(Math.abs(ring(200).level - level)).toBeLessThan(0.02);
    });
    test('is thrown away from an explosion, and gone where the fire touched it', () => {
        const { air, water, run, ring } = createLand();
        air.blast(X, 20, Z, 150);
        water.boil(X, Z, 180);
        run(0.5);
        expect(ring(60).level).toBeLessThan(-0.9 * PUDDLES);
        expect(ring(300).level).toBeLessThan(-0.3 * PUDDLES);
        expect(ring(300).level).toBeLessThan(ring(800).level);
        run(90);
        expect(water.stirred).toBe(0);
    });
    test('wets dry ground for a while when it comes down there', () => {
        const { water, run } = createLand(0);
        Object.assign(water.moisture, { puddles: 0, wetness: 0 });
        for (let i = 0; i < 12; i++) {
            water.wet(X, Z, 0.2);
        }
        expect(water.filmAt(X, Z)).toBeGreaterThan(0.4);
        run(20);
        expect(water.filmAt(X, Z)).toBeGreaterThan(0.1);
        run(60);
        expect(water.stirred).toBe(0);
    });
});
describe('falling rain', () => {
    const { uSolid } = viewFrame.uniforms, before = uSolid.value;
    afterEach(() => { uSolid.value = before; });
    /** The rain of the 3D view over open land. */
    function createRain(isSolid = 1) {
        const world = createAir(), rain = new RainAir(), ctx: any = world.ctx;
        uSolid.value = isSolid;
        ctx.view.contains = () => true;
        ctx.air = world.air;
        return { ...world, rain, run: (seconds: number, tell?: () => void) => world.run(seconds, () => { tell?.(); rain.update(STEP, ctx, 1); }) };
    }
    test('is left alone while nothing moves the air, and in the classic view', () => {
        const calm = createRain();
        calm.run(1);
        expect(calm.rain.uniforms.uStirred.value).toBe(0);
        const classic = createRain(0);
        classic.air.blast(X, 20, Z, 200);
        classic.run(0.3);
        expect(classic.rain.uniforms.uStirred.value).toBe(0);
    });
    test('leaves one gap behind an explosion that closes again', () => {
        const { air, rain, run } = createRain(), { uGapCount, uGapWork, uStirred } = rain.uniforms;
        air.blast(X, 20, Z, 200);
        run(0.2);
        expect(uGapCount.value).toBe(1);
        const front = uGapWork.value[0].x;
        run(0.2);
        expect(uGapWork.value[0].x).toBeGreaterThan(front);
        let most = 0;
        run(6, () => { most = Math.max(most, uGapCount.value); });
        expect(most).toBe(1);
        expect(uStirred.value).toBe(0);
    });
    test('knows the rotors above it', () => {
        const { air, rain, run } = createRain(), key = {};
        run(1, () => air.wash(key, { x: X, y: 400, floor: 0, z: Z, radius: 185, power: 1, speed: 13 * METER }));
        expect(rain.uniforms.uBlowerCount.value).toBe(1);
        expect(rain.uniforms.uBlowerWork.value[0].y).toBeGreaterThan(0.2);
        run(8);
        expect(rain.uniforms.uStirred.value).toBe(0);
    });
    test('comes in sheets in a storm, and evenly in a breeze', () => {
        const { ctx, wind, weather } = createRain(), squall = new Squall();
        squall.uniforms.uLandNoise.value = {} as any;
        weather.rain = 0.8;
        wind.x = 120;
        for (let i = 0; i < 300; i++) {
            squall.update(STEP, ctx);
        }
        expect(squall.uniforms.uSquall.value.z).toBe(0);
        expect(squall.uniforms.uSquall.value.w).toBe(0);
        wind.x = STORM;
        for (let i = 0; i < 600; i++) {
            squall.update(STEP, ctx);
        }
        expect(squall.uniforms.uSquall.value.z).toBeGreaterThan(0.9);
        expect(squall.uniforms.uSquall.value.w).toBeGreaterThan(0.9);
        expect(squall.uniforms.uSquallWay.value).toBeGreaterThan(5000);
    });
});
