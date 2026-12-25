import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { SequenceType } from '@/game/art/SequenceType';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { CALM } from '@/engine/vfx/core/WeatherPose';
import { Reaction, type RunningReaction } from '@/engine/vfx/hits/HitState';
import type { MarkLayer } from '@/engine/vfx/hits/MarkLayer';
import { getLimp, getPosture, getSeconds, Pose } from '@/engine/vfx/hits/body/posture';
import { getFigure, showPosture } from '@/engine/vfx/hits/body/SpriteBody';
import { createWound, drawWounds } from '@/engine/vfx/hits/body/Wounds';
import { Stoop } from '@/engine/vfx/motion/Stoop';

const STANDING = { isBusy: false, isAnimal: false, direction: 90 };
const KINDS = [Reaction.Duck, Reaction.Flinch, Reaction.Cower, Reaction.Retch, Reaction.Stagger, Reaction.Twitch, Reaction.Burn, Reaction.Fall];
const react = (kind: Reaction, force = 0.7, bearing = STANDING, seed = 7): RunningReaction =>
    ({ kind, force, dirX: 1, dirZ: 0, seconds: getSeconds(kind, force, bearing), born: 0, seed });
/** What somebody does from the hit until he is back in his place. */
function play(reaction: RunningReaction, bearing = STANDING, steps = 200) {
    return Array.from({ length: steps }, (_, i) => getPosture(reaction, (i / steps) * reaction.seconds, bearing));
}

describe('postures', () => {
    test('are finite, start and end close to the place of the soldier', () => {
        for (const bearing of [STANDING, { ...STANDING, isBusy: true }, { ...STANDING, isAnimal: true }]) {
            for (const kind of KINDS) {
                for (const force of [0, 0.4, 1]) {
                    const postures = play(react(kind, force, bearing), bearing);
                    for (const { progress, way, rise } of postures) {
                        expect(progress).toBeWithin(0, 1.0001);
                        expect(Math.abs(way)).toBeLessThan(140);
                        expect(rise).toBeWithin(-10, 140);
                    }
                    for (const { way, rise } of [postures[0], postures[postures.length - 1]]) {
                        expect(Math.abs(way)).toBeLessThan(16);
                        expect(Math.abs(rise)).toBeLessThan(8);
                    }
                }
            }
        }
    });

    test('a fall goes along the push, further with more force, and ends with getting up and walking back', () => {
        const farthest = (force: number) => Math.max(...play(react(Reaction.Fall, force)).map(({ way }) => way));
        expect(farthest(1)).toBeGreaterThan(farthest(0.4) * 1.8);
        const poses = play(react(Reaction.Fall)).map(({ pose }) => pose);
        const order = poses.filter((pose, i) => pose !== poses[i - 1]);
        expect([Pose.FallBack, Pose.FallForward]).toContain(order[0]);
        expect(order.slice(1)).toEqual([Pose.Up, Pose.Walk]);
    });

    test('whoever walks or fires is back on his feet sooner', () => {
        const busy = { ...STANDING, isBusy: true };
        for (const kind of [Reaction.Duck, Reaction.Stagger, Reaction.Fall]) {
            expect(getSeconds(kind, 0.7, busy)).toBeLessThan(getSeconds(kind, 0.7, STANDING));
        }
        expect(play(react(Reaction.Duck, 0.7, busy), busy).every(({ pose }) => pose === Pose.Crawl)).toBe(true);
    });

    test('animals never crouch or lie down for cover', () => {
        const animal = { ...STANDING, isAnimal: true };
        const poses = new Set([Reaction.Duck, Reaction.Cower, Reaction.Flinch].flatMap((kind) => play(react(kind, 0.7, animal), animal)).map(({ pose }) => pose));
        expect([...poses]).toEqual([Pose.Own]);
    });

    test('a hit turns somebody to one side or the other, and he faces whoever pushed him back', () => {
        const headings = [6, 7].map((seed) => getPosture(react(Reaction.Flinch, 0.2, STANDING, seed), 0.05, STANDING).heading);
        expect(headings).toEqual([45, 135]);
        // Pushed to +x: the shot came from -x, which is direction 90.
        expect(getPosture(react(Reaction.Stagger), 0.1, STANDING).heading).toBeCloseTo(90);
    });

    test('only bad wounds show in between', () => {
        const shown = (health: number, isMoving: boolean) => Array.from({ length: 60 }, (_, i) => getLimp(health, i / 10, 0, isMoving, false)).filter(Boolean).length;
        expect([shown(100, true), shown(60, false), shown(40, false), shown(0, true)]).toEqual([0, 0, 0, 0]);
        expect(shown(40, true)).toBeWithin(20, 40);
        expect(shown(20, false)).toBeWithin(20, 60);
    });
});

describe('pictures of a posture', () => {
    const sequence = (startFrame: number, frameCount: number, facingMult: number) => ({ startFrame, frameCount, facingMult });
    const createSoldier = (frameCount = 400, more: [SequenceType, ReturnType<typeof sequence>][] = []) => {
        const frames: number[] = [];
        return {
            frames, objectArt: { sequences: new Map([[SequenceType.Ready, sequence(0, 1, 1)], [SequenceType.Walk, sequence(8, 6, 6)], [SequenceType.Down, sequence(260, 2, 2)], ...more]) },
            shpRenderable: { frameCount, setFrame: (frame: number) => void frames.push(frame) },
            computeFacingNumber: (direction: number) => Math.round(direction / 45) % 8,
        };
    };
    const show = (soldier: ReturnType<typeof createSoldier>, pose: Pose, progress = 0, heading?: number) =>
        showPosture(soldier, { pose, progress, heading, way: 0, rise: 0 }, 90);

    test('come from the sequence of the soldier for the way he faces', () => {
        const soldier = createSoldier();
        show(soldier, Pose.Walk, 0.5);
        show(soldier, Pose.Walk, 1, -45);
        show(soldier, Pose.Down, 0.9, 360);
        expect(soldier.frames).toEqual([8 + 2 * 6 + 3, 8 + 7 * 6 + 5, 261]);
    });

    test('are left alone where there is none', () => {
        const soldier = createSoldier(200);
        show(soldier, Pose.Own);
        show(soldier, Pose.Lie);
        show(soldier, Pose.Down);
        showPosture({ computeFacingNumber: () => 0 }, { pose: Pose.Lie, progress: 0, way: 0, rise: 0 }, 0);
        expect(soldier.frames).toEqual([]);
    });

    test('a fall of a few pictures only stands in for a real one', () => {
        const short = createSoldier(400, [[SequenceType.Die1, sequence(134, 2, 0)], [SequenceType.Prone, sequence(86, 1, 6)]]);
        const real = createSoldier(400, [[SequenceType.Die1, sequence(134, 15, 0)]]);
        show(short, Pose.FallBack, 0.5);
        show(real, Pose.FallForward, 0.5);
        expect([short.frames, real.frames]).toEqual([[86 + 2 * 6], [134 + 7]]);
    });
});

describe('wounds', () => {
    /** Middle of the patch that is drawn for a wound in the chest, and where his picture has this place. */
    const show = (bend: (poseObj: THREE.Object3D, feet: number) => void) => {
        const parent = new THREE.Object3D();
        parent.position.set(2000, 100, 3000);
        const poseObj = new THREE.Object3D();
        const mainObject = new THREE.Object3D();
        mainObject.position.set(45, 52, 45);
        poseObj.matrixAutoUpdate = false;
        parent.add(poseObj);
        parent.updateMatrixWorld();
        bend(poseObj, 52);
        const wound = { ...createWound(-1, -1, 0, 0.7, new VfxRandom(3)), born: 0 };
        const seen: number[][] = [];
        const layer = { addDot: (x: number, y: number, z: number) => void seen.push([x, y, z]) } as unknown as MarkLayer;
        drawWounds(layer, [wound], 0, getFigure(poseObj, { mainObject, computeFacingNumber: () => 0 }, new THREE.Matrix4()), 0, false, 1);
        // He looks along -z.
        const picture = new THREE.Vector3(wound.z, wound.y, -wound.x).add(mainObject.position).applyMatrix4(poseObj.matrixWorld).sub(mainObject.position);
        return { spot: new THREE.Vector3(...seen[0]), picture, wound };
    };

    test('are on the body of somebody who stands', () => {
        const { spot, picture, wound } = show(() => { });
        expect(spot.y).toBeCloseTo(100 + wound.y, 6);
        expect(spot.distanceTo(picture)).toBeLessThan(1e-3);
    });

    test('go along when he is moved, leans and ducks', () => {
        const { spot, picture, wound } = show((poseObj, feet) => {
            const stoop = new Stoop();
            stoop.follow({ ...CALM, leanX: 0.3, leanZ: -0.1, duck: 0.2 }, 0);
            poseObj.position.set(20, 0, 30);
            poseObj.updateMatrix();
            stoop.apply(poseObj, feet);
        });
        expect(spot.y - 100).toBeCloseTo(wound.y * 0.8, 3);
        expect(spot.x - 2000 - 20 - wound.z).toBeWithin(0.25 * wound.y, 0.35 * wound.y);
        expect(spot.distanceTo(picture)).toBeLessThan(1e-3);
    });
});
