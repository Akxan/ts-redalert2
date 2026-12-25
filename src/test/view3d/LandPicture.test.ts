import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { LandPicture } from '@/engine/view3d/pipeline/LandPicture';
import { createViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';

const WIDTH = 96, HEIGHT = 64, STEP = 3;
const rig = { right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 0.5, -Math.sqrt(0.75)), back: new THREE.Vector3(0, Math.sqrt(0.75), 0.5) };

/** Does with numbers what the shaders do with colours: every pixel knows which place of the map it shows, and in which frame it was painted. */
class Desk {
    readonly uniforms = createViewUniforms();
    readonly land = new LandPicture(this.uniforms);
    readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 9000);
    private shown = new Map<string, { place: string; frame: number; depth: number }>();
    private frame = 0;
    private at = { x: 0, y: 0, away: 100 };

    /** @returns How many pixels were painted, the age of the oldest one that is shown, and what is wrong */
    draw(dx: number, dy: number, away = 0, now = this.frame * 16): { painted: number; oldest: number; wrong: number } {
        const { at, camera, uniforms: { uKnown, uTurn } } = this;
        Object.assign(at, { x: at.x + dx, y: at.y + dy, away: at.away + away });
        camera.position.set(0, 0, 0).addScaledVector(rig.right, at.x * STEP).addScaledVector(rig.up, at.y * STEP).addScaledVector(rig.back, at.away);
        const old = this.shown, shown: typeof old = new Map();
        this.frame++;
        let moved: THREE.Vector3 | undefined;
        const renderer = { setRenderTarget() { }, clear() { }, render: (scene: THREE.Scene) => {
            moved = ((scene.children[0] as THREE.Mesh).material as THREE.RawShaderMaterial).uniforms.uMoved.value;
        } } as unknown as THREE.WebGLRenderer;
        this.land.begin(renderer, WIDTH, HEIGHT, camera, rig as never, STEP, now);
        const { x: left, y: bottom, z: right, w: top } = uKnown.value, turn = uTurn.value;
        let painted = 0, oldest = 0, wrong = 0;
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                const place = `${x - WIDTH / 2 + at.x} ${y - HEIGHT / 2 + at.y}`, px = x + 0.5, py = y + 0.5;
                const isKept = px >= left && py >= bottom && px <= right && py <= top && this.isOff(Math.floor((px + turn.x) / 16), Math.floor((py + turn.y) / 16));
                const depth = at.away / 9000;
                if (isKept) {
                    const from = old.get(`${x + moved!.x} ${y + moved!.y}`)!;
                    wrong += from?.place === place && Math.abs(from.depth + moved!.z - depth) < 1e-9 ? 0 : 1;
                    shown.set(`${x} ${y}`, { ...from, depth: from.depth + moved!.z });
                }
                else {
                    painted++;
                    shown.set(`${x} ${y}`, { place, frame: this.frame, depth });
                }
                oldest = Math.max(oldest, this.frame - shown.get(`${x} ${y}`)!.frame);
            }
        }
        this.shown = shown;
        this.land.end();
        return { painted, oldest, wrong };
    }
    private isOff(column: number, row: number): boolean {
        const { z, w } = this.uniforms.uTurn.value;
        return ((column + row) & 1) !== z || (w < 2 && (row & 1) !== w);
    }
}

describe('picture of the land', () => {
    test('half of it is painted per frame, and nothing is older than one frame', () => {
        const desk = new Desk();
        expect(desk.draw(0, 0)).toEqual({ painted: WIDTH * HEIGHT, oldest: 0, wrong: 0 });
        for (let i = 0; i < 4; i++) {
            expect(desk.draw(0, 0)).toEqual({ painted: WIDTH * HEIGHT / 2, oldest: 1, wrong: 0 });
        }
    });

    test('while the view moves over the map every pixel still shows its own place and is painted in every other frame', () => {
        const desk = new Desk();
        desk.draw(0, 0);
        for (const [dx, dy, away] of [[2, 0, 0], [6, -4, 13.5], [-14, 10, -4], [-38, 22, 0.25], [0, 0, 0], [30, 30, 7], [2, 2, 0], [2, 2, 0]]) {
            const { painted, oldest, wrong } = desk.draw(dx, dy, away);
            expect(wrong).toBe(0);
            expect(oldest).toBeLessThanOrEqual(1);
            // What comes into view is painted as well.
            const known = (WIDTH - Math.abs(dx)) * (HEIGHT - Math.abs(dy));
            expect(painted).toBeLessThanOrEqual(WIDTH * HEIGHT - known / 2 + 16 * (WIDTH + HEIGHT));
        }
    });

    test('on a fast screen a quarter of it is painted per frame, and half of it again when the frames get slower', () => {
        const desk = new Desk();
        let now = 0;
        const last = (gap: number, frames: number, dx = 0) => Array.from({ length: frames }, () => desk.draw(dx, 0, 0, now += gap)).at(-1)!;
        expect(last(16.7, 20)).toEqual({ painted: WIDTH * HEIGHT / 2, oldest: 1, wrong: 0 });
        expect(last(8.3, 90)).toEqual({ painted: WIDTH * HEIGHT / 4, oldest: 3, wrong: 0 });
        const { oldest, wrong } = last(8.3, 9, 2);
        expect({ isOld: oldest > 3, wrong }).toEqual({ isOld: false, wrong: 0 });
        // A single slow frame changes nothing.
        last(25, 1);
        expect(last(8.3, 5).painted).toBe(WIDTH * HEIGHT / 4);
        expect(last(16.7, 90)).toEqual({ painted: WIDTH * HEIGHT / 2, oldest: 1, wrong: 0 });
    });

    test('all of it is painted after a leap, a turn, a long pause and with new shaders', () => {
        const desk = new Desk(), all = WIDTH * HEIGHT;
        desk.draw(0, 0);
        expect(desk.draw(WIDTH, 0).painted).toBe(all);
        expect(desk.land.isWhole).toBe(true);
        expect(desk.draw(0, 0).painted).toBe(all / 2);
        expect(desk.land.isWhole).toBe(false);
        desk.land.forget();
        expect(desk.draw(0, 0).painted).toBe(all);
        rig.right.set(Math.cos(0.01), 0, Math.sin(0.01));
        expect(desk.draw(0, 0).painted).toBe(all);
        expect(desk.draw(0, 0).painted).toBe(all / 2);
        expect(desk.draw(0, 0, 0, 60000).painted).toBe(all);
        // Nobody else who draws with these shaders gets only a part.
        const { x, z } = desk.uniforms.uKnown.value;
        expect(x).toBeGreaterThan(z);
    });
});
