const TIME_ELAPSED = 0x88bf;
const DISJOINT = 0x8fbb;
/** Not every frame is measured: a question costs a little, too. In one of these frames it is about the whole of it, in another one about a single step. */
const EVERY = 4, STEP_TURN = 2;
/** Answers come a few frames later. More open questions than this mean that nobody answers. */
const MOST_WAITING = 6;
/** Share of a new answer in the result, and of one that is quite different: then something else is drawn. */
const TRUST = 0.35, TRUST_NEW = 0.7, IS_NEW = 0.35;
/** Milliseconds without a question after something new is drawn: all its pictures and shaders go to the card then, and that is work enough. */
const REST = 5000;
interface Question {
    readonly query: WebGLQuery;
    /** Of the whole frame if it has no name. */
    readonly step?: string;
}
function blend(old: number | undefined, time: number): number {
    return old === undefined ? time : old + (time - old) * (Math.abs(time - old) > IS_NEW * old ? TRUST_NEW : TRUST);
}
/**
 * How long the graphics card works on a frame. The time between two frames does not tell: it is also long when the
 * processor, the browser or another program is slow. Only some browsers answer this.
 */
export class GpuClock {
    private readonly isAsked: boolean;
    private readonly waiting: Question[] = [];
    private readonly free: WebGLQuery[] = [];
    private open?: Question;
    private wanted?: string;
    /** Every step that was ever drawn, and whose turn it is. */
    private readonly names: string[] = [];
    private turn = 0;
    /** Milliseconds of the graphics card for each step of a frame. Empty if the browser does not tell. */
    readonly steps = new Map<string, number>();
    private frame = 0;
    private smoothed?: number;
    private restsUntil = 0;
    /** @param now Tells the time in milliseconds */
    constructor(private readonly gl: WebGL2RenderingContext, private readonly now: () => number = () => performance.now()) {
        this.isAsked = 'createQuery' in gl && !!gl.getExtension('EXT_disjoint_timer_query_webgl2');
        this.rest();
    }
    /** Milliseconds per frame, undefined if the browser does not tell. */
    get time(): number | undefined {
        return this.smoothed;
    }
    /** Something else is drawn from now on: forgets what it knew and leaves the card alone for a while. */
    rest(): void {
        this.restsUntil = this.now() + REST;
        this.smoothed = undefined;
        this.steps.clear();
        this.names.length = 0;
        this.free.push(...this.waiting.splice(0).map(({ query }) => query));
    }
    begin(): void {
        this.wanted = undefined;
        if (!this.isAsked || this.now() < this.restsUntil) {
            return;
        }
        this.collect();
        const turn = this.frame++ % EVERY;
        if (this.waiting.length >= MOST_WAITING) {
            return;
        }
        if (!turn) {
            this.ask();
        }
        else if (turn === STEP_TURN && this.names.length) {
            this.wanted = this.names[this.turn++ % this.names.length];
        }
    }
    /** What is drawn from now on is this step of the frame. */
    mark(step: string): void {
        if (!this.isAsked || this.open?.step === step || this.restsUntil > this.now()) {
            return;
        }
        if (this.open?.step) {
            this.end();
        }
        if (!this.names.includes(step)) {
            this.names.push(step);
        }
        if (step === this.wanted) {
            this.wanted = undefined;
            this.ask(step);
        }
    }
    private ask(step?: string): void {
        const query = this.free.pop() ?? this.gl.createQuery();
        if (query) {
            this.open = { query, step };
            this.gl.beginQuery(TIME_ELAPSED, query);
        }
    }
    end(): void {
        if (this.open) {
            this.gl.endQuery(TIME_ELAPSED);
            this.waiting.push(this.open);
            this.open = undefined;
        }
    }
    private collect(): void {
        const { gl, waiting, free } = this;
        while (waiting.length && gl.getQueryParameter(waiting[0].query, gl.QUERY_RESULT_AVAILABLE)) {
            const { query, step } = waiting.shift()!;
            const isDisjoint = gl.getParameter(DISJOINT);
            const time = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
            free.push(query);
            // Zero is what some drivers say instead of nothing.
            if (isDisjoint || !(time > 0)) {
                continue;
            }
            if (step) {
                this.steps.set(step, blend(this.steps.get(step), time));
            }
            else {
                this.smoothed = blend(this.smoothed, time);
            }
        }
    }
}
