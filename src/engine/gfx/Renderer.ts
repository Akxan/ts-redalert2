import * as THREE from 'three';
import Stats from 'stats.js';
import { EventDispatcher } from '../../util/event';
import { RendererError } from './RendererError';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { compareOpaqueItems } from './drawOrder';
import { GpuClock } from './GpuClock';
import { PixelEnlarger } from './PixelEnlarger';
import { hearRefusal } from './recovery/askForContext';
import { getFlightRecorder } from './recovery/FlightRecorder';
import { getGraphicsHealth, type GraphicsHealth } from './recovery/GraphicsHealth';
import { canAsk, isBroken, isPending, type Program } from './rehearsal/programOf';
import { LateRehearsal, withoutLate } from './rehearsal/LateRehearsal';
import { Rehearsal } from './rehearsal/Rehearsal';
import { rememberUnpackState } from './unpackState';
/** More than the game uses. Protects old graphics cards should a mod or effect create new shaders all the time. */
const MAX_KEPT_PROGRAMS = 96;
/** Three.js numbers their shaders anew after the last material is gone, so nobody would ever find a kept one again. */
const RENUMBERED_MATERIALS = /ShaderMaterial$/;
/** Milliseconds between two looks at a graphics card that is away. */
const CHECK_INTERVAL = 500;
/** Milliseconds that nobody has to wait longer for one step of a rehearsal, and between two looks whether somebody still watches. */
const LONGEST_STEP = 40000, REHEARSAL_CHECK = 250;
/** Milliseconds for all of it. Direct3D may need minutes when it sees the shaders for the first time, later it has kept them. */
const LONGEST_REHEARSAL = 200000;
/** Milliseconds that another level of quality waits for its shaders at most, and frames between two questions to the driver. */
const LONGEST_TRIAL = 15000, TRIAL_CHECK = 4;
const NO_TIMES: ReadonlyMap<string, number> = new Map();
interface ShaderProgram {
    /** Type of the materials that use it. */
    type: string;
    usedTimes: number;
}
export interface ViewportArea {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** Works on the finished picture of a scene before the next scene is drawn on top. */
export interface ScenePostPass {
    /**
     * @param viewport Drawing buffer pixels, origin at the bottom left. The same object is passed every frame.
     * @param pixelScale Drawing buffer pixels per game pixel in this picture
     */
    render(renderer: THREE.WebGLRenderer, viewport: ViewportArea, pixelScale: number): void;
    /** The same once, also if there is nothing to do yet. */
    rehearse?(renderer: THREE.WebGLRenderer, viewport: ViewportArea, pixelScale: number): void;
    dispose(): void;
}
/** Draws a scene in several steps and leaves the finished picture on the canvas. */
export interface ScenePipeline {
    /**
     * @param viewport Drawing buffer pixels, origin at the bottom left. The same object is passed every frame.
     * @param pixelScale Drawing buffer pixels per game pixel in this picture
     * @param gpuTime Milliseconds the graphics card needs for a whole frame, undefined if the browser does not tell
     */
    render(renderer: THREE.WebGLRenderer, viewport: ViewportArea, pixelScale: number, gpuTime?: number): void;
    /** False as long as there is nothing to see because the graphics card still waits for its pictures. */
    readonly isReady?: boolean;
    /** What it draws besides the scene that it belongs to. */
    readonly scenes?: readonly THREE.Object3D[];
    /** What asks for the shaders of its steps, without which there is no picture at all. */
    listPasses?(renderer: THREE.WebGLRenderer): (() => void)[];
    /** The same for others that are not to be found in the scenes. */
    listShaders?(renderer: THREE.WebGLRenderer): (() => void)[];
    handleContextRestored?(): void;
    dispose(): void;
}
interface RenderedScene {
    scene: THREE.Scene;
    camera: THREE.Camera;
    /** Game pixels, origin at the top left. */
    viewport: ViewportArea;
    postPass?: ScenePostPass;
    /** Takes the place of the plain drawing and decides itself about its resolution. */
    pipeline?: ScenePipeline;
    /** Drawn with one pixel per game pixel and enlarged without smoothing, so that all its pixels have the same size. */
    keepsGamePixels?: boolean;
}
/**
 * A value that stays the same over a whole triangle comes from its last corner unless we say otherwise. Metal and Direct3D know the
 * first corner only, so there the browser sorts the corners of every draw call anew, as extra computing on the graphics card. Our
 * triangles have the same value at all three corners, so the picture is the same either way.
 */
function takeFirstCorner(context: WebGL2RenderingContext): void {
    const extension = context.getExtension('WEBGL_provoking_vertex');
    extension?.provokingVertexWEBGL(extension.FIRST_VERTEX_CONVENTION_WEBGL);
}
export class Renderer {
    private width: number;
    private height: number;
    /** What the player clicks on. As a rule it also shows the picture. */
    private canvas!: HTMLCanvasElement;
    private renderer!: THREE.WebGLRenderer;
    private scenes: Set<any> = new Set();
    /** Nothing is on the canvas, as behind the menus. */
    private isBlank = false;
    private readonly passViewport: ViewportArea = { x: 0, y: 0, width: 0, height: 0 };
    private enlarger?: PixelEnlarger;
    private canEnlarge: boolean = true;
    private isContextLost: boolean = false;
    /** The graphics card is back, but the player has not seen a whole picture yet. */
    private isReturning: boolean = false;
    private watch?: ReturnType<typeof setInterval>;
    /** Scenes whose shaders exist, whether or not they are visible yet. */
    private preparedScenes = new WeakSet<object>();
    private keptPrograms = new Set<ShaderProgram>();
    /** What nobody waited for behind the loading screen. */
    private late?: { scene: RenderedScene; play: LateRehearsal };
    /** The only scene that has gone through a rehearsal, once its loading screen is over. */
    private rehearsed?: RenderedScene;
    /** The level has changed, so some of that has other shaders now. */
    private isLateDue = false;
    /** What another level of quality waits for. */
    private trial?: { open: Program[]; since: number; frames: number; end(): void };
    private rehearsal?: { play: Rehearsal; onProgress(share: number): void; end(): void };
    private stats?: Stats;
    private gpuClock?: GpuClock;
    private readonly recorder = getFlightRecorder();
    private _onFrame = new EventDispatcher<string, number>();
    /**
     * @param outputScale Drawing buffer pixels per game pixel. All other sizes are in game pixels.
     * @param health Hears when the graphics card goes and comes
     */
    constructor(width: number, height: number, private outputScale: number = 1, private readonly health: GraphicsHealth = getGraphicsHealth()) {
        this.width = width;
        this.height = height;
    }
    get onFrame() {
        return this._onFrame.asEvent();
    }
    /** The canvas that hears the mouse. It stays the same as long as the page lives. */
    getCanvas(): HTMLCanvasElement {
        return this.canvas;
    }
    /** Size of the picture in game pixels, whatever the resolution of the canvas. */
    getSize(): { width: number; height: number } {
        return { width: this.width, height: this.height };
    }
    /** For reading capabilities. Do not keep it: a restored GL context brings a new instance. */
    getWebGLRenderer(): THREE.WebGLRenderer {
        return this.renderer;
    }
    getStats(): Stats | undefined {
        return this.stats;
    }
    /** Draw calls of the last frame, all scenes together. */
    getDrawCalls(): number {
        return this.renderer.info.render.calls;
    }
    /** Milliseconds the graphics card needs for a frame, undefined if the browser does not tell. */
    getGpuTime(): number | undefined {
        return this.gpuClock?.time;
    }
    /** Milliseconds of the graphics card for each step of a frame, empty if the browser does not tell. */
    getStepTimes(): ReadonlyMap<string, number> {
        return this.gpuClock?.steps ?? NO_TIMES;
    }
    supportsInstancing(): boolean {
        if (!this.renderer) {
            throw new Error('Renderer not yet initialized');
        }
        const context = this.renderer.getContext();
        // Instancing is core in WebGL2; the WebGL1 extension may be absent.
        return 'drawElementsInstanced' in context && 'vertexAttribDivisor' in context &&
            typeof context.drawElementsInstanced === 'function' &&
            typeof context.vertexAttribDivisor === 'function';
    }
    initStats(container: HTMLElement): void {
        if (!this.stats) {
            this.stats = new Stats();
            this.stats.showPanel(0);
            this.stats.dom.style.top = 'auto';
            this.stats.dom.style.bottom = '0px';
            this.stats.dom.classList.add('stats-layer');
            container.appendChild(this.stats.dom);
        }
    }
    destroyStats(): void {
        if (this.stats) {
            if (this.stats.dom.parentNode) {
                this.stats.dom.parentNode.removeChild(this.stats.dom);
            }
            this.stats = undefined;
        }
    }
    init(container: HTMLElement): void {
        const renderer = this.createGlRenderer(), canvas = this.canvas = renderer.domElement;
        container.appendChild(canvas);
        canvas.addEventListener('contextmenu', (event) => {
            event.preventDefault();
        });
        canvas.addEventListener('mousedown', (event) => {
            event.preventDefault();
        });
        canvas.addEventListener('wheel', (event) => {
            event.stopPropagation();
        }, { passive: true });
        this.setGlRenderer(renderer);
        this.isReturning = this.health.isBroken;
        getVisualQuality().prepare = this.prepareLevel;
    }
    /** Draws with this one from now on. */
    private setGlRenderer(renderer: THREE.WebGLRenderer): void {
        renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
        renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
        this.renderer = renderer;
    }
    private dropGlRenderer(): void {
        const { domElement } = this.renderer;
        domElement.removeEventListener('webglcontextlost', this.handleContextLost);
        domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
        this.renderer.dispose();
    }
    createGlRenderer(canvas: HTMLCanvasElement = createCanvas()): THREE.WebGLRenderer {
        let renderer: THREE.WebGLRenderer | undefined, failure: unknown;
        const reason = hearRefusal(canvas, () => {
            try {
                renderer = new THREE.WebGLRenderer({
                    canvas: canvas,
                    // Nothing reads the canvas after a frame, and keeping its content costs a full copy per frame.
                    preserveDrawingBuffer: false,
                    powerPreference: 'high-performance',
                });
            }
            catch (error) {
                failure = error;
            }
        });
        if (!renderer) {
            throw new RendererError('Failed to initialize WebGL renderer', reason || String(failure));
        }
        const context = renderer.getContext() as WebGL2RenderingContext;
        rememberUnpackState(context);
        takeFirstCorner(context);
        this.recorder.watch(context);
        renderer.setPixelRatio(this.outputScale);
        renderer.setSize(this.width, this.height);
        renderer.autoClear = false;
        renderer.autoClearDepth = false;
        renderer.info.autoReset = false;
        // See `isBroken`.
        renderer.debug.checkShaderErrors = false;
        renderer.shadowMap.enabled = true;
        renderer.localClippingEnabled = true;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.outputColorSpace = (THREE as any).SRGBColorSpace ?? THREE.LinearSRGBColorSpace;
        renderer.setOpaqueSort(compareOpaqueItems);
        this.keptPrograms.clear();
        this.preparedScenes = new WeakSet();
        // Measuring is extra work, and a card that has given up once has to do without it.
        const clock = this.gpuClock = this.health.losses ? undefined : new GpuClock(context);
        this.recorder.onStep = clock && ((step) => clock.mark(step));
        return renderer;
    }
    setSize(width: number, height: number, outputScale: number = this.outputScale): void {
        this.width = width;
        this.height = height;
        this.outputScale = outputScale;
        this.isBlank = false;
        if (this.renderer) {
            this.renderer.setPixelRatio(outputScale);
            this.renderer.setSize(width, height);
            this.fitCanvas();
        }
    }
    /** Keeps the size of the canvas for the mouse if another one shows the picture. */
    private fitCanvas(): void {
        const { canvas, renderer: { domElement } } = this;
        if (canvas !== domElement) {
            canvas.width = domElement.width;
            canvas.height = domElement.height;
            canvas.style.width = domElement.style.width;
            canvas.style.height = domElement.style.height;
        }
    }
    addScene(scene: any): void {
        this.scenes.add(scene);
        scene.create3DObject();
        this.prepareLate(scene);
        this.gpuClock?.rest();
    }
    removeScene(scene: any): void {
        this.scenes.delete(scene);
        if (scene === this.rehearsed) {
            this.rehearsed = undefined;
            this.dropLate();
        }
    }
    getScenes(): any[] {
        return [...this.scenes];
    }
    update(deltaTime: number, ...args: any[]): void {
        if (this.isContextLost) {
            // Nobody can see it, as in a hidden tab. Some effects draw while they are updated.
            return;
        }
        this.scenes.forEach((scene) => {
            scene.update(deltaTime, ...args);
        });
        this._onFrame.dispatch('frame', deltaTime);
    }
    /**
     * Has the graphics card get ready for everything that a scene can show, while something else is on the canvas. Whoever calls `render()`
     * all the time meanwhile keeps it going.
     * @param onProgress Hears how much of it is done, 0 to 1
     * @param above Another scene that is drawn over it. Whoever made it has updated it
     * @returns when it is done, or when it takes too long. The scene can be added then
     */
    rehearse(scene: any, onProgress?: (share: number) => void, above?: any): Promise<void> {
        this.stopRehearsal();
        this.dropLate();
        this.rehearsed = undefined;
        // A card that has given up once gets nothing to do that is not to be seen.
        if (this.isContextLost || this.health.losses) {
            return Promise.resolve();
        }
        return new Promise((resolve) => {
            const start = performance.now(), play = new Rehearsal(this.renderer, {
                // Asked for again and again: some join when they are updated for the first time.
                get scenes() { return listScenes(scene); },
                camera: scene.camera,
                update: () => scene.update(performance.now(), 1),
                listPasses: () => scene.pipeline?.listPasses?.(this.renderer) ?? [],
                listShaders: () => [...scene.pipeline?.listShaders?.(this.renderer) ?? [], ...above ? [() => void this.renderer.compile(above.scene, above.camera)] : []],
                draw: () => this.drawUnseen(scene),
                drawAll: () => [scene, above].forEach((each) => each && this.drawUnseen(each)),
            });
            let since = start, last = -1;
            const watch = setInterval(() => {
                const now = performance.now();
                // Whether shaders are there can be asked in a hidden page too, but nothing is drawn in it, and the match must not wait for that.
                if (document.hidden && !play.isBuilding || now - since > LONGEST_STEP || now - start > LONGEST_REHEARSAL) {
                    this.stopRehearsal();
                }
                else if (document.hidden && this.rehearsal) {
                    this.continueRehearsal(this.rehearsal);
                }
            }, REHEARSAL_CHECK);
            this.rehearsal = {
                play, onProgress: (share) => {
                    if (share !== last) {
                        last = share;
                        since = performance.now();
                    }
                    onProgress?.(share);
                }, end: () => {
                    clearInterval(watch);
                    this.rehearsal = undefined;
                    this.rehearsed = scene;
                    play.dispose();
                    resolve();
                },
            };
        });
    }
    /** Whoever waits for it goes on at once. */
    stopRehearsal(): void {
        this.rehearsal?.end();
    }
    /** Frames take long now, and nobody is to blame. */
    get isRehearsing(): boolean {
        return !!this.rehearsal;
    }
    private continueRehearsal({ play, onProgress, end }: NonNullable<Renderer['rehearsal']>): void {
        try {
            const share = play.advance();
            onProgress(share);
            if (share === 1) {
                end();
            }
        }
        catch (error) {
            end();
            if (!this.isCardGone()) {
                // What is wrong with it will be told and dealt with in the match.
                console.warn('The rehearsal ends early', error);
                this.resetAfterFailure();
            }
        }
    }
    render(): void {
        if (this.isContextLost)
            return;
        const isBlank = !this.rehearsal && !this.isReturning && [...this.scenes].every((scene) => scene.isBlank?.());
        // The browser puts the whole page together again after every picture, even after an empty one.
        if (isBlank && this.isBlank) {
            return;
        }
        this.isBlank = isBlank;
        try {
            this.renderer.info.reset();
            if (this.rehearsal) {
                this.continueRehearsal(this.rehearsal);
            }
            else {
                this.checkTrial();
                this.continueLate();
            }
            this.gpuClock?.begin();
            this.recorder.begin(this.gpuClock?.time);
            this.renderer.clear();
            this.scenes.forEach((scene) => this.renderScene(scene));
            this.recorder.end();
            this.gpuClock?.end();
            this.keepPrograms();
        }
        catch (error) {
            if (!this.isCardGone()) {
                throw error;
            }
            return;
        }
        if (this.isReturning && [...this.scenes].every(({ pipeline }) => pipeline?.isReady !== false)) {
            this.isReturning = false;
            this.health.recover();
        }
    }
    /** What goes wrong in a frame in which the graphics card went away says nothing about the game. */
    private isCardGone(): boolean {
        return this.renderer.getContext().isContextLost();
    }
    private renderScene(scene: RenderedScene): void {
        const { renderer } = this;
        this.recorder.enter(scene.pipeline ? 'pictures' : 'flat');
        this.prepareShaders(scene);
        const isEnlarged = this.isEnlarged(scene), pixelScale = isEnlarged ? 1 : this.outputScale, area = this.pointAt(scene, pixelScale);
        if (!scene.pipeline || !this.runPipeline(scene, area, pixelScale)) {
            renderer.render(scene.scene, scene.camera);
        }
        if (scene.postPass) {
            this.recorder.enter('screen');
            this.runPostPass(scene, area, pixelScale);
        }
        if (isEnlarged) {
            const { x, width, height } = scene.viewport;
            renderer.setViewport(x, area.y / this.outputScale, width, height);
            this.enlarge(area);
        }
    }
    /** For the graphics card alone. Something else has to be drawn over it before the frame ends. */
    private drawUnseen(scene: RenderedScene): void {
        const { renderer } = this, pixelScale = this.isEnlarged(scene) ? 1 : this.outputScale, area = this.pointAt(scene, pixelScale);
        // Everything it needs has been asked for.
        this.preparedScenes.add(scene);
        if (scene.pipeline) {
            scene.pipeline.render(renderer, area, pixelScale);
        }
        else {
            renderer.render(scene.scene, scene.camera);
        }
        scene.postPass?.rehearse?.(renderer, area, pixelScale);
    }
    private isEnlarged(scene: RenderedScene): boolean {
        return !!scene.keepsGamePixels && !scene.pipeline && this.outputScale > 1 && this.canEnlarge;
    }
    /**
     * The next picture is that of a scene.
     * @param pixelScale Pixels that it gets per game pixel
     * @returns Where it goes, in pixels of the canvas from its bottom left. The same object every time
     */
    private pointAt({ viewport, camera }: RenderedScene, pixelScale: number): ViewportArea {
        const { renderer, outputScale, passViewport: area } = this, { x, width, height } = viewport, y = this.height - viewport.y - height;
        const reduction = outputScale / pixelScale;
        // For shaders that count in game pixels.
        camera.userData.pixelScale = pixelScale;
        renderer.clearDepth();
        renderer.setViewport(x, y, width / reduction, height / reduction);
        // Three.js uploads a geometry once per frame number and starts a new one between a scene and its shadows.
        // Without a number of its own, a frame that leaves out the shadows would show the geometry of the last frame.
        renderer.info.render.frame++;
        area.x = x * outputScale;
        area.y = y * outputScale;
        area.width = width * pixelScale;
        area.height = height * pixelScale;
        return area;
    }
    private enlarge(area: ViewportArea): void {
        try {
            this.enlarger ??= new PixelEnlarger();
            this.enlarger.render(this.renderer, area.x, area.y, area.width, area.height, this.outputScale);
        }
        catch (error) {
            if (this.isCardGone()) {
                return;
            }
            console.error('Drawing in game pixels failed, everything is drawn at full resolution from now on', error);
            this.canEnlarge = false;
            this.resetAfterFailure();
        }
    }
    /** Compiles all shaders of a new scene at once, also for effects that wait for their first use in the middle of a fight. */
    private prepareShaders(scene: RenderedScene): void {
        if (!this.preparedScenes.has(scene)) {
            this.preparedScenes.add(scene);
            this.renderer.compile(scene.scene, scene.camera);
        }
    }
    /** Without a driver that builds shaders on the side, or without a loading screen before, everything is there already or comes at once. */
    private prepareLate(scene: RenderedScene, withSpare = true): void {
        const { renderer } = this;
        if (scene === this.rehearsed && !this.late && canAsk(renderer)) {
            this.late = { scene, play: new LateRehearsal(renderer, listScenes(scene), scene.camera, withSpare) };
        }
    }
    /**
     * Has the driver build the shaders of another level of quality while the last one is still to be seen. With both in one step the
     * picture would stand still for seconds, and just on the machines that have to look for their level.
     * @param show Puts the new level on
     * @param hide Takes it off again
     * @returns when the shaders are there, undefined if nobody has to wait for them
     */
    private readonly prepareLevel = (show: () => void, hide: () => void): Promise<void> | undefined => {
        const { renderer } = this, scenes = [...this.scenes].filter((scene) => this.preparedScenes.has(scene));
        this.trial?.end();
        this.isLateDue = !!this.late;
        if (this.isContextLost || this.health.losses || this.rehearsal || !scenes.length || !canAsk(renderer)) {
            return undefined;
        }
        const known = new Set(renderer.info.programs);
        try {
            show();
            scenes.forEach((scene) => this.requestShaders(scene));
        }
        finally {
            hide();
        }
        const open = renderer.info.programs!.filter((program) => !known.has(program)) as unknown as Program[];
        return open.length ? new Promise((resolve) => {
            this.trial = { open, since: performance.now(), frames: 0, end: () => {
                this.trial = undefined;
                this.isLateDue = !!this.late;
                resolve();
            } };
        }) : undefined;
    };
    private requestShaders(scene: RenderedScene): void {
        const { renderer } = this, { pipeline, camera } = scene, scenes = listScenes(scene);
        [...pipeline?.listPasses?.(renderer) ?? [], ...pipeline?.listShaders?.(renderer) ?? []].forEach((request) => request());
        withoutLate(scenes, () => scenes.forEach((each) => void renderer.compile(each, camera)));
    }
    private checkTrial(): void {
        const { trial, renderer } = this;
        if (trial && ++trial.frames % TRIAL_CHECK === 0 && (performance.now() - trial.since > LONGEST_TRIAL || !trial.open.some((program) => isPending(renderer, program)))) {
            trial.end();
        }
    }
    private continueLate(): void {
        if (this.isLateDue && this.late && !this.trial) {
            const { scene } = this.late;
            this.dropLate();
            this.prepareLate(scene, false);
        }
        try {
            this.late?.play.advance(performance.now());
        }
        catch (error) {
            this.dropLate();
            if (!this.isCardGone()) {
                console.warn('The rehearsal of what comes late ends early', error);
                this.resetAfterFailure();
            }
        }
    }
    private dropLate(): void {
        this.late?.play.dispose();
        this.late = undefined;
        this.isLateDue = false;
    }
    /**
     * Three.js deletes a shader together with its last material. Without this, the next shot or explosion would have to
     * compile it again, and that stops the picture for up to half a second on an old machine.
     */
    private keepPrograms(): void {
        const { keptPrograms, renderer } = this;
        for (const program of renderer.info.programs as unknown as (ShaderProgram & Program)[]) {
            program.isReady() && isBroken(renderer, program);
            if (!keptPrograms.has(program) && keptPrograms.size < MAX_KEPT_PROGRAMS && !RENUMBERED_MATERIALS.test(program.type)) {
                keptPrograms.add(program);
                program.usedTimes++;
            }
        }
    }
    /** Returns false if the scene has to be drawn in the plain way. */
    private runPipeline(scene: RenderedScene, area: ViewportArea, pixelScale: number): boolean {
        const pipeline = scene.pipeline!;
        try {
            pipeline.render(this.renderer, area, pixelScale, this.getGpuTime());
            return true;
        }
        catch (error) {
            if (this.isCardGone()) {
                return true;
            }
            scene.pipeline = undefined;
            console.error('The 3D view failed and was switched off', error);
            this.discard(pipeline);
            const { x, width, height } = scene.viewport;
            this.renderer.setViewport(x, area.y / this.outputScale, width, height);
            return false;
        }
    }
    private runPostPass(scene: RenderedScene, area: ViewportArea, pixelScale: number): void {
        const pass = scene.postPass!;
        try {
            pass.render(this.renderer, area, pixelScale);
        }
        catch (error) {
            if (this.isCardGone()) {
                return;
            }
            // An effect must not end the match: go on without it.
            scene.postPass = undefined;
            console.error('A screen effect failed and was switched off', error);
            this.discard(pass);
        }
    }
    private discard(failed: { dispose(): void }): void {
        this.resetAfterFailure();
        try {
            failed.dispose();
        }
        catch {
            // The first error is reported already.
        }
    }
    private resetAfterFailure(): void {
        this.renderer.setRenderTarget(null);
        this.renderer.resetState();
        this.renderer.autoClear = this.renderer.autoClearDepth = false;
    }
    flush(): void {
        this.renderer.renderLists.dispose();
    }
    dispose(): void {
        clearInterval(this.watch);
        this.dropLate();
        this.canvas.remove();
        this.renderer.domElement.remove();
        this.enlarger?.dispose();
        this.dropGlRenderer();
        this.destroyStats();
    }
    private handleContextLost = (event: Event): void => {
        event.preventDefault();
        this.isContextLost = true;
        this.dropLate();
        this.rehearsed = undefined;
        this.trial?.end();
        console.warn(`The graphics card is gone. Black box: ${this.recorder.report((event as WebGLContextEvent).statusMessage || 'lost')}`);
        this.health.lose(performance.now());
        clearInterval(this.watch);
        this.watch = setInterval(() => {
            if (this.health.check(performance.now())) {
                this.changeCanvas();
            }
        }, CHECK_INTERVAL);
    };
    private handleContextRestored = (): void => {
        const canvas = this.renderer.domElement;
        try {
            this.renderer.dispose();
            this.renderer = this.createGlRenderer(canvas);
        }
        catch (error) {
            // Gone again. The browser will try once more, and until then the player is told.
            console.warn('The graphics card came back and went away again', error);
            return;
        }
        this.comeBack();
    };
    /**
     * Chrome gives pages that it has shut out new pictures again after a while, but never the old one. So a new canvas shows
     * the picture from now on. The old one lies over it unseen: the mouse and all who listen to it stay with it.
     */
    private changeCanvas(): void {
        const { canvas } = this;
        let renderer: THREE.WebGLRenderer;
        try {
            renderer = this.createGlRenderer();
        }
        catch (error) {
            this.health.refuse(error instanceof RendererError ? error.reason : String(error));
            return;
        }
        const old = this.renderer.domElement;
        this.dropGlRenderer();
        if (old === canvas) {
            canvas.style.opacity = '0';
        }
        else {
            old.remove();
        }
        Object.assign(renderer.domElement.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' });
        canvas.before(renderer.domElement);
        this.setGlRenderer(renderer);
        this.fitCanvas();
        this.comeBack();
    }
    /** There is a graphics card again, and it has forgotten everything. */
    private comeBack(): void {
        this.isBlank = false;
        const { canvas } = this;
        clearInterval(this.watch);
        // Before anything goes to the card again.
        this.attempt(() => getVisualQuality().beCareful());
        this.scenes.forEach((scene) => this.attempt(() => scene.handleContextRestored?.()));
        this.isContextLost = false;
        this.isReturning = true;
        if (canvas !== this.renderer.domElement) {
            // Everybody else knows only the canvas for the mouse. For them it looks as if it had come back.
            canvas.dispatchEvent(new Event('webglcontextrestored'));
        }
    }
    /** One part that does not find its way back must not cost the whole picture. */
    private attempt(action: () => void): void {
        try {
            action();
        }
        catch (error) {
            console.error('Something did not survive the reset of the graphics card', error);
        }
    }
}
/** All that make up its picture. */
function listScenes({ scene, pipeline }: RenderedScene): THREE.Object3D[] {
    return [scene, ...pipeline?.scenes ?? []];
}
/** Made here and not by Three.js, because only the canvas hears why the browser refuses. */
function createCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    return canvas;
}
