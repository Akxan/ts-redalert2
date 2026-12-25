import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { TauntHandler } from "@/gui/screen/game/TauntHandler";
import { TauntPlayback } from "@/gui/screen/game/TauntPlayback";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { MatchAuthority } from "@/network/online/MatchAuthority";
import { decodeAuthorityMessage, encodePlayerMessage } from "@/network/online/matchMessages";
import type { MatchTaunt } from "@/network/online/MatchSession";
import { cleanMatchDescriptor } from "@/network/online/protocol";
import { EventDispatcher } from "@/util/event";
import { createGameOpts, FakeNetwork } from "./matchFixture";

const GOOD_LINE = { delay: 20, jitter: 10 };
const { error } = console;
let errors: unknown[] = [];
beforeEach(() => {
    errors = [];
    console.error = (...args) => errors.push(args);
});
afterEach(() => {
    console.error = error;
    expect(errors).toEqual([]);
});

function listen(net: FakeNetwork): string[][] {
    return net.players.map(({ session }) => {
        const heard: string[] = [];
        session.onTaunt.subscribe(({ from, tauntNo }) => heard.push(`${from}:${tauntNo}`));
        return heard;
    });
}

describe("on the way", () => {
    test("everybody hears a taunt once, and nobody more than one in a few seconds, whatever his program sends", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.start();
        const heard = listen(net);
        for (let i = 0; i < 20; i++) {
            net.players[1].session.sendTaunt(2);
            net.run(150);
        }
        net.players[0].session.sendTaunt(7);
        net.players[2].session.sendTaunt(9);
        net.players[2].session.sendTaunt(0);
        net.run(200);
        expect(heard).toEqual(Array(3).fill(["1:2", "0:7"]));
        net.run(1500);
        net.players[1].session.sendTaunt(3);
        net.run(200);
        expect(heard[0]).toEqual(["1:2", "0:7", "1:3"]);
        expect(net.events).toEqual(["started"]);
    });

    test("the match goes exactly as it would have without: same turns at the same time, same state", () => {
        const [quiet, loud] = [false, true].map((isLoud) => {
            const net = new FakeNetwork(3, { delay: 30, jitter: 0 });
            net.start();
            for (let i = 0; i < 40; i++) {
                net.players[i % 3].order(i, ActionType.OrderUnits);
                if (isLoud) {
                    net.players[(i + 1) % 3].session.sendTaunt(i % 8 + 1);
                }
                net.run(250);
            }
            return net;
        });
        expect(loud.differences()).toEqual([]);
        expect(loud.players.map((player) => [...player.game.hashByTick])).toEqual(quiet.players.map((player) => [...player.game.hashByTick]));
        expect(loud.players.map((player) => player.tickTimes)).toEqual(quiet.players.map((player) => player.tickTimes));
    });

    test("a line that is behind carries turns, no taunts", () => {
        const kinds: (string | undefined)[][] = [[], []], lines = kinds.map((list) => ({ writable: true, send: (bytes: Uint8Array) => void list.push(decodeAuthorityMessage(bytes)?.kind) }));
        const authority = new MatchAuthority({ timing: { turnMillis: 100 } as any, playerCount: 2, reconnectMillis: 1000, patienceMillis: 1000 }, 0);
        lines.forEach((line, slot) => {
            authority.connect(slot, line);
            authority.receive(slot, encodePlayerMessage({ kind: "attach", receivedTurns: 0 }), 0);
        });
        lines[1].writable = false;
        authority.receive(0, encodePlayerMessage({ kind: "taunt", tauntNo: 1 }), 0);
        expect(kinds.map((list) => list.includes("taunt"))).toEqual([true, false]);
    });
});

describe("versions of different age", () => {
    test("a server that says nothing of taunts is not sent any: it would cut the line", () => {
        const match = { gameId: "a-1", timestamp: 1, gameOpts: createGameOpts(["Anna", "Bernd"]), localSlot: 0 };
        expect(cleanMatchDescriptor(match).taunts).toBeUndefined();
        expect(cleanMatchDescriptor({ ...match, taunts: true }).taunts).toBe(true);
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        const heard = listen(net);
        (net.players[0].session.descriptor as { taunts?: boolean }).taunts = undefined;
        net.players[0].session.sendTaunt(1);
        net.run(300);
        expect(heard).toEqual([[], []]);
    });

    test("what a newer version says is passed over on both sides, and the match goes on", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        const [{ link, session }] = net.players, turns = session.receivedTurns;
        link.send(new Uint8Array([25, 1, 2, 3]));
        link.onMessage.dispatch(link, new Uint8Array([55, 1, 2, 3]));
        net.run(1000);
        expect(net.events).toEqual(["started"]);
        expect(link.resets).toBe(0);
        expect(session.receivedTurns).toBeGreaterThan(turns);
    });
});

/** Three players at one computer: Anna and Bernd are allies. */
function createListener(files: Record<string, object> = {}) {
    const colour = { asHexString: () => "#fff" };
    const [anna, bernd, clara] = ["Anna", "Bernd", "Clara"].map((name) => ({ name, color: colour, country: { name: "Germans" } as { name: string } | undefined, isAi: false }));
    const players: any[] = [anna, bernd, clara], lines: string[] = [], played: object[] = [];
    const game: any = {
        currentTick: 77, getCombatants: () => players, getPlayerByName: (name: string) => players.find((player) => player.name === name),
        getPlayerNumber: (player: any) => players.indexOf(player), getPlayer: (number: number) => players[number],
        alliances: { areAllied: (one: any, other: any) => [one, other].every((player) => player === anna || player === bernd) },
    };
    const session = { descriptor: { gameOpts: createGameOpts(["Anna", "Bernd", "Clara"]) }, isOnline: true, onTaunt: new EventDispatcher<any, MatchTaunt>(), sent: [] as number[], sendTaunt: (tauntNo: number) => void session.sent.push(tauntNo) };
    const playback = new TauntPlayback({ playWavFile: (file: any) => void played.push(file) as any }, { get: async (name) => files[name] as any }, {
        game, strings: { get: (key, ...args) => [key, ...args].join(" ") }, messageList: { addSystemMessage: (text: string) => void lines.push(text) },
    });
    const replay = new Replay(), enabled = { value: true }, muted = new Set<string>(), clock = { now: 0 };
    const handler = new TauntHandler(session as any, game, new ReplayRecorder(game, replay), enabled, playback, muted, () => clock.now);
    handler.init();
    const hear = async (from: number, tauntNo = 1) => {
        session.onTaunt.dispatch(session, { from, tauntNo });
        await new Promise((resolve) => setTimeout(resolve, 0));
    };
    return { players, lines, played, session, replay, enabled, muted, clock, handler, hear, game, playback };
}

describe("at the listener", () => {
    test("without the recordings of the original a line says who taunts whom", async () => {
        const { hear, lines, players, playback, played } = createListener();
        await hear(2);
        await hear(0, 8);
        expect(lines).toEqual(["TS:TauntsRivals Clara", "TS:TauntsPlayer Anna Clara"]);
        Object.assign(players[2], { isAi: true, aiDifficulty: AiDifficulty.Easy });
        await hear(1);
        expect(lines[2]).toStartWith("TS:TauntsPlayer Bernd GUI:AI");
        Object.assign(players[2], { name: "Horde", isHorde: true });
        await playback.playTaunt(players[1], 1);
        expect(lines[3]).toBe("TS:TauntsPlayer Bernd TS:Zombies");
        expect(played).toEqual([]);
    });

    test("with them the voice of the country is heard, and no line", async () => {
        const file = {}, { hear, lines, played } = createListener({ "tauge03.wav": file });
        await hear(2, 3);
        expect(played).toEqual([file]);
        expect(lines).toEqual([]);
    });

    test("the switch, muted players, haste and wrong numbers keep it quiet", async () => {
        const { hear, lines, enabled, muted, clock, replay, players, handler, session } = createListener();
        enabled.value = false;
        await hear(2);
        handler.sendTaunt(1);
        expect(session.sent).toEqual([]);
        enabled.value = true;
        muted.add("Clara");
        await hear(2);
        muted.clear();
        await hear(1, 9);
        await hear(6);
        players[1].country = undefined;
        await hear(1);
        expect(lines).toEqual([]);
        await hear(2);
        clock.now = 3900;
        await hear(2);
        expect(lines.length).toBe(1);
        clock.now = 4000;
        await hear(2);
        expect(lines.length).toBe(2);
        expect(replay.eventRecords.length).toBe(2);
        handler.dispose();
        clock.now = 9000;
        await hear(2);
        expect(lines.length).toBe(2);
    });

    test("one key press is one taunt, however often it is pressed", () => {
        const { handler, session, clock } = createListener();
        session.isOnline = false;
        handler.sendTaunt(1);
        session.isOnline = true;
        [1, 2, 3].forEach((tauntNo) => handler.sendTaunt(tauntNo));
        clock.now = 5000;
        handler.sendTaunt(4);
        expect(session.sent).toEqual([1, 4]);
    });
});

test("a recording keeps it, says it at the same tick, and no player of the simulation hears of it", async () => {
    const { hear, replay, game } = createListener();
    await hear(2, 6);
    expect(replay.actionRecords).toEqual([]);
    expect(replay.eventRecords).toEqual([{ tick: 77, type: 2, playerId: 2, payload: "6" }]);
    Object.assign(replay, { gameId: "a-1", gameTimestamp: 1, engineVersion: "0.85.0", modHash: "1", gameOpts: createGameOpts(["Anna", "Bernd", "Clara"]) });
    replay.finish(80);
    const loaded = new Replay(), heard: unknown[] = [];
    loaded.unserialize(replay.serialize());
    const speed = { value: 1, onChange: new EventDispatcher() };
    const manager = new ReplayTurnManager({ ...game, currentTick: 77, speed, desiredSpeed: speed, update: () => undefined, getHash: () => 0 }, loaded, {} as any);
    manager.init();
    manager.onReplayEvent.subscribe((event: any) => heard.push(event.payload));
    manager.doGameTurn(0);
    expect(heard).toEqual([{ playerId: 2, tauntNo: 6 }]);
});
