import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { ActionType } from "@/game/action/ActionType";
import { MatchOverReason, PlayerState } from "@/network/online/matchMessages";
import type { Turn } from "@/network/online/matchMessages";
import { compareFingerprints, SOCKET_PATH } from "@/network/online/protocol";
import type { MatchSession } from "@/network/online/MatchSession";
import { isServerReachable, resolveServerUrl } from "@/network/online/serverAddress";
import { createOptions, CUSTOM_MAP, FINGERPRINT, RunningServer, until, Visitor } from "./serverFixture";

let server: RunningServer;
const visitors: Visitor[] = [];

function visit(name: string, own?: ConstructorParameters<typeof Visitor>[2], at = server): Visitor {
    const visitor = new Visitor(at, name, own);
    visitors.push(visitor);
    return visitor;
}

async function openRoom(names: string[], own: ConstructorParameters<typeof Visitor>[2][] = [], map?: Uint8Array): Promise<Visitor[]> {
    const guests = names.map((name, index) => visit(name, own[index]));
    await until(() => guests.every((guest) => guest.client.status === "online"));
    const [host, ...others] = guests;
    host.client.send({ type: "create-room", title: `Room of ${names[0]}`, options: createOptions(map) });
    await until(() => host.room);
    others.forEach((guest) => guest.client.send({ type: "join-room", roomId: host.room!.id }));
    await until(() => guests.every((guest) => guest.room?.members.length === names.length));
    return guests;
}

async function startMatch(guests: Visitor[]): Promise<MatchSession[]> {
    const [host, ...others] = guests;
    others.forEach((guest) => guest.client.send({ type: "ready", ready: true }));
    await until(() => host.room!.members.every((member) => member.ready && member.hasMap));
    host.client.send({ type: "start" });
    await until(() => guests.every((guest) => guest.matches.length));
    const sessions = guests.map((guest) => guest.matches[0].session);
    sessions.forEach((session) => session.start());
    sessions.forEach((session) => session.reportLoaded([1, 2, 3]));
    await until(() => sessions.every((session) => session.receivedTurns > 3));
    return sessions;
}

function takeAll(session: MatchSession, from = 0): Turn[] {
    const turns: Turn[] = [];
    for (let turn = session.takeTurn(from); turn; turn = session.takeTurn(from + turns.length)) {
        turns.push(turn);
    }
    return turns;
}

beforeAll(async () => {
    server = await RunningServer.start({ RECONNECT_SECONDS: "10", MAX_CLIENTS_PER_ADDRESS: "100" });
}, 60000);

afterAll(async () => {
    visitors.forEach((visitor) => visitor.client.disconnect());
    expect(await server.stop()).toBe(0);
});

describe("files", () => {
    test("come compressed, with the headers for shared memory and the right caching", async () => {
        const page = await fetch(`${server.url}/`);
        expect(page.status).toBe(200);
        expect(page.headers.get("cross-origin-opener-policy")).toBe("same-origin");
        expect(page.headers.get("cross-origin-embedder-policy")).toBe("require-corp");
        expect(page.headers.get("cache-control")).toBe("no-cache");
        expect(await page.text()).toContain("<title>Game</title>");
        const again = await fetch(`${server.url}/`, { headers: { "if-none-match": page.headers.get("etag")! } });
        expect(again.status).toBe(304);
        const script = await fetch(`${server.url}/assets/index-B1x_9aZq.js`);
        expect(script.headers.get("cache-control")).toContain("immutable");
        expect(script.headers.get("content-type")).toContain("javascript");
    });

    test.each(["/../package.json", "/%2e%2e/%2e%2e/etc/passwd", "/..%2fserver.mjs", "/missing.png", "/%zz"])("%p stays outside", async (path) => {
        const response = await fetch(server.url + path);
        expect([400, 404]).toContain(response.status);
    });

    test("the health address tells numbers only", async () => {
        const health = await (await fetch(`${server.url}/healthz`)).json();
        expect(Object.keys(health).sort()).toEqual(["matches", "memoryMb", "players", "rooms", "status", "uptimeSeconds"]);
        expect(health.memoryMb).toBeLessThan(200);
    });
});

describe("the search for a server", () => {
    test("finds this one, and only for pages it would talk to", async () => {
        const url = server.url + SOCKET_PATH;
        expect(await isServerReachable(resolveServerUrl(`${server.url}/?room=abcde`))).toBe(true);
        expect((await fetch(url, { headers: { Origin: "https://elsewhere.example" } })).status).toBe(403);
        expect((await fetch(url, { headers: { Origin: server.url } })).headers.get("Access-Control-Allow-Origin")).toBe(server.url);
        expect(await isServerReachable(`${server.url.replace("http", "ws")}/index.html`)).toBe(false);
        expect(await isServerReachable("ws://127.0.0.1:1/online")).toBe(false);
    });

    test("looks at the address of the page unless another one is configured", () => {
        const page = "https://game.example/play/?room=abcde#/x";
        expect(resolveServerUrl(page)).toBe("wss://game.example/online");
        expect(resolveServerUrl("http://192.168.1.5:8080/")).toBe("ws://192.168.1.5:8080/online");
        expect(resolveServerUrl(page, "https://other.example")).toBe("wss://other.example/online");
        expect(resolveServerUrl(page, "other.example:8443")).toBe("wss://other.example:8443/online");
        expect(resolveServerUrl(page, "ws://other.example/game/online")).toBe("ws://other.example/game/online");
        expect(resolveServerUrl(page, "http://")).toBe("wss://game.example/online");
    });
});

describe("a room", () => {
    test("is listed, joined and led by its host", async () => {
        const [host, guest] = await openRoom(["Tanya", "Tanya"]);
        expect(host.room!.members.map((member) => member.name)).toEqual(["Tanya", "Tanya 2"]);
        const looker = visit("Looker");
        await until(() => looker.client.rooms.some((room) => room.id === host.room!.id && room.players === 2));

        host.client.send({ type: "set-seat-kind", seat: 2, kind: "ai", difficulty: AiDifficulty.Easy });
        guest.client.send({ type: "set-choice", seat: 1, choice: { countryId: 3, colorId: 2, startPos: 1, teamId: 1 } });
        await until(() => host.room!.seats[2].kind === "ai" && host.room!.seats[1].countryId === 3);
        guest.client.send({ type: "set-choice", seat: 0, choice: { countryId: 3, colorId: 2, startPos: 1, teamId: 1 } });
        guest.client.send({ type: "set-options", options: { ...createOptions(), credits: 1 } });
        guest.client.send({ type: "start" });
        await until(() => guest.errors.length === 3);
        expect(guest.errors).toEqual(["not-allowed", "not-allowed", "not-allowed"]);

        host.client.send({ type: "chat", text: "Hello\nthere" });
        await until(() => guest.chat.length);
        expect(guest.chat).toEqual(["Tanya: Hello there"]);

        host.client.send({ type: "kick", memberId: guest.client.member!.id });
        await until(() => !guest.room);
        guest.client.send({ type: "join-room", roomId: host.room!.id });
        await until(() => guest.errors.includes("kicked"));
    });

    test("tells somebody who was away what became of his seat", async () => {
        const [host, guest] = await openRoom(["Host", "Guest"]);
        const losses: string[] = [];
        guest.client.onRoomLeft.subscribe((reason) => losses.push(reason));
        guest.away = true;
        guest.breakLine();
        await until(() => !host.room!.members[1].online);
        host.client.send({ type: "kick", memberId: host.room!.members[1].id });
        await until(() => host.room!.members.length === 1);
        guest.away = false;
        await until(() => guest.client.status === "online" && guest.client.rooms.length, 10000);
        expect(losses).toEqual(["kicked"]);
        expect(guest.room).toBeUndefined();
    }, 20000);

    test("against the dead is known as one in the list, and all its friends begin with the same waves", async () => {
        const [host, guest] = await openRoom(["Host", "Guest"]), looker = visit("Looker"), zombies = { level: 2, waves: 10, infection: true, start: 60 };
        const listed = () => looker.client.rooms.find((room) => room.id === host.room!.id);
        await until(listed);
        expect(listed()!.zombies).toBeUndefined();
        guest.client.send({ type: "set-options", options: { ...createOptions(), zombies } });
        await until(() => guest.errors.length);
        expect([guest.errors, host.room!.options.zombies]).toEqual([["not-allowed"], undefined]);
        // One team is no hindrance: all who live are friends.
        [host, guest].forEach(({ client }, seat) => client.send({ type: "set-choice", seat, choice: { countryId: seat, colorId: seat, startPos: seat, teamId: 0 } }));
        host.client.send({ type: "set-options", options: { ...createOptions(), zombies: { ...zombies, more: "than it should" } as typeof zombies } });
        await until(() => guest.room!.options.zombies && guest.room!.seats[1].teamId === 0 && listed()?.zombies);
        expect([guest.room!.options.zombies, listed()!.zombies]).toEqual([zombies, zombies]);
        await startMatch([host, guest]);
        expect([host, guest].map(({ matches }) => matches[0].session.descriptor.gameOpts.zombies)).toEqual([zombies, zombies]);
    });

    test("knows a guest by the name he has taken there, and so does the next one", async () => {
        const [host, guest] = await openRoom(["Host", "Guest"]);
        guest.client.rename("Tanya");
        await until(() => host.room!.members[1].name === "Tanya");
        guest.client.send({ type: "leave-room" });
        await until(() => !guest.room);
        guest.client.send({ type: "join-room", roomId: host.room!.id });
        await until(() => guest.room);
        expect(guest.client.member!.name).toBe("Tanya");
    });

    test("shows whose files differ and does not start with them", async () => {
        const [host, guest] = await openRoom(["Host", "Modder"], [{}, { fingerprint: { ...FINGERPRINT, rules: "other" } }]);
        guest.client.send({ type: "ready", ready: true });
        await until(() => host.room!.members[1].ready);
        expect(host.room!.members[1].differences).toEqual(["rules"]);
        host.client.send({ type: "start" });
        await until(() => host.errors.length);
        expect(host.errors).toEqual(["cannot-start"]);
        expect(compareFingerprints(FINGERPRINT, { ...FINGERPRINT, ai: "x", program: "y" })).toEqual(["program", "ai"]);
    });

    test("passes the host's own map on, and only that", async () => {
        const [host, guest, late] = await openRoom(["Host", "Guest", "Third"], [{ maps: [CUSTOM_MAP] }, {}, { maps: [CUSTOM_MAP] }], CUSTOM_MAP);
        await until(() => host.room!.members.every((member) => member.hasMap));
        expect(guest.client.map.state).toBe("ready");
        expect(Buffer.from(await guest.client.map.load()).equals(CUSTOM_MAP)).toBe(true);
        expect(late.client.map.percent).toBe(100);
        host.client.send({ type: "set-options", options: createOptions() });
        await until(() => guest.room!.options.mapOfficial && guest.room!.members.every((member) => member.hasMap));
        expect((await guest.client.map.load()).length).toBe(1000);
    });

    test("gets its map from whoever has it when the host leaves too early", async () => {
        const [host, waits, owner] = await openRoom(["Host", "Waits", "Owner"], [{}, {}, { maps: [CUSTOM_MAP] }], CUSTOM_MAP);
        await until(() => waits.client.member?.hasMap);
        expect(host.client.map.state).toBe("ready");
        host.client.disconnect();
        const [last, late] = [visit("Last"), visit("Late")];
        await until(() => waits.client.isHost && [last, late].every((guest) => guest.client.status === "online"));
        waits.client.disconnect();
        owner.client.disconnect();
        last.client.send({ type: "create-room", title: "Lost", options: createOptions(CUSTOM_MAP) });
        await until(() => last.client.member?.hasMap === false);
        late.client.send({ type: "join-room", roomId: last.room!.id });
        await until(() => late.client.member?.hasMap === false);
        expect(last.room!.members.map((member) => member.mapPercent)).toEqual([undefined, undefined]);
    });

    test("tells the host when his file is no map, and nobody waits for it any longer", async () => {
        const text = Buffer.from("No sections of a map in here. ".repeat(3000));
        const [host, guest] = await openRoom(["Host", "Guest"], [{ maps: [text] }], text);
        await until(() => host.errors.length);
        await until(() => guest.client.member?.hasMap === false);
        expect(host.errors).toEqual(["map-rejected"]);
        expect(guest.client.member!.mapPercent).toBeUndefined();
        expect(host.client.status).toBe("online");
    });

    test("with a password lets in only who knows it", async () => {
        const [host, guest] = ["Host", "Guest"].map((name) => visit(name));
        await until(() => host.client.status === "online" && guest.client.status === "online");
        host.client.send({ type: "create-room", title: "Closed", password: "open sesame", options: createOptions() });
        await until(() => guest.client.rooms.some((room) => room.title === "Closed" && room.locked));
        const { id: roomId } = host.room!;
        guest.client.send({ type: "join-room", roomId });
        guest.client.send({ type: "join-room", roomId, password: "sesame" });
        await until(() => guest.errors.length === 2);
        expect(guest.errors).toEqual(["room-password", "room-password"]);
        guest.client.send({ type: "join-room", roomId, password: "open sesame" });
        await until(() => guest.room);
        expect(guest.room!.locked).toBe(true);
        expect(server.log.join("\n")).not.toContain("sesame");
    });

    test("goes on under the member the host hands it to, also with a map only he has", async () => {
        const [host, heir] = await openRoom(["Host", "Heir"], [{ maps: [CUSTOM_MAP] }, { maps: [CUSTOM_MAP] }], CUSTOM_MAP);
        await until(() => host.room!.members[1].hasMap);
        host.client.send({ type: "give-host", memberId: heir.client.member!.id });
        await until(() => heir.client.isHost);
        const late = visit("Late");
        await until(() => late.client.status === "online");
        host.client.disconnect();
        late.client.send({ type: "join-room", roomId: heir.room!.id });
        await until(() => late.client.member?.hasMap);
        expect(late.room!.hostId).toBe(heir.client.member!.id);
    });

    test("tells how long the lines are, in the room and in the list", async () => {
        const [host, looker] = [(await openRoom(["Host"]))[0], visit("Looker")];
        await until(() => host.client.member!.delayMillis, 7000);
        await until(() => looker.client.rooms.find((room) => room.id === host.room!.id)?.delayMillis, 7000);
        expect(looker.client.delayMillis).toBeGreaterThan(0);
    }, 20000);

    test("keeps the seat over a break of the line", async () => {
        const [host, guest] = await openRoom(["Host", "Guest"]);
        const { id } = guest.client.member!;
        const states: string[] = [];
        guest.client.onStatusChange.subscribe((status) => states.push(status));
        guest.breakLine();
        await until(() => states.includes("online"));
        expect(states).toEqual(["reconnecting", "online"]);
        await until(() => guest.client.member?.id === id && host.room!.members[1].online);
        host.client.disconnect();
        await until(() => guest.client.isHost);
        expect(guest.room!.members).toHaveLength(1);
    });
});

describe("a match", () => {
    test("passes taunts on, and says beforehand that it can", async () => {
        const sessions = await startMatch(await openRoom(["Tanya", "Boris"])), heard: string[] = [];
        expect(sessions.map((session) => session.descriptor.taunts)).toEqual([true, true]);
        sessions.forEach((session) => session.onTaunt.subscribe(({ from, tauntNo }) => heard.push(`${session.localSlot}<${from}:${tauntNo}`)));
        sessions[1].sendTaunt(4);
        sessions[1].sendTaunt(5);
        await until(() => heard.length === 2);
        const turns = sessions[1].receivedTurns;
        await until(() => sessions.every((session) => session.receivedTurns > turns + 3));
        expect(heard.sort()).toEqual(["0<1:4", "1<1:4"]);
        sessions.forEach((session) => session.leave());
    });

    test("brings all orders to all in the same turns, also over a break and a reload", async () => {
        const storage = new Map<string, string>();
        const guests = await openRoom(["One", "Two", "Three"], [{}, { storage }]);
        const sessions = await startMatch(guests);
        expect(sessions.map((session) => session.localSlot)).toEqual([0, 1, 2]);
        expect(new Set(sessions.map((session) => JSON.stringify(session.descriptor.gameOpts))).size).toBe(1);
        for (let value = 0; value < 50; value++) {
            sessions[value % 3].giveOrders([{ type: ActionType.OrderUnits, payload: new Uint8Array([value]) }]);
            await Bun.sleep(5);
        }
        guests[2].breakLine();
        await until(() => !sessions[2].isOnline);
        await until(() => sessions[2].isOnline);
        sessions[2].giveOrders([{ type: ActionType.OrderUnits, payload: new Uint8Array([50]) }]);

        // The page is loaded again: another client with the same pass.
        const back = visit("Two", { storage });
        await until(() => back.matches.length);
        expect(guests[1].client.status).toBe("offline");
        const session = back.matches[0].session;
        session.start();
        session.reportLoaded([1, 2, 3]);
        await until(() => session.isOnline);
        session.giveOrders([{ type: ActionType.OrderUnits, payload: new Uint8Array([51]) }]);
        const last = sessions[0].receivedTurns + 20;
        const present = [sessions[0], session, sessions[2]];
        await until(() => present.every((one) => one.receivedTurns >= last));
        const turns = present.map((one) => takeAll(one).slice(0, last));
        expect(turns[1]).toEqual(turns[0]);
        expect(turns[2]).toEqual(turns[0]);
        const values = turns[0].flat().map((order) => order.payload[0]);
        expect([...values].sort((a, b) => a - b)).toEqual(Array.from({ length: 52 }, (_, index) => index));

        present.forEach((one) => one.leave());
        await until(() => guests[0].room!.phase === "lobby");
    }, 20000);

    test("goes on without the one whose files changed on the way, and without the one who left in the dark", async () => {
        const storage = new Map<string, string>();
        const guests = await openRoom(["One", "Two", "Three"], [{}, { storage }]);
        const sessions = await startMatch(guests);
        const back = visit("Two", { storage, fingerprint: { ...FINGERPRINT, program: "newer" } });
        await until(() => sessions[0].players[1].state === PlayerState.Dropped);
        expect(back.matches).toHaveLength(0);
        guests[2].breakLine();
        await until(() => !sessions[2].isOnline);
        sessions[2].leave();
        await until(() => sessions[0].players[2].state === PlayerState.Left);
        await until(() => takeAll(sessions[0]).flat().filter((order) => order.type === ActionType.DropPlayer).length === 2);
        sessions[0].leave();
    }, 20000);

    test("drops a seat nobody comes back to, and says so to him later", async () => {
        const guests = await openRoom(["One", "Two"]);
        const sessions = await startMatch(guests);
        const over: MatchOverReason[] = [];
        sessions[1].onOver.subscribe((reason) => over.push(reason));
        guests[1].away = true;
        guests[1].breakLine();
        await until(() => sessions[0].players[1].state === PlayerState.Dropped, 15000);
        expect(over).toEqual([]);
        guests[1].away = false;
        await until(() => over.length, 10000);
        expect(over).toEqual([MatchOverReason.Dropped]);
        sessions[0].leave();
    }, 40000);
});

describe("strangers", () => {
    const talk = async (messages: (string | Uint8Array)[], at = server) => {
        const socket = new WebSocket(at.url.replace("http", "ws") + SOCKET_PATH);
        await new Promise((resolve) => socket.onopen = resolve);
        const closed = new Promise<CloseEvent>((resolve) => socket.onclose = resolve as any);
        messages.forEach((message) => socket.send(message as any));
        return closed;
    };
    const hello = JSON.stringify({ type: "hello", protocol: 1, name: "X", fingerprint: FINGERPRINT });

    test("who break the rules are cut off", async () => {
        expect((await talk(["{"])).code).toBe(4001);
        expect((await talk([JSON.stringify({ type: "start" })])).code).toBe(4001);
        expect((await talk([hello, hello])).code).toBe(4001);
        expect((await talk([hello, new Uint8Array([99, 1, 2]), JSON.stringify({ type: "create-room", options: {} })])).code).toBe(4001);
        expect((await talk([hello, ...Array(200).fill(JSON.stringify({ type: "leave-room" }))])).code).toBe(4001);
        expect((await talk([hello, JSON.stringify({ type: "create-room", options: { ...createOptions(), zombies: { level: 9, waves: 10, infection: true, start: 60 } } })])).code).toBe(4001);
        expect((await talk([new Uint8Array(70 * 1024)])).code).toBe(1009);
        expect((await talk([JSON.stringify({ type: "hello", protocol: 99, name: "X", fingerprint: FINGERPRINT })])).reason).toBe("protocol");
    });

    test("need the password, and a place", async () => {
        const closed = await RunningServer.start({ SERVER_PASSWORD: "open sesame", MAX_CLIENTS: "2" });
        try {
            const enter = async (name: string, password = "open sesame") => {
                const visitor = visit(name, { password }, closed);
                await until(() => visitor.client.status === "online" || visitor.errors.length);
                return visitor;
            };
            expect((await enter("Wrong", "sesame")).errors).toEqual(["password"]);
            const player = await enter("Player");
            player.client.send({ type: "create-room", title: "", options: createOptions() });
            const passer = await enter("Passer");
            expect((await enter("Third")).errors).toEqual(["server-full"]);
            passer.client.disconnect();
            await Bun.sleep(100);
            expect((await enter("Third")).client.status).toBe("online");

            for (let guess = 0; guess < 6; guess++) {
                expect((await enter("Wrong", `sesame ${guess}`)).errors).toEqual(["password"]);
            }
            const statuses: string[] = [];
            player.client.onStatusChange.subscribe((status) => statuses.push(status));
            player.breakLine();
            await until(() => statuses.includes("online"));
            expect(player.room?.hostId).toBe(player.client.member!.id);
            expect(closed.log.join("\n")).not.toContain("sesame");
        }
        finally {
            await closed.stop();
        }
    }, 30000);
});

test("nothing personal is in the log", () => {
    expect(server.log.join("\n")).not.toMatch(/Tanya|Modder|Hello|127\.0\.0\.1/);
    expect(server.log.filter((line) => line.includes(" error "))).toEqual([]);
});
