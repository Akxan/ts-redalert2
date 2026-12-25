import type { MatchReport, Sample } from './reportTypes';
/** What keeps a match from running more smoothly. */
export enum Brake {
    /** Nothing does. */
    None = 'none',
    /** Fewer pictures on purpose, because of the options or because the machine is too slow for all of them. */
    Limit = 'limit',
    Card = 'card',
    /** The main thread, with what is seen. */
    Picture = 'picture',
    /** The main thread, with the rules of the match. */
    Turns = 'turns',
    /** The machine has time left: the browser or another program is slow. */
    Others = 'others'
}
export interface Summary {
    readonly seconds: number;
    readonly fps: number;
    /** Pictures per second in the worst ten seconds. */
    readonly worst: number;
    /** Milliseconds within which nineteen of twenty pictures come. */
    readonly p95: number;
    readonly longest: number;
    readonly turns: number;
    readonly draw: number;
    readonly gpu?: number;
    readonly losses: number;
    readonly brake: Brake;
}
/** Smooth enough that nobody looks for a reason, in pictures per second. */
const SMOOTH = 55;
/** Share of the time between two pictures from which a part counts as the reason. */
const BUSY = 0.62;
/** Of the last matches, without the first ten seconds, in which everything is still on its way to the graphics card. */
export function summarize({ samples }: Pick<MatchReport, 'samples'>): Summary | undefined {
    const counted = samples.length > 2 ? samples.slice(1) : samples;
    if (!counted.length) {
        return undefined;
    }
    const mean = (read: (sample: Sample) => number | undefined): number | undefined => {
        const values = counted.map(read).filter((value) => value !== undefined);
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;
    };
    const numbers = {
        seconds: samples[samples.length - 1].at, fps: mean(({ fps }) => fps)!, worst: Math.min(...counted.map(({ fps }) => fps)),
        p95: mean(({ p95 }) => p95)!, longest: Math.max(...counted.map(({ most }) => most)),
        turns: mean(({ turns }) => turns)!, draw: mean(({ draw }) => draw)!, gpu: mean(({ gpu }) => gpu),
        losses: samples.reduce((sum, { lost }) => sum + (lost ?? 0), 0),
    };
    return { ...numbers, brake: findBrake(counted, numbers) };
}
function findBrake(samples: readonly Sample[], { fps, turns, draw, gpu = 0 }: Omit<Summary, 'brake'>): Brake {
    if (samples.filter(({ isHalved }) => isHalved).length * 2 > samples.length) {
        return Brake.Limit;
    }
    if (fps >= SMOOTH) {
        return Brake.None;
    }
    const gap = 1000 / fps, thread = turns + draw;
    if (gpu > BUSY * gap && gpu > thread) {
        return Brake.Card;
    }
    if (thread > BUSY * gap) {
        return draw > turns ? Brake.Picture : Brake.Turns;
    }
    return Brake.Others;
}
/** A match as plain text, for whoever wants to help. There are no names of players in it. */
export function writeReport(report: MatchReport): string {
    const { at, map, players, device, samples } = report, last = samples[samples.length - 1], summary = summarize(report), column = (value: unknown, width: number) => String(value ?? '-').padStart(width);
    const rows = samples.map((sample) => [
        [sample.at, 5], [sample.fps, 6], [sample.mid, 6], [sample.p95, 6], [sample.most, 7], [sample.turns, 6], [sample.draw, 6], [sample.gpu, 6],
        [sample.level + (sample.isHalved ? '/2' : ''), 9], [sample.load, 5], [sample.picture?.join('x'), 10], [sample.canvas.join('x'), 10], [sample.calls, 6], [sample.things, 6], [sample.particles, 6],
        [sample.heap, 5], [sample.lost, 4],
    ].map(([value, width]) => column(value, width as number)).join(' '));
    const steps = last?.steps ?? {};
    return [
        `Red Alert 2 in the browser, how a match ran. ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC, map "${map}", ${players} players`,
        `Graphics: ${device.gpu || 'hidden'}`,
        `Processor: ${device.cores ?? '?'} threads, memory: ${device.memory ?? '?'} GB, screen: ${device.screen.join('x')} @${device.ratio}, ${last?.screen ?? '?'} Hz`,
        `Browser: ${device.browser}`,
        summary ? `Average ${summary.fps.toFixed(0)} fps, worst ${summary.worst.toFixed(0)}, 95 % within ${summary.p95.toFixed(1)} ms, longest ${summary.longest.toFixed(0)} ms, limited by: ${summary.brake}` : 'Too short',
        '',
        [['s', 5], ['fps', 6], ['mid', 6], ['p95', 6], ['most', 7], ['turns', 6], ['draw', 6], ['card', 6], ['level', 9], ['load', 5], ['picture', 10], ['canvas', 10], ['calls', 6], ['things', 6], ['parts', 6], ['MB', 5], ['lost', 4]].map(([name, width]) => column(name, width as number)).join(' '),
        ...rows,
        '',
        `Graphics card per step in ms: ${Object.entries(steps).sort(([, a], [, b]) => b - a).map(([name, time]) => `${name} ${time}`).join(', ') || 'the browser does not tell'}`,
    ].join('\n');
}
