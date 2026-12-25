import { describe, expect, test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { turnTiming } from "@/network/online/gameOptions";
import { MatchAuthority, MAX_PACE_PERCENT, PATIENCE_MILLIS, SLOW_LAG_MILLIS } from "@/network/online/MatchAuthority";
import {
    ChatScope, decodeAuthorityMessage, encodeAuthorityMessage, encodePlayerMessage, MatchOverReason, MAX_MATCH_MESSAGE_BYTES, MAX_ORDER_BYTES,
    PlayerState, type PlayerMessage, type Turn,
} from "@/network/online/matchMessages";
import { MatchSession } from "@/network/online/MatchSession";
import { TurnLog } from "@/network/online/TurnLog";
import { EventDispatcher } from "@/util/event";
import { createGameOpts, FakeNetwork, GAME_ID, type FakePlayer } from "./matchFixture";

const GOOD_LINE = { delay: 20, jitter: 5 };

function maxGap(times: number[], from: number): number {
    const seen = times.filter((time) => time >= from);
    return Math.max(...seen.slice(1).map((time, index) => time - seen[index]));
}

describe("four computers over uneven lines", () => {
    test("calculate the same battle, with every order in the same tick", () => {
        const net = new FakeNetwork(4, [{ delay: 5, jitter: 2 }, { delay: 40, jitter: 40 }, { delay: 90, jitter: 60 }, { delay: 25, jitter: 120 }]);
        net.start();
        let step = 0;
        net.run(60000, () => {
            step++;
            if (step % 23 === 0) {
                net.players[step % 4].order(step & 0xff);
            }
        });
        net.run(3000);
        const { players } = net;
        expect(net.events).toEqual(["started"]);
        expect(net.differences()).toEqual([]);
        expect(players[0].game.orders.length).toBeGreaterThan(600);
        players.forEach((player) => {
            expect(player.game.orders.slice(0, 600)).toEqual(players[0].game.orders.slice(0, 600));
            expect(player.link.resets).toBe(0);
        });
        // 60 ticks a second at game speed 6, minus the delay of the line.
        players.forEach((player) => expect(player.game.currentTick).toBeGreaterThan(63 * 60));
    });

    test.each([0, 1, 2, 3, 4, 5, 6])("run game speed %p at its own pace", (speed) => {
        const net = new FakeNetwork(2, GOOD_LINE, speed);
        net.start();
        const before = net.players[0].game.currentTick;
        net.run(20000);
        const perSecond = (net.players[0].game.currentTick - before) / 20;
        expect(perSecond).toBeCloseTo([10, 12, 15, 20, 30, 45, 60][speed], 0);
    });
});

describe("the pace", () => {
    test("stays even although turns arrive unevenly", () => {
        const net = new FakeNetwork(2, { delay: 60, jitter: 80 }, 4);
        net.start();
        net.run(10000);
        const from = net.now;
        net.run(20000);
        // One tick lasts 33 ms, a frame of the test 16 ms. Without a reserve the gaps would reach 150 ms.
        const { tickTimes } = net.players[1];
        const gaps = tickTimes.filter((time) => time >= from).map((time, index, all) => index ? time - all[index - 1] : 0);
        expect(gaps.filter((gap) => gap > 64).length).toBeLessThan(gaps.length * 0.02);
    });

    test("a good line needs next to no reserve", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        net.run(5000);
        const { players } = net;
        const begin = net.now;
        players[0].order(77);
        let doneAt = 0;
        net.run(1000, () => {
            doneAt ||= players[0].game.orders.length ? net.now : 0;
        });
        expect(doneAt - begin).toBeGreaterThan(40);
        expect(doneAt - begin).toBeLessThan(160);
    });

    test("nobody waits for a slow line, and everybody learns whose it is", () => {
        const net = new FakeNetwork(3, [GOOD_LINE, GOOD_LINE, { delay: 400, jitter: 300 }]);
        net.start();
        net.run(5000);
        const from = net.now;
        net.run(20000);
        expect(maxGap(net.players[0].tickTimes, from)).toBeLessThan(100);
        expect(net.differences()).toEqual([]);
        net.players.forEach(({ session }) => {
            expect(session.speedPercent).toBe(100);
            const [one, other, slow] = session.players.map(({ delayMillis }) => delayMillis);
            expect(Math.max(one, other)).toBeLessThan(100);
            expect(slow).toBeGreaterThan(800);
        });
    });
});

test("the delay on the screen is the own one, beside the longest of all who still play", () => {
    const net = new FakeNetwork(3, [{ delay: 20, jitter: 0 }, { delay: 90, jitter: 0 }, { delay: 45, jitter: 0 }]);
    expect(net.players[0].manager.getDelay()).toEqual({ roundTrip: undefined, slowest: undefined });
    net.start();
    net.run(10000);
    const delays = () => net.players.map((player) => player.manager.getDelay());
    // There and back, and up to one step of the clock and one frame each way.
    [40, 180, 90].forEach((wanted, slot) => {
        expect(delays()[slot].roundTrip).toBeGreaterThanOrEqual(wanted);
        expect(delays()[slot].roundTrip).toBeLessThan(wanted + 30);
        expect(delays()[slot].slowest).toBeGreaterThanOrEqual(180);
    });
    net.players[1].session.leave();
    net.run(10000);
    expect(delays()[0].slowest).toBeLessThan(120);
    expect(delays()[0].roundTrip).toBeLessThan(70);
});

describe("a slow computer", () => {
    test("that stops for a second now and then slows nobody down, and its orders stay quick", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        const { players } = net;
        for (let i = 0; i < 12; i++) {
            // At its end the next frame is first in one half of the cases, what came in meanwhile in the other.
            players.forEach((player) => player.block(1120));
            net.run(5000);
            expect(players[0].session.speedPercent).toBe(100);
        }
        players[0].order(77);
        net.run(200);
        expect(players[0].game.orders).toHaveLength(1);
    });

    test("slows everybody down a little and stays in the match", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.start();
        // 60 ticks a second need 900 ms of computing time and leave too little for the picture.
        net.players[2].tickMillis = 17;
        net.players[2].renderMillis = 1;
        net.run(60000);
        const before = net.players[0].game.currentTick;
        net.run(20000);
        const perSecond = (net.players[0].game.currentTick - before) / 20;
        expect(perSecond).toBeLessThan(59);
        expect(perSecond).toBeGreaterThan(60 * 100 / MAX_PACE_PERCENT - 1);
        expect(net.authority.getState(2)).toBe(PlayerState.Playing);
        expect(net.differences()).toEqual([]);
        const lagShown = () => net.players[0].session.players.map((player) => player.lagMillis > SLOW_LAG_MILLIS);
        expect(lagShown()).toEqual([false, false, true]);
        expect(net.players[0].session.speedPercent).toBeLessThan(100);
        net.players[2].tickMillis = 1;
        net.run(90000);
        expect(lagShown()).toEqual([false, false, false]);
        expect(net.players[0].session.speedPercent).toBe(100);
        const after = net.players[0].game.currentTick;
        net.run(10000);
        expect((net.players[0].game.currentTick - after) / 10).toBeCloseTo(60, 0);
    }, 60000);

    test("that has no chance is taken out, and the others get their pace back", () => {
        const net = new FakeNetwork(3, GOOD_LINE, 6, { patienceMillis: 30000 });
        net.start();
        net.players[2].tickMillis = 60;
        net.run(180000);
        expect(net.events).toContain(`gone 2 ${MatchOverReason.TooSlow}`);
        expect(net.players[2].session.over).toBe(MatchOverReason.TooSlow);
        const before = net.players[0].game.currentTick;
        net.run(10000);
        expect((net.players[0].game.currentTick - before) / 10).toBeCloseTo(60, 0);
    }, 60000);

    test("a hidden page keeps up without frames", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        net.players[1].hidden = true;
        net.run(10000);
        const [shown, hidden] = net.players.map((player) => player.game.currentTick);
        expect(Math.abs(shown - hidden)).toBeLessThan(15);
    });
});

describe("a broken line", () => {
    test("comes back, no order is lost or executed twice", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        const { players: [stays, breaks] } = net;
        const given: number[] = [];
        const orders = () => breaks.game.orders.filter((order) => order.includes(`:1:${ActionType.OrderUnits}:`)).map((order) => Number(order.split(":")[3]));
        for (let round = 0; round < 20; round++) {
            for (let i = 0; i < 5; i++) {
                given.push(given.length);
                breaks.order(given.length - 1);
                net.run(16 + round);
            }
            // Orders just given are under way when the line breaks.
            breaks.link.break();
            net.run(round * 100);
            breaks.link.open();
            net.run(1000);
        }
        net.run(5000);
        expect(orders()).toEqual(given);
        expect(net.differences()).toEqual([]);
        expect(Math.abs(stays.game.currentTick - breaks.game.currentTick)).toBeLessThan(15);
        expect(net.authority.getState(1)).toBe(PlayerState.Playing);
    });

    test("the match goes on meanwhile, and the display learns both", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.start();
        const lines: boolean[] = [];
        net.players[1].session.onLineChange.subscribe((online) => lines.push(online));
        const before = net.players[0].game.currentTick;
        net.players[1].link.break();
        net.run(10000);
        expect(net.players[0].game.currentTick - before).toBeGreaterThan(590);
        const status = net.players[0].session.players[1];
        expect(status.state).toBe(PlayerState.Away);
        expect(status.secondsLeft).toBeGreaterThan(105);
        expect(net.players[1].session.giveOrders([{ type: ActionType.OrderUnits, payload: new Uint8Array() }])).toBe(false);
        net.players[1].link.open();
        net.run(8000);
        expect(lines).toEqual([false, true]);
        expect(net.players[0].session.players[1].state).toBe(PlayerState.Playing);
        expect(net.differences()).toEqual([]);
    });

    test("after a reload of the page the match is calculated from the start", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        net.run(60000, () => {
            if (net.now % 400 === 0) {
                net.players[net.now % 800 ? 0 : 1].order(net.now / 400 & 0xff);
            }
        });
        const { players: [stays, reloads] } = net;
        const catchUps: number[] = [];
        reloads.link.break();
        reloads.reload();
        net.run(5000);
        reloads.manager.onCatchUp.subscribe((state) => catchUps.push(state ? state.executedTurns / state.knownTurns : 1));
        reloads.link.open();
        reloads.finishLoading();
        net.run(1000);
        reloads.order(200);
        net.run(14000);
        reloads.order(201);
        net.run(2000);
        expect(Math.abs(stays.game.currentTick - reloads.game.currentTick)).toBeLessThan(15);
        expect(reloads.game.orders).toEqual(stays.game.orders);
        expect(stays.game.orders.filter((order) => /:20[01]$/.test(order))).toHaveLength(2);
        expect(net.differences()).toEqual([]);
        expect(catchUps.length).toBeGreaterThan(3);
        expect(catchUps.at(-1)).toBe(1);
    }, 60000);

    test("that stays broken costs the seat in one turn for all", () => {
        const net = new FakeNetwork(3, [GOOD_LINE, { delay: 80, jitter: 60 }, GOOD_LINE], 6, { reconnectMillis: 20000 });
        net.start();
        net.players[2].link.break();
        net.run(19000);
        expect(net.players[0].game.orders).toEqual([]);
        net.run(3000);
        expect(net.players[0].game.orders).toHaveLength(1);
        expect(net.players[0].game.orders[0]).toMatch(new RegExp(`^\\d+:2:${ActionType.DropPlayer}:$`));
        expect(net.players[1].game.orders).toEqual(net.players[0].game.orders);
        net.players[2].link.open();
        net.run(1000);
        expect(net.players[2].session.over).toBe(MatchOverReason.Dropped);
    });

    test("nobody there: the match stands still until somebody is back", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.start();
        net.players.forEach((player) => player.link.break());
        const turns = net.authority.closedTurns;
        net.run(30000);
        expect(net.authority.closedTurns).toBe(turns);
        net.players[1].link.open();
        net.run(1000);
        expect(net.authority.closedTurns).toBeGreaterThan(turns + 10);
        expect(net.authority.closedTurns).toBeLessThan(turns + 20);
    });
});

describe("leaving", () => {
    test("takes effect in the same turn everywhere; whoever resigned before is not dropped too", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.start();
        net.players[1].session.giveOrders([{ type: ActionType.ResignGame, payload: new Uint8Array() }]);
        net.players[1].session.leave();
        net.run(1000);
        net.players[2].session.leave();
        net.run(1000);
        const orders = net.players[0].game.orders.map((order) => order.split(":").slice(1, 3).map(Number));
        expect(orders).toEqual([[1, ActionType.ResignGame], [2, ActionType.DropPlayer]]);
        expect(net.players[0].session.players.map((player) => player.state)).toEqual([PlayerState.Playing, PlayerState.Left, PlayerState.Left]);
        expect(net.authority.isOver).toBe(false);
        net.players[0].session.leave();
        net.run(1000);
        expect(net.authority.isOver).toBe(true);
    });
});

test("a match that ends before its screen is open is known to be over", () => {
    const [onOpen, onBroken] = [new EventDispatcher<unknown, void>(), new EventDispatcher<unknown, void>()];
    const onMessage = new EventDispatcher<unknown, Uint8Array>();
    const link = { isOpen: false, onOpen, onBroken, onMessage, send: () => { }, reset: () => { }, close: () => { } };
    const session = new MatchSession({ gameId: GAME_ID, timestamp: 1, gameOpts: createGameOpts(["Ada", "Bob"]), localSlot: 0 }, link, () => 0);
    onMessage.dispatch(link, encodeAuthorityMessage({ kind: "over", reason: MatchOverReason.ServerStopped }));
    session.start();
    expect(session.over).toBe(MatchOverReason.ServerStopped);
});

describe("loading", () => {
    test("everybody sees the progress and nobody begins before the last one is ready", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].finishLoading();
        net.players[2].session.reportProgress(40);
        net.run(3000);
        expect(net.players[0].session.players.map((player) => player.loadPercent)).toEqual([100, 100, 40]);
        expect(net.players[0].session.receivedTurns).toBe(0);
        net.players[2].finishLoading();
        net.run(1500);
        expect(net.players.map((player) => player.game.currentTick > 20)).toEqual([true, true, true]);
    });

    test("whoever is not ready after the longest time is left behind", () => {
        const net = new FakeNetwork(3, GOOD_LINE, 6, { patienceMillis: 60000 });
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].finishLoading();
        net.run(70000);
        expect(net.events).toEqual([`gone 2 ${MatchOverReason.NotReady}`, "started"]);
        expect(net.players[0].game.orders.map((order) => order.split(":").slice(0, 3).map(Number))).toEqual([[0, 2, ActionType.DropPlayer]]);
        expect(net.differences()).toEqual([]);
    });

    test("whoever only says that he loads, or begins again and again, is left behind too", () => {
        const excuses: ((player: FakePlayer<any>) => void)[] = [
            (player) => player.session.reportProgress(40),
            (player) => {
                player.link.break();
                player.link.open();
            },
        ];
        for (const excuse of excuses) {
            const net = new FakeNetwork(2, GOOD_LINE, 6, { patienceMillis: 60000 });
            net.players.forEach((player) => player.link.open());
            net.run(200);
            net.players[0].finishLoading();
            net.run(182000, () => net.now % 5000 === 0 && excuse(net.players[1]));
            expect(net.events).toEqual([`gone 1 ${MatchOverReason.NotReady}`, "started"]);
        }
    });

    test("a page that stands still for five minutes is waited for as long as its line is open", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[2].session.reportProgress(95);
        net.run(200);
        net.players[2].block(300000);
        net.players[0].finishLoading();
        net.players[1].finishLoading();
        net.run(300000);
        expect(net.events).toEqual([]);
        expect(net.players[0].session.players.map(({ state, loadPercent }) => [state, loadPercent])).toEqual(
            [[PlayerState.Ready, 100], [PlayerState.Ready, 100], [PlayerState.Loading, 95]]);
        net.players[2].finishLoading();
        net.run(2000);
        expect(net.events).toEqual(["started"]);
        expect(net.players.map((player) => player.game.currentTick > 20)).toEqual([true, true, true]);
        expect(net.differences()).toEqual([]);
    });

    test("two slow pages at once, one after the other in two pieces", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].block(200000);
        net.players[2].block(300000);
        net.run(200000);
        net.players[1].block(97000);
        net.run(100000);
        expect(net.events).toEqual([]);
        [1, 2].forEach((slot) => net.players[slot].finishLoading());
        net.run(2000);
        expect(net.events).toEqual(["started"]);
        expect(net.differences()).toEqual([]);
    });

    test("the others begin without a page that never gets ready, after ten minutes and not before", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].block(Infinity);
        net.run(PATIENCE_MILLIS - 1000);
        expect(net.events).toEqual([]);
        net.run(3000);
        expect(net.events).toEqual([`gone 1 ${MatchOverReason.NotReady}`, "started"]);
    });

    test("a closed line and one that never came are given up as soon as in the battle", () => {
        const net = new FakeNetwork(3, GOOD_LINE, 6, { reconnectMillis: 15000 });
        [0, 1].forEach((slot) => net.players[slot].link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].link.break();
        net.run(14000);
        expect(net.events).toEqual([]);
        net.run(3000);
        expect(net.events).toEqual([1, 2].map((slot) => `gone ${slot} ${MatchOverReason.LineLost}`).concat("started"));
    });

    test("whoever does not want to wait leaves at once, and whoever waits goes on", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[0].finishLoading();
        net.players[1].finishLoading();
        net.players[2].block(100000);
        net.run(50000);
        net.players[1].session.leave();
        net.run(1000);
        expect(net.events).toEqual(["gone 1 left"]);
        net.run(50000);
        net.players[2].finishLoading();
        net.run(2000);
        expect(net.events).toEqual(["gone 1 left", "started"]);
        expect(net.players[2].game.orders).toEqual(net.players[0].game.orders);
        expect(net.differences()).toEqual([]);
    });

    test.each([100000, 300000])("a page that stands still for %p ms right after the start catches up", (millis) => {
        // On the household network a lost line is only kept for 15 seconds; this line is not lost.
        const net = new FakeNetwork(2, GOOD_LINE, 4, { reconnectMillis: 15000 });
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players.forEach((player) => player.finishLoading());
        net.run(600);
        net.players[1].block(millis);
        net.run(millis);
        expect(net.players[0].session.players[1].state).toBe(PlayerState.CatchingUp);
        expect(net.players[0].game.currentTick).toBeGreaterThan(millis / 1000 * 25);
        net.run(60000);
        expect(net.events).toEqual(["started"]);
        expect(net.players[0].session.players[1].state).toBe(PlayerState.Playing);
        expect(net.players[0].game.currentTick - net.players[1].game.currentTick).toBeLessThan(10);
        expect(net.differences()).toEqual([]);
    }, 60000);

    test("a standstill of the authority itself is nobody else's fault", () => {
        const events: string[] = [], line = { writable: true, send: () => { } };
        const authority = new MatchAuthority({ timing: turnTiming(6), playerCount: 2, reconnectMillis: 15000, patienceMillis: PATIENCE_MILLIS, events: {
            playerGone: (slot, reason) => events.push(`gone ${slot} ${reason}`),
        } }, 0);
        [0, 1].forEach((slot) => {
            authority.connect(slot, line);
            authority.receive(slot, encodePlayerMessage({ kind: "attach", receivedTurns: 0 }), 10);
        });
        authority.update(20);
        authority.disconnect(1, 1000);
        authority.update(1000);
        authority.update(PATIENCE_MILLIS * 2);
        expect(events).toEqual([]);
        for (let now = PATIENCE_MILLIS * 2; now < PATIENCE_MILLIS * 2 + 16000; now += 500) {
            authority.update(now);
        }
        expect(events).toEqual([`gone 1 ${MatchOverReason.LineLost}`]);
        expect(authority.getState(0)).toBe(PlayerState.Loading);
    });

    test("a page that is opened again loads again; a line that breaks meanwhile changes nothing", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        const states = () => net.players[0].session.players.map((player) => player.state);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        [1, 2].forEach((slot) => net.players[slot].finishLoading());
        net.run(1000);
        expect(states()).toEqual([PlayerState.Loading, PlayerState.Ready, PlayerState.Ready]);
        [1, 2].forEach((slot) => net.players[slot].link.break());
        net.players[2].reload();
        [1, 2].forEach((slot) => net.players[slot].link.open());
        net.players[0].finishLoading();
        net.run(3000);
        expect(states()).toEqual([PlayerState.Ready, PlayerState.Ready, PlayerState.Loading]);
        expect(net.players[0].session.receivedTurns).toBe(0);
        net.players[2].finishLoading();
        net.run(1500);
        expect(net.players.map((player) => player.game.currentTick > 20)).toEqual([true, true, true]);
        expect(net.differences()).toEqual([]);
    });

    test("different files are noticed before the first turn", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        const splits: any[] = [];
        net.players[0].session.onSplit.subscribe((split) => splits.push(split));
        net.players.forEach((player) => player.link.open());
        net.run(200);
        net.players[1].game.map.tiles.getAll()[0].z = 0;
        net.players[1].game.state = 5;
        net.players.forEach((player) => player.finishLoading());
        net.run(2000);
        expect(net.players.map((player) => player.session.over)).toEqual([MatchOverReason.FilesDiffer, MatchOverReason.FilesDiffer]);
        expect(splits).toHaveLength(1);
        expect(splits[0].turn).toBe(0);
        expect(splits[0].reports.map((report: any) => report.checksum[2])).toEqual([1, 5]);
    });
});

describe("a flood", () => {
    const orders = (count: number, bytes = 0) => Array.from({ length: count }, () => ({ type: ActionType.OrderUnits, payload: new Uint8Array(bytes) }));

    test("of orders is cut off, before the first turn as well as later", () => {
        const net = new FakeNetwork(2, GOOD_LINE);
        net.players.forEach((player) => player.link.open());
        net.run(200);
        const flood = () => {
            net.players[1].session.giveOrders(orders(900));
            net.run(1000);
            return net.events.filter((event) => event === "refused 1 Too many orders").length;
        };
        expect(flood()).toBe(0);
        net.run(60000);
        expect(flood()).toBe(1);
        net.players[1].reload();
        net.players[1].link.open();
        net.run(200);
        net.players.forEach((player) => player.finishLoading());
        net.run(1500);
        expect([flood(), flood()]).toEqual([1, 2]);
        expect(net.differences()).toEqual([]);
    });

    test("of big orders by all goes out in pieces every line can carry", () => {
        const net = new FakeNetwork(4, GOOD_LINE);
        net.start();
        let longest = 0;
        net.players[0].link.onMessage.subscribe((message) => longest = Math.max(longest, message.length));
        net.players.forEach((player) => player.session.giveOrders(orders(7, MAX_ORDER_BYTES)));
        net.run(3000);
        expect(longest).toBeLessThan(MAX_MATCH_MESSAGE_BYTES);
        expect(net.players.map((player) => player.game.orders.length)).toEqual([28, 28, 28, 28]);
        expect(net.differences()).toEqual([]);
    });

    test("does not end the match when somebody takes nothing until his turns are forgotten", () => {
        const authority = new MatchAuthority({
            timing: turnTiming(6), playerCount: 2, reconnectMillis: 120000, patienceMillis: 180000, log: new TurnLog(40000),
        }, 0);
        const heard: Uint8Array[] = [];
        let writable = true, now = 0;
        const say = (slot: number, message: PlayerMessage) => authority.receive(slot, encodePlayerMessage(message), now);
        authority.connect(0, { writable: true, send: () => { } });
        authority.connect(1, { get writable() { return writable; }, send: (bytes) => heard.push(bytes) });
        [0, 1].forEach((slot) => {
            say(slot, { kind: "attach", receivedTurns: 0 });
            say(slot, { kind: "loaded", checksum: [1] });
        });
        for (let index = 0; now < 60000; now += 50) {
            authority.update(now);
            writable = now < 5000;
            if (now % 1000 === 0) {
                say(0, { kind: "orders", firstIndex: index++, orders: orders(1, MAX_ORDER_BYTES) });
                say(1, { kind: "confirm", executedTurns: authority.closedTurns });
            }
        }
        expect(authority.getState(1)).toBe(PlayerState.Dropped);
        expect(decodeAuthorityMessage(heard.at(-1)!)).toEqual({ kind: "over", reason: MatchOverReason.TooLate });
        expect(authority.isRunning).toBe(true);
    });
});

describe("the log of all turns", () => {
    const turnOf = (index: number, bytes = 9): Turn => Array.from({ length: index % 7 === 0 ? index % 3 : 0 }, (_, slot) =>
        ({ slot, type: ActionType.OrderUnits, payload: new Uint8Array(bytes).fill(index + slot) }));

    test("gives them back as they were, from any one on, in pieces that fit into a message", () => {
        const log = new TurnLog(), turns = Array.from({ length: 3000 }, (_, index) => turnOf(index));
        turns.forEach((turn) => log.append(turn));
        expect([log.length, log.firstKept]).toEqual([3000, 0]);
        expect([...log.entries()]).toEqual(turns);
        for (const from of [0, 1, 255, 256, 257, 1500, 2559, 2560, 2999]) {
            expect(log.read(from, 1e9)).toEqual(turns.slice(from));
            expect(log.read(from, 1)).toEqual([turns[from]]);
        }
        expect(log.read(3000, 1e9)).toEqual([]);
        for (let from = 0; from < turns.length;) {
            const piece = log.read(from, 2000);
            expect(encodeAuthorityMessage({ kind: "turns", firstTurn: from, pacePercent: 100, closedAt: 0, turns: piece }).length).toBeLessThan(2010);
            expect(piece).toEqual(turns.slice(from, from += piece.length));
        }
    });

    test("forgets the oldest ones when they take too much memory", () => {
        const log = new TurnLog(100_000), turns = Array.from({ length: 5000 }, (_, index) => turnOf(index, 500));
        turns.forEach((turn) => log.append(turn));
        expect(log.length).toBe(5000);
        expect(log.firstKept).toBeWithin(3000, 4500);
        expect(log.read(log.firstKept, 1e9)).toEqual(turns.slice(log.firstKept));
        expect(() => log.read(log.firstKept - 1, 1e9)).toThrow(RangeError);
    });
});

describe("checksums", () => {
    test("a computer that calculated something else is reported to all, once, with the turn and the parts", () => {
        const net = new FakeNetwork(3, GOOD_LINE);
        net.start();
        net.run(10000);
        const splits: any[][] = net.players.map((player) => {
            const seen: any[] = [];
            player.session.onSplit.subscribe((split) => seen.push(split));
            return seen;
        });
        const turn = net.authority.closedTurns;
        net.players[1].game.state++;
        net.run(20000);
        expect(net.events.at(-1)).toMatch(/^split \d+$/);
        splits.forEach((seen) => {
            expect(seen).toHaveLength(1);
            expect(seen[0].turn - turn).toBeLessThan(70);
            expect(seen[0].turn).toBeGreaterThanOrEqual(turn);
            const objects = Object.fromEntries(seen[0].reports.map((report: any) => [report.slot, report.checksum[2]]));
            expect(objects[0]).toBe(objects[2]);
            expect(objects[1]).not.toBe(objects[0]);
        });
    });
});

describe("chat", () => {
    test("reaches exactly those it is meant for", () => {
        const net = new FakeNetwork(4, GOOD_LINE);
        net.start();
        const heard = net.players.map((player) => {
            const texts: string[] = [];
            player.session.onChat.subscribe(({ from, text }) => texts.push(`${from}:${text}`));
            return texts;
        });
        net.players[0].session.sendChat(ChatScope.All, [], "to all");
        net.players[1].session.sendChat(ChatScope.Allies, [1, 3], "allies");
        net.run(500);
        expect(heard).toEqual([["0:to all"], ["0:to all", "1:allies"], ["0:to all"], ["0:to all", "1:allies"]]);
    });
});
