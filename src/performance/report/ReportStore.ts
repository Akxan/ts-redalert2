import type { MatchReport } from './reportTypes';
interface Memory {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
/** Matches that are remembered. Each has a place of its own, so that saving the one of now does not write all of them again. */
const PLACES = 5;
const KEY = '_r_perf_report_';
/** Keeps how the last matches ran, in this browser only. */
export class ReportStore {
    /** @param memory Missing where the browser allows none */
    constructor(private readonly memory: Memory | undefined = findMemory()) { }
    /** Newest first. */
    load(): MatchReport[] {
        return this.read().filter((report) => !!report).sort((a, b) => b!.at - a!.at) as MatchReport[];
    }
    /** Writes it over what was written of the same match before, or over the oldest one. */
    keep(report: MatchReport): void {
        const all = this.read(), own = all.findIndex((other) => other?.at === report.at), free = all.indexOf(undefined);
        const oldest = all.reduce((best, other, i) => (other?.at ?? 0) < (all[best]?.at ?? 0) ? i : best, 0);
        try {
            this.memory?.setItem(KEY + (own >= 0 ? own : free >= 0 ? free : oldest), JSON.stringify(report));
        }
        catch {
            // The memory is full or closed. A report is not worth a word about it.
        }
    }
    clear(): void {
        for (let place = 0; place < PLACES; place++) {
            try {
                this.memory?.removeItem(KEY + place);
            }
            catch {
                // Nothing was kept then.
            }
        }
    }
    private read(): (MatchReport | undefined)[] {
        return Array.from({ length: PLACES }, (_, place) => {
            try {
                const report = JSON.parse(this.memory?.getItem(KEY + place) ?? 'null');
                return typeof report?.at === 'number' && Array.isArray(report.samples) && report.device ? report as MatchReport : undefined;
            }
            catch {
                return undefined;
            }
        });
    }
}
function findMemory(): Memory | undefined {
    try {
        return globalThis.localStorage;
    }
    catch {
        return undefined;
    }
}
