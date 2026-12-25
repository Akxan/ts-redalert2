import { getDeviceFacts } from '../quality/DeviceProbe';
import { HomeLog } from './homeLog';
import { ReportStore } from './ReportStore';
import type { MatchReport, Sample } from './reportTypes';
/** What a match tells about itself once every ten seconds. */
export interface MatchSource {
    readonly map: string;
    readonly players: number;
    /** Things in the match, the player sees only a part of them. */
    countObjects(): number;
    countParticles(): number;
    getDrawCalls(): number;
    /** Milliseconds of the graphics card per frame, undefined if the browser does not tell. */
    getGpuTime(): number | undefined;
    getStepTimes(): ReadonlyMap<string, number>;
    getPicture(): { level: string; load: number; canvas: readonly [number, number]; picture?: readonly [number, number]; isHalved: boolean };
    /** How often the graphics card has given up since the page was opened. */
    countLosses(): number;
    /** Milliseconds between two pictures of the screen. */
    getScreenGap(): number | undefined;
}
/** Milliseconds that are told as one line. */
const SPAN = 10000;
/** More frames than any screen shows in that time. */
const MOST_FRAMES = 2600;
/** Lines of a match. A longer one keeps the worse one of every two older lines, so that it always fits. */
const MOST_SAMPLES = 96;
/** Lines between two times that everything is written down. */
const SAVE_EVERY = 3;
const round = (value: number, digits = 1): number => Math.round(value * 10 ** digits) / 10 ** digits;
/**
 * Writes down how smoothly every match runs. It costs a number per frame and a sort of them every ten seconds. The last matches stay
 * in the browser, see `ReportStore`. Nothing of it goes to anybody but a computer of the same household that serves the game, see `HomeLog`.
 */
export class MatchRecorder {
    private readonly gaps = new Float32Array(MOST_FRAMES);
    private frames = 0;
    private spent = 0;
    private last?: number;
    private turns = 0;
    private drawing = 0;
    private losses = 0;
    private source?: MatchSource;
    private report?: MatchReport;
    private begun = 0;
    constructor(private readonly store = new ReportStore(), private readonly home = new HomeLog(), private readonly now: () => number = () => performance.now()) { }
    /** The match that is played right now. */
    get current(): MatchReport | undefined {
        return this.report;
    }
    begin(source: MatchSource): void {
        this.end();
        this.source = source;
        const { gpu, cores, memoryGb } = getDeviceFacts(), { map, players } = source;
        this.report = {
            at: Date.now(), map, players, samples: [],
            device: { gpu, cores, memory: memoryGb, browser: globalThis.navigator?.userAgent ?? '', screen: [globalThis.screen?.width ?? 0, globalThis.screen?.height ?? 0], ratio: globalThis.devicePixelRatio ?? 1 },
        };
        this.begun = this.now();
        this.losses = source.countLosses();
        this.rest();
        this.home.tell(0, 'device', { ...this.report.device, browser: undefined, map, players });
        globalThis.addEventListener?.('pagehide', this.save);
    }
    end(): void {
        if (this.report) {
            globalThis.removeEventListener?.('pagehide', this.save);
            this.save();
            this.home.flush();
        }
        this.source = this.report = undefined;
    }
    /** Nobody has seen the match since the last frame. */
    rest(): void {
        this.last = undefined;
        this.frames = this.spent = this.turns = this.drawing = 0;
    }
    /** Once per drawn frame of a match. */
    addFrame({ timestamp, simulationMs, visualMs }: { readonly timestamp: number; readonly simulationMs: number; readonly visualMs: number }): void {
        const gap = timestamp - (this.last ?? timestamp);
        this.last = timestamp;
        if (!this.source || !(gap > 0) || this.frames >= MOST_FRAMES) {
            return;
        }
        this.gaps[this.frames++] = gap;
        this.spent += gap;
        this.turns += simulationMs;
        this.drawing += visualMs;
        if (this.spent >= SPAN) {
            try {
                this.close(this.source);
            }
            catch (error) {
                // Nobody's match ends because of a report.
                console.warn('The report of this match ends here', error);
                this.source = undefined;
            }
        }
    }
    private close(source: MatchSource): void {
        const { frames, spent, report } = this, sorted = this.gaps.subarray(0, frames).sort(), at = (share: number) => round(sorted[Math.min(frames - 1, Math.floor(frames * share))]);
        const { level, load, canvas, picture, isHalved } = source.getPicture(), gpu = source.getGpuTime(), losses = source.countLosses(), screen = source.getScreenGap();
        const heap = (globalThis.performance as { memory?: { usedJSHeapSize: number } } | undefined)?.memory?.usedJSHeapSize;
        const sample: Sample = {
            at: Math.round((this.now() - this.begun) / 1000), fps: round(1000 * frames / spent), mid: at(0.5), p95: at(0.95), most: round(sorted[frames - 1]),
            turns: round(this.turns / frames, 2), draw: round(this.drawing / frames, 2), gpu: gpu === undefined ? undefined : round(gpu), steps: {},
            level, load: round(load, 2), canvas: [...canvas], picture: picture && [...picture], calls: source.getDrawCalls(), things: source.countObjects(), particles: source.countParticles(),
            screen: screen === undefined ? undefined : round(1000 / screen, 0), isHalved: isHalved || undefined, lost: losses - this.losses || undefined, heap: heap === undefined ? undefined : Math.round(heap / 1e6),
        };
        for (const [name, time] of source.getStepTimes()) {
            sample.steps[name] = round(time, 2);
        }
        this.losses = losses;
        this.frames = this.spent = this.turns = this.drawing = 0;
        const { samples } = report!;
        samples.push(sample);
        if (samples.length > MOST_SAMPLES) {
            samples.splice(0, samples.length, ...thinOut(samples));
        }
        if (samples.length % SAVE_EVERY === 1) {
            this.save();
        }
        this.home.tell(sample.at, `${sample.fps.toFixed(0)} fps, median ${sample.mid} p95 ${sample.p95} most ${sample.most} ms |`, { ...sample, steps: undefined, at: undefined, fps: undefined, mid: undefined, p95: undefined, most: undefined });
        if (Object.keys(sample.steps).length) {
            this.home.tell(sample.at, 'card', sample.steps);
        }
        this.home.flush();
    }
    private readonly save = (): void => {
        if (this.report?.samples.length) {
            this.store.keep(this.report);
        }
    };
}
/** The worse one of every two neighbours, only the last ones stay as they are. */
function thinOut(samples: readonly Sample[]): Sample[] {
    const old = samples.length >> 1 & ~1, kept = samples.slice(old);
    for (let i = old - 2; i >= 0; i -= 2) {
        kept.unshift(samples[i].fps < samples[i + 1].fps ? samples[i] : samples[i + 1]);
    }
    return kept;
}
let recorder: MatchRecorder | undefined;
export function getMatchRecorder(): MatchRecorder {
    return (recorder ??= new MatchRecorder());
}
