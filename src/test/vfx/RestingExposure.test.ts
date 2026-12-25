import { expect, mock, test } from 'bun:test';
import * as THREE from 'three';
import type { ModelSource } from '@/engine/vfx/core/ModelPlaces';
import type { Elements } from '@/engine/vfx/exposure/Elements';
import { ExposureModule } from '@/engine/vfx/exposure/ExposureModule';
import { HullPart } from '@/engine/vfx/exposure/machines/HullModel';
import type { HullShape } from '@/engine/vfx/exposure/machines/HullShape';
import { createSoldier, createTank, startMotion } from './motionFixture';

// These tests count work and do not measure time: what stands still has to cost next to nothing, and has to be there again at once.
const FRAMES = 60;
/** Longest rest of anything that only sways in the wind, in frames. */
const LONGEST = 5;

/** Soldiers and tanks in the wind, in the 3D view. Every look at one of them asks for the air right there. */
function expose(speed: number, count = 20) {
    const units = Array.from({ length: count }, (_, i) => (i % 2 ? createSoldier({}, 4 + (i % 8), 8 + (i >> 3)) : createTank({}, 4 + (i % 8), 8 + (i >> 3))));
    const { system, ctx, run } = startMotion([]);
    ctx.models.source = { isSimple: false, find: () => undefined, flatten: () => { } } as unknown as ModelSource;
    ctx.wind.x = speed;
    const exposure = new ExposureModule();
    system.add(exposure);
    const infantry = units.filter(({ raw }) => raw.isInfantry()).map(({ unit }) => unit), vehicles = units.filter(({ raw }) => raw.isVehicle()).map(({ unit }) => unit);
    exposure.watch({ vehicles, infantry, aircraft: [] }, (unit) => units.find((known) => known.unit === unit)!.drawn);
    let looks = 0;
    ctx.weather.gustAt = () => 0.2;
    const { elements } = exposure as unknown as { elements: Elements }, { airAt } = elements;
    elements.airAt = (...place) => {
        looks++;
        return airAt.apply(elements, place);
    };
    return {
        units, ctx, run,
        /** Looks at one unit in a frame. */
        count(seconds: number, each?: () => void) {
            looks = 0;
            run(seconds, FRAMES, each);
            return looks / (seconds * FRAMES) / count;
        },
    };
}
test('looks at units that stand in a light wind every fifth frame, and at all that a storm shakes in every one', () => {
    const light = expose(60);
    light.run(3);
    expect(light.count(2)).toBeLessThan(1.3 / LONGEST);
    const storm = expose(900);
    storm.run(3);
    // A heavy tank gives way so little that every second one is enough.
    expect(storm.count(2)).toBeGreaterThan(0.5 + 0.25 - 0.02);
});

test('never lets one of them jump by more than one sees', () => {
    const { units, ctx, run } = expose(260);
    run(3);
    const heights = units.map(({ raw }) => (raw.isInfantry() ? 60 : 70)), last = units.map(({ raw }) => ({ ...ctx.weatherPoses.get(raw.id)! }));
    let furthest = 0;
    run(4, FRAMES, () => units.forEach(({ raw }, i) => {
        const { leanX, leanZ } = ctx.weatherPoses.get(raw.id)!;
        furthest = Math.max(furthest, Math.hypot(leanX - last[i].leanX, leanZ - last[i].leanZ) * heights[i]);
        Object.assign(last[i], { leanX, leanZ });
    }));
    expect(furthest).toBeGreaterThan(0);
    // A third of a pixel.
    expect(furthest).toBeLessThan(2);
});

test('looks at whoever moves in every frame', () => {
    const { units, count, run } = expose(60, 4);
    run(3);
    const { worldPosition } = units[1].raw.position;
    expect(count(1, () => { worldPosition.x += 2; })).toBeGreaterThan(0.25 + (0.75 / LONGEST) * 0.8);
});

test('goes up to the scene for the place of a hull only if somebody asks for one', () => {
    const mesh = new THREE.Object3D(), updateWorldMatrix = mock(mesh.updateWorldMatrix.bind(mesh)), place = { x: 0, y: 0, z: 0 };
    mesh.updateWorldMatrix = updateWorldMatrix;
    const part = new HullPart({ deck: new Float32Array(3), rims: [], tip: [0, 0, 0], front: 1, rear: 1, side: 1, top: 1 } as HullShape, mesh);
    for (let i = 0; i < 10; i++) {
        part.refresh();
    }
    expect(updateWorldMatrix).toHaveBeenCalledTimes(0);
    mesh.position.x = 7;
    expect(part.toWorld(1, 0, 0, place).x).toBe(8);
    part.toWorld(2, 0, 0, place);
    expect(updateWorldMatrix).toHaveBeenCalledTimes(1);
    part.refresh();
    mesh.position.x = 9;
    expect(part.toWorld(1, 0, 0, place).x).toBe(10);
});
