import { describe, expect, test } from "bun:test";
import { fitBanner, getCameoKey, isCameoViewEmpty, MAX_QUANTITY, READY_PULSE_FRAMES, readCameoView, SWEEP_STEPS, type CameoView } from "@/gui/screen/game/component/hud/CameoOverlay";
import { countDigits, quantizeCounter, readWheel, WHEEL_STEPS } from "@/gui/screen/game/component/hud/CounterPainter";
import { CreditCounter } from "@/gui/screen/game/component/hud/CreditCounter";
import { SheetCache } from "@/gui/screen/game/component/hud/SheetCache";
import { countPipSteps, stepPipCount } from "@/gui/screen/game/component/hud/SidebarPower";
import { readTabActivity, TabLamp } from "@/gui/screen/game/component/hud/TabActivity";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
import { SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { ShpFile } from "@/data/ShpFile";
const emptyView = (): CameoView => ({ status: SidebarItemStatus.Idle, sweep: 0, percent: 0, quantity: 0, pulse: 0 });
const readView = (status: SidebarItemStatus, progress = 0, quantity = 1, pulse = 0): CameoView => readCameoView({ status, progress, quantity }, pulse, emptyView());
describe("build icons", () => {
    test("only items in the works have a clock", () => {
        expect(readView(SidebarItemStatus.Started, 0.5)).toMatchObject({ sweep: SWEEP_STEPS / 2, percent: 50, quantity: 0 });
        expect(readView(SidebarItemStatus.Idle, 0.5, 0)).toMatchObject({ sweep: 0, percent: 0 });
        expect(readView(SidebarItemStatus.OnHold, 2).percent).toBe(100);
    });
    test("the badge counts from two, in the queue from one, and stops at 99+", () => {
        expect(readView(SidebarItemStatus.Started, 0, 1).quantity).toBe(0);
        expect(readView(SidebarItemStatus.Started, 0, 5).quantity).toBe(5);
        expect(readView(SidebarItemStatus.InQueue, 0, 1).quantity).toBe(1);
        expect(readView(SidebarItemStatus.InQueue, 0, 500).quantity).toBe(MAX_QUANTITY + 1);
    });
    test("equal keys only for equal pictures", () => {
        const keys = new Set<number>();
        let views = 0;
        for (const status of [0, 1, 2, 3, 4] as SidebarItemStatus[]) {
            for (let step = 0; step <= 100; step += 5) {
                for (const quantity of [0, 1, 2, 99, 100]) {
                    for (let pulse = 0; pulse < READY_PULSE_FRAMES; pulse++) {
                        const view = readView(status, step / 100, quantity, pulse);
                        keys.add(getCameoKey(view));
                        views++;
                    }
                }
            }
        }
        const pictures = new Set<string>();
        for (const status of [0, 1, 2, 3, 4] as SidebarItemStatus[]) {
            for (let step = 0; step <= 100; step += 5) {
                for (const quantity of [0, 1, 2, 99, 100]) {
                    for (let pulse = 0; pulse < READY_PULSE_FRAMES; pulse++) {
                        pictures.add(JSON.stringify(readView(status, step / 100, quantity, pulse)));
                    }
                }
            }
        }
        expect(views).toBeGreaterThan(pictures.size);
        expect(keys.size).toBe(pictures.size);
    });
    test("nothing to draw for an item that is only offered", () => {
        expect(isCameoViewEmpty(readView(SidebarItemStatus.Idle, 0, 0))).toBe(true);
        expect(isCameoViewEmpty(readView(SidebarItemStatus.InQueue, 0, 2))).toBe(false);
        expect(isCameoViewEmpty(readView(SidebarItemStatus.Ready))).toBe(false);
    });
    test("a repetition that is switched on has a sign, also while nothing is built", () => {
        const read = (repeat: RepeatState): CameoView => readCameoView({ status: SidebarItemStatus.Idle, progress: 0, quantity: 0, repeat }, 0, emptyView());
        expect([RepeatState.Impossible, RepeatState.Off, RepeatState.On, RepeatState.Waiting].map((state) => isCameoViewEmpty(read(state)))).toEqual([true, true, false, false]);
        expect(new Set([RepeatState.Off, RepeatState.On, RepeatState.Waiting].map((state) => getCameoKey(read(state)))).size).toBe(3);
    });
    test("a banner gives way to the queue badge: first its sign goes, then the text", () => {
        expect(fitBanner(60, 24, 5)).toEqual({ hasIcon: true, textWidth: 24 });
        expect(fitBanner(38, 24, 5)).toEqual({ hasIcon: false, textWidth: 24 });
        expect(fitBanner(44, 42, 5)).toEqual({ hasIcon: false, textWidth: 36 });
        expect(fitBanner(44, 48, 5)).toEqual({ hasIcon: true, textWidth: 0 });
        expect(fitBanner(44, 48, 0)).toEqual({ hasIcon: false, textWidth: 36 });
    });
});
describe("credits", () => {
    const run = (counter: CreditCounter, from: number, to: number, credits: number): void => {
        for (let now = from; now <= to; now += 50) {
            counter.update(now, credits);
        }
    };
    test("shows the first amount at once and then runs to the new one", () => {
        const counter = new CreditCounter(5000);
        counter.update(0, 5000);
        expect(counter.value).toBe(5000);
        counter.update(50, 5600);
        expect(counter.value).toBeGreaterThan(5000);
        expect(counter.value).toBeLessThan(5600);
        run(counter, 100, 3000, 5600);
        expect(counter.value).toBe(5600);
        expect(counter.direction).toBe(0);
    });
    test("never overshoots, up or down", () => {
        const counter = new CreditCounter(1000);
        for (let now = 0; now < 4000; now += 50) {
            counter.update(now, 200);
            expect(counter.value).toBeGreaterThanOrEqual(200);
            expect(counter.value).toBeLessThanOrEqual(1000);
        }
        expect(counter.value).toBe(200);
    });
    test("a jump has a colour for a moment, running costs have none", () => {
        const counter = new CreditCounter(1000);
        counter.update(0, 1000);
        counter.update(50, 990);
        expect(counter.cue).toBe("none");
        counter.update(100, 2990);
        expect(counter.cue).toBe("gain");
        counter.update(150, 1990);
        expect(counter.cue).toBe("loss");
        run(counter, 200, 1000, 1990);
        expect(counter.cue).toBe("none");
    });
    test("steps at most every 50 ms", () => {
        const counter = new CreditCounter(0);
        counter.update(0, 0);
        expect(counter.update(60, 500)).toBe(1);
        expect(counter.update(80, 500)).toBe(0);
        expect(counter.update(120, 500)).toBe(1);
    });
    test("a wheel only turns when all wheels to its right pass from 9 to 0", () => {
        expect(readWheel(1299.5, 0)).toBe(9.5);
        expect(readWheel(1299.5, 1)).toBe(9.5);
        expect(readWheel(1299.5, 2)).toBe(2.5);
        expect(readWheel(1299.5, 3)).toBe(1);
        expect(readWheel(1290.5, 1)).toBe(9);
        expect(quantizeCounter(12.3)).toBe(12.25);
        expect(WHEEL_STEPS).toBe(4);
        expect([0, 9, 10, 99, 100, 12345].map(countDigits)).toEqual([1, 1, 2, 2, 3, 5]);
    });
});
describe("power bar", () => {
    test("reaches its target pip by pip", () => {
        for (const [from, to] of [[[0, 0, 0], [12, 5, 9]], [[12, 5, 9], [3, 0, 20]], [[30, 0, 0], [0, 0, 30]], [[0, 10, 10], [25, 0, 0]]]) {
            const current = { red: from[0], yellow: from[1], green: from[2] };
            const target = { red: to[0], yellow: to[1], green: to[2] };
            let steps = 0;
            while (JSON.stringify(current) !== JSON.stringify(target) && steps < 200) {
                stepPipCount(current, target);
                expect(Math.min(current.red, current.yellow, current.green)).toBeGreaterThanOrEqual(0);
                steps++;
            }
            expect(current).toEqual(target);
        }
    });
    test("fills up in less than two seconds on every screen", () => {
        for (const pips of [1, 8, 60, 260]) {
            const current = { red: 1, yellow: 0, green: 0 };
            const target = { red: Math.ceil(pips / 2), yellow: Math.floor(pips / 4), green: Math.floor(pips / 4) };
            let updates = 0;
            for (; JSON.stringify(current) !== JSON.stringify(target) && updates < 500; updates++) {
                for (let steps = countPipSteps(current, target); steps > 0; steps--) {
                    stepPipCount(current, target);
                }
            }
            expect(current).toEqual(target);
            expect(updates * 50).toBeLessThan(2000);
        }
    });
});
describe("tab lamps", () => {
    const item = (status: SidebarItemStatus, progress = 0, type = SidebarItemTargetType.Techno) => ({ target: { type }, status, progress });
    const read = (...items: ReturnType<typeof item>[]) => readTabActivity(items, { lamp: TabLamp.Off, progress: 0 });
    test("the most urgent item decides", () => {
        expect(read().lamp).toBe(TabLamp.Off);
        expect(read(item(SidebarItemStatus.Idle)).lamp).toBe(TabLamp.Idle);
        expect(read(item(SidebarItemStatus.Started, 0.3), item(SidebarItemStatus.Idle))).toEqual({ lamp: TabLamp.Building, progress: 0.3 });
        expect(read(item(SidebarItemStatus.Started, 0.3), item(SidebarItemStatus.Ready, 1)).lamp).toBe(TabLamp.Ready);
        expect(read(item(SidebarItemStatus.OnHold, 0.6), item(SidebarItemStatus.Started, 0.2))).toEqual({ lamp: TabLamp.OnHold, progress: 0.6 });
    });
    test("a charging super weapon is no news, a ready one is", () => {
        expect(read(item(SidebarItemStatus.Started, 0.5, SidebarItemTargetType.Special))).toEqual({ lamp: TabLamp.Idle, progress: 0 });
        expect(read(item(SidebarItemStatus.Ready, 1, SidebarItemTargetType.Special)).lamp).toBe(TabLamp.Ready);
    });
});
describe("sprite sheets", () => {
    test("are kept over a rebuild of the HUD and renewed with their pictures", () => {
        const [first, second, third] = [new ShpFile(), new ShpFile(), new ShpFile()];
        const cache = new SheetCache<object>();
        const sheet = cache.get([first, second], () => ({}));
        expect(cache.get([first, second], () => ({}))).toBe(sheet);
        expect(cache.get([first], () => ({}))).not.toBe(sheet);
        const other = cache.get([first, third], () => ({}));
        expect(other).not.toBe(sheet);
        expect(cache.get([first, third], () => ({}))).toBe(other);
    });
    test("without pictures are made once as well", () => {
        const cache = new SheetCache<object>();
        expect(cache.get([], () => ({}))).toBe(cache.get([], () => ({})));
    });
});
