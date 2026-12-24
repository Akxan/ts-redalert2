import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Glide } from '@/engine/vfx/motion/Glide';
import { HitFlash } from '@/engine/vfx/motion/HitFlash';
import type { MotionStage } from '@/engine/vfx/motion/MotionStage';
import { PIXEL_DOWN, PIXEL_RIGHT } from '@/engine/vfx/motion/Motion';
import { Recoil } from '@/engine/vfx/motion/Recoil';
import { Rides } from '@/engine/vfx/motion/rides';
import { Scramble } from '@/engine/vfx/motion/Scramble';
import { getShot, NO_SHOT } from '@/engine/vfx/motion/Shot';
import { Suspension } from '@/engine/vfx/motion/Suspension';
import { SpringKind, Swing } from '@/engine/vfx/motion/Swing';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { Traction } from '@/engine/vfx/traction/Traction';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import { createWeapon } from './motionFixture';

/** Steps the swing for some time and returns the furthest it got. */
function swingFor(swing: Swing, kind: SpringKind, seconds: number, fps: number) {
    let furthest = 0;
    kind.prepare(1 / fps);
    for (let i = 0; i < Math.round(seconds * fps); i++) {
        swing.step();
        furthest = Math.max(furthest, Math.abs(swing.x));
    }
    return furthest;
}

describe('Swing', () => {
    test('is at the same place after the same time at every frame rate', () => {
        const kind = new SpringKind(2.5, 0.3);
        const places = [15, 30, 60, 240].map((fps) => {
            const swing = new Swing(kind, 10);
            swing.kick(1, 0, -0.5);
            swingFor(swing, kind, 0.4, fps);
            return [swing.x, swing.z];
        });
        for (const [x, z] of places) {
            expect(x).toBeCloseTo(places[0][0], 9);
            expect(z).toBeCloseTo(places[0][1], 9);
        }
    });

    test('swings out as far as it was kicked and comes to rest at zero', () => {
        const kind = new SpringKind(2.5, 0.3);
        const swing = new Swing(kind, 1);
        swing.kick(0.5, 0, 0);
        expect(swingFor(swing, kind, 0.5, 240)).toBeCloseTo(0.5, 2);
        swingFor(swing, kind, 4, 60);
        expect(swing.resting).toBe(true);
        expect([swing.x, swing.y, swing.z]).toEqual([0, 0, 0]);
    });

    test('a row of kicks does not add up without end', () => {
        const kind = new SpringKind(2.5, 0.3);
        const swing = new Swing(kind, 0.15);
        kind.prepare(1 / 60);
        for (let i = 0; i < 300; i++) {
            swing.kick(0.1, 0.1, 0.1);
            swing.step();
            expect(Math.hypot(swing.x, swing.y, swing.z)).toBeLessThan(0.2);
        }
    });
});

describe('Suspension', () => {
    const springs = { pace: 3.4, damping: 0.42 };
    const level = (height: number) => [height, height, height, height];
    /** Drops a hull by 60 and follows its height. */
    const fall = (fps: number, seconds = 2) => {
        const suspension = new Suspension(springs);
        suspension.place(level(0));
        const heights = [0];
        for (let i = 0; i < seconds * fps; i++) {
            suspension.step(1 / fps, level(-60));
            heights.push(suspension.at[0]);
        }
        return { suspension, heights };
    };

    test('lets a hull fall slower and then faster, dip into its springs and rest exactly on the ground', () => {
        const { suspension, heights } = fall(60);
        const steps = heights.slice(1, 9).map((height, i) => heights[i] - height);
        expect(steps[0]).toBeLessThan(2);
        expect(steps[7]).toBeGreaterThan(3 * steps[0]);
        expect(Math.min(...heights)).toBeWithin(-73.1, -62);
        expect(suspension.isResting).toBe(true);
        expect([...suspension.at]).toEqual(level(-60));
    });

    test('falls the same at every frame rate', () => {
        const [slow, fast] = [30, 120].map((fps) => fall(fps, 0.2).heights.at(-1)!);
        expect(Math.abs(slow - fast)).toBeLessThan(1.5);
    });

    test('lets a hull hop over a rim, but never high', () => {
        const suspension = new Suspension(springs);
        suspension.place(level(0));
        let highest = 0;
        for (let i = 0; i < 60; i++) {
            const ground = i < 6 ? i * 6 : 0;
            suspension.step(1 / 60, level(ground));
            highest = Math.max(highest, suspension.at[0] - ground);
        }
        expect(highest).toBeWithin(3, 40);
        for (let i = 0; i < 90; i++) {
            suspension.step(1 / 60, level(0));
        }
        expect(suspension.isResting).toBe(true);
    });

    test('does nothing while the match is paused', () => {
        const suspension = new Suspension(springs);
        suspension.place(level(5));
        suspension.step(0, level(-60));
        expect([...suspension.at]).toEqual(level(5));
    });
});

describe('Scramble', () => {
    const dt = 1 / 60;
    /** Pictures per second of somebody who walks over level ground. Six of them are two steps. */
    const WALKING = 5.6;
    const climb = (state: Partial<Traction>, { direction = 270, slope = 0, isLong = false } = {}) => {
        const scramble = new Scramble();
        const traction = Object.assign(new Traction(1, 1), state);
        traction.bed.slope = slope;
        const seen: number[] = [];
        let picture = 0;
        for (let i = 0; i < 90; i++) {
            scramble.update(traction, direction, dt, (Math.floor(picture) % 6) / 6, isLong);
            picture += WALKING * scramble.pace * dt;
            // A picture moves by whole pixels only.
            expect([scramble.right, scramble.down, scramble.up].every(Number.isInteger)).toBe(true);
            seen.push(scramble.x);
        }
        return { scramble, traction, seen, pictures: picture };
    };

    test('leaves everybody at his place who has no trouble with the ground', () => {
        const { scramble } = climb({ effort: 0.2 });
        expect(scramble).toMatchObject({ right: 0, down: 0, up: 0, x: 0, z: 0, pace: 1 });
    });

    test('lets somebody fall behind on the way up and lunge with every step that his legs make', () => {
        const { seen, pictures } = climb({ slide: -14, effort: 0.95 });
        expect(Math.max(...seen)).toBeLessThan(0);
        expect(Math.max(...seen) - Math.min(...seen)).toBeWithin(8, 18);
        const turns = seen.filter((way, i) => i > 1 && way < seen[i - 1] && seen[i - 1] >= seen[i - 2]);
        expect(turns.length).toBeWithin(3, 6);
        expect(Math.abs(turns.length - pictures / 3)).toBeLessThan(1);
    });

    test('legs hurry when they slip and stand still when he slides down on his soles', () => {
        expect(climb({ slip: 0.5 }, { slope: 0.3 }).scramble.pace).toBeWithin(1.3, 2);
        expect(climb({ slip: -0.95, slide: 10 }, { slope: -0.5 }).pictures).toBeLessThan(1);
    });

    test('puts somebody back on his place as soon as nobody knows about the ground below him', () => {
        const { scramble } = climb({ slide: -20, effort: 1, slip: 0.4 }, { slope: 0.5 });
        scramble.update(undefined, 270, dt, 0, false);
        expect(scramble).toMatchObject({ right: 0, down: 0, up: 0, x: 0, z: 0, leanX: 0, leanZ: 0, duck: 0, pace: 1 });
    });

    test('takes the picture along the way he slips, and back again', () => {
        const { scramble, traction } = climb({ slide: 20, slip: 0.4 });
        expect(scramble).toMatchObject({ x: 20, right: Math.round(10 / PIXEL_RIGHT), down: Math.round(10 / PIXEL_DOWN), up: -1 });
        expect(scramble.z).toBeCloseTo(0, 9);
        traction.slide = traction.slip = 0;
        scramble.update(traction, 270, dt, 0, false);
        scramble.update(traction, 270, dt, 0, false);
        expect(scramble).toMatchObject({ right: 0, down: 0, up: 0 });
    });

    const WALK = { trackL: 200, trackR: 200 };
    const HEADINGS = [[270, 1, 0], [90, -1, 0], [180, 0, 1], [0, 0, -1]] as const;
    test('leans somebody into a wall that he climbs and back from one that he goes down, wherever it is', () => {
        for (const [direction, x, z] of HEADINGS) {
            const up = climb(WALK, { direction, slope: 0.5 }).scramble;
            expect(up.leanX * x + up.leanZ * z).toBeWithin(0.12, 0.3);
            expect(up.leanX * z + up.leanZ * x).toBeCloseTo(0, 6);
            const down = climb(WALK, { direction, slope: -0.5 }).scramble;
            expect(down.leanX * x + down.leanZ * z).toBeWithin(-0.2, -0.08);
        }
        const steep = climb({ ...WALK, slide: -20, effort: 1 }, { slope: 3 }).scramble;
        expect(steep.leanX).toBeWithin(0.25, 0.45);
        expect(climb({}, { slope: 0.5 }).scramble).toMatchObject({ leanX: 0, duck: 0, pitch: 0 });
    });

    test('his knees give way when his feet do', () => {
        const slipping = climb({ ...WALK, slip: 0.6 }, { slope: 0.5 }).scramble;
        const sliding = climb({ ...WALK, slip: -0.9 }, { slope: -0.5 }).scramble;
        expect([slipping.duck, sliding.duck].every((duck) => duck > 0.1 && duck < 0.25)).toBe(true);
        expect(slipping.leanX).toBeGreaterThan(climb(WALK, { slope: 0.5 }).scramble.leanX + 0.05);
        expect(sliding.leanX).toBeLessThan(climb(WALK, { slope: -0.5 }).scramble.leanX - 0.05);
    });

    test('lays whoever crawls or has four legs along the slope, also while he rests', () => {
        for (const [direction, x, z] of HEADINGS) {
            const { leanX, leanZ, pitch } = climb({}, { direction, slope: 0.5, isLong: true }).scramble;
            expect([leanX, leanZ]).toEqual([0, 0]);
            // His head is on the right of the picture if he looks along x, and higher than his feet.
            expect(pitch * (x - z)).toBeWithin(0.4, 0.5);
        }
        // Somebody who looks at the viewer has no length to the side.
        expect(climb({}, { direction: 225, slope: 0.5, isLong: true }).scramble.pitch).toBeCloseTo(0, 6);
    });

    describe('of a model', () => {
        beforeEach(() => { viewFrame.isSolid = true; });
        afterEach(() => { viewFrame.isSolid = false; });

        test('rests on one foot after the other and pushes itself on from there, on the whole as fast as in the match', () => {
            const pace = 180;
            const twoSteps = 90;
            const scramble = new Scramble();
            const traction = Object.assign(new Traction(1, 1), { slide: -14, effort: 1, pace });
            scramble.update(traction, 270, dt, 0, false);
            const speeds: { done: number; speed: number }[] = [];
            let gone = 0;
            for (let i = 0; i < 600; i++) {
                const stride = (gone / twoSteps) % 1;
                const before = scramble.x;
                scramble.update(traction, 270, dt, stride, false);
                const speed = pace + (scramble.x - before) / dt;
                gone += speed * dt;
                speeds.push({ done: (stride * 2) % 1, speed });
            }
            expect(gone / (600 * dt)).toBeWithin(pace * 0.97, pace * 1.03);
            const slowest = speeds.reduce((a, b) => (b.speed < a.speed ? b : a));
            const fastest = speeds.reduce((a, b) => (b.speed > a.speed ? b : a));
            expect(slowest.speed).toBeWithin(pace * 0.1, pace * 0.4);
            expect(slowest.done).toBeLessThan(0.3);
            expect(fastest.speed).toBeWithin(pace * 1.6, pace * 2.1);
        });

        test('lies on the slope with its whole length if it has four legs or crawls', () => {
            for (const slope of [0.5, -1]) {
                for (const [direction, x, z] of HEADINGS) {
                    const { leanX, leanZ, pitch } = climb({}, { direction, slope, isLong: true }).scramble;
                    expect(leanX * x + leanZ * z).toBeCloseTo(-Math.atan(slope), 4);
                    expect(pitch).toBe(0);
                }
            }
        });
    });
});

describe('Recoil', () => {
    test('slides back at once, stays for a frame and comes home', () => {
        const recoil = new Recoil();
        recoil.start(24, 0.4);
        const way: number[] = [];
        for (let i = 0; i < 20; i++) {
            recoil.step(1 / 30);
            way.push(recoil.offset);
        }
        expect(way[0]).toBe(24);
        expect(way.every((offset, i) => i === 0 || offset <= way[i - 1])).toBe(true);
        expect(way[way.length - 1]).toBe(0);
    });

    test('a shot before the barrel is home never pushes it further out', () => {
        const recoil = new Recoil();
        for (let i = 0; i < 60; i++) {
            if (i % 4 === 0) {
                recoil.start(5, 0.1);
            }
            recoil.step(1 / 60);
            expect(recoil.offset).toBeWithin(0, 5.0001);
        }
    });
});

test('a machine gun does not turn its target into a strobe light', () => {
    const shown: number[] = [];
    const flash = new HitFlash((amount) => shown.push(amount));
    for (let i = 0; i < 120; i++) {
        flash.start(false);
        flash.step(1 / 60);
    }
    expect(shown.filter((amount) => amount > 0).length).toBeLessThanOrEqual(2);
    flash.reset();
    expect(shown[shown.length - 1]).toBe(0);
});

describe('Glide', () => {
    const stage = { tick: 1 / 30, realDt: 1 / 60 } as MotionStage;

    test('turns a step of the match into small ones and stays close to it', () => {
        const glide = new Glide();
        glide.follow(0, stage);
        let match = 0;
        let last = 0;
        for (let frame = 0; frame < 60; frame++) {
            match = 7 * Math.floor(frame / 2);
            glide.follow(match, stage);
            const drawn = match + glide.behind;
            expect(drawn - last).toBeWithin(-1e-9, 5);
            expect(Math.abs(glide.behind)).toBeLessThan(7.5);
            last = drawn;
        }
        for (let frame = 0; frame < 6; frame++) {
            glide.follow(match, stage);
        }
        expect(glide.behind).toBe(0);
    });

    test('takes the short way around and does not turn after a jump', () => {
        const glide = new Glide();
        glide.follow(355, stage);
        glide.follow(3, stage);
        expect(glide.behind).toBeWithin(-8, 0);
        glide.follow(180, stage);
        expect(glide.behind).toBe(0);
    });
});

describe('getShot', () => {
    const push = (...weapon: Parameters<typeof createWeapon>) => getShot(createWeapon(...weapon)).push;

    test('knows guns, howitzers, machine guns, rockets and beams', () => {
        const tankGun = push();
        expect(tankGun).toBeCloseTo(1, 5);
        expect(push({ damage: 30 })).toBeWithin(0.3, tankGun);
        expect(push({ damage: 5000 })).toBeLessThan(1.7);
        expect(push({ rof: 150 }, { arcing: true })).toBeGreaterThan(tankGun);
        expect(push({}, { iniRot: 8 })).toBeWithin(0.1, tankGun / 2);
        expect(getShot(createWeapon({ damage: 15 }, {}, { bullets: true }))).toMatchObject({ rapid: true });
        expect(getShot(createWeapon({ isLaser: true }))).toMatchObject({ push: 0, slide: 0 });
        expect(getShot(createWeapon({ isRadBeam: true }))).toEqual(NO_SHOT);
        expect(getShot(createWeapon({ spawner: true }))).toEqual(NO_SHOT);
    });

    test('takes weapons without the usual fields', () => {
        for (const weapon of [undefined, null, {}, { rules: {} }, { rules: { damage: '?' } }]) {
            expect(getShot(weapon)).toEqual(NO_SHOT);
        }
        const shot = getShot({ rules: { damage: 50 } });
        expect(Object.values(shot).some((value) => Number.isNaN(value))).toBe(false);
    });
});

test('vehicles ride on what they are built for', () => {
    const rides = new Rides();
    expect(rides.find({ locomotor: LocomotorType.Ship })).toBe(rides.ship);
    expect(rides.find({ locomotor: LocomotorType.Hover })).toBe(rides.cushion);
    expect(rides.find({ locomotor: LocomotorType.Jumpjet })).toBe(rides.helicopter);
    expect(rides.find({ locomotor: LocomotorType.Jumpjet, balloonHover: true })).toBe(rides.airship);
    expect(rides.find({ locomotor: LocomotorType.Vehicle, speedType: SpeedType.Wheel })).toBe(rides.wheeled);
    expect(rides.find({})).toBe(rides.tracked);
});
