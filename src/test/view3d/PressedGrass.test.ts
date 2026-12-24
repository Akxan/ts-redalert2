import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { landAir, LandAir, MOST_RUSHES } from '@/engine/vfx/terrain/paint/LandAir';
import { findChassis } from '@/engine/view3d/ground/chassis';
import { PRESS_REACH, PRESS_ZERO, PressField } from '@/engine/view3d/ground/PressField';
import type { AnimDef, ModelDef, PartDef } from '@/engine/view3d/model/ModelPack';

const SIZE = 1024, TEXEL = PRESS_REACH / SIZE;

/** A tank with three wheels and a roller on each side, or a car whose front wheels hang on their steering. */
function createModel(hasBelts: boolean): ModelDef {
    const parts: PartDef[] = [{ name: 'body', parent: -1, pivot: [0, 0, 0] }], anims: Record<string, AnimDef> = {};
    for (const side of [1, -1]) {
        const first = parts.length;
        if (hasBelts) {
            for (const along of [-60, 0, 60]) {
                parts.push({ name: 'wheel', parent: 0, pivot: [along, 20, 70 * side] });
            }
            parts.push({ name: 'roller', parent: 0, pivot: [0, 48, 70 * side] });
            anims['belt' + side] = { kind: 'tread', parts: [0], way: 4 };
            anims['wheels' + side] = { kind: 'wheel', parts: [first, first + 1, first + 2], radius: 13 };
            anims['rollers' + side] = { kind: 'wheel', parts: [first + 3], radius: 5 };
        }
        else {
            parts.push({ name: 'steer', parent: 0, pivot: [50, 18, 20 * side] }, { name: 'wheel', parent: first, pivot: [0, 0, 14 * side] }, { name: 'wheel', parent: 0, pivot: [-50, 18, 34 * side] });
            anims['wheels' + side] = { kind: 'wheel', parts: [first + 1, first + 2], radius: 18 };
        }
    }
    return { kind: 'vehicle', range: [0, 0], bounds: [-90, 0, -100, 140, 90, 100], parts, anims };
}

/** What the shader reads at a place: direction and how flat. */
function lookAt(field: PressField, x: number, z: number): { x: number; z: number; flat: number } {
    const wrap = (i: number) => ((i % SIZE) + SIZE) % SIZE, { data } = field.texture.image as { data: Uint8Array };
    const at = (wrap(Math.floor(x / TEXEL)) + wrap(Math.floor(z / TEXEL)) * SIZE) * 4;
    const lie = [data[at] - PRESS_ZERO, data[at + 1] - PRESS_ZERO].map((value) => value / 127), flat = Math.hypot(lie[0], lie[1]);
    return { x: flat ? lie[0] / flat : 0, z: flat ? lie[1] / flat : 0, flat };
}

function createField(): PressField {
    const field = new PressField();
    field.follow(4000, 4000);
    return field;
}

describe('what a vehicle rolls on', () => {
    test('the road wheels tell where the belts lie, rollers do not', () => {
        const chassis = findChassis(createModel(true))!;
        expect(chassis.hasBelts).toBe(true);
        expect(chassis.lanes.map(({ side, rear, front }) => [side, rear, front])).toEqual([[70, -60, 60], [-70, -60, 60]]);
        expect(chassis.lanes[0].halfWidth).toBeCloseTo(21.6);
    });
    test('wheels that are steered run in the rut of the ones behind them', () => {
        const { hasBelts, lanes } = findChassis(createModel(false))!;
        expect(hasBelts).toBe(false);
        expect(lanes.map(({ side, rear, front }) => [side, rear, front])).toEqual([[34, -50, 50], [-34, -50, 50]]);
        expect(lanes[0].halfWidth).toBeLessThan(findChassis(createModel(true))!.lanes[0].halfWidth);
    });
    test('what has no wheels has no lanes', () => {
        const { anims, ...rest } = createModel(true);
        expect(findChassis(rest)).toBeUndefined();
    });
});

describe('pressed grass', () => {
    const roll = (field: PressField, angle: number, at = 4000, def = createModel(true)) => field.roll({ place: new THREE.Vector3(at, 0, 4000), scale: 1, model: { def } }, angle);

    test('two lanes lie flat along the way, between them the grass is only bent', () => {
        const field = createField();
        roll(field, 0);
        for (const side of [70, -70]) {
            const lane = lookAt(field, 4000, 4000 + side);
            expect(lane.flat).toBeGreaterThan(0.95);
            expect(lane.x).toBeCloseTo(1, 1);
            expect(lane.z).toBeCloseTo(0, 1);
        }
        expect(lookAt(field, 4000, 4000).flat).toBeGreaterThan(0.1);
        expect(lookAt(field, 4000, 4000).flat).toBeLessThan(0.5);
        expect(lookAt(field, 4000, 4000 + 140).flat).toBe(0);
        // The barrel reaches further than the wheels.
        expect(lookAt(field, 4000 + 130, 4000 + 70).flat).toBe(0);
    });
    test('the lanes turn with the vehicle, as the figure does', () => {
        const field = createField(), angle = 0.7, figure = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        roll(field, angle);
        const ahead = new THREE.Vector3(1, 0, 0).applyQuaternion(figure), side = new THREE.Vector3(0, 0, 70).applyQuaternion(figure);
        const lane = lookAt(field, 4000 + side.x, 4000 + side.z);
        expect(lane.flat).toBeGreaterThan(0.95);
        expect(lane.x * ahead.x + lane.z * ahead.z).toBeGreaterThan(0.99);
    });
    test('whoever walks pushes it aside once and then treads on it', () => {
        const field = createField();
        for (let x = 3900; x <= 4100; x += 4) {
            field.press(x, 4000, 26);
        }
        expect(lookAt(field, 4000, 4000).x).toBeGreaterThan(0.5);
        const [left, right] = [lookAt(field, 4000, 4000 - 24), lookAt(field, 4000, 4000 + 24)];
        expect(left.z).toBeLessThan(-0.2);
        expect(right.z).toBeGreaterThan(0.2);
    });
    test('it rises again, slowly and keeping its direction', () => {
        const field = createField();
        roll(field, 0.7);
        const fresh = lookAt(field, 4000, 4000);
        const flat: number[] = [];
        for (let second = 0; second < 60; second++) {
            for (let i = 0; i < 20; i++) {
                field.update(0.05);
            }
            flat.push(lookAt(field, 4000 + Math.sin(0.7) * 70, 4000 + Math.cos(0.7) * 70).flat);
        }
        expect(flat[4]).toBeGreaterThan(0.8);
        expect(flat[20]).toBeLessThan(0.7);
        expect(flat[20]).toBeGreaterThan(0.3);
        expect(flat[59]).toBe(0);
        flat.forEach((value, i) => expect(value).toBeLessThanOrEqual(flat[i - 1] ?? 1));
        expect(fresh.flat).toBeGreaterThan(0);
    });
    test('land that comes into view has nothing of what lay a whole field away', () => {
        const field = createField();
        roll(field, 0);
        field.follow(4000 + PRESS_REACH * 0.75, 4000);
        field.follow(4000 + PRESS_REACH, 4000);
        expect(lookAt(field, 4000 + PRESS_REACH, 4000 + 70).flat).toBe(0);
        // Outside of the field nothing is pressed.
        roll(field, 0);
        expect(lookAt(field, 4000, 4000 + 70).flat).toBe(0);
    });
});

describe('air that rushes over the ground', () => {
    const rushes = (air: LandAir) => air.uniforms.uRushes.value.slice(0, air.uniforms.uRushCount.value);

    test('the wash of a rotor builds up and dies down', () => {
        const air = new LandAir(), rotor = {}, strengths: number[] = [];
        air.isUsed = true;
        for (let i = 0; i < 240; i++) {
            if (i < 60) {
                air.wash(rotor, 100, 200, 400, 1);
            }
            air.update(1 / 30, 0, 0);
            strengths.push(rushes(air)[0]?.w ?? 0);
        }
        expect(strengths[0]).toBeLessThan(0.2);
        expect(strengths[59]).toBeGreaterThan(0.9);
        expect(strengths[75]).toBeLessThan(strengths[59]);
        expect(strengths[75]).toBeGreaterThan(0.3);
        expect(strengths[239]).toBe(0);
    });
    test('a blast runs outwards, gets weaker and is gone', () => {
        const air = new LandAir(), radii: number[] = [];
        air.isUsed = true;
        air.blast(0, 0, 80);
        for (let i = 0; i < 60; i++) {
            air.update(1 / 60, 0, 0);
            const [ring] = rushes(air);
            if (ring) {
                expect(ring.w).toBeLessThan(0);
                radii.push(ring.z);
            }
        }
        expect(radii.length).toBeGreaterThan(8);
        expect(radii.length).toBeLessThan(40);
        radii.forEach((radius, i) => expect(radius).toBeGreaterThan(radii[i - 1] ?? 0));
    });
    test('of too many the strong and close ones count, and nobody listens in the classic view', () => {
        const air = new LandAir();
        air.wash({}, 0, 0, 100, 1);
        air.blast(0, 0, 50);
        air.update(1, 0, 0);
        expect(rushes(air)).toHaveLength(0);
        air.isUsed = true;
        for (let i = 0; i < 20; i++) {
            air.wash({ i }, i * 2000, 0, 100, 1);
        }
        air.update(0.1, 0, 0);
        expect(rushes(air).map(({ x }) => x).sort((a, b) => a - b)).toEqual(Array.from({ length: MOST_RUSHES }, (_, i) => i * 2000));
        air.clear();
        air.update(0.1, 0, 0);
        expect(rushes(air)).toHaveLength(0);
        expect(landAir.isUsed).toBe(false);
    });
});
