import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import { Figure } from '@/engine/view3d/model/Figure';
import { Bedding, wadeAt } from '@/engine/view3d/things/Bedding';
import { OverlaySkin, TreeSkin } from '@/engine/view3d/things/ScenerySkin';
import { createWardrobe } from './skinFixture';

const TILE = 256;
const REACH = 90;
/** A round crater with walls of 45°. */
const crater = (depth: number, x: number, z: number) => ({
    reliefAt: (atX: number, atZ: number) => -Math.max(0, depth - Math.hypot(atX - x, atZ - z)),
    waterAt: () => 0,
});
const FLAT = { reliefAt: () => 0, waterAt: () => 0 };

describe('the ground below things that never move', () => {
    test('goes down in a crater, but they are not lifted by its rim', () => {
        const bedding = new Bedding(crater(100, 0, 0), 0, 0);
        expect(bedding.look(0)).toBe(true);
        expect(bedding.level).toBe(-100);
        expect(bedding.lean.equals(new THREE.Quaternion())).toBe(true);
        const onRim = new Bedding({ reliefAt: () => 20 }, 0, 0, REACH);
        expect(onRim.look(0)).toBe(false);
        expect(onRim.level).toBe(0);
    });

    test('carries what lies flat, and nothing of it hovers over a wall', () => {
        for (let place = -200; place <= 200; place += 25) {
            const ground = crater(140, 0, 0), bedding = new Bedding(ground, place, 40, REACH);
            bedding.look(0);
            const edge = new THREE.Vector3();
            for (const [x, z] of [[REACH, 0], [-REACH, 0], [0, REACH], [0, -REACH], [0, 0]]) {
                edge.set(x, 0, z).applyQuaternion(bedding.lean);
                // A leaning sheet is a little shorter seen from above, so its edge is compared with the wall next to it.
                expect(bedding.level + edge.y).toBeLessThan(ground.reliefAt(place + x, 40 + z) + 12);
            }
        }
    });

    test('is looked at a few times in a second only, and tells when something has changed', () => {
        let reads = 0, depth = 0;
        const bedding = new Bedding({ reliefAt: () => (reads++, -depth) }, 300, 700, REACH);
        const run = (seconds: number) => Array.from({ length: seconds * 60 }, () => bedding.look(1 / 60)).filter(Boolean).length;
        expect(run(2)).toBe(0);
        expect(reads).toBeLessThan(2 * 5 * 5);
        depth = 30;
        expect(run(1)).toBe(1);
        expect(bedding.level).toBe(-30);
        // The match is paused.
        reads = 0;
        for (let i = 0; i < 60; i++) {
            bedding.look(0);
        }
        expect(reads).toBe(0);
    });
});

describe('somebody in a crater', () => {
    test('stands on its bottom, and higher in a pool that is too deep for him', () => {
        const pool = (relief: number, water: number) => ({ reliefAt: () => relief, waterAt: () => water });
        expect(wadeAt(pool(-80, 0), 0, 0, 40)).toBe(-80);
        expect(wadeAt(pool(-80, 30), 0, 0, 40)).toBe(-80);
        expect(wadeAt(pool(-80, 70), 0, 0, 40)).toBe(-50);
        // On the humps of broken ground too.
        expect(wadeAt(pool(15, 0), 0, 0, 40)).toBe(15);
    });
});

describe('scenery in a crater', () => {
    function show(ground: Pick<TerrainSurface, 'reliefAt' | 'waterAt'>, { isOre = false, isBridge = false } = {}) {
        const figure = new Figure({ name: 'THING', def: { bounds: [-60, 0, -60, 60, 80, 60] } } as any, 1, 0);
        const wardrobe = createWardrobe({ has: () => true, get: () => figure.model }, { show: () => figure }, ground);
        const picture = { visible: true };
        const drawn = { getPosition: () => new THREE.Vector3(4 * TILE, 50, 6 * TILE), get3DObject: () => picture };
        const thing = {
            tile: { rx: 4, ry: 6 }, art: { imageName: 'thing' }, overlayId: 1, value: 10,
            isTiberium: () => isOre, isBridge: () => isBridge, isLowBridge: () => false, isHighBridge: () => isBridge, isXBridge: () => isBridge,
        };
        const run = (skin: OverlaySkin | TreeSkin) => skin.update({ time: 0, dt: 1, tick: 0, progress: 0 });
        return { figure, thing, run, overlay: new OverlaySkin(wardrobe, thing, drawn), tree: new TreeSkin(wardrobe, thing, drawn) };
    }
    const [x, z] = [4.5 * TILE, 6.5 * TILE];

    test('ore is thrown out by the shells, the rest lies on the walls', () => {
        const field = show(FLAT, { isOre: true });
        field.run(field.overlay);
        expect(field.figure.state).toBe('10');
        expect(field.figure.place.toArray()).toEqual([x, 50, z]);
        const pit = show(crater(150, x + 100, z), { isOre: true });
        pit.run(pit.overlay);
        const { state, place, turn } = pit.figure;
        expect(Number(state)).toBeLessThan(6);
        expect(place.y).toBeLessThan(20);
        // It faces the middle of the crater.
        expect(new THREE.Vector3(0, 1, 0).applyQuaternion(turn).x).toBeGreaterThan(0.3);
        // What grows or is harvested stays down there.
        const { y } = place;
        pit.thing.value = 3;
        pit.run(pit.overlay);
        expect(Number(state)).toBeGreaterThan(Number(pit.figure.state));
        expect(place.y).toBe(y);
    });

    test('a tree and a crate go down with the ground and stay upright', () => {
        for (const name of ['tree', 'overlay'] as const) {
            const { figure, run, ...skins } = show(crater(60, x, z));
            run(skins[name]);
            expect(figure.place.toArray()).toEqual([x, -10, z]);
            expect(new THREE.Vector3(0, 1, 0).applyQuaternion(figure.turn).y).toBeCloseTo(1, 6);
        }
    });

    test('a bridge stays above a crater in the ground below it', () => {
        const { figure, run, overlay } = show(crater(60, x, z), { isBridge: true });
        run(overlay);
        expect(figure.place.y).toBe(50);
    });
});
