import { describe, expect, spyOn, test } from "bun:test";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { NO_TEAM_ID, OBS_COUNTRY_ID, RANDOM_COLOR_ID } from "@/game/gameopts/constants";
import type { LanMeshAppMessage, LanMeshSnapshot } from "@/network/lan/LanMeshSession";
import { LanRoomSession, type LanRoomMesh } from "@/network/lan/LanRoomSession";
import { DEFAULT_CHOICE, type RoomOptions } from "@/network/online/gameOptions";
import { digestMap } from "@/network/online/MapTransfer";
import type { OnlineMatch } from "@/network/online/OnlineClient";
import type { Fingerprint, OnlineErrorCode, RoomState } from "@/network/online/protocol";
import { EventDispatcher } from "@/util/event";
import { createOptions, CUSTOM_MAP, FINGERPRINT, until } from "./serverFixture";

/** One computer with lines to others; messages arrive a moment later, as copies. */
class Computer implements LanRoomMesh {
    readonly onSnapshotChange = new EventDispatcher<any, LanMeshSnapshot>();
    readonly onAppMessage = new EventDispatcher<any, LanMeshAppMessage>();
    readonly lines = new Map<string, Computer>();
    readonly requests: string[] = [];
    readonly errors: OnlineErrorCode[] = [];
    readonly matches: OnlineMatch[] = [];
    readonly kept: string[] = [];
    readonly room: LanRoomSession;
    readonly id: string;
    private roomId?: string;

    constructor(public name: string, own: { maps?: Uint8Array[]; fingerprint?: Fingerprint } = {}) {
        this.id = `id-${name}`;
        this.room = new LanRoomSession(this, {
            find: async (map, digest) => map === "official.map" ? new Uint8Array(1000) : own.maps?.find((bytes) => digestMap(bytes) === digest),
            keep: async (map) => void this.kept.push(map),
        }, () => own.fingerprint ?? FINGERPRINT);
        this.room.onError.subscribe((code) => this.errors.push(code));
        this.room.onMatch.subscribe((match) => this.matches.push(match));
    }

    get state(): RoomState | undefined {
        return this.room.getSnapshot().room;
    }

    get obstacles(): string[] {
        return this.room.getSnapshot().obstacles;
    }

    host(options: RoomOptions = createOptions()): this {
        this.room.startHosting(options, { ...DEFAULT_CHOICE, countryId: 2, colorId: 1 });
        return this;
    }

    connect(...others: Computer[]): this {
        others.forEach((other) => {
            this.lines.set(other.id, other);
            other.lines.set(this.id, this);
            this.roomId ??= other.roomId;
            other.roomId ??= this.roomId;
        });
        [this, ...others].forEach((computer) => computer.changed());
        return this;
    }

    cut(...others: Computer[]): void {
        others.forEach((other) => {
            this.lines.delete(other.id);
            other.lines.delete(this.id);
        });
        [this, ...others].forEach((computer) => computer.changed());
    }

    leave(): void {
        this.roomId = undefined;
        this.cut(...this.lines.values());
    }

    changed(): void {
        this.onSnapshotChange.dispatch(this, this.getSnapshot());
    }

    getSnapshot(): LanMeshSnapshot {
        return {
            self: { id: this.id, name: this.name }, roomId: this.roomId, isInRoom: this.roomId !== undefined, directPeerCount: this.lines.size,
            members: [
                { id: this.id, name: this.name, isSelf: true, isConnected: true },
                ...[...this.lines.values()].map(({ id, name }) => ({ id, name, isSelf: false, isConnected: true })),
            ],
            activeQrPayloadText: "",
        };
    }

    ensureLocalRoom(): LanMeshSnapshot {
        this.roomId ??= "ROOM";
        return this.getSnapshot();
    }

    isConnected(peerId: string): boolean {
        return this.lines.has(peerId);
    }

    getBufferedBytes(): number {
        return 0;
    }

    sendAppMessage(peerId: string, payload: unknown): void {
        const text = JSON.stringify(payload);
        const target = this.lines.get(peerId);
        setTimeout(() => {
            if (target && this.lines.get(peerId) === target) {
                target.onAppMessage.dispatch(target, { from: { id: this.id, name: this.name }, payload: JSON.parse(text) });
            }
        }, 1);
    }

    broadcastAppMessage(payload: unknown): void {
        this.lines.forEach((_, id) => this.sendAppMessage(id, payload));
    }

    requestConnection(peerId: string, targetPeerId: string): void {
        this.requests.push(`${peerId}+${targetPeerId}`);
        this.lines.get(peerId)?.connect(this.lines.get(targetPeerId)!);
    }
}

async function openRoom(names: string[], options?: RoomOptions, own: ConstructorParameters<typeof Computer>[1] = {}): Promise<Computer[]> {
    const [host, ...guests] = names.map((name, index) => new Computer(name, index ? {} : own));
    host.host(options);
    for (const guest of guests) {
        guest.connect(host, ...guests.slice(0, guests.indexOf(guest)));
        await until(() => guest.state?.members.some(({ id }) => id === guest.id));
    }
    return [host, ...guests];
}

const seatOf = (computer: Computer, name = computer.id) => computer.state!.seats.findIndex((seat) => seat.memberId === name);

async function getReady(...guests: Computer[]): Promise<void> {
    guests.forEach((guest) => guest.room.send({ type: "ready", ready: true }));
    await until(() => guests.every(({ state }) => guests.every(({ id }) => state?.members.find((member) => member.id === id)?.ready)));
}

describe("a room without a server", () => {
    test("gives every guest a seat and tells all the same", async () => {
        const [ann, bob, cid] = await openRoom(["Ann", "Bob", "Cid"]);
        await until(() => ann.state!.members.length === 3);
        await Bun.sleep(20);
        expect(cid.state).toEqual(ann.state!);
        expect(bob.state!.seats.map((seat) => seat.kind)).toEqual(["player", "player", "player", "open", "closed", "closed", "closed", "closed"]);
        expect(ann.state!.seats[0]).toMatchObject({ countryId: 2, colorId: 1 });
        expect(ann.obstacles).toEqual(["not-ready"]);
    });

    test.each([true, false])("tells every guest whether trees burn (%p)", async (burningTrees) => {
        const [, bob] = await openRoom(["Ann", "Bob"], { ...createOptions(), burningTrees });
        expect(bob.state!.options.burningTrees).toBe(burningTrees);
    });

    test("takes choices of a guest only for his own seat, and no colour twice", async () => {
        const [ann, bob] = await openRoom(["Ann", "Bob"]);
        bob.room.send({ type: "set-choice", seat: seatOf(bob), choice: { countryId: 3, colorId: 1, startPos: 2, teamId: NO_TEAM_ID } });
        await until(() => ann.state!.seats[1].countryId === 3);
        expect(ann.state!.seats[1]).toMatchObject({ colorId: RANDOM_COLOR_ID, startPos: 2 });
        bob.room.send({ type: "set-choice", seat: 0, choice: DEFAULT_CHOICE });
        bob.room.send({ type: "set-options", options: createOptions() });
        bob.room.send({ type: "start" });
        await until(() => bob.errors.length === 3);
        expect(ann.state!.seats[0].countryId).toBe(2);
    });

    test("ignores messages out of range", async () => {
        const [ann, bob] = await openRoom(["Ann", "Bob"]);
        const errors = spyOn(console, "error").mockImplementation(() => undefined);
        const before = ann.state;
        for (const wish of [null, { type: "set-choice", seat: 99, choice: DEFAULT_CHOICE }, { type: "set-choice", seat: 1, choice: { countryId: 400 } }]) {
            bob.sendAppMessage(ann.id, { type: "room-wish", wish });
        }
        bob.sendAppMessage(ann.id, { type: "room-lines", peerIds: "all" });
        bob.sendAppMessage(ann.id, 5);
        ann.sendAppMessage(bob.id, { type: "room", room: { hostId: ann.id, members: [], seats: [] } });
        ann.sendAppMessage(bob.id, { type: "room-match", match: { gameId: "1e5" }, peerIds: [ann.id, bob.id] });
        await Bun.sleep(20);
        expect(errors).toHaveBeenCalledTimes(7);
        expect(ann.state).toEqual(before!);
        expect(bob.matches).toHaveLength(0);
        errors.mockRestore();
    });

    test("keeps names apart that would be the same", async () => {
        const ann = new Computer("Ann").host();
        const twin = new Computer("ann");
        await until(() => ann.state);
        twin.connect(ann);
        await until(() => ann.state!.members.length === 2);
        expect(ann.state!.members.map((member) => member.name)).toEqual(["Ann", "ann 2"]);
        twin.name = "Eve";
        twin.changed();
        await until(() => ann.state!.members[1].name === "Eve");
    });

    test("keeps everybody seated when the host takes another map", async () => {
        const [ann, bob, cid] = await openRoom(["Ann", "Bob", "Cid"]);
        ann.room.send({ type: "set-seat-kind", seat: 3, kind: "ai", difficulty: AiDifficulty.Normal });
        bob.room.send({ type: "set-choice", seat: 1, choice: { countryId: 4, colorId: 5, startPos: 3, teamId: 1 } });
        await until(() => cid.state!.seats[1].countryId === 4 && cid.state!.seats[3].kind === "ai");
        ann.room.send({ type: "set-options", options: { ...createOptions(), mapDigest: "cd34", maxSlots: 2 } });
        await until(() => cid.state!.options.maxSlots === 2);
        const { seats } = cid.state!;
        expect(seats[1]).toMatchObject({ memberId: bob.id, countryId: 4, colorId: 5, teamId: 1 });
        expect(seats[2]).toMatchObject({ memberId: cid.id, countryId: OBS_COUNTRY_ID });
        expect(seats[3].kind).toBe("closed");
    });

    test("sends a custom map to those who lack it", async () => {
        const [ann, bob] = await openRoom(["Ann", "Bob"], createOptions(CUSTOM_MAP), { maps: [CUSTOM_MAP] });
        await until(() => ann.state!.members.every((member) => member.hasMap));
        expect(Buffer.from(await bob.room.map.load()).equals(CUSTOM_MAP)).toBe(true);
        expect(bob.kept).toEqual(["own.map"]);
        expect(ann.kept).toEqual([]);
    });

    test("does not start while somebody has other files or no line to another guest", async () => {
        const ann = new Computer("Ann").host();
        const bob = new Computer("Bob", { fingerprint: { ...FINGERPRINT, rules: "mod" } }).connect(ann);
        const cid = new Computer("Cid").connect(ann);
        await until(() => ann.state!.members.length === 3);
        await getReady(bob, cid);
        expect(ann.obstacles).toEqual(["away", "differs"]);
        expect(ann.state!.members[1].differences).toEqual(["rules"]);
        await until(() => ann.requests.length, 8000);
        await until(() => !ann.obstacles.includes("away"));
        expect(ann.requests).toEqual([`${bob.id}+${cid.id}`]);
    }, 12000);

    test("goes on with the next member when the host is gone, who keeps the choices of all", async () => {
        const [ann, bob, cid] = await openRoom(["Ann", "Bob", "Cid"]);
        cid.room.send({ type: "set-choice", seat: 2, choice: { countryId: 6, colorId: 7, startPos: 1, teamId: 2 } });
        await until(() => bob.state!.seats[2].countryId === 6);
        ann.leave();
        await until(() => cid.state?.hostId === bob.id && cid.state.members.length === 2);
        expect(ann.state).toBeUndefined();
        expect(bob.room.getSnapshot().isHost).toBe(true);
        expect(cid.state!.seats[2]).toMatchObject({ memberId: cid.id, countryId: 6, colorId: 7, startPos: 1, teamId: 2 });
        expect(cid.state!.seats[0].kind).toBe("open");
        await getReady(cid);
        await until(() => bob.obstacles.length === 0);
        bob.room.send({ type: "start" });
        await until(() => cid.matches.length && bob.matches.length);
    });

    test("begins one match on all computers and is free again when all have left it", async () => {
        const [ann, bob, cid] = await openRoom(["Ann", "Bob", "Cid"]);
        await getReady(bob, cid);
        await until(() => ann.obstacles.length === 0);
        ann.room.send({ type: "start" });
        await until(() => [ann, bob, cid].every((computer) => computer.matches.length === 1));
        const [first, second, third] = [ann, bob, cid].map((computer) => computer.matches[0].session.descriptor);
        expect(second).toEqual({ ...first, localSlot: 1 });
        expect(third).toEqual({ ...first, localSlot: 2 });
        expect(first.gameOpts.humanPlayers.map((player) => player.name)).toEqual(["Ann", "Bob", "Cid"]);
        await until(() => ann.state!.phase === "match");

        const late = new Computer("Dan").connect(ann, bob, cid);
        await until(() => late.errors.length);
        expect(late.errors[0]).toBe("room-playing");
        bob.matches[0].session.leave();
        ann.matches[0].session.leave();
        await until(() => !cid.state!.members[0].playing && !cid.state!.members[1].playing);
        expect(cid.state!.phase).toBe("match");
        cid.matches[0].session.dispose();
        await until(() => late.state?.phase === "lobby" && late.state.members.length === 4);
    });
});
