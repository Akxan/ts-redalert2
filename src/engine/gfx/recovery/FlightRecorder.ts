/** Frames that are remembered, and those of them that are written down in full after an accident. */
const FRAMES = 40, FULL_FRAMES = 3;
/** Seconds of which one line each is kept. */
const SECONDS = 90;
/** Fences that nobody has answered yet. More than that, and the card is asked nothing new. */
const MOST_FENCES = 60;
/** Shaders and draw calls that are named for each step. */
const NAMED = 6;
/** What was written down after the last accidents stays in the browser. */
const STORE = 'graphicsBlackBox', STORED = 5;
type Work = [calls: number, corners: number];
interface Step {
    name: string;
    calls: number;
    corners: number;
    readonly shaders: Map<number, Work>;
}
interface Frame {
    number: number;
    time: number;
    gpu?: number;
    used: number;
    readonly steps: Step[];
}
interface Fence {
    readonly sync: WebGLSync;
    readonly frame: number;
    readonly step: string;
}
type Facts = Record<string, unknown>;
type DrawCall = (...args: number[]) => void;
/**
 * Remembers what the graphics card was given to do. When the system resets the card, nobody can ask it any more what it hung on:
 * then this is written into the console, and is kept in the browser.
 *
 * Fences between the steps tell how far the card has come. Each costs a little, so there are two per frame: one at its end, and
 * one after another step every time.
 */
export class FlightRecorder {
    private readonly frames: Frame[] = Array.from({ length: FRAMES }, () => ({ number: -1, time: 0, used: 0, steps: [] }));
    private readonly seconds: string[] = [];
    private readonly fences: Fence[] = [];
    private readonly sources = new Map<string, () => Facts>();
    private readonly shaders = new Map<WebGLProgram, number>();
    private readonly shaderNames: string[] = [];
    private readonly signatures = new WeakMap<WebGLShader, string>();
    /** Somebody else who wants to know what is drawn from now on. */
    onStep?: (name: string) => void;
    private gl?: WebGL2RenderingContext;
    private count = 0;
    private shader = 0;
    private frame?: Frame;
    /** What the effects draw while they are updated, before the frame itself. */
    private updates = createStep('updates');
    private step: Step = this.updates;
    private reached = 'nothing';
    private reachedAt = 0;
    private second = 0;
    private sum = { frames: 0, calls: 0, corners: 0, longest: 0, last: 0 };
    constructor(private readonly now: () => number = () => performance.now()) { }
    /** Listens to everything that this context is told from now on. */
    watch(gl: WebGL2RenderingContext): void {
        if (typeof gl.fenceSync !== 'function' || typeof gl.useProgram !== 'function') {
            return;
        }
        this.gl = gl;
        this.fences.length = 0;
        this.shaders.clear();
        this.shaderNames.length = 0;
        const shaderSource = gl.shaderSource.bind(gl), attachShader = gl.attachShader.bind(gl), useProgram = gl.useProgram.bind(gl);
        const parts = new WeakMap<WebGLProgram, string>();
        gl.shaderSource = (shader, source) => {
            this.signatures.set(shader, sign(source));
            shaderSource(shader, source);
        };
        gl.attachShader = (program, shader) => {
            parts.set(program, `${parts.get(program) ?? ''}${this.signatures.get(shader) ?? ''}|`);
            attachShader(program, shader);
        };
        gl.useProgram = (program) => {
            if (program) {
                let index = this.shaders.get(program);
                if (index === undefined) {
                    index = this.shaderNames.push(parts.get(program) ?? '?') - 1;
                    this.shaders.set(program, index);
                }
                this.shader = index;
            }
            useProgram(program);
        };
        const listen = (name: 'drawArrays' | 'drawElements' | 'drawArraysInstanced' | 'drawElementsInstanced', corners: number, copies: number): void => {
            const draw = (gl[name] as DrawCall).bind(gl);
            (gl as unknown as Record<string, DrawCall>)[name] = (...args) => {
                this.note(args[corners] * (copies ? args[copies] : 1));
                draw(...args);
            };
        };
        listen('drawArrays', 2, 0);
        listen('drawElements', 1, 0);
        listen('drawArraysInstanced', 2, 3);
        listen('drawElementsInstanced', 1, 4);
    }
    /**
     * @param facts Is asked when something has gone wrong
     * @returns Forgets it: the recorder outlives every match, and would keep whatever `facts` knows
     */
    describe(name: string, facts: () => Facts): () => void {
        this.sources.set(name, facts);
        return () => {
            if (this.sources.get(name) === facts) {
                this.sources.delete(name);
            }
        };
    }
    /** @param gpu Milliseconds that the card needs per frame at the moment */
    begin(gpu?: number): void {
        const time = this.now(), number = this.count++, frame = this.frames[number % FRAMES];
        frame.number = number;
        frame.time = time;
        frame.gpu = gpu;
        [frame.steps[0], this.updates] = [this.updates, frame.steps[0] ?? createStep('updates')];
        frame.used = 1;
        this.frame = frame;
        this.collect();
        this.enter('begin');
    }
    /** What is drawn from now on belongs to this step. Only between two targets: a fence inside of one would cost much. */
    enter(name: string): void {
        const { frame } = this;
        if (!frame) {
            return;
        }
        if (frame.number % 8 === frame.used) {
            this.raise(this.step.name);
        }
        this.step = clear(frame.steps[frame.used++] ??= createStep(name), name);
        this.onStep?.(name);
    }
    /** A part of a step that has no fence of its own because it goes on in the same target. */
    mark(name: string): void {
        this.onStep?.(name);
    }
    end(): void {
        const { frame } = this;
        if (!frame) {
            return;
        }
        this.raise('end');
        this.frame = undefined;
        this.step = clear(this.updates, 'updates');
        this.keepSecond(frame);
    }
    /**
     * The card is gone.
     * @returns What was written down
     */
    report(why: string): string {
        const now = this.now(), last = this.count - 1, round = (value?: number) => value === undefined ? undefined : Math.round(value * 10) / 10;
        const frames: unknown[] = [], named = new Set<number>();
        for (let number = Math.max(0, last - FRAMES + 1); number <= last; number++) {
            const { time, gpu, used, steps } = this.frames[number % FRAMES], drawn = steps.slice(0, used), isFull = number > last - FULL_FRAMES;
            frames.push([number, Math.round(time - now), round(gpu), ...drawn.map(({ name, calls, corners, shaders }) => {
                const most = isFull ? [...shaders].sort(([, a], [, b]) => b[1] - a[1]).slice(0, NAMED) : [];
                most.forEach(([shader]) => named.add(shader));
                return [name, calls, corners, ...most.map(([shader, work]) => [shader, ...work])];
            })]);
        }
        const facts: Facts = {};
        for (const [name, ask] of this.sources) {
            try {
                facts[name] = ask();
            }
            catch (error) {
                facts[name] = String(error);
            }
        }
        const text = JSON.stringify({
            why, at: new Date().toISOString(), reached: this.reached, reachedAgo: Math.round(now - this.reachedAt),
            open: this.fences.slice(0, 12).map(({ frame, step }) => `${frame} ${step}`), facts, seconds: this.seconds, frames,
            shaders: Object.fromEntries([...named].map((shader) => [shader, this.shaderNames[shader]])),
        });
        this.fences.length = 0;
        this.keep(text);
        return text;
    }
    private note(corners: number): void {
        const { step, shader } = this;
        step.calls++;
        step.corners += corners;
        const work = step.shaders.get(shader);
        if (work) {
            work[0]++;
            work[1] += corners;
        }
        else {
            step.shaders.set(shader, [1, corners]);
        }
    }
    private raise(step: string): void {
        const { gl, fences } = this;
        if (gl && fences.length < MOST_FENCES) {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (sync) {
                fences.push({ sync, frame: this.count - 1, step });
            }
        }
    }
    /** Which fences has the card passed since the last frame? */
    private collect(): void {
        const { gl, fences } = this;
        while (gl && fences.length && gl.getSyncParameter(fences[0].sync, gl.SYNC_STATUS) === gl.SIGNALED) {
            const { sync, frame, step } = fences.shift()!;
            gl.deleteSync(sync);
            this.reached = `${frame} ${step}`;
            this.reachedAt = this.now();
        }
    }
    private keepSecond({ time, gpu, used, steps }: Frame): void {
        const { sum } = this;
        sum.frames++;
        sum.longest = Math.max(sum.longest, sum.last ? time - sum.last : 0);
        sum.last = time;
        for (let i = 0; i < used; i++) {
            sum.calls += steps[i].calls;
            sum.corners += steps[i].corners;
        }
        const second = Math.floor(time / 1000);
        if (second !== this.second) {
            this.second = second;
            this.seconds.push([second, sum.frames, Math.round(sum.longest), gpu?.toFixed(1), Math.round(sum.calls / sum.frames), Math.round(sum.corners / sum.frames / 1000)].join(' '));
            if (this.seconds.length > SECONDS) {
                this.seconds.shift();
            }
            sum.frames = sum.calls = sum.corners = sum.longest = 0;
        }
    }
    private keep(text: string): void {
        try {
            const old: string[] = JSON.parse(localStorage.getItem(STORE) ?? '[]');
            localStorage.setItem(STORE, JSON.stringify([...old, text].slice(-STORED)));
        }
        catch {
            // The console has it as well.
        }
    }
}
function createStep(name: string): Step {
    return { name, calls: 0, corners: 0, shaders: new Map() };
}
function clear(step: Step, name: string): Step {
    step.name = name;
    step.calls = step.corners = 0;
    step.shaders.clear();
    return step;
}
/** A short name for a shader: what it is told from outside, apart from what Three.js gives to all of them. */
function sign(source: string): string {
    const names = [...source.matchAll(/^\s*uniform\s+(?:highp |mediump |lowp )?\w+\s+(u[A-Z]\w*)/gm)].map(([, name]) => name);
    return names.length ? [...new Set(names)].slice(0, 7).join() : /#define SHADER_NAME (\w+)/.exec(source)?.[1] ?? '';
}
let instance: FlightRecorder | undefined;
export function getFlightRecorder(): FlightRecorder {
    return instance ??= new FlightRecorder();
}
