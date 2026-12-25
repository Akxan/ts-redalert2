import { describe, expect, test } from 'bun:test';
import { FramePacer } from '@/engine/gfx/FramePacer';
import { ScreenRate } from '@/engine/gfx/ScreenRate';
import { HomeLog, isHomeAddress } from '@/performance/report/homeLog';
import { Brake, summarize, writeReport } from '@/performance/report/judgeReport';
import { MatchRecorder, type MatchSource } from '@/performance/report/MatchRecorder';
import { ReportStore } from '@/performance/report/ReportStore';

const createMemory = () => {
    const kept = new Map<string, string>();
    return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
};
const source = (changes: Partial<MatchSource> = {}): MatchSource => ({
    map: 'Little Big Lake', players: 4, countObjects: () => 812, countParticles: () => 340, getDrawCalls: () => 320, getGpuTime: () => 9.4,
    getStepTimes: () => new Map([['land', 4.2], ['effects', 2.1]]), countLosses: () => 0, getScreenGap: () => 1000 / 60,
    getPicture: () => ({ level: 'Low', load: 0.8, canvas: [1920, 1080], picture: [960, 540], isHalved: false }), ...changes,
});
/** A match with frames of the same length, or of alternating ones. */
function play(recorder: MatchRecorder, clock: { now: number }, seconds: number, ...gaps: number[]): void {
    for (const end = clock.now + seconds * 1000, i = { at: 0 }; clock.now < end; i.at++) {
        clock.now += gaps[i.at % gaps.length];
        recorder.addFrame({ timestamp: clock.now, simulationMs: 2, visualMs: 5 });
    }
}
const createRecorder = (hostname = '192.168.1.20') => {
    const memory = createMemory(), clock = { now: 5000 }, sent: { path: string; body: string }[] = [];
    const store = new ReportStore(memory), home = new HomeLog(hostname, (async (path: string, { body }: { body: string }) => { sent.push({ path, body }); return { ok: true }; }) as never);
    return { memory, clock, sent, store, recorder: new MatchRecorder(store, home, () => clock.now) };
};

describe('report of a match', () => {
    test('one line for every ten seconds, with what a player would call stutter', () => {
        const { recorder, clock, store } = createRecorder();
        recorder.begin(source());
        play(recorder, clock, 31, ...Array(19).fill(1000 / 60), 1000 / 30);
        const { samples } = recorder.current!;
        expect(samples.length).toBe(3);
        expect(samples[0].mid).toBeCloseTo(16.7, 1);
        expect(samples[0].most).toBeCloseTo(33.3, 1);
        expect(samples[0].fps).toBeCloseTo(57.1, 0);
        expect(samples[0].steps).toEqual({ land: 4.2, effects: 2.1 });
        recorder.end();
        expect(store.load()[0].samples.length).toBe(3);
        expect(writeReport(store.load()[0])).toContain('Little Big Lake');
    });

    test('a page that nobody has looked at is no standstill, a match that stood still is', () => {
        const { recorder, clock } = createRecorder();
        recorder.begin(source());
        play(recorder, clock, 5, 16);
        recorder.rest();
        clock.now += 60000;
        play(recorder, clock, 6, 16);
        expect(recorder.current!.samples.length).toBe(0);
        clock.now += 4000;
        play(recorder, clock, 6, 16);
        expect(recorder.current!.samples[0].most).toBeGreaterThan(3900);
    });

    test('a long match keeps its worst moments and stays small', () => {
        const { recorder, clock, memory } = createRecorder();
        recorder.begin(source());
        play(recorder, clock, 100, 16);
        play(recorder, clock, 10.1, 100);
        play(recorder, clock, 4000, 16);
        const { samples } = recorder.current!;
        expect(samples.length).toBeLessThanOrEqual(96);
        expect(Math.min(...samples.map(({ fps }) => fps))).toBeLessThan(15);
        expect(samples.every(({ at }, i) => !i || at > samples[i - 1].at)).toBe(true);
        recorder.end();
        expect([...memory.kept.values()].reduce((sum, { length }) => sum + length, 0)).toBeLessThan(60000);
    });

    test('five matches are remembered, the newest first', () => {
        const store = new ReportStore(createMemory()), report = (at: number) => ({ at, map: `Map ${at}`, players: 2, device: { gpu: '', browser: '', screen: [1, 1], ratio: 1 }, samples: [] });
        for (let at = 1; at <= 8; at++) {
            store.keep(report(at));
        }
        store.keep({ ...report(6), map: 'Again' });
        expect(store.load().map(({ map }) => map)).toEqual(['Map 8', 'Map 7', 'Again', 'Map 5', 'Map 4']);
        store.clear();
        expect(store.load()).toEqual([]);
    });

    test('a broken source ends the report and not the match', () => {
        const { recorder, clock } = createRecorder(), warn = console.warn;
        console.warn = () => undefined;
        recorder.begin(source({ countObjects: () => { throw new Error('gone'); } }));
        expect(() => play(recorder, clock, 30, 16)).not.toThrow();
        console.warn = warn;
    });

    test('says what keeps a match from running better', () => {
        const judge = (changes: Partial<MatchSource>, gap: number, simulationMs: number, visualMs: number) => {
            const { recorder, clock } = createRecorder('');
            recorder.begin(source(changes));
            for (let i = 0; i < 45000 / gap; i++) {
                recorder.addFrame({ timestamp: clock.now += gap, simulationMs, visualMs });
            }
            return summarize(recorder.current!)!.brake;
        };
        expect(judge({}, 16, 2, 5)).toBe(Brake.None);
        expect(judge({ getGpuTime: () => 31 }, 33, 2, 5)).toBe(Brake.Card);
        expect(judge({}, 33, 4, 26)).toBe(Brake.Picture);
        expect(judge({}, 33, 24, 6)).toBe(Brake.Turns);
        expect(judge({}, 33, 2, 5)).toBe(Brake.Others);
    });
});

describe('who hears about it', () => {
    test('only addresses of a home', () => {
        for (const name of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.178.31', '172.16.0.1', '172.31.255.1', '[::1]', '[fd12:3456::1]', '[fe80::1]']) {
            expect([name, isHomeAddress(name)]).toEqual([name, true]);
        }
        for (const name of ['', 'example.com', '8.8.8.8', '172.32.0.1', '192.169.0.1', '11.0.0.1', '10.evil.com', '192.168.1.1.evil.com', 'localhost.evil.com', '999.168.1.1', '[2001:db8::1]', 'fd00.example.com']) {
            expect([name, isHomeAddress(name)]).toEqual([name, false]);
        }
    });

    test('a page from the internet sends nothing, one from the household tells it in short lines', () => {
        for (const [hostname, isTold] of [['game.example.com', false], ['192.168.178.31', true]] as const) {
            const { recorder, clock, sent } = createRecorder(hostname);
            recorder.begin(source());
            play(recorder, clock, 21, 16);
            recorder.end();
            expect(sent.length > 0).toBe(isTold);
            for (const { path, body } of sent) {
                expect(path).toBe('/lan-log');
                body.split('\n').forEach((line) => {
                    expect(line).toMatch(/^\d+s FRAMES /);
                    expect(line.length).toBeLessThanOrEqual(600);
                });
            }
        }
    });

    test('a computer that does not listen is not bothered for long', async () => {
        let asked = 0;
        const home = new HomeLog('localhost', (async () => { asked++; return { ok: false }; }) as never);
        for (let i = 0; i < 20; i++) {
            home.tell(i, 'x', {});
            home.flush();
            await Promise.resolve();
            await Promise.resolve();
        }
        expect(asked).toBeLessThanOrEqual(3);
    });
});

describe('FramePacer', () => {
    const count = (rate: number, frameGoal: number): number => {
        const screen = new ScreenRate(), pacer = new FramePacer(screen, { frameGoal });
        let now = 0, shown = 0;
        for (let i = 0; i < rate * 4; i++) {
            now += 1000 / rate;
            screen.addFrame(now, false);
            shown += Number(pacer.take(now) && i >= rate * 2);
        }
        return Math.round(shown / 2);
    };
    test('shows an even share of the pictures of the screen', () => {
        const rates = (fps: number) => [60, 75, 120, 144, 240].map((rate) => count(rate, 1000 / fps));
        expect([60, 120, 144, 240].map((rate) => count(rate, 1000 / 30))).toEqual([30, 30, 29, 30]);
        expect(rates(60)).toEqual([60, 75, 60, 72, 60]);
        expect(rates(120)).toEqual([60, 75, 120, 144, 120]);
        expect(count(240, 0)).toBe(240);
    });
    test('a late frame is shown at once', () => {
        const screen = new ScreenRate(), pacer = new FramePacer(screen, { frameGoal: 1000 / 30 });
        expect(pacer.take(1000)).toBe(true);
        expect(pacer.take(1016.7)).toBe(false);
        expect(pacer.take(1090)).toBe(true);
        expect(pacer.take(20)).toBe(true);
    });
});
