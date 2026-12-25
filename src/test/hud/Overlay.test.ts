import { describe, expect, test } from "bun:test";
import { getTypingProgress, stepTowards } from "@/gui/screen/game/component/hud/MessageRow";
import { getCountryTitle, getPlayerTitle } from "@/gui/screen/game/component/hud/PlayerStatsCard";
import { getTimerUrgency, TimerUrgency } from "@/gui/screen/game/component/hud/TimerPanel";
import { getWindStep } from "@/gui/screen/game/component/hud/WeatherBadge";
import { MessageList } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
import { Strings } from "@/data/Strings";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
describe("player statistics", () => {
    const strings = new Strings({ "GUI:AINormal": "Bot", "GUI:AIDummy": "Dummy", "Name:French": "France" });
    test("bots are shown with their level instead of the technical name", () => {
        expect(getPlayerTitle({ name: "Kirov" }, strings)).toBe("Kirov");
        expect(getPlayerTitle({ name: "@@AI2@@", isAi: true, aiDifficulty: AiDifficulty.Normal }, strings)).toBe("Bot");
        expect(getPlayerTitle({ name: "@@AI2@@", isAi: true, aiDifficulty: AiDifficulty.Brutal }, strings)).toBe("Dummy");
        expect(getPlayerTitle({ name: "@@AI2@@", isAi: true }, strings)).toBe("Dummy");
    });
    test("a country without a translation is left out", () => {
        expect(getCountryTitle({ name: "French" }, strings)).toBe("France");
        expect(getCountryTitle({ name: "Atlantis" }, strings)).toBe("");
        expect(getCountryTitle(undefined, strings)).toBe("");
    });
});
describe("countdowns", () => {
    test("get more urgent towards the end", () => {
        expect([300, 61, 60, 11, 10, 1, 0, -5].map(getTimerUrgency)).toEqual([
            TimerUrgency.Calm, TimerUrgency.Calm, TimerUrgency.Soon, TimerUrgency.Soon,
            TimerUrgency.Imminent, TimerUrgency.Imminent, TimerUrgency.Due, TimerUrgency.Due,
        ]);
    });
});
describe("wind", () => {
    test("comes in three steps to both sides", () => {
        expect([0, 0.05, 0.1, 0.5, 1, 4].map(getWindStep)).toEqual([0, 0, 1, 2, 3, 3]);
        expect([-0.1, -0.5, -1].map(getWindStep)).toEqual([-1, -2, -3]);
    });
});
describe("messages", () => {
    test("long messages are typed no longer than a second", () => {
        const message = { animate: true, text: "x".repeat(20), time: 1000 };
        expect(getTypingProgress(message, 1000)).toBe(0);
        expect(getTypingProgress(message, 1100)).toBe(0.5);
        expect(getTypingProgress(message, 5000)).toBe(1);
        expect(getTypingProgress({ ...message, text: "x".repeat(900) }, 2000)).toBe(1);
        expect(getTypingProgress({ ...message, animate: false }, 1000)).toBe(1);
        expect(getTypingProgress({ ...message, text: "" }, 1000)).toBe(1);
    });
    test("rows move in whole art pixels and always arrive", () => {
        for (const [from, to] of [[0, 57], [90, 13], [4, 4], [0, -31]]) {
            let value = from;
            let steps = 0;
            while (value !== to && steps < 30) {
                const next = stepTowards(value, to);
                expect(Math.abs(to - next)).toBeLessThan(Math.abs(to - value));
                expect(Math.min(from, to) <= next && next <= Math.max(from, to)).toBe(true);
                value = next;
                steps++;
            }
            expect(value).toBe(to);
            expect(steps).toBeLessThan(10);
        }
    });
    test("old messages leave wherever they are in the list, then the oldest of too many", () => {
        const list = new MessageList(10, 3, undefined);
        const now = Date.now();
        const add = (text: string, age: number, durationSeconds?: number): void => {
            list.messages.push({ text, color: "#fff", time: now - age * 1000, animate: false, durationSeconds });
        };
        add("long", 15, 60);
        add("old", 12);
        add("a", 5);
        add("b", 4);
        add("c", 1);
        list.prune();
        expect(list.getAll().map(({ text }) => text)).toEqual(["a", "b", "c"]);
        expect(list.getAll()).toBe(list.messages);
    });
});
