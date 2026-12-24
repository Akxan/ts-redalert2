import { hearRefusal } from '@/engine/gfx/recovery/askForContext';
import { toRadians } from '../geo';
import type { Lens } from '../MapCamera';
import type { NationSide } from '../nations';
import { trace, type Outlines } from '../outlines';
import type { LitNation, MapPainter, MapScene } from './MapPainter';
import { LIGHT_STEPS, MATERIAL_COUNT, paintTable } from './paintTable';
import { Program } from './Program';
import { GROUND, LIGHT, TIDY } from './shaders';
import type { WorldData } from './worldData';
import { blur, freeSheet, makeGrain, makePath, makeSheet } from './worldRaster';
/** Every picture has a number of its own and stays bound to it: nothing has to be changed between the steps. */
const UNITS = { uLand: 0, uShelf: 1, uHeight: 2, uGreen: 3, uLights: 4, uFloor: 5, uNoise: 6, uPaint: 7, uNations: 8, uFormer: 9, ground: 10, tidy: 11 } as const;
type Unit = keyof typeof UNITS;
/** Pixels round the world. The coasts are drawn finer than the countries, which only have to be found again on them. */
const LAND = 2048, NATIONS = 1024, SHELF = 512, GRAIN = 256;
/** Rows of the land that are drawn at once: about as long as one picture of the page. */
const STRIP = 256;
/** Looks along the view until it meets the relief. */
export const FULL_STEPS = 14, FEW_STEPS = 8;
const INKS: Record<NationSide, string> = { allied: '#f00', soviet: '#0f0', neutral: '#ff0' };
/** The browser gives no graphics card. `reason` is what it says about it. */
export class NoRelief extends Error {
    constructor(readonly reason: string) {
        super(`No relief: ${reason || 'the browser has no WebGL2'}`);
    }
}
/** Draws the relief with day and night on a small canvas of its own. */
export class ReliefPainter implements MapPainter {
    readonly element = document.createElement('canvas');
    readonly isFlat = false;
    heightAt: WorldData['heightAt'] = () => 0;
    steps = FULL_STEPS;
    private readonly gl: WebGL2RenderingContext;
    private readonly textures = {} as Record<Unit, WebGLTexture>;
    private readonly frames: WebGLFramebuffer[] = [];
    private readonly ground: Program;
    private readonly tidy: Program;
    private readonly lighting: Program;
    private outlines?: Outlines;
    private width = 0;
    private height = 0;
    private isGroundOld = true;
    private fence: WebGLSync | null = null;
    /**
     * Gets everything ready in small portions, so that the page goes on moving meanwhile.
     * @param load The card can begin with its programs while the data come
     * @param isWanted Asked between two portions. As soon as it says no, everything is given back
     * @param onLost The browser has taken the graphics card away
     * @returns Undefined when it was not wanted any more
     */
    static async create(load: () => Promise<WorldData>, isWanted: () => boolean, onLost: () => void): Promise<ReliefPainter | undefined> {
        if (!isWanted()) {
            return undefined;
        }
        const painter = new ReliefPainter(onLost);
        try {
            for (const portion of painter.prepare(await load())) {
                if (!isWanted()) {
                    break;
                }
                await new Promise((resolve) => setTimeout(resolve, portion));
            }
        }
        catch (error) {
            const isLost = painter.gl.isContextLost();
            painter.dispose();
            if (!isLost) {
                throw error;
            }
            onLost();
            return undefined;
        }
        if (isWanted()) {
            return painter;
        }
        painter.dispose();
        return undefined;
    }
    private constructor(private readonly onLost: () => void) {
        let gl: WebGL2RenderingContext | null = null;
        const reason = hearRefusal(this.element, () => {
            gl = this.element.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
        });
        if (!gl || (gl as WebGL2RenderingContext).isContextLost()) {
            throw new NoRelief(reason);
        }
        this.gl = gl;
        this.element.addEventListener('webglcontextlost', this.handleLoss);
        this.ground = new Program(this.gl, GROUND);
        this.tidy = new Program(this.gl, TIDY);
        this.lighting = new Program(this.gl, LIGHT);
    }
    get isBusy(): boolean {
        const { gl, fence } = this;
        if (!fence) {
            return false;
        }
        if (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) {
            return true;
        }
        gl.deleteSync(fence);
        this.fence = null;
        return false;
    }
    resize(width: number, height: number, unit: number): void {
        const { gl, element } = this;
        element.style.width = `${width * unit}px`;
        element.style.height = `${height * unit}px`;
        if (width === this.width && height === this.height) {
            return;
        }
        this.width = element.width = width;
        this.height = element.height = height;
        gl.viewport(0, 0, width, height);
        this.fill('ground', null, gl.RGBA8, gl.RGBA, width, height);
        this.fill('tidy', null, gl.RGBA8, gl.RGBA, width, height);
        this.isGroundOld = true;
    }
    light(list: readonly LitNation[]): void {
        const { gl, textures, outlines } = this;
        [textures.uNations, textures.uFormer] = [textures.uFormer, textures.uNations];
        this.bind('uNations');
        this.bind('uFormer');
        // Without a source it is empty.
        const size = list.length && outlines ? NATIONS : 1;
        this.fill('uNations', null, gl.RG8, gl.RG, size, size);
        for (const { id, side } of outlines ? list : []) {
            // Only the part of the world where the country lies.
            const path = makePath(outlines!.nations[id], NATIONS), [left, top, right, bottom] = boundsOf(outlines!, id);
            const { canvas, pen } = makeSheet(right - left, bottom - top);
            pen.fillStyle = '#000';
            pen.fillRect(0, 0, canvas.width, canvas.height);
            pen.translate(-left, -top);
            pen.fillStyle = INKS[side];
            pen.fill(path, 'evenodd');
            gl.texSubImage2D(gl.TEXTURE_2D, 0, left, top, gl.RG, gl.UNSIGNED_BYTE, canvas);
            freeSheet(canvas);
        }
    }
    paint({ lens, light, lamp, sun, time }: MapScene, hasMoved: boolean): void {
        const { gl, ground, tidy, lighting, height } = this;
        if (gl.isContextLost() || !height) {
            return;
        }
        if (hasMoved || this.isGroundOld) {
            this.isGroundOld = false;
            this.aim(ground, lens);
            ground.setWhole('uSteps', this.steps);
            this.run(this.frames[0]);
            this.aim(tidy, lens);
            this.run(this.frames[1]);
        }
        this.aim(lighting, lens);
        const lat = toRadians(sun.lat), lon = toRadians(sun.lon);
        lighting.set('uSun', Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
        lighting.set('uLamp', lamp.x, height - lamp.y, lamp.size * height, lamp.power);
        lighting.set('uLampOn', light.lamp);
        lighting.set('uTime', time);
        lighting.set('uDim', light.dim);
        lighting.set('uClouds', light.clouds);
        lighting.set('uShade', light.shade);
        lighting.set('uGrid', light.grid);
        lighting.set('uNationsOn', light.nations);
        lighting.set('uFormerOn', light.former);
        this.run(null);
        if (this.fence) {
            gl.deleteSync(this.fence);
        }
        this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
    }
    copyTo(pen: CanvasRenderingContext2D): boolean {
        pen.drawImage(this.element, 0, 0);
        return !this.gl.isContextLost();
    }
    dispose(): void {
        const { gl, element } = this;
        element.removeEventListener('webglcontextlost', this.handleLoss);
        element.remove();
        // Not when the garbage is collected: a page gets few of them, and the match needs the memory now.
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        element.width = element.height = 0;
    }
    /** @returns After every portion how long the page may have before the next one */
    private *prepare(data: WorldData): Generator<number> {
        const { gl } = this;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        // One triangle that covers the picture.
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        this.outlines = data.outlines;
        this.heightAt = data.heightAt;
        yield* this.drawCoasts(data.outlines);
        const { height, green, lights, floor } = data.pictures;
        for (const [name, picture] of [['uHeight', height], ['uGreen', green], ['uLights', lights], ['uFloor', floor]] as const) {
            this.make(name, gl.LINEAR);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
            yield 0;
        }
        this.make('uNoise', gl.LINEAR, gl.REPEAT);
        this.fill('uNoise', makeGrain(GRAIN), gl.R8, gl.RED, GRAIN, GRAIN);
        this.make('uPaint', gl.NEAREST);
        this.fill('uPaint', paintTable(), gl.RGBA8, gl.RGBA, LIGHT_STEPS, MATERIAL_COUNT);
        // Empty until the first country shines.
        for (const name of ['uNations', 'uFormer'] as const) {
            this.make(name, gl.LINEAR);
            this.fill(name, null, gl.RG8, gl.RG, 1, 1);
        }
        for (const name of ['ground', 'tidy'] as const) {
            this.make(name, gl.NEAREST);
            this.fill(name, null, gl.RGBA8, gl.RGBA, 1, 1);
            const frame = gl.createFramebuffer()!;
            gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[name], 0);
            this.frames.push(frame);
        }
        const programs = [this.ground, this.tidy, this.lighting], parallel = gl.getExtension('KHR_parallel_shader_compile');
        while (!programs.every((program) => program.isTranslated(parallel))) {
            yield 20;
        }
        this.ground.finish(UNITS);
        this.tidy.finish({ uBase: UNITS.ground });
        this.lighting.finish({ ...UNITS, uBase: UNITS.tidy });
    }
    /** The coasts come from their outlines, and smoothed they say where the sea is shallow. */
    private *drawCoasts({ land }: Outlines): Generator<number> {
        const { gl } = this, path = makePath(land, LAND), strip = makeSheet(LAND, STRIP), small = makeSheet(SHELF, SHELF);
        this.make('uLand', gl.LINEAR);
        this.fill('uLand', null, gl.R8, gl.RED, LAND, LAND);
        for (let top = 0; top < LAND; top += STRIP) {
            strip.pen.fillStyle = '#000';
            strip.pen.fillRect(0, 0, LAND, STRIP);
            strip.pen.setTransform(1, 0, 0, 1, 0, -top);
            strip.pen.fillStyle = '#fff';
            strip.pen.fill(path, 'evenodd');
            strip.pen.resetTransform();
            this.bind('uLand');
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, gl.RED, gl.UNSIGNED_BYTE, strip.canvas);
            small.pen.drawImage(strip.canvas, 0, top / LAND * SHELF, SHELF, STRIP / LAND * SHELF);
            yield 0;
        }
        const { data } = small.pen.getImageData(0, 0, SHELF, SHELF), shelf = new Uint8Array(SHELF * SHELF);
        for (let i = 0; i < shelf.length; i++) {
            shelf[i] = data[i * 4];
        }
        freeSheet(strip.canvas);
        freeSheet(small.canvas);
        yield 0;
        // Three times five pixels: as smooth as with a real bell curve of 2.6 pixels.
        blur(shelf, SHELF, 2, 3);
        this.make('uShelf', gl.LINEAR);
        this.fill('uShelf', shelf, gl.R8, gl.RED, SHELF, SHELF);
        yield 0;
    }
    /** What all three steps have to know about the camera. */
    private aim(program: Program, lens: Lens): void {
        program.use();
        program.set('uSize', this.width, this.height);
        program.set('uAnchor', lens.anchorX, lens.anchorY);
        program.set('uEye', lens.u, lens.v);
        program.set('uScale', lens.scale);
        program.set('uFocus', lens.focus);
        program.set('uSin', lens.sin);
        program.set('uCos', lens.cos);
        program.set('uTall', lens.tall);
    }
    private run(target: WebGLFramebuffer | null): void {
        const { gl } = this;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    private make(name: Unit, filter: number, wrap: number = this.gl.CLAMP_TO_EDGE): void {
        const { gl } = this;
        this.textures[name] = gl.createTexture()!;
        this.bind(name);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        // The world goes on beyond the date line, but not beyond the poles.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    }
    private bind(name: Unit): void {
        const { gl } = this;
        gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
        gl.bindTexture(gl.TEXTURE_2D, this.textures[name]);
    }
    private fill(name: Unit, source: Uint8Array | null, inside: number, outside: number, width: number, height: number): void {
        const { gl } = this;
        this.bind(name);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, width, height, 0, outside, gl.UNSIGNED_BYTE, source);
    }
    private readonly handleLoss = (event: Event): void => {
        event.preventDefault();
        this.onLost();
    };
}
/** The part of the picture of the countries that this one covers, with a pixel to spare on every side. */
function boundsOf({ nations: shapes }: Outlines, id: LitNation['id']): [number, number, number, number] {
    let left = NATIONS, top = NATIONS, right = 0, bottom = 0;
    trace(shapes[id], (u, v) => {
        left = Math.min(left, u * NATIONS);
        right = Math.max(right, u * NATIONS);
        top = Math.min(top, v * NATIONS);
        bottom = Math.max(bottom, v * NATIONS);
    });
    return [Math.max(0, Math.floor(left) - 1), Math.max(0, Math.floor(top) - 1), Math.min(NATIONS, Math.ceil(right) + 1), Math.min(NATIONS, Math.ceil(bottom) + 1)];
}
