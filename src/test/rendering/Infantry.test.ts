import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Palette } from '@/data/Palette';
import { Infantry } from '@/engine/renderable/entity/Infantry';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { SequenceType } from '@/game/art/SequenceType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { MovementZone } from '@/game/type/MovementZone';
import { Color } from '@/util/Color';

const camera = WorldScene.createCamera({ width: 800, height: 600 });
const RED = new Color(255, 0, 0);
const image = {
    width: 20, height: 10, numImages: 90,
    getImage: () => ({ x: 0, y: 0, width: 20, height: 10, imageData: new Uint8Array(200).fill(1) }),
};
/** Pictures per second of somebody who walks in a match of normal speed. */
const WALKING = 15 / 2 / 1.33;
let soldier: Infantry | undefined;
afterEach(() => soldier?.dispose());
function createSoldier() {
    const sequences = new Map([
        [SequenceType.Ready, { startFrame: 0, frameCount: 4, facingMult: 4 }],
        [SequenceType.Walk, { startFrame: 32, frameCount: 6, facingMult: 6 }],
        [SequenceType.FireUp, { startFrame: 80, frameCount: 6, facingMult: 0 }],
        [SequenceType.Die1, { startFrame: 80, frameCount: 10, facingMult: 0 }],
    ]);
    const unit = {
        id: 1, name: 'E1', art: { sequences, getDrawOffset: () => ({ x: 0, y: 0 }), hasShadow: false },
        // Whoever flies has no blob for a shadow, which would need a file.
        rules: { name: 'E1', isHuman: true, movementZone: MovementZone.Fly }, owner: { color: RED },
        tile: { z: 0 }, tileElevation: 0, direction: 0, zone: ZoneType.Ground, stance: StanceType.None, veteranLevel: 0,
        isMoving: true, isFiring: false, isCrashing: false, isPanicked: false, isDestroyed: false, infDeathType: InfDeathType.Gunfire,
        warpedOutTrait: { isActive: () => false }, idleActionTrait: { actionDueThisTick: () => false },
    };
    const drawn = new Infantry(
        unit, { colors: new Map([['red', RED]]), audioVisual: { extraInfantryLight: 0 } }, undefined, { findByObjectArt: () => image }, undefined,
        new Palette(Array.from({ length: 768 }, (_, i) => i % 64)), camera, { compute: () => new THREE.Vector3(1, 1, 1) }, { value: false },
        { value: 1 }, undefined, true, false, undefined, undefined);
    drawn.create3DObject();
    soldier = drawn;
    let time = 1000;
    /** Returns how many times the picture has changed. */
    const watch = (seconds: number) => {
        let changes = 0;
        for (let i = 0; i < seconds * 60; i++) {
            const before = drawn.stride;
            drawn.update(time += 1000 / 60);
            changes += drawn.stride === before ? 0 : 1;
        }
        return changes;
    };
    return { unit, drawn, watch };
}

describe('Infantry', () => {
    test('walks as fast as the ground lets him, and goes on where he stopped', () => {
        const { drawn, watch } = createSoldier();
        expect(watch(4)).toBeWithin(4 * WALKING - 3, 4 * WALKING + 1);
        drawn.stepPace = 2;
        expect(watch(4)).toBeWithin(8 * WALKING - 6, 8 * WALKING + 1);
        drawn.stepPace = 0;
        watch(0.1);
        const { stride } = drawn;
        expect(stride).toBeWithin(0, 0.999);
        expect(watch(3)).toBe(0);
        expect(drawn.stride).toBe(stride);
    });

    test('looks around, fires and dies at the usual speed wherever he is', () => {
        const { unit, drawn, watch } = createSoldier();
        watch(1);
        drawn.stepPace = 0;
        unit.isMoving = false;
        expect(watch(2)).toBeGreaterThan(8);
        unit.isMoving = unit.isFiring = true;
        expect(watch(0.6)).toBeGreaterThan(3);
        unit.isFiring = false;
        watch(1);
        unit.isDestroyed = true;
        let isGone = false;
        drawn.prepareDeadBodyAnim = () => { isGone = true; };
        drawn.onRemove({});
        watch(3);
        expect(isGone).toBe(true);
    });
});
