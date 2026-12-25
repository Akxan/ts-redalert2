import { describe, expect, test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from "@/game/gameopts/constants";
import { ByteReader, ByteWriter, ProtocolError } from "@/network/online/ByteStream";
import { cleanGameOpts, cleanPlayerName, cleanRoomOptions, cleanSeatChoice, isMapFileName, turnTiming, uniqueName } from "@/network/online/gameOptions";
import { decodeMapChunk, digestMap, encodeMapChunk, isMapChunk, MapReceiver, nextMapOffset } from "@/network/online/MapTransfer";
import {
    ChatScope, decodeAuthorityMessage, decodePlayerMessage, encodeAuthorityMessage, encodePlayerMessage, MAX_ORDER_BYTES,
    MAX_ORDERS_PER_MESSAGE, MAX_TURNS_PER_MESSAGE, MatchOverReason, PlayerState, type AuthorityMessage, type PlayerMessage, type Turn,
} from "@/network/online/matchMessages";
import { cleanChat, cleanMatchDescriptor, MAX_CHAT_LENGTH, parseClientMessage } from "@/network/online/protocol";
import { createGameOpts, GAME_ID } from "./matchFixture";
import { createOptions, FINGERPRINT } from "./serverFixture";

const bytes = (...values: number[]) => new Uint8Array(values);
const order = (slot: number, type = ActionType.OrderUnits, ...payload: number[]) => ({ slot, type, payload: bytes(...payload) });

describe("the byte stream", () => {
    test("numbers of any size come back", () => {
        const numbers = [0, 1, 0x7f, 0x80, 0x3fff, 0x4000, 0xffffffff, 2 ** 40 + 5, Number.MAX_SAFE_INTEGER];
        const out = new ByteWriter(1);
        numbers.forEach((value) => out.varint(value));
        out.u32(0xfffffffe).text("Größe 红警 🚜");
        const input = new ByteReader(out.finish());
        expect(numbers.map(() => input.varint())).toEqual(numbers);
        expect(input.u32()).toBe(0xfffffffe);
        expect(input.text(100)).toBe("Größe 红警 🚜");
        input.end();
    });

    test("nothing is read beyond the end, above a limit or from broken text", () => {
        expect(() => new ByteReader(bytes(0x80, 0x80)).varint()).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(...Array(12).fill(0xff))).varint()).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(0xff, 0x01)).varint(254)).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(5, 1, 2)).block(100)).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(5, 1, 2, 3, 4, 5)).block(4)).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(2, 0xc3, 0x28)).text(10)).toThrow(ProtocolError);
        expect(() => new ByteReader(bytes(1)).end()).toThrow(ProtocolError);
        expect(() => new ByteWriter().varint(-1)).toThrow(RangeError);
    });
});

describe("messages of a match", () => {
    const fromPlayer: PlayerMessage[] = [
        { kind: "attach", receivedTurns: 70000 },
        { kind: "progress", percent: 55 },
        { kind: "loaded", checksum: [1, 0xffffffff, 3] },
        { kind: "orders", firstIndex: 300, orders: [{ type: ActionType.SelectUnits, payload: bytes(1, 2, 3) }, { type: ActionType.SellObject, payload: bytes() }] },
        { kind: "confirm", executedTurns: 12345 },
        { kind: "checksum", turn: 600, checksum: [7] },
        { kind: "chat", scope: ChatScope.Private, slots: 0b101, text: "嗨 there" },
        { kind: "ping", time: 0xfffffff0, delayMillis: 240 },
        { kind: "leave" },
        { kind: "taunt", tauntNo: 8 },
    ];
    const quiet: Turn[] = Array.from({ length: 500 }, () => []);
    const fromAuthority: AuthorityMessage[] = [
        { kind: "attached", acceptedOrders: 12, closedTurns: 900 },
        { kind: "players", players: [{ state: PlayerState.Away, loadPercent: 100, lagMillis: 90000, secondsLeft: 77, delayMillis: 180 }] },
        { kind: "turns", firstTurn: 5, pacePercent: 115, closedAt: 123456, turns: [...quiet, [order(0, ActionType.OrderUnits, 9), order(7, ActionType.DropPlayer)], ...quiet] },
        { kind: "split", turn: 120, reports: [{ slot: 0, checksum: [1, 2] }, { slot: 3, checksum: [1, 3] }] },
        { kind: "chat", from: 2, scope: ChatScope.All, text: "gg" },
        { kind: "pong", time: 42 },
        { kind: "over", reason: MatchOverReason.TooLate },
        { kind: "taunt", from: 7, tauntNo: 1 },
    ];

    test("come back as they were sent, and quiet turns cost next to nothing", () => {
        expect(fromPlayer.map((message) => decodePlayerMessage(encodePlayerMessage(message)))).toEqual(fromPlayer);
        expect(fromAuthority.map((message) => decodeAuthorityMessage(encodeAuthorityMessage(message)))).toEqual(fromAuthority);
        expect(encodeAuthorityMessage(fromAuthority[2]).length).toBeLessThan(30);
    });

    test("cut short, prolonged or mixed up they are refused", () => {
        for (const [messages, encode, decode] of [
            [fromPlayer, encodePlayerMessage, decodePlayerMessage], [fromAuthority, encodeAuthorityMessage, decodeAuthorityMessage],
        ] as [any[], (message: any) => Uint8Array, (bytes: Uint8Array) => unknown][]) {
            for (const message of messages) {
                const whole = encode(message);
                const isTurns = message.kind === "turns";
                expect(() => decode(whole.subarray(0, whole.length - 1))).toThrow(ProtocolError);
                expect(() => decode(isTurns ? bytes(...whole, 0) : bytes(...whole, 1))).toThrow(ProtocolError);
            }
        }
        expect(() => decodePlayerMessage(encodeAuthorityMessage(fromAuthority[5]))).toThrow(ProtocolError);
        expect(() => decodeAuthorityMessage(encodePlayerMessage(fromPlayer[7]))).toThrow(ProtocolError);
        expect(() => decodePlayerMessage(bytes())).toThrow(ProtocolError);
    });

    test("a kind that only a newer version knows is no reason to part", () => {
        expect([11, 20, 31].map((kind) => decodePlayerMessage(bytes(kind, 1, 2)))).toEqual([undefined, undefined, undefined]);
        expect([40, 50, 63].map((kind) => decodeAuthorityMessage(bytes(kind, 1, 2)))).toEqual([undefined, undefined, undefined]);
        expect(() => decodePlayerMessage(bytes(0))).toThrow(ProtocolError);
        expect(() => decodeAuthorityMessage(bytes(64))).toThrow(ProtocolError);
    });

    test("no bytes, however wild, lead to anything but a clean refusal", () => {
        let seed = 1;
        const next = () => (seed = (seed * 48271) % 0x7fffffff);
        for (let round = 0; round < 20000; round++) {
            const wild = Uint8Array.from({ length: next() % 40 }, (_, index) => index ? next() : next() % 48);
            for (const decode of [decodePlayerMessage, decodeAuthorityMessage]) {
                try {
                    decode(wild);
                }
                catch (error) {
                    expect(error).toBeInstanceOf(ProtocolError);
                }
            }
        }
    });

    test("orders a player must not give and quantities out of range are refused", () => {
        const orders = (list: { type: ActionType; payload: Uint8Array }[]) => encodePlayerMessage({ kind: "orders", firstIndex: 0, orders: list });
        for (const type of [ActionType.NoAction, ActionType.DropPlayer, 200 as ActionType]) {
            expect(() => decodePlayerMessage(orders([{ type, payload: bytes() }]))).toThrow(ProtocolError);
        }
        expect(() => decodePlayerMessage(orders([{ type: ActionType.OrderUnits, payload: new Uint8Array(MAX_ORDER_BYTES + 1) }]))).toThrow(ProtocolError);
        expect(() => decodePlayerMessage(orders(Array(MAX_ORDERS_PER_MESSAGE + 1).fill({ type: ActionType.OrderUnits, payload: bytes() })))).toThrow(ProtocolError);
        const turns = (list: Turn[]) => encodeAuthorityMessage({ kind: "turns", firstTurn: 0, pacePercent: 100, closedAt: 0, turns: list });
        expect(() => decodeAuthorityMessage(turns([[order(8)]]))).toThrow(ProtocolError);
        expect(() => decodeAuthorityMessage(turns([[order(1, ActionType.NoAction)]]))).toThrow(ProtocolError);
        expect(() => decodeAuthorityMessage(turns(Array(MAX_TURNS_PER_MESSAGE + 1).fill([])))).toThrow(ProtocolError);
    });
});

describe("wishes in the lobby", () => {
    const parse = (message: unknown) => parseClientMessage(JSON.stringify(message));

    test("keep only what belongs to them", () => {
        expect(parse({ type: "hello", protocol: 1, name: " Ada,\n@@AI1@@ ", fingerprint: { ...FINGERPRINT, extra: "x" }, admin: true }))
            .toEqual({ type: "hello", protocol: 1, name: "Ada AI1", fingerprint: FINGERPRINT, token: undefined, password: undefined });
        expect(parse({ type: "set-options", options: { ...createOptions(), humanPlayers: [1], shortGame: "yes" } }))
            .toEqual({ type: "set-options", options: { ...createOptions(), shortGame: false } });
        expect(parse({ type: "set-seat-kind", seat: 7, kind: "ai", difficulty: AiDifficulty.Normal, memberId: "x" }))
            .toEqual({ type: "set-seat-kind", seat: 7, kind: "ai", difficulty: AiDifficulty.Normal });
    });

    test("out of range or of the wrong kind they are refused", () => {
        const choice = { countryId: 1, colorId: 1, startPos: 1, teamId: 1 };
        for (const message of [
            null, [], 7, { type: "toString" }, { type: "hello", protocol: 1, name: "x" },
            { type: "set-choice", seat: 8, choice }, { type: "set-choice", seat: 0.5, choice }, { type: "set-choice", seat: 0 },
            { type: "set-choice", seat: 0, choice: { ...choice, countryId: 99 } }, { type: "set-choice", seat: 0, choice: { ...choice, teamId: "1" } },
            { type: "set-choice", seat: 0, choice: { ...choice, startPos: -1 } }, { type: "set-choice", seat: 0, choice: { ...choice, countryId: -1 } },
            { type: "set-seat-kind", seat: 0, kind: "player" }, { type: "set-seat-kind", seat: 0, kind: "ai", difficulty: AiDifficulty.Custom },
            { type: "set-options", options: { ...createOptions(), mapName: "../secret.map" } },
            { type: "set-options", options: { ...createOptions(), mapDigest: "" } },
            { type: "set-options", options: { ...createOptions(), credits: 1e9 } },
            { type: "set-options", options: { ...createOptions(), gameSpeed: null } },
            { type: "join-room", roomId: "abcde", password: 7 }, { type: "create-room", title: "x", password: "x".repeat(129), options: createOptions() },
            { type: "give-host" },
        ]) {
            expect(() => parse(message)).toThrow(ProtocolError);
        }
        expect(() => parseClientMessage("{")).toThrow(ProtocolError);
    });

    test("a spectator has no colour, place or team", () => {
        expect(cleanSeatChoice({ countryId: OBS_COUNTRY_ID, colorId: 3, startPos: 2, teamId: 1 }))
            .toEqual({ countryId: OBS_COUNTRY_ID, colorId: RANDOM_COLOR_ID, startPos: RANDOM_START_POS, teamId: -2 });
        expect(cleanSeatChoice({ countryId: RANDOM_COUNTRY_ID, colorId: 0, startPos: 0, teamId: 0 }).colorId).toBe(0);
    });

    test("names are short, visible and unlike any other", () => {
        expect(cleanPlayerName("a".repeat(60))).toHaveLength(24);
        expect(cleanPlayerName("\u202eevil\u200b;name")).toBe("evil name");
        expect(cleanPlayerName(undefined)).toBe("");
        expect(cleanPlayerName("🚜".repeat(30))).toBe("🚜".repeat(12));
        expect(cleanPlayerName(`a${"🚜".repeat(30)}`)).toBe(`a${"🚜".repeat(11)}`);
        expect(uniqueName("Ada", ["ada", "Ada 2"], "x")).toBe("Ada 3");
        expect(uniqueName("a".repeat(24), ["a".repeat(24)], "x")).toBe(`${"a".repeat(22)} 2`);
        expect(uniqueName("", [], "Commander")).toBe("Commander");
        expect(cleanChat(`one\u0000 two${"!".repeat(300)}`)).toHaveLength(MAX_CHAT_LENGTH);
    });

    test("whatever names and doubles people choose, their match can begin", () => {
        const names: string[] = [];
        for (const wanted of ["🚜".repeat(30), "🚜".repeat(30), `${"a".repeat(23)}🚜`, "a".repeat(40), "a".repeat(40), "a,b:c", "a b c", " "]) {
            names.push(uniqueName(cleanPlayerName(wanted), names, "Commander"));
        }
        expect(cleanGameOpts(createGameOpts(names)).humanPlayers.map((player) => player.name)).toEqual(names);
    });

    test("a map name is a plain file name", () => {
        expect(["tn04t2.map", "我的 地图.mpr", "a-b_c.yrm"].every(isMapFileName)).toBe(true);
        expect(["", ".map", "a/b.map", "a\\b.map", "a.map\u0000", "a", "..map", "con:1.map", `${"a".repeat(130)}.map`].some(isMapFileName)).toBe(false);
    });

    test("no map can pass for a file the game reads when it starts", () => {
        expect(["rules.ini", "ra2.csf", "expand99.mix", "own.mmx", "own.yro", "missions.pkt", "own.map.ini"].some(isMapFileName)).toBe(false);
    });

    test("the length of a turn follows the speed of the game", () => {
        expect([0, 1, 2, 3, 4, 5, 6].map((speed) => turnTiming(speed).ticksPerTurn)).toEqual([1, 1, 1, 1, 2, 3, 4]);
        [6, 5, 4, 3].forEach((speed) => expect(turnTiming(speed).turnMillis).toBeWithin(49, 68));
    });
});

describe("the description of a match", () => {
    const match = { gameId: GAME_ID, timestamp: 1700000000000, gameOpts: createGameOpts(["Ada", "Bob"]), localSlot: 1 };

    test("is taken as it is when it is sound", () => {
        expect(cleanMatchDescriptor(JSON.parse(JSON.stringify(match)))).toEqual(match);
        const aiPlayers = [undefined, { difficulty: AiDifficulty.Easy, countryId: 1, colorId: 2, startPos: 3, teamId: 0 }];
        expect(cleanGameOpts(JSON.parse(JSON.stringify({ ...match.gameOpts, aiPlayers }))).aiPlayers).toEqual(aiPlayers);
    });

    test("tells everybody whether trees burn", () => {
        const burning = { ...match.gameOpts, burningTrees: true };
        expect(cleanGameOpts(JSON.parse(JSON.stringify(burning))).burningTrees).toBe(true);
        expect(cleanGameOpts({ ...burning, burningTrees: undefined }).burningTrees).toBe(false);
    });

    test("does not reach the simulation with names, seats or an identifier that would break it", () => {
        const [ada] = match.gameOpts.humanPlayers;
        const withPlayers = (...humanPlayers: unknown[]) => ({ ...match, localSlot: 0, gameOpts: { ...match.gameOpts, humanPlayers } });
        for (const broken of [
            { ...match, gameId: "12345" }, { ...match, gameId: "a,b" }, { ...match, localSlot: 2 }, { ...match, timestamp: -1 },
            withPlayers(ada, ada), withPlayers(), withPlayers({ ...ada, name: "@@AI1@@" }), withPlayers({ ...ada, countryId: 40 }),
            withPlayers(...Array.from({ length: 9 }, (_, index) => ({ ...ada, name: `n${index}` }))),
        ]) {
            expect(() => cleanMatchDescriptor(broken)).toThrow(ProtocolError);
        }
        expect(() => cleanRoomOptions({ ...createOptions(), maxSlots: 9 })).toThrow(ProtocolError);
    });
});

describe("a map on its way", () => {
    const map = Uint8Array.from({ length: 100_000 }, (_, index) => index * 31);
    const pieces = () => {
        const list: Uint8Array[] = [];
        for (let offset = 0; offset < map.length; offset = nextMapOffset(offset)) {
            list.push(encodeMapChunk(map, digestMap(map), offset));
        }
        return list;
    };

    test("arrives in pieces, also when the transfer begins again", () => {
        const receiver = new MapReceiver(digestMap(map), map.length);
        const [first, second, third, last] = pieces();
        expect(pieces()).toHaveLength(4);
        expect(isMapChunk(first)).toBe(true);
        expect(receiver.add(decodeMapChunk(first))).toBeUndefined();
        expect(receiver.add(decodeMapChunk(second))).toBeUndefined();
        expect(receiver.percent).toBe(65);
        [first, second, third].forEach((piece) => expect(receiver.add(decodeMapChunk(piece))).toBeUndefined());
        expect(receiver.add(decodeMapChunk(last))).toEqual(map);
    });

    test("is refused when it is another one, damaged, too big or out of order", () => {
        const digest = digestMap(map);
        const damaged = pieces().map((piece) => decodeMapChunk(piece));
        damaged[3].data[5] ^= 1;
        const receiver = new MapReceiver(digest, map.length);
        damaged.slice(0, 3).forEach((piece) => receiver.add(piece));
        expect(() => receiver.add(damaged[3])).toThrow(ProtocolError);
        expect(() => new MapReceiver(digest, map.length).add(damaged[1])).toThrow(ProtocolError);
        expect(() => new MapReceiver("ab", map.length).add(damaged[0])).toThrow(ProtocolError);
        expect(() => new MapReceiver(digest, map.length + 1).add(damaged[0])).toThrow(ProtocolError);
        expect(() => new MapReceiver(digest, 5 * 1024 * 1024)).toThrow(ProtocolError);
        expect(() => decodeMapChunk(pieces()[0].subarray(0, 50))).toThrow(ProtocolError);
    });
});
