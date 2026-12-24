import { describe, expect, test } from "bun:test";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { NO_TEAM_ID, OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_START_POS } from "@/game/gameopts/constants";
import { DEFAULT_CHOICE, type RoomOptions, type SeatChoice } from "@/network/online/gameOptions";
import { findStartObstacles, type ClientMessage } from "@/network/online/protocol";
import { Room, RoomError, type RoomGuest } from "@/network/online/Room";
import { createOptions, FINGERPRINT } from "./serverFixture";

const guest = (id: string, name = id, fingerprint = FINGERPRINT): RoomGuest => ({ id, name, fingerprint });

function open(ids: string[], options: Partial<RoomOptions> = {}): Room {
    const room = new Room("r1", "Test", guest(ids[0]), { ...createOptions(), maxSlots: 4, ...options });
    ids.slice(1).forEach((id) => room.join(guest(id)));
    return room;
}

function choose(room: Room, memberId: string, seat: number, choice: Partial<SeatChoice>): SeatChoice {
    room.apply(memberId, { type: "set-choice", seat, choice: { ...DEFAULT_CHOICE, countryId: 0, ...choice } });
    const { countryId, colorId, startPos, teamId } = room.describe().seats[seat];
    return { countryId, colorId, startPos, teamId };
}

function refusal(action: () => void): string | undefined {
    try {
        action();
    }
    catch (error) {
        return error instanceof RoomError ? error.code : String(error);
    }
    return undefined;
}

const seatsOf = (room: Room) => room.describe().seats.map((seat) => seat.memberId ?? (seat.spare ? "spare" : seat.kind));

describe("seats", () => {
    test("there are as many as the map has places; further guests watch", () => {
        const room = open(["a", "b"], { maxSlots: 2 });
        expect(seatsOf(room)).toEqual(["a", "b", ...Array(6).fill("spare")]);
        room.join(guest("c"));
        expect(room.describe().seats[2]).toMatchObject({ memberId: "c", countryId: OBS_COUNTRY_ID });
        expect(refusal(() => choose(room, "c", 2, { countryId: 1 }))).toBe("room-full");
        choose(room, "b", 1, { countryId: OBS_COUNTRY_ID });
        expect(choose(room, "c", 2, { countryId: 1 }).countryId).toBe(1);
    });

    test("a full or closed room takes nobody", () => {
        const room = open(["a", "b", "c", "d", "e", "f", "g", "h"]);
        expect(refusal(() => room.join(guest("i")))).toBe("room-full");
        const closed = open(["a"], { maxSlots: 2 });
        [1, 2, 3, 4, 5, 6, 7].forEach((seat) => closed.apply("a", { type: "set-seat-kind", seat, kind: "closed" }));
        expect(refusal(() => closed.join(guest("b")))).toBe("room-full");
    });

    test("a closed one takes its place on the map with it; whoever comes nevertheless watches", () => {
        const room = open(["a", "b"]);
        room.apply("a", { type: "set-seat-kind", seat: 2, kind: "closed" });
        expect(seatsOf(room)).toEqual(["a", "b", "closed", "open", ...Array(4).fill("spare")]);
        room.apply("a", { type: "set-seat-kind", seat: 3, kind: "closed" });
        expect(seatsOf(room)).toEqual(["a", "b", "closed", "closed", ...Array(4).fill("spare")]);
        room.join(guest("c"));
        expect(room.describe().seats[4]).toMatchObject({ memberId: "c", countryId: OBS_COUNTRY_ID });
        expect(refusal(() => choose(room, "c", 4, { countryId: 1 }))).toBe("room-full");
        room.apply("a", { type: "set-seat-kind", seat: 2, kind: "open" });
        expect(choose(room, "c", 4, { countryId: 1 }).countryId).toBe(1);
    });

    test("a smaller map sends the computer away first and lets the last players watch, a bigger one opens seats again", () => {
        const room = open(["a", "b", "c"]);
        room.apply("a", { type: "set-seat-kind", seat: 3, kind: "ai", difficulty: AiDifficulty.Easy });
        room.apply("a", { type: "set-options", options: { ...createOptions(), maxSlots: 2, mapDigest: "2" } });
        expect(seatsOf(room)).toEqual(["a", "b", "c", ...Array(5).fill("spare")]);
        expect(room.describe().seats.map((seat) => seat.countryId === OBS_COUNTRY_ID)).toEqual([false, false, true, false, false, false, false, false]);
        room.apply("a", { type: "set-options", options: { ...createOptions(), maxSlots: 6, mapDigest: "3" } });
        expect(seatsOf(room)).toEqual(["a", "b", "c", "open", "open", "open", "open", "spare"]);
    });

    test("can be changed among each other, choices and all", () => {
        const room = open(["a", "b"]);
        choose(room, "b", 1, { countryId: 3, colorId: 2, teamId: 1 });
        room.apply("b", { type: "take-seat", seat: 3 });
        expect(room.describe().seats[3]).toMatchObject({ memberId: "b", countryId: 3, colorId: 2, teamId: 1 });
        expect(room.describe().seats[1]).toMatchObject({ kind: "open", memberId: undefined, colorId: RANDOM_COLOR_ID });
        expect(refusal(() => room.apply("b", { type: "take-seat", seat: 0 }))).toBe("not-allowed");
    });
});

describe("who may change what", () => {
    test("rules, seats and the computer are up to the host", () => {
        const room = open(["a", "b"]);
        for (const wish of [
            { type: "set-options", options: createOptions() }, { type: "set-seat-kind", seat: 2, kind: "closed" }, { type: "kick", memberId: "a" },
        ] as ClientMessage[]) {
            expect(refusal(() => room.apply("b", wish))).toBe("not-allowed");
        }
        expect(refusal(() => room.apply("a", { type: "set-seat-kind", seat: 1, kind: "open" }))).toBe("not-allowed");
        room.apply("a", { type: "set-seat-kind", seat: 2, kind: "ai", difficulty: AiDifficulty.Normal });
        expect(refusal(() => choose(room, "b", 2, { countryId: 1 }))).toBe("not-allowed");
        expect(refusal(() => choose(room, "a", 2, { countryId: OBS_COUNTRY_ID }))).toBe("not-allowed");
        expect(choose(room, "a", 2, { countryId: 1 }).countryId).toBe(1);
        expect(refusal(() => room.apply("stranger", { type: "ready", ready: true }))).toBe("not-allowed");
    });

    test("everybody chooses for himself; a taken colour or place becomes random", () => {
        const room = open(["a", "b"]);
        expect(choose(room, "a", 0, { countryId: 1, colorId: 4, startPos: 2 })).toEqual({ countryId: 1, colorId: 4, startPos: 2, teamId: NO_TEAM_ID });
        expect(choose(room, "b", 1, { countryId: 1, colorId: 4, startPos: 2 })).toMatchObject({ colorId: RANDOM_COLOR_ID, startPos: RANDOM_START_POS });
        expect(choose(room, "b", 1, { startPos: 7 }).startPos).toBe(RANDOM_START_POS);
        expect(refusal(() => choose(room, "a", 1, {}))).toBe("not-allowed");
        expect(refusal(() => choose(room, "b", 5, {}))).toBe("not-allowed");
    });

    test("the host may keep places and teams to himself, for everybody", () => {
        const room = open(["a", "b"], { hostTeams: true });
        choose(room, "a", 1, { countryId: 7, colorId: 5, startPos: 3, teamId: 2 });
        expect(room.describe().seats[1]).toMatchObject({ countryId: DEFAULT_CHOICE.countryId, colorId: RANDOM_COLOR_ID, startPos: 3, teamId: 2 });
        expect(choose(room, "b", 1, { countryId: 6, colorId: 1, startPos: 0, teamId: 0 })).toEqual({ countryId: 6, colorId: 1, startPos: 3, teamId: 2 });
    });

    test("another mode of play dissolves the teams", () => {
        const room = open(["a", "b"]);
        choose(room, "b", 1, { teamId: 1 });
        room.apply("a", { type: "set-options", options: { ...createOptions(), maxSlots: 4, credits: 5000 } });
        expect(room.describe().seats[1].teamId).toBe(1);
        room.apply("a", { type: "set-options", options: { ...createOptions(), maxSlots: 4, gameMode: 3 } });
        expect(room.describe().seats[1].teamId).toBe(NO_TEAM_ID);
    });
});

describe("the start", () => {
    const makeReady = (room: Room, ...ids: string[]) => ids.forEach((id) => {
        room.setHasMap(id, room.mapDigest, true);
        room.apply(id, { type: "ready", ready: true });
    });

    test("waits for the map, the agreement and the line of everybody", () => {
        const room = open(["a", "b"]);
        const obstacles = (id = "a") => findStartObstacles(room.describe(), id);
        expect(obstacles()).toEqual(["not-ready", "map-missing"]);
        room.setHasMap("b", "wrong", true);
        expect(obstacles()).toEqual(["not-ready", "map-missing"]);
        makeReady(room, "b");
        expect(obstacles()).toEqual([]);
        expect(obstacles("b")).toEqual(["not-host"]);
        room.setOnline("b", false);
        expect(obstacles()).toEqual(["away"]);
        room.setOnline("b", true);
        choose(room, "b", 1, { colorId: 1 });
        expect(obstacles()).toEqual(["not-ready"]);
        makeReady(room, "b");
        room.apply("a", { type: "set-options", options: { ...createOptions(), maxSlots: 4, mapDigest: "77" } });
        expect(obstacles()).toEqual(["not-ready", "map-missing"]);
    });

    test("needs two sides and the same files", () => {
        const room = open(["a"]);
        const obstacles = () => findStartObstacles(room.describe(), "a");
        expect(obstacles()).toEqual(["too-few"]);
        room.join(guest("b", "b", { ...FINGERPRINT, rules: "other" }));
        makeReady(room, "b");
        expect(obstacles()).toEqual(["differs"]);
        expect(room.describe().members[1].differences).toEqual(["rules"]);
        room.leave("b");
        room.join(guest("c"));
        makeReady(room, "c");
        choose(room, "a", 0, { teamId: 1 });
        choose(room, "c", 1, { teamId: 1 });
        makeReady(room, "c");
        expect(obstacles()).toEqual(["one-team"]);
    });

    test("knows what a member has now, not what he had when he came", () => {
        const room = open(["a"]);
        room.join(guest("b", "b", { ...FINGERPRINT, program: "old" }));
        room.apply("b", { type: "ready", ready: true });
        room.setFingerprint("b", { ...FINGERPRINT });
        expect(room.describe().members[1]).toMatchObject({ differences: [], ready: false });
        room.apply("b", { type: "ready", ready: true });
        room.setFingerprint("b", { ...FINGERPRINT });
        expect(room.describe().members[1].ready).toBe(true);
        room.setFingerprint("a", { ...FINGERPRINT, rules: "changed" });
        expect(room.describe().members.map((member) => member.differences)).toEqual([[], ["rules"]]);
    });

    test("fixes players in the order of the seats and closes the room until all are back", () => {
        const room = open(["a", "b", "c"]);
        room.apply("a", { type: "take-seat", seat: 3 });
        room.apply("a", { type: "set-seat-kind", seat: 0, kind: "ai", difficulty: AiDifficulty.Easy });
        const { gameOpts, playerIds } = room.begin();
        expect(playerIds).toEqual(["b", "c", "a"]);
        expect(gameOpts.humanPlayers.map(({ name }) => name)).toEqual(playerIds);
        expect(gameOpts.aiPlayers.map((ai) => ai?.difficulty)).toEqual([AiDifficulty.Easy, ...Array(7).fill(undefined)]);
        expect(refusal(() => room.join(guest("d")))).toBe("room-playing");
        expect(refusal(() => room.apply("a", { type: "ready", ready: true }))).toBe("room-playing");
        room.stopPlaying("b");
        expect(room.describe().members.map((member) => member.playing)).toEqual([true, false, true]);
        room.end();
        expect(room.describe()).toMatchObject({ phase: "lobby", members: [{ playing: false }, { playing: false, ready: false }, { playing: false }] });
    });
});

describe("coming and going", () => {
    test("the next one becomes host, and nobody left means the end of the room", () => {
        const room = open(["a", "b"]);
        expect(room.leave("a")).toBe(true);
        expect(room.hostId).toBe("b");
        expect(room.describe().seats[0].kind).toBe("open");
        expect(room.leave("stranger")).toBe(true);
        expect(room.leave("b")).toBe(false);
    });

    test("the host can hand the room over to somebody who is there and has the map", () => {
        const room = open(["a", "b", "c"]);
        expect(refusal(() => room.giveHost("b", "c"))).toBe("not-allowed");
        expect(refusal(() => room.giveHost("a", "c"))).toBe("not-allowed");
        room.setHasMap("c", room.mapDigest, true);
        room.setOnline("c", false);
        expect(refusal(() => room.giveHost("a", "c"))).toBe("not-allowed");
        room.setOnline("c", true);
        room.giveHost("a", "c");
        expect(room.memberIds).toEqual(["c", "a", "b"]);
        expect(seatsOf(room).slice(0, 3)).toEqual(["a", "b", "c"]);
        expect(room.describe()).toMatchObject({ hostId: "c", members: [{ ready: true }, { ready: false }, { ready: false }] });
        expect(refusal(() => room.apply("a", { type: "set-options", options: createOptions() }))).toBe("not-allowed");
    });

    test("names stay unlike each other", () => {
        const room = open(["a"]);
        room.join(guest("b", "A"));
        room.join(guest("c", ""));
        expect(room.describe().members.map(({ name }) => name)).toEqual(["a", "A 2", "Commander"]);
        room.apply("c", { type: "rename", name: "a 2" });
        expect(room.getName("c")).toBe("a 2 2");
    });

    test("the room of a host who is gone goes on with those still there", () => {
        const room = open(["a", "b", "c"]);
        choose(room, "c", 2, { countryId: 4, colorId: 3 });
        room.setHasMap("c", room.mapDigest, true);
        const next = Room.resume(room.describe(), [guest("b"), guest("c", "other name")]);
        expect(next.hostId).toBe("b");
        expect(next.getName("c")).toBe("c");
        expect(seatsOf(next).slice(0, 4)).toEqual(["open", "b", "c", "open"]);
        expect(next.describe().seats[2]).toMatchObject({ countryId: 4, colorId: 3 });
        expect(next.describe().members.map(({ hasMap }) => hasMap)).toEqual([undefined, true]);
        expect(next.describe().phase).toBe("lobby");
    });
});
