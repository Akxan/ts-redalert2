import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { Palette } from '@/data/Palette';
import type { ShpFile } from '@/data/ShpFile';
import { DamageSmokeFx } from '@/engine/renderable/fx/DamageSmokeFx';
import { LaserFx } from '@/engine/renderable/fx/LaserFx';
import { LineTrailFx } from '@/engine/renderable/fx/LineTrailFx';
import { RadBeamFx } from '@/engine/renderable/fx/RadBeamFx';
import { SparkFx } from '@/engine/renderable/fx/SparkFx';
import { TeslaFx } from '@/engine/renderable/fx/TeslaFx';
import { TrailerSmokeFx } from '@/engine/renderable/fx/TrailerSmokeFx';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { SonicFx } from '@/engine/vfx/energy/SonicFx';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';

const errors = spyOn(console, 'error').mockImplementation(() => { });
beforeEach(() => errors.mockClear());
afterEach(() => TrailerSmokeFx.clearTextureCache());
afterAll(() => errors.mockRestore());

interface Fx {
    setContainer(container: { remove(effect: unknown): void }): void;
    create3DObject(): void;
    get3DObject(): THREE.Object3D | undefined;
    update(timeMillis: number): void;
    dispose(): void;
}
const FROM = { x: 1000, y: 100, z: 1000 };
const TO = { x: 1900, y: 20, z: 1500 };

/** What the scene of a match does with an effect. */
function start(fx: Fx) {
    const log = { removed: 0, disposed: 0, images: 0 };
    fx.setContainer({ remove: () => log.removed++ });
    fx.create3DObject();
    const mesh = fx.get3DObject() as THREE.Mesh<THREE.InstancedBufferGeometry> | undefined;
    mesh?.geometry.addEventListener('dispose', () => log.disposed++);
    return {
        log, mesh,
        get count() {
            return mesh!.geometry.instanceCount;
        },
        /** Plays at 60 frames per second and returns the highest number of strokes. */
        run(fromSeconds: number, toSeconds: number): number {
            let most = 0;
            for (let frame = Math.round(fromSeconds * 60); frame <= toSeconds * 60; frame++) {
                fx.update(5000 + (frame * 1000) / 60);
                most = Math.max(most, mesh?.geometry.instanceCount ?? 0);
            }
            return most;
        },
    };
}

describe('effects of a shot', () => {
    const shots: Record<string, [() => Fx, number]> = {
        laser: [() => new LaserFx(FROM, TO, 0xff0000, 0.7, 4), 0.7],
        tesla: [() => new TeslaFx(FROM, TO, 0x80c0ff, 0.5, 4), 0.5],
        radiation: [() => new RadBeamFx(FROM, TO, 0x00ff00, 0.5, false), 0.5],
        chrono: [() => new RadBeamFx(FROM, TO, 0x80c8ff, 0.5, true), 0.5],
        sparks: [() => new SparkFx(FROM, 0.6), 1.55],
        'laser without a way': [() => new LaserFx(FROM, FROM, 0xff0000, 0.3, 1), 0.3],
        'tesla without time': [() => new TeslaFx(FROM, TO, 0x80c0ff, 0, 1), 0],
        'tesla with broken time': [() => new TeslaFx(FROM, TO, 0x80c0ff, NaN, 1), 0],
    };
    for (const [name, [create, seconds]] of Object.entries(shots)) {
        test(`${name}: appears, ends by itself and frees its memory`, () => {
            const fx = create();
            const stage = start(fx);
            const most = stage.run(0, seconds - 0.05);
            expect(most > 0).toBe(seconds > 0);
            expect(stage.mesh!.geometry.getAttribute('aFrom').count).toBeGreaterThanOrEqual(most);
            stage.run(seconds, seconds + 0.1);
            expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
            stage.run(seconds + 0.2, seconds + 1);
            fx.dispose();
            expect(stage.log.removed).toBe(1);
            expect(errors).not.toHaveBeenCalled();
        });
    }

    test('a tesla bolt jumps to a new way many times a second, not in every frame', () => {
        const stage = start(new TeslaFx(FROM, TO, 0x80c0ff, 2, 1));
        const shapes = new Set<string>();
        const { data } = stage.mesh!.geometry.getAttribute('aFrom') as unknown as { data: { array: Float32Array } };
        for (let frame = 0; frame < 60; frame++) {
            stage.run(frame / 60, frame / 60);
            shapes.add(data.array.slice(0, 40).join());
        }
        expect(shapes.size).toBeGreaterThan(12);
        expect(shapes.size).toBeLessThan(18);
    });

    test('an effect that fails disappears and the match goes on', () => {
        class BrokenFx extends StrokeFx {
            constructor() {
                super('broken', 4);
            }
            protected draw(): boolean {
                throw new Error('boom');
            }
        }
        const stage = start(new BrokenFx());
        expect(() => stage.run(0, 0.2)).not.toThrow();
        expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
        expect(errors).toHaveBeenCalledTimes(1);
    });
});

describe('effects that follow a projectile', () => {
    test('a line trail stays short and fades when the missile is gone', () => {
        const missile = new THREE.Object3D();
        let isFlying = true;
        const fx = new LineTrailFx(() => isFlying ? missile : undefined, 0xffa000, 16, 1);
        const stage = start(fx);
        let most = 0;
        for (let frame = 0; frame < 600; frame++) {
            missile.position.x += 60;
            missile.updateMatrixWorld();
            most = Math.max(most, stage.run(frame / 60, frame / 60));
        }
        expect(most).toBeGreaterThan(20);
        expect(most).toBeLessThanOrEqual(96);
        isFlying = false;
        fx.finish();
        stage.run(10, 10.5);
        expect(stage.log.removed).toBe(0);
        stage.run(10.5, 14.5);
        expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
    });

    test('a wave of sound runs out after it has hit', () => {
        const wave = new THREE.Object3D();
        const fx = new SonicFx(FROM, () => wave);
        const stage = start(fx);
        wave.position.set(FROM.x, FROM.y, FROM.z);
        wave.updateMatrixWorld();
        stage.run(0, 0.1);
        wave.position.set(TO.x, TO.y, TO.z);
        wave.updateMatrixWorld();
        expect(stage.run(0.1, 0.5)).toBeGreaterThan(20);
        fx.finish();
        stage.run(0.5, 0.9);
        expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
        expect(errors).not.toHaveBeenCalled();
    });

    test('wait for a projectile that is not on the screen yet', () => {
        for (const fx of [new SonicFx(FROM, () => undefined), new LineTrailFx(() => undefined, 0xffffff, 16, 1)]) {
            const stage = start(fx);
            expect(stage.run(0, 0.5)).toBe(0);
            expect(stage.log.removed).toBe(0);
            fx.finish();
            stage.run(0.5, 1);
            expect(stage.log.removed).toBe(1);
        }
    });
});

describe('smoke with the images of the game', () => {
    const palette = new Palette({ colors: Array.from({ length: 256 }, (_, i) => ({ r: i, g: i, b: i })) as any });
    const createFile = () => ({
        width: 4, height: 6, numImages: 10, getImage: () => ({ x: 1, y: 1, width: 2, height: 2, imageData: new Uint8Array([1, 2, 0, 3]) }),
    }) as unknown as ShpFile;
    const createArt = (values: Record<string, number | boolean> = {}, translucent = true) => ({
        art: { getBool: (key: string) => !!values[key], getNumber: (key: string, other: number) => values[key] ?? other, getNumberArray: () => [] },
        translucent, translucency: 0,
    });
    const speed = { value: 1 };
    const getPlaces = (mesh: THREE.Mesh) => {
        const { array } = mesh.geometry.getAttribute('aPlace');
        return Array.from({ length: (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount }, (_, i) => [...array.slice(i * 4, i * 4 + 4)]);
    };

    /** Mirrored images are counted down from -1. */
    const getImage = ([, , , image]: number[]) => image < 0 ? -1 - image : image;

    test('a damaged tank smokes until it is repaired', () => {
        const tank = { position: { worldPosition: new THREE.Vector3(100, 20, 300) }, rules: { damageSmokeOffset: new THREE.Vector3(0, 30, 0) } };
        const fx = new DamageSmokeFx(tank, createArt({ Rate: 500, Normalized: true }), createFile(), palette, speed);
        const stage = start(fx);
        stage.run(0, 2);
        const places = getPlaces(stage.mesh!);
        expect(places.length).toBeGreaterThan(2);
        expect(places.length).toBeLessThan(8);
        // The oldest one is the highest and shows a later image.
        expect(places[0][1]).toBeGreaterThan(places[places.length - 1][1]);
        expect(getImage(places[0])).toBeGreaterThan(getImage(places[places.length - 1]));
        expect(tank.position.worldPosition.toArray()).toEqual([100, 20, 300]);
        fx.finishAndRemove();
        stage.run(2, 2.1);
        expect(stage.log.removed).toBe(0);
        stage.run(2.1, 6);
        expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
    });

    test('a column of smoke swings, and its puffs do not look alike', () => {
        const random = new VfxRandom(7);
        const chance = spyOn(Math, 'random').mockImplementation(() => random.next());
        const tank = { position: { worldPosition: new THREE.Vector3(100, 20, 300) }, rules: { damageSmokeOffset: new THREE.Vector3() } };
        const stage = start(new DamageSmokeFx(tank, createArt({ Rate: 300, Normalized: true }), createFile(), palette, speed));
        const sides = new Set<number>();
        const looks = new Set<boolean>();
        for (let second = 0; second < 12; second++) {
            stage.run(second, second + 0.9);
            for (const place of getPlaces(stage.mesh!)) {
                const [x, y, z] = place;
                // Sideways on the screen, not towards the viewer, and never far from the tank.
                expect(x + z).toBeCloseTo(400, 2);
                expect(Math.abs(x - 100)).toBeLessThanOrEqual((y - 20) * 0.2);
                sides.add(Math.sign(Math.round(x - 100)));
                looks.add(place[3] < 0);
            }
        }
        expect(sides).toEqual(new Set([0, 1, -1]));
        expect(looks.size).toBe(2);
        chance.mockRestore();
    });

    test('a trail is laid evenly along the way, however few frames there are', () => {
        const rocket = new THREE.Vector3();
        const fx = new TrailerSmokeFx(rocket, 1, createArt({ Rate: 600 }), createFile(), palette, speed);
        const stage = start(fx);
        stage.run(0, 0);
        rocket.x = 1000;
        stage.run(0.2, 0.2);
        const ways = getPlaces(stage.mesh!).map(([x]) => x);
        expect(ways.length).toBe(3);
        expect(ways[1] - ways[0]).toBeCloseTo(500, 0);
        expect(ways[2] - ways[1]).toBeCloseTo(500, 0);
    });

    test('the wake of a ship stays on the water and pauses when the ship stops', () => {
        const ship = new THREE.Vector3(0, 40, 0);
        const fx = new TrailerSmokeFx(ship, 1, createArt({ Rate: 600, Flat: true }), createFile(), palette, speed);
        const stage = start(fx);
        stage.run(0, 0.5);
        expect(getPlaces(stage.mesh!).every(([x, y, z, image]) => x === 0 && y === 40 && z === 0 && image >= 0)).toBe(true);
        fx.disable();
        stage.run(0.5, 3);
        expect(stage.count).toBe(0);
        expect(stage.log.removed).toBe(0);
        fx.enable();
        stage.run(3, 3.5);
        expect(stage.count).toBeGreaterThan(0);
    });

    test('the 3D view draws smoke of its own, and gets that of the pictures back with the classic view', () => {
        const fx = new TrailerSmokeFx(new THREE.Vector3(), 1, createArt({ Rate: 600 }), createFile(), palette, speed);
        const stage = start(fx);
        try {
            viewFrame.isSolid = true;
            expect(stage.run(0, 1)).toBe(0);
            viewFrame.isSolid = false;
            expect(stage.run(1, 1.1)).toBeGreaterThan(3);
            viewFrame.isSolid = true;
            fx.finishAndRemove();
            stage.run(1.1, 6);
            expect(stage.log).toMatchObject({ removed: 1, disposed: 1 });
        }
        finally {
            viewFrame.isSolid = false;
        }
    });

    test('never holds more puffs than it can draw', () => {
        const fx = new TrailerSmokeFx(new THREE.Vector3(), 0, createArt({ Rate: 90000, Normalized: true }), createFile(), palette, { value: 6 });
        const stage = start(fx);
        expect(stage.run(0, 1)).toBeLessThanOrEqual(64);
        fx.update(9e6);
        expect(stage.count).toBeLessThanOrEqual(64);
        expect(errors).not.toHaveBeenCalled();
    });

    test('a missing image leaves nothing behind', () => {
        const fx = new TrailerSmokeFx(new THREE.Vector3(), 1, createArt(), undefined, palette, speed);
        const stage = start(fx);
        expect(stage.mesh).toBeUndefined();
        stage.run(0, 0.1);
        expect(stage.log.removed).toBe(1);
        expect(errors).toHaveBeenCalledTimes(1);
    });
});
