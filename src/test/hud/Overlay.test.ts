import { describe, expect, test } from "bun:test";
import { Strings } from "@/data/Strings";
import { buildTitleTiles, getTileOffset, layoutResult } from "@/gui/screen/game/component/ResultBanner";
import { getLetterLight, getResultWords } from "@/gui/screen/game/component/ResultTitle";
import { getTypingProgress, stepTowards } from "@/gui/screen/game/component/hud/MessageRow";
import { getCountryTitle, getPlayerTitle } from "@/gui/screen/game/component/hud/PlayerStatsCard";
import { getTimerUrgency, TimerUrgency } from "@/gui/screen/game/component/hud/TimerPanel";
import { getWindStep } from "@/gui/screen/game/component/hud/WeatherBadge";
import { MessageList } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
describe("end of a match", () => {
    test("the title fits on every screen, on whole pixels", () => {
        for (const viewport of [{ width: 632, height: 568 }, { width: 856, height: 736 }, { width: 1752, height: 1048 }, { width: 400, height: 300 }]) {
            const title = { width: 300, height: 90 };
            const layout = layoutResult(viewport, title);
            expect(Number.isInteger(layout.titleScale)).toBe(true);
            expect(layout.titleX).toBeGreaterThanOrEqual(0);
            expect(layout.titleX + title.width * layout.titleScale).toBeLessThanOrEqual(viewport.width);
            expect(layout.titleY).toBeGreaterThanOrEqual(layout.bandY);
            expect(layout.titleY + title.height * layout.titleScale).toBeLessThanOrEqual(layout.bandY + layout.bandHeight);
            expect(layout.bandY % 2 + layout.bandHeight % 2).toBe(0);
        }
    });
    test("tiles cover every painted pixel and skip empty places", () => {
        const alpha = (x: number, y: number): boolean => x >= 12 && x < 40 && y < 20;
        const tiles = buildTitleTiles(alpha, { width: 61, height: 23 }, true, () => 0.5);
        const covered = (x: number, y: number): boolean => tiles.some((tile) => x >= tile.x && x < tile.x + 6 && y >= tile.y && y < tile.y + 6);
        for (let y = 0; y < 23; y++) {
            for (let x = 0; x < 61; x++) {
                expect(covered(x, y) || !alpha(x, y)).toBe(true);
            }
        }
        expect(tiles.length).toBe(5 * 4);
    });
    test("a victory rises, a defeat comes down", () => {
        const solid = (): boolean => true;
        expect(buildTitleTiles(solid, { width: 30, height: 12 }, true, Math.random).every(({ fromY }) => fromY > 0)).toBe(true);
        expect(buildTitleTiles(solid, { width: 30, height: 12 }, false, Math.random).every(({ fromY }) => fromY < 0)).toBe(true);
    });
    test("speaks the language of the interface if it has the words", () => {
        const strings = new Strings({ "ts:resultline": "战斗结束", "ts:resultvictory": "胜利！", "ts:resultdefeat": "战败", "ts:resultwatchedline": "观战", "ts:resultwatched": "战斗结束" });
        expect(getResultWords(strings, true, false)).toEqual({ line: "战斗结束", word: "胜利！" });
        expect(getResultWords(strings, false, false)).toEqual({ line: "战斗结束", word: "战败" });
        expect(getResultWords(strings, true, true)).toEqual({ line: "观战", word: "战斗结束" });
        expect(getResultWords(new Strings({}), true, false)).toBeUndefined();
    });
    test("letters are lit from above", () => {
        const block = { width: 9, height: 21, isSet: (x: number, y: number) => x >= 0 && y >= 0 && x < 9 && y < 21 };
        expect(getLetterLight(block, 4, 0)).toBeGreaterThan(getLetterLight(block, 4, 3));
        expect(getLetterLight(block, 4, 3)).toBeGreaterThan(getLetterLight(block, 4, 18));
        expect(getLetterLight(block, 4, 18)).toBeGreaterThan(getLetterLight(block, 4, 20));
    });
    test("a tile is hidden before its start and then comes to rest", () => {
        expect(getTileOffset(2, 3)).toBeUndefined();
        expect(getTileOffset(3, 3)).toBe(1);
        expect(getTileOffset(5, 3)).toBe(0.25);
        expect(getTileOffset(7, 3)).toBe(0);
        expect(getTileOffset(100, 3)).toBe(0);
    });
});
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
