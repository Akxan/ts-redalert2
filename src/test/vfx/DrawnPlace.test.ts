import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { getDrawnPlace, getWorldPlace, toDrawn, toDrawnGround, toDrawnMuzzle, type DrawnWorld } from '@/engine/vfx/core/drawnPlace';
import { Barrel } from '@/engine/vfx/motion/Barrel';
import { NEARER, setHeight } from '@/engine/vfx/motion/Motion';

const createUnit = (isBuilding = false) => ({ position: { worldPosition: { x: 1000, y: 100, z: 500 } }, isBuilding: () => isBuilding });

test('a point of a unit follows its glide, its lean and its way down into a crater', () => {
    const poseObj = new THREE.Object3D();
    poseObj.position.set(0, -40, 0);
    poseObj.rotation.y = Math.PI / 2;
    poseObj.updateMatrix();
    const renderableManager = { getRenderableByGameObject: () => ({ getPosition: () => ({ x: 990, y: 100, z: 500 }), poseObj }) };
    const muzzle = { x: 1000, y: 160, z: 400 };
    toDrawn({ renderableManager }, createUnit(), muzzle);
    expect(muzzle.x).toBeCloseTo(890, 3);
    expect(muzzle.y).toBeCloseTo(120, 3);
    expect(muzzle.z).toBeCloseTo(500, 3);
});

test('points of buildings and of units that are not drawn stay where they are', () => {
    const point = { x: 1, y: 2, z: 3 };
    toDrawn({ renderableManager: { getRenderableByGameObject: () => ({ getPosition: () => ({ x: 0, y: 0, z: 0 }) }) } }, createUnit(true), point);
    toDrawn({ renderableManager: { getRenderableByGameObject: () => undefined } }, createUnit(), point);
    toDrawn({}, createUnit(), point);
    expect(point).toEqual({ x: 1, y: 2, z: 3 });
});

test('a place on the ground follows the crater there, if anybody knows it', () => {
    const place = { x: 1, y: 2, z: 3 };
    const locate = (locateGround?: () => typeof place | undefined) => {
        toDrawnGround({ renderableManager: { getRenderableByGameObject: () => undefined, locateGround } }, place);
        return { ...place };
    };
    toDrawnGround({}, place);
    expect([locate(), locate(() => undefined), locate(() => ({ x: 4, y: 5, z: 6 }))]).toEqual([
        { x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 },
    ]);
});

describe('what flies off a unit', () => {
    const unit = createUnit();
    /** The unit is moved on the screen, and the crater below it is this deep. */
    const setUp = (move: (position: THREE.Vector3) => void, depth: number) => {
        const poseObj = new THREE.Object3D();
        move(poseObj.position);
        poseObj.updateMatrix();
        const world = { renderableManager: { getRenderableByGameObject: () => ({ getPosition: () => unit.position.worldPosition, poseObj }) } };
        return { drawn: getDrawnPlace(world, unit), place: getWorldPlace(world, { shownY: (_x, _z, y) => y - depth }, unit, 40) };
    };
    const toScreen = ({ x, y, z }: THREE.Vector3Like) => [x - z, (x + z) / 2 / NEARER - y];

    test('starts at the bottom of a crater, though the unit is drawn nearer to the viewer instead of lower', () => {
        const { drawn, place } = setUp((position) => {
            setHeight(position, -90, 4);
            position.x += 10;
            position.z -= 10;
        }, 90);
        expect(drawn.y).toBeCloseTo(104, 3);
        expect(place.x).toBeCloseTo(1010, 1);
        expect(place.y).toBeCloseTo(50, 1);
        expect(place.z).toBeCloseTo(490, 1);
        const [right, down] = toScreen({ ...drawn, y: drawn.y + 40 });
        expect(toScreen(place)[0]).toBeCloseTo(right, 3);
        expect(toScreen(place)[1]).toBeCloseTo(down, 3);
    });

    test('starts where the unit is drawn if it stands on level ground or bridges a hole', () => {
        const slide = (position: THREE.Vector3) => void position.set(30, 0, 30);
        expect(setUp(slide, 0)).toEqual({ drawn: { x: 1030, y: 100, z: 530 }, place: { x: 1030, y: 140, z: 530 } });
        const { place } = setUp(() => { }, 90);
        expect(place).toEqual({ x: 1000, y: 140, z: 500 });
    });

    test('starts at its place in the match if it is a building or not drawn', () => {
        const ground = { shownY: () => -50 };
        expect(getWorldPlace({}, ground, unit, 7)).toEqual({ x: 1000, y: 107, z: 500 });
        const world = { renderableManager: { getRenderableByGameObject: () => ({ getPosition: () => ({ x: 0, y: 0, z: 0 }), poseObj: new THREE.Object3D() }) } };
        expect(getWorldPlace(world, ground, createUnit(true))).toEqual({ x: 1000, y: 100, z: 500 });
    });
});

test('a muzzle goes up and back with its gun, which hangs in the turret at its rear end', () => {
    const [hull, turret] = [0.7, -0.4];
    const up = new THREE.Vector3(0, 1, 0);
    const tip = new THREE.Vector3(0, 40, -140);
    const node = new THREE.Object3D();
    node.add(new THREE.Mesh(new THREE.BoxGeometry(8, 8, 120).translate(0, 40, -80)));
    const barrel = new Barrel(node);
    barrel.level(0.36, 10);
    barrel.place(turret, 0);
    const hinge = new THREE.Vector3(0, 40, -20);
    expect(hinge.clone().applyMatrix4(node.matrix).distanceTo(hinge.clone().applyAxisAngle(up, turret))).toBeCloseTo(0, 5);
    barrel.place(turret, 12);

    const poseObj = new THREE.Object3D();
    poseObj.position.set(9, 0, 30);
    poseObj.rotation.x = -0.4;
    poseObj.updateMatrix();
    const unit = { ...createUnit(), direction: 33, turretTrait: { facing: THREE.MathUtils.radToDeg(hull + turret) } };
    const { worldPosition: place } = unit.position;
    const muzzle = tip.clone().applyAxisAngle(up, hull + turret).add(place);
    const lowered = muzzle.clone();
    const world = { renderableManager: { getRenderableByGameObject: () => ({ getPosition: () => place, poseObj, barrel: node }) } };
    toDrawnMuzzle(world, unit, muzzle);
    toDrawn(world, unit, lowered);
    const drawn = tip.applyMatrix4(node.matrix).applyAxisAngle(up, hull).applyMatrix4(poseObj.matrix).add(place);
    expect(muzzle.distanceTo(drawn)).toBeCloseTo(0, 5);
    expect(muzzle.y - lowered.y).toBeWithin(30, 45);
});

test('the model of a shooter has the last word on where his muzzle is', () => {
    const seen: [number, boolean][] = [];
    const locateMuzzle = (shooter: { isBuilding(): boolean }, muzzle: { x: number }, isMissile: boolean) => {
        seen.push([muzzle.x, isMissile]);
        muzzle.x = shooter.isBuilding() ? muzzle.x : 77;
        return !shooter.isBuilding();
    };
    const renderableManager = { getRenderableByGameObject: () => ({ getPosition: () => ({ x: 990, y: 100, z: 500 }) }), locateMuzzle };
    const locate = (world: DrawnWorld, isBuilding: boolean, isMissile?: boolean) => {
        const muzzle = { x: 1050, y: 160, z: 500 };
        return [toDrawnMuzzle(world, createUnit(isBuilding), muzzle, isMissile), muzzle.x];
    };
    expect([locate({ renderableManager }, false), locate({ renderableManager }, false, true), locate({ renderableManager }, true)]).toEqual([[true, 77], [true, 77], [false, 1050]]);
    // What the match has is moved to the drawn unit before.
    expect(seen).toEqual([[1040, false], [1040, true], [1050, false]]);
    expect(locate({}, false)).toEqual([false, 1050]);
});
