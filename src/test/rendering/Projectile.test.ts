import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Projectile } from '../../engine/renderable/entity/Projectile';
import { ProjectileState } from '../../game/gameobject/Projectile';

type Locate = (place: THREE.Vector3Like) => THREE.Vector3Like | undefined;
type LocateMuzzle = (shooter: object, muzzle: THREE.Vector3) => boolean;
/** All of the ground is seen here. */
const aside: Locate = ({ x, y, z }) => ({ x: x + 60, y, z: z + 60 });
/** Somebody in a crater, who is drawn elsewhere than the match has him. */
const createTarget = () => ({ isSpawned: true, position: { worldPosition: new THREE.Vector3(3000, 0, 500) }, isBuilding: () => false, isUnit: () => true });
/** A shell that flies along x, 100 world units above the ground. Whoever fired it is drawn in a crater. Without a target it goes to the ground at x = 3000. */
function setUp({ isBuilding = false, isSplinter = false, locateGround = undefined as Locate | undefined, locateMuzzle = undefined as LocateMuzzle | undefined,
    target = undefined as ReturnType<typeof createTarget> | undefined } = {}) {
    const poseObj = new THREE.Object3D();
    poseObj.position.set(60, 0, 60);
    poseObj.updateMatrix();
    const at = new THREE.Vector3(1080, 100, 500);
    const shooter = { position: { worldPosition: new THREE.Vector3(1000, 0, 500) }, isBuilding: () => isBuilding, art: { primaryFirePixelOffset: [12, -40] } };
    const shell: any = {
        rules: { name: 'Cannon' }, art: {}, state: ProjectileState.Travel, direction: 270, velocity: new THREE.Vector3(200, 0, 0),
        position: { worldPosition: at }, fromObject: isSplinter ? undefined : shooter,
        target: { obj: target, getWorldCoords: () => new THREE.Vector3(3000, 0, 500) },
        fromWeapon: { type: 0, rules: { anim: ['GUNFIRE'] }, warhead: { rules: {} } },
    };
    const lighting = { compute: () => new THREE.Vector3() };
    const none = undefined;
    const drawn = new Projectile(shell, { general: { prism: {} } }, none, none, none, none, {}, none, none, { value: 1 }, lighting, none, none, false, false);
    const flashes: THREE.Vector3[] = [], picture: { extraOffset?: { x: number; y: number } } = {};
    drawn.setPosition(at);
    drawn.onCreate({
        locateGround, locateMuzzle,
        getRenderableByGameObject: (object: any) => (object === shooter || object.isSpawned ? { getPosition: () => object.position.worldPosition, poseObj } : undefined),
        createTransientAnim: (_name: string, place: (anim: object) => void) => place(Object.assign(picture, { setPosition: (point: THREE.Vector3) => flashes.push(point.clone()) })),
    });
    /** Way from the path of the match to the drawn shell. */
    const getOffset = () => drawn.getPosition().clone().sub(at).toArray();
    /** The same after the match has moved the shell. */
    const fly = (x: number, y: number) => {
        drawn.setPosition(at.set(x, y, 500));
        return getOffset().map(Math.round);
    };
    return { shell, drawn, at, flashes, picture, getOffset, fly };
}

describe('a shot on the screen', () => {
    test('leaves the drawn muzzle with its flash and is soon on the path of the match', () => {
        const { drawn, at, flashes, getOffset } = setUp();
        expect(flashes.map((flash) => flash.toArray())).toEqual([[1140, 100, 560]]);
        expect(getOffset()).toEqual([60, 0, 60]);
        at.x += 200;
        drawn.setPosition(at);
        expect(getOffset()).toEqual([30, 0, 30]);
        drawn.update(0, 1);
        expect(drawn.getPosition().toArray()).toEqual([at.x + 200, 100, 500]);
        expect(at.toArray()).toEqual([1280, 100, 500]);
    });

    test('leaves the barrel of a model with its flash, whatever the picture of the shooter is like', () => {
        const { flashes, picture, getOffset } = setUp({ locateMuzzle: (_shooter, muzzle) => !!muzzle.set(1100, 90, 520) });
        expect(flashes.map((flash) => flash.toArray())).toEqual([[1100, 90, 520]]);
        expect(getOffset()).toEqual([20, -10, 20]);
        expect(picture.extraOffset).toBeUndefined();
        for (const locateMuzzle of [undefined, () => false]) {
            expect(setUp({ locateMuzzle }).picture.extraOffset).toEqual({ x: 12, y: 20 });
        }
    });

    test('starts where the match has it if a building fired', () => {
        const { flashes, getOffset } = setUp({ isBuilding: true, locateGround: aside });
        expect(flashes.map((flash) => flash.toArray())).toEqual([[1080, 100, 500]]);
        expect(getOffset()).toEqual([0, 0, 0]);
    });

    test('starts where the shell before it has hit if it is a splinter', () => {
        expect(setUp({ isSplinter: true }).getOffset()).toEqual([0, 0, 0]);
        expect(setUp({ isSplinter: true, locateGround: aside }).getOffset()).toEqual([60, 0, 60]);
    });

    test('comes in where its target is drawn, even if somebody else has destroyed it by then', () => {
        const target = createTarget();
        const { fly } = setUp({ target });
        expect(fly(2500, 100)).toEqual([0, 0, 0]);
        expect(fly(2800, 0)).toEqual([30, 0, 30]);
        expect(fly(3000, 0)).toEqual([60, 0, 60]);
        target.isSpawned = false;
        expect(fly(2900, 0)).toEqual([45, 0, 45]);
        expect(target.position.worldPosition.toArray()).toEqual([3000, 0, 500]);
    });

    test('comes in where the ground is seen, if anybody knows about the crater there', () => {
        for (const locateGround of [undefined, () => undefined]) {
            expect(setUp({ locateGround }).fly(3000, 0)).toEqual([0, 0, 0]);
        }
        const { shell, fly } = setUp({ locateGround: aside });
        expect(fly(2500, 100)).toEqual([0, 0, 0]);
        expect(fly(2800, 0)).toEqual([30, 0, 30]);
        expect(fly(3000, 0)).toEqual([60, 0, 60]);
        // The match lets some of them miss.
        shell.aimPoint = new THREE.Vector3(2800, 0, 500);
        expect(fly(2800, 0)).toEqual([60, 0, 60]);
    });

    test('flies at buildings and walls as the match has it', () => {
        const { fly } = setUp({ target: { ...createTarget(), isUnit: () => false }, locateGround: aside });
        expect(fly(3000, 0)).toEqual([0, 0, 0]);
    });

    test('keeps to its muzzle if the target is right in front of it', () => {
        const target = createTarget();
        target.position.worldPosition.set(1180, 0, 500);
        expect(setUp({ target }).getOffset()).toEqual([60, 0, 60]);
    });
});
