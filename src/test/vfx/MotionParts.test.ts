import { describe, expect, test } from 'bun:test';
import { Glide } from '@/engine/vfx/motion/Glide';
import { HitFlash } from '@/engine/vfx/motion/HitFlash';
import type { MotionStage } from '@/engine/vfx/motion/MotionStage';
import { Recoil } from '@/engine/vfx/motion/Recoil';
import { Rides } from '@/engine/vfx/motion/rides';
import { getShot, NO_SHOT } from '@/engine/vfx/motion/Shot';
import { SpringKind, Swing } from '@/engine/vfx/motion/Swing';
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
