import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel, ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { OverlaySkin } from '@/engine/view3d/things/ScenerySkin';
import { FigureSkin, type Moment, type Wardrobe } from '@/engine/view3d/things/Skin';
import { createMachine } from '../vfx/pieceFixture';
import { createWardrobe } from './skinFixture';

const FRAME = 1 / 60;
const createLibrary = (model: LoadedModel) => ({ has: () => true, get: () => model }) as unknown as ModelLibrary;
const createBlock = () => createMachine('BLOCK', [['body', undefined, [0, 0, 0], { half: [40, 40, 40], at: [0, 40, 0] }]]);

/** A unit that only counts how it is looked after. */
class Runner extends FigureSkin {
    readonly place = new THREE.Vector3();
    looks = 0;
    seconds = 0;
    constructor(wardrobe: Wardrobe) {
        super(wardrobe);
    }
    protected findName(): string {
        return 'BLOCK';
    }
    protected showPicture(): void { }
    protected override canWait(figure: Figure): boolean {
        return this.isFar(figure, { getPosition: () => this.place });
    }
    protected dress(figure: Figure, { dt }: Moment): void {
        this.looks++;
        this.seconds += dt;
        figure.place.copy(this.place);
    }
}
/** The camera sees everything up to 1000 world units from the origin. */
function createRunners(count: number, x: number) {
    const wardrobe = createWardrobe(createLibrary(createBlock()));
    wardrobe.area = { isNear: (place, radius) => Math.hypot(place.x, place.z) < 1000 + radius };
    const runners = Array.from({ length: count }, () => new Runner(wardrobe));
    let time = 0;
    return {
        runners,
        run(seconds: number, each: (frame: number) => void = () => { }): void {
            for (let i = 0; i < Math.round(seconds / FRAME); i++) {
                time += FRAME;
                runners.forEach((runner) => {
                    runner.place.x = x;
                    runner.update({ time, dt: FRAME, tick: 0, progress: 0 });
                });
                each(i);
            }
        },
        move(to: number): void {
            x = to;
        },
    };
}
describe('what nobody can see', () => {
    test('is dressed a few times per second, and no time is lost', () => {
        const { runners: [runner], run } = createRunners(1, 9000);
        run(5);
        expect(runner.looks).toBeGreaterThan(5 * 3);
        expect(runner.looks).toBeLessThan(5 * 7);
        expect(runner.seconds).toBeGreaterThan(5 - 0.26);
        expect(runner.seconds).toBeLessThan(5 + FRAME);
    });
    test('does not all come in the same frame', () => {
        const { runners, run } = createRunners(60, 9000);
        run(2);
        let most = 0, before = runners.reduce((sum, { looks }) => sum + looks, 0);
        run(2, () => {
            const now = runners.reduce((sum, { looks }) => sum + looks, 0);
            most = Math.max(most, now - before);
            before = now;
        });
        expect(most).toBeLessThan(20);
    });
    test('is where it belongs in the frame in which it comes close, and when somebody asks for it', () => {
        const { runners: [runner], run, move } = createRunners(1, 9000);
        run(1);
        move(1200);
        run(FRAME);
        expect(runner.model!.place.x).toBe(1200);
        run(1);
        move(8000);
        run(2 * FRAME);
        move(8100);
        run(FRAME);
        runner.wake();
        expect(runner.model!.place.x).toBe(8100);
    });
});
describe('scenery', () => {
    function createWall(step = { now: 0 }) {
        const wardrobe = createWardrobe(createLibrary(createBlock()));
        (wardrobe as { ground?: unknown }).ground = { mapY: () => step.now, motion: { stepAt: () => step.now } };
        const object = new THREE.Object3D();
        let asked = 0;
        const wall = {
            tile: { rx: 5, ry: 6 }, overlayId: 2, value: 0, healthTrait: { health: 100 }, art: { imageName: 'BLOCK' }, wallTrait: undefined, isTiberium: () => false, isBridge: () => false,
            isLowBridge: () => false, isHighBridge: () => false,
        };
        const skin = new OverlaySkin(wardrobe, wall, { get3DObject: () => (asked++, object), getPosition: () => new THREE.Vector3(0, 0, 0) });
        let time = 0;
        return { wall, skin, object, step, count: () => asked, pass: () => skin.update({ time: (time += FRAME), dt: FRAME, tick: 0, progress: 0 }) };
    }
    test('shows at once that it is damaged or hidden', () => {
        const { wall, skin, object, pass } = createWall();
        for (let i = 0; i < 20; i++) {
            pass();
            skin.model!.isInView = true;
        }
        wall.healthTrait.health = 30;
        pass();
        expect(skin.model!.state).toBe('damaged');
        object.visible = false;
        pass();
        expect(skin.model!.isVisible).toBe(false);
    });
    test('goes along in every frame with ground that moves', () => {
        const { skin, step, pass } = createWall();
        pass();
        for (let i = 1; i < 30; i++) {
            step.now = -i;
            pass();
            expect(skin.model!.place.y).toBeCloseTo(-i);
        }
    });
});
