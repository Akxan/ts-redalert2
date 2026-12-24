import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { Debris } from '../../engine/renderable/entity/Debris';

/** A tyre that the match throws. */
function throwTyre() {
    const match = {
        name: 'TIRE', rules: { name: 'TIRE' }, art: { imageName: 'TIRE' }, tile: { z: 0 }, tileElevation: 1, isDestroyed: false, explodeAnim: 'TWLT026',
        position: { worldPosition: new THREE.Vector3(500, 90, 500) }, velocity: new THREE.Vector3(), rotationAxis: new THREE.Vector3(0, 1, 0), angularVelocity: 5,
    };
    const lighting = { compute: () => new THREE.Vector3(), computeNoAmbient: () => 0 };
    const builder = { build: () => new THREE.Object3D(), setExtraLight: () => { }, dispose: () => { } };
    const drawn = new Debris(match as any, { voxelAnimRules: new Map([['TIRE', {}]]) }, {} as any, { get: () => ({}) }, undefined, {}, {}, lighting, {}, { create: () => builder }, false);
    let trails = 0;
    drawn.registerPlugin({ update: () => { trails++; }, onCreate: () => { }, onRemove: () => { }, dispose: () => { } });
    const flashes: { isOnlyHeard?: boolean; place?: THREE.Vector3 }[] = [];
    /** The match takes it away where it falls. */
    const land = () => {
        match.isDestroyed = true;
        drawn.onRemove({
            createTransientAnim: (_name: string, change: (anim: object) => void) => {
                const flash: (typeof flashes)[number] & { setPosition?: (place: THREE.Vector3) => void } = { setPosition: (place) => { flash.place = place.clone(); } };
                change(flash);
                flashes.push(flash);
            },
        });
    };
    drawn.setPosition(match.position.worldPosition);
    drawn.create3DObject();
    return { drawn, flashes, land, getTrails: () => trails };
}

test('debris are shown, leave a trail and end with a flash', () => {
    const { drawn, flashes, land, getTrails } = throwTyre();
    drawn.update(0);
    expect([drawn.poseObj!.visible, getTrails()]).toEqual([true, 1]);
    land();
    expect(flashes.map(({ isOnlyHeard, place }) => [isOnlyHeard, place!.y])).toEqual([[false, 90]]);
});

test('debris that a model shows are only heard', () => {
    const { drawn, flashes, land, getTrails } = throwTyre();
    drawn.setReplaced(true);
    drawn.update(0);
    expect([drawn.poseObj!.visible, getTrails()]).toEqual([false, 0]);
    land();
    expect(flashes.map(({ isOnlyHeard }) => isOnlyHeard)).toEqual([true]);
    drawn.setReplaced(false);
    drawn.update(0);
    expect([drawn.poseObj!.visible, getTrails()]).toEqual([true, 1]);
});
