import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { NO_TEAM_ID, OBS_COUNTRY_ID, OBS_TEAM_ID, RANDOM_COUNTRY_ID } from "@/game/gameopts/constants";
import { createRoomFormProps, findMissingTeam } from "@/gui/screen/mainMenu/lobby/roomForm";
import { findRoomChanges } from "@/gui/screen/mainMenu/online/roomChanges";
import { createRoomLink, getLinkedRoom, readRoomId, removeRoomFromLink } from "@/gui/screen/mainMenu/online/roomLink";
import { describeRoom } from "@/gui/screen/mainMenu/online/roomNotes";
import { RoomWishes } from "@/gui/screen/mainMenu/online/RoomWishes";
import { DEFAULT_CHOICE, type RoomOptions } from "@/network/online/gameOptions";
import type { ClientMessage, RoomMember, RoomState } from "@/network/online/protocol";
import { Room } from "@/network/online/Room";
import { createOptions, FINGERPRINT } from "./serverFixture";

const strings = { get: (key: string, ...args: unknown[]) => [key.replace("TS:", ""), ...args].join(" ") };

/** A room as the server describes it; its members are changed afterwards where a test needs it. */
function createRoom(names: string[], changes: Record<string, Partial<RoomMember>> = {}, options: Partial<RoomOptions> = {}): RoomState {
    const guest = (name: string) => ({ id: name, name, fingerprint: FINGERPRINT });
    const room = new Room("r1", "Test", guest(names[0]), { ...createOptions(), ...options });
    names.slice(1).forEach((name) => {
        room.join(guest(name));
        room.setHasMap(name, room.mapDigest, true);
    });
    const state = room.describe();
    state.members.forEach((member) => Object.assign(member, changes[member.id]));
    return state;
}

describe("the link to a room", () => {
    test("keeps what else the page was opened with", () => {
        const link = createRoomLink("https://game.example/play/?mod=big&room=old#top", "ab3x9");
        expect(link).toBe("https://game.example/play/?mod=big&room=ab3x9");
        expect(getLinkedRoom(link)).toBe("ab3x9");
        expect(removeRoomFromLink(link)).toBe("https://game.example/play/?mod=big");
        expect(getLinkedRoom("https://game.example/")).toBeUndefined();
    });

    test("and its code can both be typed or pasted", () => {
        expect(readRoomId(" https://game.example/?room=ab3x9&mod=big ")).toBe("ab3x9");
        expect(readRoomId("Ab3 X9\n")).toBe("ab3x9");
        expect(readRoomId("<script>")).toBe("script");
    });
});

describe("notes in the chat", () => {
    test("tell who came, went, was away, and what the host changed", () => {
        const kinds = (before: RoomState, after: RoomState) => findRoomChanges(before, after).map(({ kind, name }) => [kind, name].filter(Boolean).join(" "));
        const before = createRoom(["ann", "bob"]);
        expect(kinds(before, createRoom(["ann", "bob", "cid"]))).toEqual(["joined cid"]);
        expect(kinds(before, createRoom(["bob"]))).toEqual(["left ann", "host bob"]);
        const away = createRoom(["ann", "bob"], { bob: { online: false } });
        expect(kinds(before, away)).toEqual(["away bob"]);
        expect(kinds(away, before)).toEqual(["back bob"]);
        expect(kinds(before, createRoom(["ann", "bob"], {}, { mapDigest: "new", mapTitle: "Island" }))).toEqual(["map Island"]);
        expect(kinds(before, { ...before, phase: "match" })).toEqual(["match"]);
        expect(kinds({ ...before, phase: "match" }, before)).toEqual(["match-over"]);
        expect(kinds(before, before)).toEqual([]);
    });
});

describe("notes about a room", () => {
    const read = (room: RoomState, memberId: string, map: Parameters<typeof describeRoom>[3] = { state: "ready", percent: 100 }) =>
        describeRoom(strings, room, memberId, map).map(({ tone, text }) => `${tone ?? "advice"}: ${text}`);

    test("say who has to do something next", () => {
        expect(read(createRoom(["ann"]), "ann")).toEqual(["warn: NetStart:too-few"]);
        expect(read(createRoom(["ann", "bob"]), "ann")).toEqual(["warn: NetStart:not-ready"]);
        expect(read(createRoom(["ann", "bob"]), "bob")).toEqual(["warn: NetStart:not-ready", "warn: LanNotReady"]);
        const ready = createRoom(["ann", "bob"], { bob: { ready: true } });
        expect(read(ready, "ann")).toEqual(["good: OnlineCanStart"]);
        expect(read(ready, "bob")).toEqual(["good: OnlineHostStarts", "good: LanIsReady"]);
        expect(read({ ...ready, phase: "match", members: ready.members.map((member) => ({ ...member, playing: member.id === "bob" })) }, "ann"))
            .toEqual(["warn: OnlinePlaying bob"]);
    });

    test("show a map on its way: the receiver his own progress, the others what the server knows", () => {
        const room = createRoom(["ann", "bob"], { bob: { hasMap: false, mapPercent: 60 } }, { mapOfficial: false });
        expect(read(room, "ann")).toContain("warn: OnlineMapProgress bob 60");
        expect(read(room, "bob", { state: "loading", percent: 20 })).toContain("warn: OnlineMapReceiving 20");
    });

    test("say when nobody is left who could give the map", () => {
        const loading = { state: "loading", percent: 0 } as const;
        const room = createRoom(["ann", "bob"], { ann: { hasMap: false }, bob: { hasMap: false } }, { mapOfficial: false });
        expect(read(room, "ann", loading)).toEqual(["warn: NetStart:not-ready", "bad: OnlineMapLost"]);
        room.members[1].mapPercent = 50;
        expect(read(room, "ann", loading).join()).not.toContain("OnlineMapLost");
    });

    test("name a missing original map, but not before that computer has looked", () => {
        expect(read(createRoom(["ann", "bob"], { bob: { hasMap: undefined } }), "ann").join()).not.toContain("OnlineMapMissing");
        expect(read(createRoom(["ann", "bob"], { bob: { hasMap: false } }), "ann")).toEqual([
            "warn: NetStart:not-ready", "bad: OnlineMapMissing bob", "advice: OnlineMapAdvice",
        ]);
    });

    test("explain differences once for all who have them", () => {
        const room = createRoom(["ann", "bob", "cid", "dee"], { bob: { differences: ["rules", "art"] }, cid: { differences: ["ai"] }, dee: { differences: ["program", "ai"] } });
        expect(read(room, "ann").slice(1)).toEqual([
            "bad: NetDiffers bob NetPart:rulesListSeparatorNetPart:art",
            "bad: NetDiffers cid NetPart:ai",
            "bad: NetDiffers dee NetPart:programListSeparatorNetPart:ai",
            "advice: OnlineFilesAdvice",
            "advice: OnlineReloadAdvice",
        ]);
    });
});

describe("wishes of a player", () => {
    let sent: ClientMessage[];
    let wishes: RoomWishes;
    const room = createRoom(["ann", "bob"]);
    beforeEach(() => {
        jest.useFakeTimers();
        sent = [];
        wishes = new RoomWishes((message) => sent.push(message), () => { });
    });
    afterEach(() => {
        wishes.settle();
        jest.useRealTimers();
    });

    test("show at once, build on each other, and end with what the server says", () => {
        wishes.send({ type: "set-choice", seat: 1, choice: { ...DEFAULT_CHOICE, countryId: 3 } });
        expect(wishes.applyTo(room).seats[1]).toMatchObject({ memberId: "bob", countryId: 3 });
        const { revision } = wishes;
        jest.advanceTimersByTime(5000);
        expect(wishes.applyTo(room).seats[1].countryId).toBe(RANDOM_COUNTRY_ID);
        expect(wishes.revision).toBeGreaterThan(revision);
    });

    test("of a slider go out as one", () => {
        for (let credits = 10000; credits > 5000; credits -= 100) {
            wishes.send({ type: "set-options", options: { ...room.options, credits } });
            jest.advanceTimersByTime(10);
        }
        expect(wishes.applyTo(room).options.credits).toBe(5100);
        expect(sent.length).toBeLessThan(5);
        wishes.send({ type: "ready", ready: true });
        expect(sent.slice(-2)).toMatchObject([{ type: "set-options", options: { credits: 5100 } }, { type: "ready" }]);
    });

    test("about a seat are forgotten with what sits there", () => {
        wishes.send({ type: "set-choice", seat: 2, choice: { ...DEFAULT_CHOICE, countryId: 3 } });
        wishes.send({ type: "set-seat-kind", seat: 2, kind: "ai", difficulty: AiDifficulty.Easy });
        const withAi = { ...room, seats: room.seats.map((seat, index) => index === 2 ? { ...seat, kind: "ai" as const } : seat) };
        expect(wishes.applyTo(withAi).seats[2].countryId).toBe(RANDOM_COUNTRY_ID);
    });
});

describe("the form of a room", () => {
    const pregame = {
        hydrate: () => { }, savePlayerLook: () => { }, getCountryIdByName: Number, getColorIdByName: Number,
        createLobbyFormProps: () => ({ availableAiNames: new Map([["Easy", ""], ["Custom 1", ""]]) }),
    };
    const createForm = (room: RoomState, memberId: string, sent: ClientMessage[] = [], done: string[] = []) => createRoomFormProps(pregame as any, {
        strings, room, memberId, channels: [], messages: [], onSendMessage: () => { }, send: (wish) => sent.push(wish),
        onRename: () => done.push("rename"), onKick: ({ name }) => done.push(`kick ${name}`), onGiveHost: ({ name }) => done.push(`host ${name}`),
    });
    const actions = (form: any, seat: number) => form.getSlotActions(seat).map(({ label }: { label: string }) => label);

    test("offers the host what he can do with the others, and everybody his own name and the open seats", () => {
        const room = createRoom(["ann", "bob"]);
        const done: string[] = [];
        const form = createForm(room, "ann", [], done);
        expect([0, 1, 2].map((seat) => actions(form, seat))).toEqual([["RoomRename"], ["RoomGiveHost", "RoomKick"], ["RoomTakeSeat"]]);
        [0, 1].forEach((seat) => form.getSlotActions(seat).forEach(({ run }: { run: () => void }) => run()));
        expect(done).toEqual(["rename", "host bob", "kick bob"]);
        expect([0, 1, 2].map((seat) => actions(createForm(room, "bob"), seat))).toEqual([[], ["RoomRename"], ["RoomTakeSeat"]]);
        expect(actions(createForm(createRoom(["ann", "bob"], { bob: { online: false } }), "ann"), 1)).toEqual(["RoomKick"]);
        expect(actions(createForm({ ...room, phase: "match" }, "ann"), 1)).toEqual([]);
    });

    test("turns the team of an observer into his country and back", () => {
        const sent: ClientMessage[] = [];
        createForm(createRoom(["ann"]), "ann", sent).onTeamSelect(OBS_TEAM_ID, 0);
        const watching = createRoom(["ann"]);
        watching.seats[0].countryId = OBS_COUNTRY_ID;
        createForm(watching, "ann", sent).onTeamSelect(1, 0);
        expect(sent).toMatchObject([{ choice: { countryId: OBS_COUNTRY_ID } }, { choice: { countryId: RANDOM_COUNTRY_ID, teamId: 1 } }]);
        expect(createForm(watching, "ann").availableAiNames.size).toBe(1);
    });

    test("gives a team where the mode asks for one: to oneself, and as the host to the computer", () => {
        const room = createRoom(["ann", "bob"]);
        room.seats[2] = { ...room.seats[2], kind: "ai", difficulty: AiDifficulty.Easy };
        expect(findMissingTeam(room, "bob")).toMatchObject({ seat: 1, choice: { teamId: 0 } });
        expect(findMissingTeam(room, "ann")).toMatchObject({ seat: 0, choice: { teamId: 0 } });
        room.seats[0].teamId = 0;
        expect(findMissingTeam(room, "ann")).toMatchObject({ seat: 2, choice: { teamId: 3 } });
        room.seats[2].teamId = 3;
        expect(findMissingTeam(room, "ann")).toBeUndefined();
        expect(room.seats[1].teamId).toBe(NO_TEAM_ID);
    });
});
