/**
 * Plays many matches with artificial players and tells what they cost the server and what a player notices.
 *
 *   bun src/test/online/loadTest.ts [--rooms 20] [--players 8] [--minutes 3] [--hostile 1] [--url https://host --password x]
 *
 * Without an address it starts the server of this folder. The players live in several processes, so that they do not
 * measure themselves. With "hostile" other visitors try to be a nuisance at the same time, see disturbers.ts.
 */
import { spawnSync } from "node:child_process";
import { ActionType } from "@/game/action/ActionType";
import type { MatchSession } from "@/network/online/MatchSession";
import { disturb } from "./disturbers";
import { createOptions, RunningServer, until, Visitor } from "./serverFixture";

const ROOMS_PER_PROCESS = 5;
/** Matches run for this long before the measurement begins. */
const WARM_UP_MILLIS = 5000;
const MILLIS_BETWEEN_ORDERS = 500;
const TURNS_PER_CHECKSUM = 60;
/** What a message costs on the line besides its content: frame of the WebSocket, TLS, TCP and IP. */
const WRAPPING_BYTES = 80;

interface Result {
    orderDelays: number[];
    turnDelays: number[];
    players: number;
    /** Matches that ended early and matches whose computers calculated different things. */
    broken: number;
    sent: { bytes: number; messages: number };
    received: { bytes: number; messages: number };
}

const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((part) => part.trim().split(" ")));
const rooms = Number(args.rooms ?? 20), players = Number(args.players ?? 8), minutes = Number(args.minutes ?? 3);
let isMeasuring = false;

/** Counts what goes over the lines of this process. */
function countTraffic(result: Result): void {
    const count = (total: Result["sent"], data: string | ArrayBuffer | Uint8Array): void => {
        if (isMeasuring) {
            total.messages++;
            total.bytes += typeof data === "string" ? Buffer.byteLength(data) : data.byteLength;
        }
    };
    globalThis.WebSocket = class extends WebSocket {
        constructor(url: string) {
            super(url);
            this.addEventListener("message", ({ data }) => count(result.received, data));
        }
        override send(data: string | Uint8Array<ArrayBuffer>): void {
            count(result.sent, data);
            super.send(data);
        }
    } as typeof WebSocket;
}

/** Executes every turn at once and gives orders at random times, as somebody who plays quickly. */
class Player {
    private readonly givenAt = new Map<number, number>();
    private turns = 0;
    private orders = 0;
    private digest = 0;

    constructor(private readonly session: MatchSession, private readonly result: Result) {
        session.onTurns.subscribe(() => this.play());
        session.onOver.subscribe(() => result.broken++);
        session.onSplit.subscribe(() => result.broken++);
        session.start();
        session.reportLoaded([1, 2, 3]);
        this.giveOrderLater();
    }

    private play(): void {
        const now = performance.now();
        for (let turn = this.session.takeTurn(this.turns); turn; turn = this.session.takeTurn(this.turns)) {
            for (const { slot, payload } of turn) {
                const number = Buffer.from(payload).readUInt32LE(0);
                this.digest = Math.imul(this.digest ^ slot ^ number, 0x01000193) >>> 0;
                if (slot === this.session.localSlot && isMeasuring) {
                    this.result.orderDelays.push(now - this.givenAt.get(number)!);
                }
            }
            if (++this.turns % TURNS_PER_CHECKSUM === 0) {
                this.session.reportChecksum(this.turns, [this.digest]);
            }
        }
        this.session.confirm(this.turns);
    }

    private giveOrderLater(): void {
        setTimeout(() => {
            const payload = Buffer.alloc(4 + Math.floor(Math.random() * 60), 1);
            payload.writeUInt32LE(this.orders);
            this.givenAt.set(this.orders++, performance.now());
            this.session.giveOrders([{ type: ActionType.OrderUnits, payload }]);
            this.giveOrderLater();
        }, -Math.log(1 - Math.random()) * MILLIS_BETWEEN_ORDERS);
    }
}

async function openMatch(url: string, room: number): Promise<MatchSession[]> {
    const guests = Array.from({ length: players }, (_, seat) => new Visitor({ url } as RunningServer, `Player ${room}.${seat}`, { password: args.password }));
    const [host, ...others] = guests;
    await until(() => guests.every(({ client }) => client.status === "online"), 30000);
    host.client.send({ type: "create-room", title: `Room ${room}`, options: { ...createOptions(), maxSlots: players } });
    await until(() => host.room, 30000);
    others.forEach(({ client }) => client.send({ type: "join-room", roomId: host.room!.id }));
    await until(() => guests.every((guest) => guest.room?.members.length === players), 30000);
    others.forEach(({ client }) => client.send({ type: "ready", ready: true }));
    await until(() => host.room!.members.every((member) => member.ready && member.hasMap), 30000);
    host.client.send({ type: "start" });
    await until(() => guests.every((guest) => guest.matches.length), 30000);
    return guests.map((guest) => guest.matches[0].session);
}

/** How much later than in an even rhythm the turns arrive. */
function measureRhythm(session: MatchSession, result: Result): () => void {
    const arrivals: number[] = [];
    session.onTurns.subscribe(({ firstTurn, lastTurn }) => {
        for (let turn = firstTurn; isMeasuring && turn <= lastTurn; turn++) {
            arrivals.push(performance.now() - turn * session.timing.turnMillis);
        }
    });
    return () => {
        const earliest = Math.min(...arrivals);
        result.turnDelays.push(...arrivals.map((arrival) => arrival - earliest));
    };
}

async function playRooms(url: string, first: number, count: number): Promise<Result> {
    const result: Result = { orderDelays: [], turnDelays: [], players: count * players, broken: 0, sent: { bytes: 0, messages: 0 }, received: { bytes: 0, messages: 0 } };
    countTraffic(result);
    const rhythms: (() => void)[] = [];
    for (let room = first; room < first + count; room++) {
        const sessions = await openMatch(url, room);
        rhythms.push(measureRhythm(sessions[0], result));
        sessions.forEach((session) => new Player(session, result));
    }
    await Bun.sleep(WARM_UP_MILLIS);
    isMeasuring = true;
    await Bun.sleep(minutes * 60000);
    isMeasuring = false;
    rhythms.forEach((finish) => finish());
    return result;
}

/** Processor seconds a process has used so far, and its memory in MB. */
function readUsage(pid: number): { seconds: number; megabytes: number } {
    const [time, kilobytes] = String(spawnSync("ps", ["-o", "time=,rss=", "-p", String(pid)]).stdout).trim().split(/\s+/);
    return { seconds: time.split(/[:-]/).reduce((sum, part) => sum * 60 + Number(part), 0), megabytes: Number(kilobytes) / 1024 };
}

function describeMillis(values: number[]): string {
    const sorted = values.sort((a, b) => a - b), at = (share: number): string => sorted[Math.floor((sorted.length - 1) * share)].toFixed(0);
    return `half within ${at(0.5)} ms, 95% ${at(0.95)} ms, 99% ${at(0.99)} ms, 99.9% ${at(0.999)} ms, longest ${at(1)} ms (${sorted.length})`;
}

async function untilAllPlay(url: string): Promise<void> {
    while ((await (await fetch(`${url}/healthz`)).json()).matches < rooms) {
        await Bun.sleep(500);
    }
}

async function main(): Promise<void> {
    const server = args.url ? undefined : await RunningServer.start({
        MAX_CLIENTS: "1000", MAX_CLIENTS_PER_ADDRESS: "1000", MAX_ROOMS: String(rooms + 1), ...(args.password && { SERVER_PASSWORD: args.password }),
    });
    const url = server?.url ?? args.url;
    const starts = Array.from({ length: Math.ceil(rooms / ROOMS_PER_PROCESS) }, (_, index) => index * ROOMS_PER_PROCESS);
    const groups = starts.map((first) => Bun.spawn([
        process.execPath, import.meta.path, "--from", String(first), "--rooms", String(Math.min(ROOMS_PER_PROCESS, rooms - first)), "--players", String(players),
        "--minutes", String(minutes), "--url", url, ...(args.password ? ["--password", args.password] : []),
    ], { stdout: "pipe" }));
    await untilAllPlay(url);
    const nuisance = args.hostile ? disturb(url) : undefined;
    let highest = 0;
    const began = { at: 0, seconds: 0 };
    const watch = setInterval(() => {
        const { seconds, megabytes } = readUsage(server!.pid);
        if (!began.at) {
            Object.assign(began, { at: performance.now(), seconds });
        }
        highest = Math.max(highest, megabytes);
    }, 2000);
    if (!server) {
        clearInterval(watch);
    }
    const results: Result[] = await Promise.all(groups.map(async (group) => JSON.parse(await new Response(group.stdout).text())));
    const sum = (pick: (result: Result) => number): number => results.reduce((total, result) => total + pick(result), 0);
    const seconds = minutes * 60, people = sum((result) => result.players);
    console.log(`${rooms} rooms with ${players} players each, ${minutes} minutes${nuisance ? `, disturbed by: ${nuisance.describe()}` : ""}`);
    if (server) {
        const share = (readUsage(server.pid).seconds - began.seconds) / (performance.now() - began.at) * 1000;
        console.log(`server: ${(share * 100).toFixed(1)}% of one processor core, at most ${highest.toFixed(0)} MB of memory`);
    }
    for (const [title, pick] of [["to a player", (result: Result) => result.received], ["from a player", (result: Result) => result.sent]] as const) {
        const bytes = sum((result) => pick(result).bytes) / people / seconds, messages = sum((result) => pick(result).messages) / people / seconds;
        console.log(`${title}: ${messages.toFixed(1)} messages a second, ${(bytes / 1024).toFixed(2)} KB/s, on the line about ${((bytes + messages * WRAPPING_BYTES) / 1024).toFixed(2)} KB/s`);
    }
    console.log(`an order comes back in a turn: ${describeMillis(results.flatMap((result) => result.orderDelays))}`);
    console.log(`a turn is late by: ${describeMillis(results.flatMap((result) => result.turnDelays))}`);
    console.log(`matches that broke or split: ${sum((result) => result.broken)}`);
    nuisance?.stop();
    await server?.stop();
    process.exit(0);
}

if (args.from) {
    await Bun.write(Bun.stdout, JSON.stringify(await playRooms(args.url, Number(args.from), rooms)));
    process.exit(0);
}
await main();
