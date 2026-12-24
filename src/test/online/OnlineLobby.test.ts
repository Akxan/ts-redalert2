import { beforeEach, describe, expect, test } from "bun:test";
import { OnlineLobby } from "@/gui/screen/mainMenu/online/OnlineLobby";
import { OnlineClient } from "@/network/online/OnlineClient";
import type { ClientMessage, RoomState, ServerMessage } from "@/network/online/protocol";
import { Room } from "@/network/online/Room";
import type { ServerLine } from "@/network/online/ServerLine";
import { EventDispatcher } from "@/util/event";
import { createOptions, FINGERPRINT } from "./serverFixture";

/** The server is whatever the test says. */
class FakeLine {
    readonly onOpen = new EventDispatcher<this, void>();
    readonly onText = new EventDispatcher<this, string>();
    readonly onBytes = new EventDispatcher<this, Uint8Array>();
    readonly onBroken = new EventDispatcher<this, void>();
    readonly onRefused = new EventDispatcher<this, string>();
    readonly onDelay = new EventDispatcher<this, number>();
    readonly sent: ClientMessage[] = [];

    open(): void {
        this.onOpen.dispatch(this);
    }

    close(): void { }

    send(message: string): void {
        this.sent.push(JSON.parse(message));
    }

    say(...messages: ServerMessage[]): void {
        messages.forEach((message) => this.onText.dispatch(this, JSON.stringify(message)));
    }

    /** What was sent apart from greetings and reports about maps. */
    get wishes(): string[] {
        return this.sent.filter(({ type }) => type !== "hello" && type !== "map-status").map((message) =>
            [message.type, "roomId" in message ? message.roomId : undefined].filter(Boolean).join(" "));
    }
}

const WELCOME: ServerMessage = { type: "welcome", memberId: "ann", token: "t", name: "Ann", reconnectSeconds: 60 };
const NO_ROOMS: ServerMessage = { type: "rooms", rooms: [] };

function createRoom(id: string, ...names: string[]): RoomState {
    const [host, ...guests] = names.map((name) => ({ id: name, name, fingerprint: FINGERPRINT }));
    const room = new Room(id, "Test", host, createOptions());
    guests.forEach((guest) => room.join(guest));
    return room.describe();
}

let storage: Map<string, string>;
let prefs: Map<string, string>;
let address: string;
let line: FakeLine;

/** Opens the page, or loads it again: what it keeps for its tab stays. */
function openPage(): OnlineLobby {
    line = new FakeLine();
    const kept = (map: Map<string, string>) => ({
        getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key),
    });
    const client = new OnlineClient(line as unknown as ServerLine, { find: async () => new Uint8Array(1), keep: async () => { } }, kept(storage));
    return new OnlineLobby(client, "ws://test/online", () => FINGERPRINT, { get: (key, ...args) => [key.replace("TS:", ""), ...args].join(" ") }, kept(prefs) as any, {
        location: { get href() { return address; } },
        history: { state: undefined, replaceState: (_state: unknown, _title: string, url: string) => void (address = url) },
        sessionStorage: kept(storage),
    } as any);
}

beforeEach(() => {
    storage = new Map();
    prefs = new Map();
    address = "https://game.example/?mod=big";
});

describe("an invitation", () => {
    test("leads into its room once the server is there, and only once", () => {
        address += "&room=ab3x9";
        const lobby = openPage();
        expect(lobby.isExpected).toBe(true);
        lobby.connect();
        line.say(WELCOME, NO_ROOMS);
        expect(line.wishes).toEqual(["join-room ab3x9"]);
        expect(address).toBe("https://game.example/?mod=big");
        line.say({ type: "error", code: "no-room" }, NO_ROOMS);
        expect(line.wishes).toEqual(["join-room ab3x9"]);
        expect(lobby.isExpected).toBe(false);
    });

    test("leads out of another room, but not out of a match or out of the same room", () => {
        const enter = (invited: string, room: RoomState) => {
            address = `https://game.example/?room=${invited}`;
            openPage().connect();
            line.say(WELCOME, { type: "room", room }, { type: "room", room });
            return line.wishes;
        };
        const room = createRoom("r1", "ann", "bob");
        expect(enter("r2", room)).toEqual(["leave-room", "join-room r2"]);
        expect(enter("r1", room)).toEqual([]);
        expect(enter("r2", { ...room, phase: "match", members: room.members.map((member) => ({ ...member, playing: true })) })).toEqual([]);
        expect(address).toBe("https://game.example/");
    });
});

describe("a page that was loaded again", () => {
    test("goes back to its room, or learns that the room is gone", () => {
        openPage().connect();
        line.say(WELCOME, { type: "room", room: createRoom("r1", "ann", "bob") });
        const again = openPage();
        expect(again.isExpected).toBe(true);
        again.connect();
        line.say(WELCOME, { type: "room", room: createRoom("r1", "ann", "bob") });
        expect(again.takeLoss()).toBeUndefined();
        const late = openPage();
        late.connect();
        line.say(WELCOME, NO_ROOMS);
        expect([late.takeLoss(), late.takeLoss()]).toEqual(["gone", undefined]);
        expect(openPage().isExpected).toBe(false);
    });

    test("knows the password of the server, and asks again only if it is wrong", () => {
        const lobby = openPage();
        lobby.connect();
        line.onRefused.dispatch(line, "password");
        expect([lobby.refusal, lobby.hasPassword]).toEqual(["password", false]);
        lobby.connect("open sesame");
        expect(lobby.refusal).toBeUndefined();
        openPage().connect();
        expect(line.sent[0]).toMatchObject({ type: "hello", password: "open sesame" });
    });
});

describe("in a room", () => {
    test("the second click of a double click asks for nothing more", () => {
        const lobby = openPage();
        lobby.connect();
        line.say(WELCOME, NO_ROOMS);
        lobby.joinRoom("r1");
        lobby.joinRoom("r1");
        expect(line.wishes).toEqual(["join-room r1"]);
        line.say({ type: "error", code: "room-password" });
        expect(lobby.attempt).toEqual({ roomId: "r1", password: undefined });
        lobby.joinRoom("r1", "secret");
        expect(line.wishes).toEqual(["join-room r1", "join-room r1"]);
    });

    test("the chat tells what is said and what happens, and begins anew in the next room", () => {
        const lobby = openPage();
        lobby.connect();
        line.say(WELCOME, { type: "room", room: createRoom("r1", "ann") });
        line.say({ type: "room", room: createRoom("r1", "ann", "bob") }, { type: "chat", fromId: "bob", name: "bob", text: "hello" }, { type: "error", code: "not-allowed" });
        expect(lobby.messages.map(({ from, text }) => [from, text].filter(Boolean).join(": "))).toEqual(["OnlineChange:joined bob", "bob: hello", "NetError:not-allowed"]);
        line.say({ type: "room", room: createRoom("r2", "cid", "ann") });
        expect(lobby.messages).toHaveLength(0);
    });

    test("nobody sees a room without himself, also when a server has started anew and knows neither", () => {
        const lobby = openPage(), { client } = lobby;
        lobby.connect();
        line.say(WELCOME, { type: "room", room: createRoom("r1", "ann", "bob") });
        const seen: string[] = [];
        lobby.onChange.subscribe(() => seen.push(client.room ? client.member?.id ?? "nobody" : "no room"));
        line.onBroken.dispatch(line);
        line.say({ ...WELCOME, memberId: "new" });
        expect(new Set(seen)).toEqual(new Set(["ann", "no room"]));
        line.say(NO_ROOMS);
        expect(lobby.takeLoss()).toBe("gone");
    });

    test("whoever is sent away learns it once", () => {
        const lobby = openPage();
        lobby.connect();
        line.say(WELCOME, { type: "room", room: createRoom("r1", "bob", "ann") }, { type: "room-left", reason: "kicked" }, NO_ROOMS);
        expect([lobby.takeLoss(), lobby.takeLoss()]).toEqual(["kicked", undefined]);
        expect(openPage().isExpected).toBe(false);
    });
});

test("a name the game has made up is in doubt until the player has said something about it, and only on his first visit", () => {
    const lobby = openPage();
    expect(lobby.isNameMadeUp).toBe(true);
    lobby.connect();
    expect([openPage().isNameMadeUp, openPage().name]).toEqual([false, lobby.name]);
    lobby.rename(lobby.name);
    expect(lobby.isNameMadeUp).toBe(false);
    expect(lobby.name).toStartWith("PlayerNameOf ");
});

test("a name counts only if something is left of it", () => {
    prefs.set("_r_lanPlayerName", "Ann");
    const lobby = openPage();
    lobby.connect();
    expect([lobby.name, lobby.rename("  "), lobby.rename("  Anne\n")]).toEqual(["Ann", "Ann", "Anne"]);
    expect(line.sent.slice(1)).toEqual([{ type: "rename", name: "Anne" }]);
    expect(openPage().name).toBe("Anne");
});
