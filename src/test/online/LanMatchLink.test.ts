import { describe, expect, test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { LanMatchLink, type LanMatchMesh } from "@/network/lan/LanMatchLink";
import { PATIENCE_MILLIS } from "@/network/online/MatchAuthority";
import { MatchOverReason, PlayerState } from "@/network/online/matchMessages";
import { EventDispatcher } from "@/util/event";
import { createGameOpts, FakeClock, FakePlayer, GAME_ID } from "./matchFixture";

/** Computers with a line from each to each other. */
class FakeMeshNetwork extends FakeClock {
    readonly players: FakePlayer<LanMatchLink>[];
    readonly meshes: (LanMatchMesh & { snapshots: EventDispatcher; messages: EventDispatcher })[];
    private readonly lines = new Set<string>();
    private readonly timers = new Map<number, () => void>();

    constructor(count: number, private readonly delay = 5) {
        super();
        const ids = Array.from({ length: count }, (_, index) => `peer-${index}`);
        ids.forEach((_, a) => ids.forEach((_, b) => a !== b && this.lines.add(`${a}-${b}`)));
        this.meshes = ids.map((id, from) => {
            const snapshots = new EventDispatcher();
            const messages = new EventDispatcher();
            return {
                snapshots, messages, onSnapshotChange: snapshots, onAppMessage: messages,
                isConnected: (peerId) => this.lines.has(`${from}-${ids.indexOf(peerId)}`),
                sendAppMessage: (peerId, payload) => {
                    const to = ids.indexOf(peerId);
                    if (!this.lines.has(`${from}-${to}`)) {
                        throw new Error("No line");
                    }
                    const text = JSON.stringify(payload);
                    this.at(this.now + this.delay, () => this.lines.has(`${from}-${to}`) && this.players[to].whenIdle(() =>
                        this.meshes[to].messages.dispatch(undefined, { from: { id }, payload: JSON.parse(text) })));
                },
            };
        });
        const gameOpts = createGameOpts(ids.map((_, index) => `Player ${index + 1}`));
        this.players = ids.map((_, slot) => new FakePlayer(this, slot, new LanMatchLink(
            this.meshes[slot], { gameId: GAME_ID, gameSpeed: gameOpts.gameSpeed, peerIds: ids, localSlot: slot }, () => this.now,
            (_, callback) => {
                this.timers.set(slot, callback);
                return () => this.timers.delete(slot);
            },
        ), gameOpts));
    }

    async start(): Promise<void> {
        await this.pass(300);
        this.players.forEach((player) => player.finishLoading());
        await this.pass(2000);
    }

    /** As run(), but own messages of a leader need the queue of the page. */
    async pass(millis: number, each?: () => void): Promise<void> {
        for (let end = this.now + millis; this.now < end;) {
            this.run(4, each);
            await Promise.resolve();
            await Promise.resolve();
        }
    }

    cut(...pairs: [number, number][]): void {
        pairs.forEach(([a, b]) => {
            this.lines.delete(`${a}-${b}`);
            this.lines.delete(`${b}-${a}`);
        });
        this.meshes.forEach((mesh) => mesh.snapshots.dispatch(undefined, undefined));
    }

    /** The page of a player is closed. */
    remove(slot: number): void {
        this.cut(...this.players.filter((other) => other.slot !== slot).map((other): [number, number] => [slot, other.slot]));
        this.players[slot].link.dispose();
        this.players[slot].frame = () => undefined;
    }

    protected update(): void {
        // A page that stands still has no timers either, but its lines stay open.
        this.timers.forEach((timer, slot) => this.players[slot].isBusy || timer());
    }
}

function ordersOf(player: FakePlayer, type: ActionType): string[] {
    return player.game.orders.filter((order) => order.split(":")[2] === String(type));
}

describe("a page that stands still while its line is open", () => {
    async function load(net: FakeMeshNetwork, slots: number[]): Promise<void> {
        await net.pass(300);
        slots.forEach((slot) => net.players[slot].finishLoading());
        await net.pass(500);
    }

    const ticks = (net: FakeMeshNetwork) => net.players.map((player) => player.game.currentTick);

    test.each([1, 0])("for five minutes while loading keeps its seat, be it a guest or the leader (seat %p)", async (slow) => {
        const net = new FakeMeshNetwork(2);
        await load(net, [1 - slow]);
        net.players[slow].block(300000);
        await net.pass(300000);
        expect(ticks(net)).toEqual([0, 0]);
        net.players[slow].finishLoading();
        await net.pass(2000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, undefined]);
        expect(ticks(net).every((tick) => tick > 20)).toBe(true);
        expect(net.players.flatMap((player) => player.game.orders)).toEqual([]);
        expect(net.differences()).toEqual([]);
    }, 60000);

    test("the leader before he could answer the first question of a guest", async () => {
        const net = new FakeMeshNetwork(3);
        net.players[0].block(120000);
        await net.pass(120000);
        net.players.forEach((player) => player.finishLoading());
        await net.pass(3000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, undefined, undefined]);
        expect(ticks(net).every((tick) => tick > 20)).toBe(true);
        expect(net.differences()).toEqual([]);
    }, 60000);

    test("both at once", async () => {
        const net = new FakeMeshNetwork(2);
        await load(net, []);
        net.players[0].block(200000);
        net.players[1].block(298000);
        await net.pass(298000);
        net.players.forEach((player) => player.finishLoading());
        await net.pass(2000);
        expect(ticks(net).every((tick) => tick > 20)).toBe(true);
        expect(net.differences()).toEqual([]);
    }, 60000);

    test.each([1, 0])("for 100 seconds right after the start keeps its seat and catches up (seat %p)", async (slow) => {
        const net = new FakeMeshNetwork(2);
        await load(net, [0, 1]);
        await net.pass(700);
        net.players[slow].block(100000);
        await net.pass(100000);
        await net.pass(40000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, undefined]);
        expect(net.players.map((player) => player.session.players.map(({ state }) => state))).toEqual(
            Array(2).fill([PlayerState.Playing, PlayerState.Playing]));
        expect(Math.abs(ticks(net)[0] - ticks(net)[1])).toBeLessThan(20);
        expect(net.differences()).toEqual([]);
    }, 60000);

    test("for more than the longest time is left behind, also when it leads", async () => {
        for (const slow of [1, 0]) {
            const net = new FakeMeshNetwork(2);
            await load(net, [1 - slow]);
            net.players[slow].block(Infinity);
            await net.pass(PATIENCE_MILLIS - 10000);
            expect(ticks(net)[1 - slow]).toBe(0);
            await net.pass(60000);
            expect(ticks(net)[1 - slow]).toBeGreaterThan(20);
            expect(ordersOf(net.players[1 - slow], ActionType.DropPlayer).map((order) => order.split(":")[1])).toEqual([String(slow)]);
        }
    }, 60000);

    test("does not keep the others once its line is closed", async () => {
        const net = new FakeMeshNetwork(3);
        await load(net, [0, 1]);
        net.players[2].block(300000);
        await net.pass(20000);
        expect(ticks(net)[0]).toBe(0);
        net.remove(2);
        await net.pass(6000);
        expect(ticks(net)[0]).toBeGreaterThan(20);
        expect(net.players[0].game.orders).toEqual(net.players[1].game.orders);
    }, 60000);
});

describe("a match without a server", () => {
    test("runs on the computer of the first seat and is the same for all", async () => {
        const net = new FakeMeshNetwork(4);
        await net.start();
        let step = 0;
        await net.pass(20000, () => ++step % 37 === 0 && net.players[step % 4].order(step & 0xff));
        await net.pass(500);
        expect(net.differences()).toEqual([]);
        expect(net.players[3].game.currentTick).toBeGreaterThan(1200);
        expect(net.players[3].game.orders.length).toBeGreaterThan(100);
        expect(net.players.map((player) => player.game.orders)).toEqual(Array(4).fill(net.players[0].game.orders));
    });

    test("taunts reach everybody, whoever leads", async () => {
        const net = new FakeMeshNetwork(3), heard: string[] = [];
        net.players.forEach(({ slot, session }) => session.onTaunt.subscribe(({ from, tauntNo }) => heard.push(`${slot}<${from}:${tauntNo}`)));
        await net.start();
        net.players[0].session.sendTaunt(3);
        await net.pass(300);
        net.players[2].session.sendTaunt(5);
        await net.pass(300);
        expect(heard.sort()).toEqual(["0<0:3", "0<2:5", "1<0:3", "1<2:5", "2<0:3", "2<2:5"]);
        expect(net.differences()).toEqual([]);
    });

    test("goes on with the next leader, without losing or doubling an order", async () => {
        const net = new FakeMeshNetwork(4);
        await net.start();
        const given: number[] = [];
        let step = 0;
        const orders = () => {
            if (++step % 11 === 0 && net.players[2].session.isOnline) {
                given.push(given.length);
                net.players[2].order(given.length - 1);
            }
        };
        await net.pass(1000, orders);
        net.remove(0);
        await net.pass(1000, orders);
        net.remove(1);
        await net.pass(3000, orders);
        await net.pass(1000);
        const [, , one, two] = net.players;
        expect(ordersOf(one, ActionType.OrderUnits).map((order) => Number(order.split(":")[3]))).toEqual(given);
        expect(two.game.orders).toEqual(one.game.orders);
        expect(ordersOf(one, ActionType.DropPlayer).map((order) => order.split(":")[1])).toEqual(["0", "1"]);
        expect(net.differences()).toEqual([]);
        expect(one.session.over).toBeUndefined();
        expect(one.game.currentTick).toBeGreaterThan(300);
    });

    test("a leader who leaves the match goes on leading for the others", async () => {
        const net = new FakeMeshNetwork(3);
        await net.start();
        net.players[0].session.giveOrders([{ type: ActionType.ResignGame, payload: new Uint8Array() }]);
        net.players[0].session.leave();
        const before = net.players[1].game.currentTick;
        await net.pass(5000);
        expect(net.players[1].game.currentTick - before).toBeGreaterThan(280);
        expect(net.players[1].game.orders.map((order) => order.split(":").slice(1, 3).map(Number))).toEqual([[0, ActionType.ResignGame]]);
        // Now he leaves the room as well.
        net.remove(0);
        await net.pass(5000);
        expect(net.players[1].game.currentTick - before).toBeGreaterThan(500);
        expect(net.players[1].game.orders).toHaveLength(1);
        expect(net.differences()).toEqual([]);
    });

    test("only one side goes on when a single line breaks", async () => {
        const net = new FakeMeshNetwork(3);
        await net.start();
        net.cut([0, 1]);
        await net.pass(20000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, MatchOverReason.LineLost, undefined]);
        expect(ordersOf(net.players[2], ActionType.DropPlayer).map((order) => order.split(":")[1])).toEqual(["1"]);
        expect(net.players[0].session.players[1].state).toBe(PlayerState.Dropped);
        expect(net.differences()).toEqual([]);
    });

    test("a leader cut off from everybody else is the one who is out", async () => {
        const net = new FakeMeshNetwork(4);
        await net.start();
        net.cut([0, 1], [0, 2], [0, 3]);
        await net.pass(20000);
        expect(net.players.map((player) => player.session.over)).toEqual([MatchOverReason.LineLost, undefined, undefined, undefined]);
        const [, ...others] = net.players;
        expect(others.map((player) => player.game.orders)).toEqual(Array(3).fill(others[0].game.orders));
        expect(others[0].game.orders).toHaveLength(1);
    });

    test("of two players each goes on alone", async () => {
        const net = new FakeMeshNetwork(2);
        await net.start();
        net.cut([0, 1]);
        await net.pass(5000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, undefined]);
        expect(net.players.map((player) => ordersOf(player, ActionType.DropPlayer).map((order) => order.split(":")[1]))).toEqual([["1"], ["0"]]);
    });

    test("nonsense from one player costs him his seat, not the match", async () => {
        const net = new FakeMeshNetwork(3);
        await net.start();
        net.meshes[2].sendAppMessage("peer-0", { type: "match-up", gameId: GAME_ID, data: "////" });
        net.meshes[2].sendAppMessage("peer-1", { type: "match-down", gameId: GAME_ID, data: "" });
        net.meshes[2].sendAppMessage("peer-1", { type: "match-join", gameId: GAME_ID });
        net.meshes[2].sendAppMessage("peer-1", null);
        await net.pass(2000);
        expect(net.players.map((player) => player.session.over)).toEqual([undefined, undefined, MatchOverReason.BrokenRules]);
        expect(net.players[1].session.players[2].state).toBe(PlayerState.Dropped);
    });

    test("a leader who leaves while the others still load is replaced", async () => {
        const net = new FakeMeshNetwork(3);
        await net.pass(300);
        net.players[1].finishLoading();
        net.remove(0);
        await net.pass(1000);
        expect(net.players[1].session.receivedTurns).toBe(0);
        net.players[2].finishLoading();
        await net.pass(2000);
        expect(net.players[1].game.currentTick).toBeGreaterThan(50);
        expect(net.differences()).toEqual([]);
    });
});
