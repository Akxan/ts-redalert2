import * as THREE from 'three';
import type { Cue } from './cues';
import { isBroken, programOf, type Program } from './programOf';
import { castStandIns, drawAlone, type StandIn } from './standIns';
/** What is going to be shown. */
export interface Stage {
    /** All scenes that make up the picture. */
    readonly scenes: readonly THREE.Object3D[];
    readonly camera: THREE.Camera;
    /** Puts everything in its place, as before every picture. */
    update(): void;
    /** @returns What asks for the shaders of all that is drawn between the scenes, piece by piece */
    listShaders(): (() => void)[];
    /** Draws a whole picture. */
    draw(): void;
}
/** Milliseconds for one go that nobody minds who looks at a loading screen. */
const SHORT = 40;
/** Shaders that take longer are told by name. */
const SLOW_MILLIS = 8000;
/** Shaders that are built side by side: half of the computer for them, the other half for everything else that goes on. */
const countAtOnce = (): number => Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1));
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
    private _isBuilding = true;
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
    /**
     * The driver still builds shaders. Whoever draws with one of them now waits for it, and on Windows all tabs of the browser with him: they
     * share one process for the graphics card.
     */
    get isBuilding(): boolean {
        return this._isBuilding;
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
        yield* this.build();
        this._isBuilding = false;
        stage.update();
        for (const cue of this.find<Cue>('cue')) {
            this.draw(() => cue(renderer));
            yield HALF;
        }
        // Each kind of thing by itself and the whole picture last. With that one first, all of them would come at once.
        const standIns = this.cast((material) => programOf(renderer, material));
        for (let next = 0, size = 0, quickest = Infinity; next < standIns.length;) {
            const start = performance.now(), now = standIns.slice(next, next += size);
            this.draw(() => drawAlone(now, stage.scenes, () => stage.draw()));
            yield HALF + (1 - HALF) * Math.min(next, standIns.length) / (standIns.length + 1);
            // Compared with a picture without anything new, which an old machine needs long for as well.
            const millis = performance.now() - start;
            quickest = Math.min(quickest, millis);
            size = Math.max(1, millis - quickest < SHORT ? size * 2 : size >> 1);
        }
        this.draw(() => stage.draw());
        yield HALF + (1 - HALF) * standIns.length / (standIns.length + 1);
    }
    private cast(shaderOf: (material: THREE.Material) => unknown): StandIn[] {
        return castStandIns(this.stage.scenes, this.stage.camera, shaderOf);
    }
    /**
     * Has all shaders built, a few at the same time, and lets a frame pass after each few. The driver may need a minute or two for all of them
     * together: with everything at once the whole browser would stand still for so long, because all pages share one process for the card.
     */
    private *build(): Generator<number, void> {
        const { renderer } = this, requests = this.listRequests();
        // Without this the driver cannot be asked whether it is through, one can only wait for it.
        const canAsk = renderer.extensions.has('KHR_parallel_shader_compile');
        const known = new Set<Program>(), open = new Map<Program, number>(), most = countAtOnce();
        for (let next = 0; next < requests.length || open.size;) {
            const now = performance.now();
            for (const [program, since] of open) {
                if (program.isReady()) {
                    open.delete(program);
                    this.tell(program, now - since);
                }
            }
            while (next < requests.length && open.size < most && performance.now() - now < SHORT) {
                requests[next++]();
                for (const program of renderer.info.programs as unknown as Program[]) {
                    if (known.has(program)) {
                        continue;
                    }
                    known.add(program);
                    if (canAsk) {
                        open.set(program, now);
                    }
                    else {
                        const start = performance.now();
                        isBroken(renderer, program);
                        this.tell(program, performance.now() - start);
                    }
                }
            }
            yield HALF * Math.max(0, next - open.size) / requests.length;
        }
    }
    /** Each of them asks for a shader or two, or for one that is already there. */
    private listRequests(): (() => void)[] {
        const { renderer, stage: { scenes, camera } } = this, groups = new Map(scenes.map((scene) => [scene, new THREE.Group()]));
        return [
            ...this.cast(() => undefined).map(({ scene, object }) => () => {
                const group = groups.get(scene)!;
                group.children = [object];
                renderer.compile(group, camera, scene as THREE.Scene);
            }),
            ...this.stage.listShaders(),
        ];
    }
    private tell({ name, type }: Program, millis: number): void {
        if (millis > SLOW_MILLIS) {
            console.info(`[Rehearsal] ${name || type || 'a shader'} was ready after ${(millis / 1000).toFixed(1)} s`);
        }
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
