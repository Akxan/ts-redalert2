const TIME_ELAPSED = 0x88bf;
const DISJOINT = 0x8fbb;
/** Not every frame is measured: a question costs a little, too. */
const EVERY = 4;
/** Answers come a few frames later. More open questions than this mean that nobody answers. */
const MOST_WAITING = 6;
/** Share of a new answer in the result. */
const TRUST = 0.35;
/** Milliseconds without a question after something new is drawn: all its pictures and shaders go to the card then, and that is work enough. */
const REST = 5000;
/**
 * How long the graphics card works on a frame. The time between two frames does not tell: it is also long when the
 * processor, the browser or another program is slow. Only some browsers answer this.
 */
export class GpuClock {
    private readonly isAsked: boolean;
    private readonly waiting: WebGLQuery[] = [];
    private readonly free: WebGLQuery[] = [];
    private open?: WebGLQuery;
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
        this.free.push(...this.waiting.splice(0));
    }
    begin(): void {
        if (!this.isAsked || this.now() < this.restsUntil) {
            return;
        }
        this.collect();
        if (this.frame++ % EVERY || this.waiting.length >= MOST_WAITING) {
            return;
        }
        const query = this.free.pop() ?? this.gl.createQuery();
        if (query) {
            this.open = query;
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
        while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
            const query = waiting.shift()!;
            const isDisjoint = gl.getParameter(DISJOINT);
            const time = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
            free.push(query);
            // Zero is what some drivers say instead of nothing.
            if (!isDisjoint && time > 0) {
                this.smoothed = this.smoothed === undefined ? time : this.smoothed + (time - this.smoothed) * TRUST;
            }
        }
    }
}
