import { describe, expect, test } from "bun:test";
import { LINE_BADGE_WIDTH, paintLine } from "@/gui/screen/game/component/hud/LineBadge";
import { describeConnections } from "@/gui/screen/game/gameMenu/describeConnections";
import { PlayerState, type PlayerStatus } from "@/network/online/matchMessages";
import { createGameOpts, GAME_ID } from "../online/matchFixture";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { RectRecorder } from "./RectRecorder";
const { green, amber, red, ink } = PixelRamps;
function paint(roundTripMillis: number | undefined, isOnline = true): RectRecorder {
    const recorder = new RectRecorder();
    paintLine(recorder, { roundTripMillis, isOnline, speedPercent: 100 });
    return recorder;
}
describe("line to the match", () => {
    test("a longer line has fewer bars and another colour", () => {
        const dark = [20, 180, 900].map((millis) => paint(millis).count(ink[4]));
        expect(dark[0]).toBe(0);
        expect(dark[1]).toBeGreaterThan(0);
        expect(dark[2]).toBeGreaterThan(dark[1]);
        expect([paint(20).count(green[4]), paint(180).count(amber[3]), paint(900).count(red[4])].every((lit) => lit > 0)).toBe(true);
    });
    test("nothing is told about a broken line or one that was not measured yet", () => {
        expect(paint(undefined).count(green[4])).toBe(0);
        expect(paint(20, false).count(green[4])).toBe(0);
        expect(paint(20, false).count(red[4])).toBeGreaterThan(0);
    });
    test("four digits fit beside the bars", () => {
        const { left, right, overlaps } = paint(9999);
        expect(left).toBeGreaterThanOrEqual(4);
        expect(right).toBeLessThanOrEqual(LINE_BADGE_WIDTH - 4);
        expect(overlaps).toBe(0);
    });
});
test("the page with the players knows the lines of all", () => {
    const status = (state: PlayerState, delayMillis: number): PlayerStatus => ({ state, delayMillis, loadPercent: 100, secondsLeft: 0, lagMillis: 0 });
    const gameOpts = createGameOpts(["Ann", "Bob", "Cid"]);
    expect(describeConnections({
        descriptor: { gameId: GAME_ID, timestamp: 0, gameOpts, localSlot: 0 },
        players: [status(PlayerState.Playing, 40), status(PlayerState.Playing, 0), status(PlayerState.Away, 80)],
    })).toEqual([
        { name: "Ann", status: "Connected", ping: 40 },
        { name: "Bob", status: "Connected", ping: undefined },
        { name: "Cid", status: "Disconnected", ping: 80 },
    ]);
});
