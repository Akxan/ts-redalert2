import * as THREE from 'three';
import { setLate, type Cue } from './cues';
import { withoutLate } from './LateRehearsal';
import { canAsk, isBroken, isPending, programOf, type Program } from './programOf';
import { castStandIns, drawAlone, Kinds, shadowOf, type StandIn } from './standIns';
/** What is going to be shown. */
export interface Stage {
    /** All scenes that make up the picture. */
    readonly scenes: readonly THREE.Object3D[];
    readonly camera: THREE.Camera;
    /** Puts everything in its place, as before every picture. */
    update(): void;
    /** @returns What asks for the shaders that no picture can be drawn without, piece by piece */
    listPasses(): (() => void)[];
    /** @returns The same for everything else that is not to be found in the scenes */
    listShaders(): (() => void)[];
    /** Draws what is in the scenes. */
    draw(): void;
    /** The same with everything else that lies above it. */
    drawAll(): void;
}
/** Milliseconds for one go that nobody minds who looks at a loading screen. */
const SHORT = 40;
/** Shaders that take longer are told by name. */
const SLOW_MILLIS = 8000;
/** Shaders that are built side by side: half of the computer for them, the other half for everything else that goes on. */
const countAtOnce = (): number => Math.min(8, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1));
/** Share of the whole that is done when only the whole picture is left. */
const ALMOST = 0.99;
/** Characters of the shaders that three.js writes itself. */
const USUAL_LENGTH = 50000;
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
        const { done, value } = this.steps.next();
        this.share = done ? 1 : value;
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
        if (!canAsk(renderer)) {
            // Then every shader stops the picture, and it is better to wait here for all of them than in the match.
            stage.scenes.forEach((scene) => scene.traverse((object) => setLate(object, false)));
        }
        stage.update();
        yield* this.build();
        for (const cue of this.find<Cue>('cue')) {
            this.draw(() => cue(renderer));
            do {
                yield ALMOST;
            } while (this.isCardBusy());
        }
        this.draw(() => withoutLate(stage.scenes, () => stage.drawAll()));
        do {
            yield ALMOST;
        } while (this.isCardBusy());
    }
    /**
     * Has all shaders built, a few at the same time, and draws with each of them as soon as it is there. The driver may need a minute or two
     * for all of them together: with everything at once the whole browser would stand still for so long, because all pages share one process
     * for the card. Direct3D goes on building when a shader is used for the first time, and does that for one after the other. So these are
     * not left for the end either, where the loading screen would stand still at 97 %.
     */
    private *build(): Generator<number, void> {
        const { renderer, stage } = this, passes = stage.listPasses(), standIns = this.cast(() => undefined).sort((a, b) => lengthOf(b) - lengthOf(a));
        // Whole scenes at the end: what is in them has been asked for by then, except for things that are still empty.
        const requests = [...passes, ...stage.listShaders(), ...this.listRequests(standIns),
            ...stage.scenes.map((scene) => () => withoutLate([scene], () => void renderer.compile(scene, stage.camera)))];
        const known = new Set<Program>(), open = new Map<Program, number>(), isAsking = canAsk(renderer), most = isAsking ? countAtOnce() : 1;
        const kinds = new Kinds((material) => programOf(renderer, material)), waiting = new Set(standIns), all = Math.max(1, waiting.size);
        let next = 0, size = 0, quickest = Infinity, hasPasses = false;
        const isReady = (material: THREE.Material | undefined): boolean => !material || !!programOf(renderer, material) && !open.has(programOf(renderer, material)!);
        for (;;) {
            const now = performance.now();
            do {
                for (const [program, since] of open) {
                    if (!isAsking) {
                        // It stops here until the driver is through.
                        isBroken(renderer, program);
                    }
                    if (!isAsking || !isPending(renderer, program)) {
                        open.delete(program);
                        this.tell(program, performance.now() - since);
                    }
                    if (performance.now() - now >= SHORT) {
                        break;
                    }
                }
                hasPasses ||= next >= passes.length && !open.size;
                // Nothing can be drawn without the passes, so nobody else gets in their way.
                while (next < (hasPasses ? requests.length : passes.length) && open.size < most && performance.now() - now < SHORT) {
                    requests[next++]();
                    for (const program of renderer.info.programs as unknown as Program[]) {
                        if (known.size < known.add(program).size) {
                            open.set(program, performance.now());
                        }
                    }
                }
            } while (!isAsking && open.size && performance.now() - now < SHORT);
            if (this._isBuilding && next === requests.length && !open.size) {
                this._isBuilding = false;
                stage.update();
            }
            if (hasPasses && !document.hidden && !this.isCardBusy()) {
                const ready: StandIn[] = [];
                for (const standIn of waiting) {
                    if (ready.length >= size) {
                        break;
                    }
                    const { material } = standIn.object;
                    if (!this._isBuilding || isReady(material as THREE.Material) && isReady(shadowOf(standIn.object))) {
                        waiting.delete(standIn);
                        kinds.isNew(standIn) && ready.push(standIn);
                    }
                }
                if (ready.length || !size) {
                    const start = performance.now();
                    this.draw(() => drawAlone(ready, stage.scenes, () => stage.draw()));
                    // Compared with a picture without anything new, which an old machine needs long for as well.
                    const millis = performance.now() - start;
                    quickest = Math.min(quickest, millis);
                    size = Math.max(1, millis - quickest < SHORT ? size * 2 : size >> 1);
                }
            }
            if (!this._isBuilding && !waiting.size) {
                return;
            }
            yield ALMOST * (Math.max(0, next - open.size) / requests.length + 1 - waiting.size / all) / 2;
        }
    }
    private cast(shaderOf: (material: THREE.Material) => unknown): StandIn[] {
        return castStandIns(this.stage.scenes, this.stage.camera, shaderOf);
    }
    /** Each of them asks for a shader or two, or for one that is already there. */
    private listRequests(standIns: readonly StandIn[]): (() => void)[] {
        const { renderer, stage: { scenes, camera } } = this, groups = new Map(scenes.map((scene) => [scene, new THREE.Group()]));
        return standIns.map(({ scene, object }) => () => {
            const group = groups.get(scene)!;
            group.children = [object];
            renderer.compile(group, camera, scene as THREE.Scene);
        });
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
/** Long ones first: the last ones to be there should be short, or nothing seems to happen at the end. */
function lengthOf({ object: { material } }: StandIn): number {
    const { fragmentShader, vertexShader } = material as THREE.ShaderMaterial;
    return fragmentShader ? fragmentShader.length + vertexShader.length : USUAL_LENGTH;
}
