import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { AnimationState } from '@/engine/Animation';
import { Crowd } from '@/engine/view3d/things/Crowd';
import { PersonSkin } from '@/engine/view3d/things/PersonSkin';
import type { Remains } from '@/engine/view3d/things/Remains';
import { SequenceType } from '@/game/art/SequenceType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { getModel, hasPeople } from '../vfx/dollFixture';
import { createWardrobe } from './skinFixture';

/** How often each of so many people has his turn in 60 frames. */
function play(people: number, isSmall: boolean, dt = 1 / 120) {
    const crowd = new Crowd(), turns = new Array(people).fill(0), perFrame: number[] = [];
    for (let frame = 0; frame < 61; frame++) {
        crowd.begin(isSmall, dt);
        let now = 0;
        for (let i = 0; i < people; i++) {
            crowd.count();
            // In the first frame nobody knows yet how many there are.
            if (crowd.isTurnOf(i) && frame) {
                turns[i]++;
                now++;
            }
        }
        frame && perFrame.push(now);
    }
    return { turns, perFrame };
}

describe('people who take turns', () => {
    test('are many and small', () => {
        for (const [people, isSmall] of [[40, true], [250, false]] as const) {
            expect(new Set(play(people, isSmall).turns)).toEqual(new Set([60]));
        }
        expect(new Set(play(100, true).turns)).toEqual(new Set([30]));
        expect(new Set(play(250, true).turns)).toEqual(new Set([20]));
        // On a slow screen a third frame would be too long.
        expect(new Set(play(250, true, 1 / 60).turns)).toEqual(new Set([30]));
    });

    test('do not all have theirs in the same frame', () => {
        const { perFrame } = play(252, true);
        expect(Math.max(...perFrame) - Math.min(...perFrame)).toBeLessThan(2);
    });
});

describe.skipIf(!hasPeople)('somebody in a crowd', () => {
    const enter = (others: number) => {
        const wardrobe = createWardrobe({ has: () => true, get: getModel }), DT = 1 / 120, posWrap = new THREE.Object3D();
        const unit = {
            name: '', id: 4, stance: StanceType.None, zone: ZoneType.Ground, healthTrait: { health: 100 }, warpedOutTrait: { isActive: () => false },
            direction: 90, isDestroyed: false, owner: { color: { asHex: () => 0xff0000 } },
        };
        const drawn = {
            objectArt: { imageName: 'GI' }, posWrap, poseObj: new THREE.Object3D(), get3DObject: () => posWrap, rise: 0, duck: 0, movement: undefined as any,
            currentSequenceParams: { type: SequenceType.Walk }, animRunner: { animation: { getCurrentFrame: () => 0, getState: () => AnimationState.RUNNING, props: {} } },
        };
        const skin = new PersonSkin(wardrobe, unit, drawn, {} as Remains);
        let time = 0, computed = 0;
        const step = (change?: () => void) => {
            wardrobe.crowd.begin(true, DT);
            for (let i = 0; i < others; i++) {
                wardrobe.crowd.count();
            }
            posWrap.position.x -= 120 * DT;
            change?.();
            time += DT;
            skin.update({ time, dt: DT, tick: 0, progress: 0 });
            const figure = skin.model!;
            // The field of figures does this when it draws them.
            figure.isInView = true;
            figure.slot = 0;
            if (figure.pose.needsUpload) {
                computed++;
                figure.pose.needsUpload = false;
            }
            return figure;
        };
        return { unit, drawn, step, count: () => computed };
    };

    test('moves his limbs less often and goes on as evenly as before', () => {
        const [alone, among] = [0, 300].map((others) => {
            const { step, count } = enter(others), ways: number[] = [];
            for (let i = 0; i < 120; i++) {
                step();
            }
            const before = count();
            for (let i = 0, last = step().place.x; i < 60; i++) {
                const { x } = step().place;
                ways.push(last - x);
                last = x;
            }
            return { computed: count() - before, ways };
        });
        expect(alone.computed).toBeGreaterThan(55);
        expect(among.computed).toBeWithin(18, 23);
        for (const way of among.ways) {
            expect(way).toBeCloseTo(1, 1);
        }
    });

    test('shows a hit and the movement of an effect at once', () => {
        const { unit, drawn, step, count } = enter(300);
        for (let i = 0; i < 12; i++) {
            step();
        }
        for (let i = 0; i < 3; i++) {
            const before = count();
            step(() => { unit.healthTrait.health -= 20; });
            expect(count()).toBe(before + 1);
            for (let wait = 0; wait < 60; wait++) {
                step();
            }
            step(() => { drawn.movement = { clip: 'Down', share: 1 }; });
            expect(drawn.movement).toBeUndefined();
        }
    });
});
