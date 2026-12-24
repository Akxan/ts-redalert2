import * as THREE from 'three';
import type { Cue } from './cues';
import { programOf, type Program } from './programOf';
import { castStandIns, drawWith, type StandIn } from './standIns';
/** What is going to be shown. */
export interface Stage {
    /** All scenes that make up the picture. */
    readonly scenes: readonly THREE.Object3D[];
    readonly camera: THREE.Camera;
    /** Puts everything in its place, as before every picture. */
    update(): void;
    /** Asks for the shaders of all that is drawn between the scenes. */
    requestShaders(): void;
    /** Draws a whole picture. */
    draw(): void;
}
/** Things that are drawn in the first go. As long as the card already knows them, it gets twice as many in the next one. */
const FEW = 4;
/** Milliseconds for one go that nobody minds who looks at a loading screen. */
const SHORT = 40;
/** Share of the whole that is done when all shaders are there. */
const HALF = 0.5;
/**
 * Draws one thing of each kind that a match may show, long before it does. A graphics card gets ready for something when it has to draw it
 * for the first time, which takes up to half a second, and in the middle of a fight the picture would stand still for that long.
 */
export class Rehearsal {
    private readonly steps: Iterator<number>;
    private share = 0;
    private fence?: WebGLSync;
    constructor(private readonly renderer: THREE.WebGLRenderer, private readonly stage: Stage) {
        this.steps = this.perform();
    }
    /**
     * Goes on for a moment. To be called once per frame, before anything else is drawn.
     * @returns How much of it is done, 1 = nothing left to do
     */
    advance(): number {
        if (!this.isCardBusy()) {
            const { done, value } = this.steps.next();
            this.share = done ? 1 : value;
        }
        return this.share;
    }
    /** Nobody goes on with it. */
    dispose(): void {
        this.dropFence();
    }
    private *perform(): Generator<number, void> {
        const { renderer, stage } = this;
        stage.update();
        this.find<() => void>('prepare').forEach((prepare) => prepare());
        stage.update();
        this.requestShaders();
        // The driver builds them side by side, and meanwhile the loading screen goes on.
        for (let ready = 0, all = 1; ready < all;) {
            const programs = renderer.info.programs as unknown as Program[];
            all = programs.length;
            ready = programs.filter((program) => program.isReady()).length;
            yield HALF * ready / all;
        }
        stage.update();
        for (const cue of this.find<Cue>('cue')) {
            this.draw(() => cue(renderer));
            yield HALF;
        }
        this.draw(() => stage.draw());
        yield HALF;
        const standIns = this.cast((material) => programOf(renderer, material));
        for (let next = 0, size = FEW; next < standIns.length;) {
            const start = performance.now(), now = standIns.slice(next, next += size);
            this.draw(() => drawWith(now, () => stage.draw()));
            yield HALF + (1 - HALF) * Math.min(next, standIns.length) / (standIns.length + 1);
            size = performance.now() - start < SHORT ? size * 2 : Math.ceil(size / 2);
        }
    }
    private cast(shaderOf: (material: THREE.Material) => unknown): StandIn[] {
        return castStandIns(this.stage.scenes, this.stage.camera, shaderOf);
    }
    private requestShaders(): void {
        const { renderer, stage: { scenes, camera } } = this, standIns = this.cast(() => undefined);
        for (const scene of scenes) {
            const group = new THREE.Group();
            group.children = standIns.filter((standIn) => standIn.scene === scene).map(({ object }) => object);
            renderer.compile(group, camera, scene as THREE.Scene);
        }
        this.stage.requestShaders();
    }
    /** What the objects have to say to this, see `cues.ts`. */
    private find<T>(name: 'cue' | 'prepare'): T[] {
        const list: T[] = [];
        this.stage.scenes.forEach((scene) => scene.traverse(({ userData }) => userData[name] && list.push(userData[name])));
        return list;
    }
    /** Draws something that nobody will see, and asks the card to tell when it is through with it. */
    private draw(action: () => void): void {
        const { renderer } = this, gl = renderer.getContext() as WebGL2RenderingContext;
        action();
        this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? undefined;
        gl.flush();
    }
    private isCardBusy(): boolean {
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        if (this.fence && gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) {
            return true;
        }
        this.dropFence();
        return false;
    }
    private dropFence(): void {
        if (this.fence) {
            (this.renderer.getContext() as WebGL2RenderingContext).deleteSync(this.fence);
            this.fence = undefined;
        }
    }
}
