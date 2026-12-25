import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { UpdateQueueAction, UpdateType } from "@/game/action/UpdateQueueAction";
import { GameStatus } from "@/game/Game";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { RepeatProduction } from "@/gui/screen/game/production/RepeatProduction";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
const BUILD_TICKS = 20;
const MINUTE = 900;
const unit = (name: string, more: object = {}) => ({ name, type: ObjectType.Vehicle, buildLimit: Infinity, cost: 100, ...more });
const [TANK, FLAK, MINER, TANYA, FEW, YARD, JET] = [
    unit("MTNK"), unit("FV"), unit("HARV"), unit("TANY", { type: ObjectType.Infantry, buildLimit: 1 }), unit("FEW", { buildLimit: 3 }),
    unit("GAPILE", { type: ObjectType.Building }), unit("ORCA", { type: ObjectType.Aircraft }),
];
const ALL = [TANK, FLAK, MINER, TANYA, FEW, YARD, JET];
/** The queues and orders of the game with a factory that needs 20 ticks for everything. Orders arrive `delay` ticks after they were given. */
function setup({ delay = 1, pads = 4 } = {}) {
    const state = { hasFactory: true, isAvailable: true, delay, pads };
    const queues = new Map([[QueueType.Infantry, new ProductionQueue(QueueType.Infantry, 30, 30)], [QueueType.Vehicles, new ProductionQueue(QueueType.Vehicles, 30, 30)], [QueueType.Aircrafts, new ProductionQueue(QueueType.Aircrafts, pads, 30)]]);
    const typeOf = ({ type }: any) => type === ObjectType.Infantry ? QueueType.Infantry : type === ObjectType.Aircraft ? QueueType.Aircrafts : QueueType.Vehicles;
    const built: string[] = [], owned: any[] = [], sent: { at: number; arrivesAt: number; text: string; act: () => void }[] = [], sizes: number[] = [];
    const production = {
        getQueue: (type: QueueType) => queues.get(type)!, getQueueTypeForObject: typeOf, getQueueForObject: (rules: any) => queues.get(typeOf(rules))!,
        isAvailableForProduction: () => state.isAvailable && state.hasFactory, hasFactoryFor: () => state.hasFactory,
    };
    const player: any = { production, credits: 1e6, defeated: false, getOwnedObjectsByType: () => owned, getLimitedUnitsBuilt: () => 0 };
    const game: any = { currentTick: 0, status: GameStatus.Started, rules: { hasObject: (name: string) => ALL.some((rules) => rules.name === name), getObject: (name: string) => ALL.find((rules) => rules.name === name) } };
    const changed: QueueType[] = [];
    let quiet = 0, loud = 0;
    const send = (queueType: QueueType, updateType: UpdateType, item: any, quantity: number) => {
        const action: any = Object.assign(new UpdateQueueAction(game) as any, { player, queueType, updateType, item, quantity });
        sent.push({ at: game.currentTick, arrivesAt: game.currentTick + state.delay, text: `${UpdateType[updateType]} ${item.name} ${quantity}`, act: () => action.process() });
    };
    const repeats = new RepeatProduction(game, player, send, (queue) => changed.push(queue.type));
    let arrived = 0;
    for (const queue of queues.values()) {
        let size = 0;
        queue.onUpdate.subscribe(() => {
            const isRepeated = repeats.notice(queue);
            if (queue.currentSize > size) {
                isRepeated ? quiet++ : loud++;
            }
            size = queue.currentSize;
        });
    }
    const tick = () => {
        while (arrived < sent.length && sent[arrived].arrivesAt <= game.currentTick) {
            sent[arrived++].act();
        }
        for (const queue of queues.values()) {
            const first = queue.getFirst(), step = TANK.cost / BUILD_TICKS;
            if (first && queue.status === QueueStatus.Active && player.credits >= step) {
                player.credits -= step;
                first.creditsSpent += step;
                first.progress = first.creditsSpent / first.creditsEach;
                queue.notifyUpdated();
                if (first.progress >= 1) {
                    queue.status = QueueStatus.Ready;
                    built.push(first.rules.name);
                    owned.push(first.rules);
                    first.creditsSpent = first.progress = 0;
                    queue.shift(first.rules, 1);
                    if (queue.currentSize) {
                        queue.status = QueueStatus.Active;
                    }
                    if (queue.type === QueueType.Aircrafts) {
                        queue.maxSize = Math.max(0, state.pads - owned.filter(({ type }) => type === ObjectType.Aircraft).length);
                    }
                }
            }
        }
        game.currentTick++;
        sizes.push(queues.get(QueueType.Vehicles)!.currentSize);
    };
    const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            repeats.update();
            tick();
        }
        repeats.update();
    };
    const show = (type = QueueType.Vehicles) => queues.get(type)!.getAll().map(({ rules, quantity }) => `${rules.name} ${quantity}`).join(", ");
    return { state, player, game, repeats, built, owned, sent, run, show, queues, changed, sizes, vehicles: queues.get(QueueType.Vehicles)!, jets: queues.get(QueueType.Aircrafts)!, send, getVoices: () => ({ quiet, loud }) };
}
describe("a unit again and again", () => {
    test("one is in the works, one waits, and every finished unit brings one order", () => {
        const { repeats, run, built, sent, show, sizes, getVoices } = setup();
        expect(repeats.toggle(TANK)).toBe(true);
        run(BUILD_TICKS * 10 + 10);
        expect(built).toEqual(Array(10).fill("MTNK"));
        expect(show()).toBe("MTNK 2");
        expect(sent.map(({ text }) => text)).toEqual(["Add MTNK 2", ...Array(10).fill("Add MTNK 1")]);
        expect(Math.max(...sizes)).toBe(2);
        // Only the beginning is worth a word.
        expect(getVoices()).toEqual({ quiet: 10, loud: 1 });
    });
    test("switched off, the one in the works is finished and nothing follows", () => {
        const { repeats, run, built, show, sent } = setup();
        repeats.toggle(TANK);
        run(BUILD_TICKS + 5);
        expect(repeats.toggle(TANK)).toBe(false);
        expect(repeats.getState(TANK)).toBe(RepeatState.Off);
        run(3);
        expect(show()).toBe("MTNK 1");
        expect(sent[sent.length - 1].text).toBe("Cancel MTNK 1");
        const { length } = sent;
        run(200);
        expect([built.length, sent.length, repeats.read().kinds.length]).toEqual([2, length, 0]);
    });
    test("on and off again before the first order arrives leaves one unit and no repetition", () => {
        const { repeats, run, built } = setup({ delay: 10 });
        repeats.toggle(TANK);
        run(2);
        repeats.toggle(TANK);
        run(200);
        expect(built.length).toBe(1);
        repeats.toggle(TANK);
        run(2);
        repeats.toggle(TANK);
        repeats.toggle(TANK);
        run(BUILD_TICKS * 5 + 11);
        expect(built.length).toBe(6);
    });
    test("a slow line does not bring a second order", () => {
        for (const delay of [0, 3, 15, 19, 45]) {
            const { repeats, run, built, sent, sizes } = setup({ delay });
            repeats.toggle(TANK);
            run(1000);
            expect(sent.length).toBeLessThanOrEqual(built.length + 1);
            expect(sent.every(({ text }, i) => text === `Add MTNK ${i && delay < BUILD_TICKS ? 1 : text.slice(-1)}`)).toBe(true);
            expect(Math.max(...sizes)).toBe(2);
            expect(built.length).toBeGreaterThan(delay < BUILD_TICKS ? 45 : 10);
        }
    });
    test("buildings and heroes are built once", () => {
        const { repeats, sent } = setup();
        expect([YARD, TANYA].map((rules) => repeats.toggle(rules))).toEqual([false, false]);
        expect([YARD, TANYA, TANK].map((rules) => repeats.getState(rules))).toEqual([RepeatState.Impossible, RepeatState.Impossible, RepeatState.Off]);
        expect(sent).toEqual([]);
    });
});
describe("several kinds", () => {
    test("take turns", () => {
        const { repeats, run, built, sent } = setup();
        repeats.toggle(TANK);
        run(3);
        repeats.toggle(FLAK);
        run(3);
        repeats.toggle(MINER);
        run(BUILD_TICKS * 11);
        // The second tank was in the queue before the others were switched on.
        expect(built.slice(0, 11).join(" ")).toBe("MTNK MTNK FV HARV MTNK FV HARV MTNK FV HARV MTNK");
        expect(sent.length).toBeLessThanOrEqual(3 + built.length);
    });
    test("take turns for the only place on an airfield as well", () => {
        const { repeats, run, built, state, jets, owned } = setup({ pads: 1 });
        const other = unit("BEAG", { type: ObjectType.Aircraft });
        ALL.push(other);
        repeats.toggle(JET);
        repeats.toggle(other);
        for (let i = 0; i < 4; i++) {
            run(60);
            expect(jets.maxSize).toBe(0);
            owned.length = 0;
            jets.maxSize = state.pads;
        }
        expect(built).toEqual(["ORCA", "BEAG", "ORCA", "BEAG"]);
    });
});
describe("orders by hand", () => {
    test("come before the unit that comes by itself, in the order of the clicks", () => {
        const { repeats, run, built, show, vehicles, getVoices } = setup({ delay: 3 });
        repeats.toggle(TANK);
        run(6);
        repeats.orderByHand(vehicles, FLAK, 2);
        repeats.orderByHand(vehicles, MINER, 1);
        run(5);
        expect(show()).toBe("MTNK 1, FV 2, HARV 1, MTNK 1");
        expect(getVoices().loud).toBe(3);
        run(BUILD_TICKS * 6);
        expect(built.slice(0, 6).join(" ")).toBe("MTNK FV FV HARV MTNK MTNK");
    });
    test("of a repeated kind are extra units", () => {
        const { repeats, run, show, vehicles, built } = setup();
        repeats.toggle(TANK);
        repeats.toggle(FLAK);
        run(3);
        expect(show()).toBe("MTNK 2, FV 1");
        run(BUILD_TICKS);
        expect(show()).toBe("MTNK 1, FV 1, MTNK 1");
        repeats.orderByHand(vehicles, TANK, 3);
        run(2);
        expect(show()).toBe("MTNK 4, FV 1, MTNK 1");
        run(BUILD_TICKS * 6);
        expect(built.slice(1, 7).join(" ")).toBe("MTNK MTNK MTNK MTNK FV MTNK");
    });
    test("are not taken back when a repetition ends that has not ordered anything", () => {
        const { repeats, run, show, vehicles, sent } = setup();
        repeats.orderByHand(vehicles, TANK, 5);
        run(2);
        repeats.toggle(TANK);
        run(3);
        repeats.toggle(TANK);
        run(3);
        expect([show(), sent.length]).toEqual(["MTNK 5", 1]);
        repeats.toggle(TANK);
        expect(repeats.cancel(vehicles, TANK, false)).toBe(1);
    });
    test("get the last places of a full queue", () => {
        const { repeats, run, show, jets } = setup({ pads: 3 });
        const other = unit("BEAG", { type: ObjectType.Aircraft });
        repeats.toggle(JET);
        run(3);
        expect(jets.maxSize - jets.currentSize + repeats.getYieldingCount(jets)).toBe(2);
        repeats.orderByHand(jets, other, 2);
        run(2);
        expect(show(QueueType.Aircrafts)).toBe("ORCA 1, BEAG 2");
    });
    test("without a repetition are sent as always", () => {
        const { repeats, sent, vehicles, send, run } = setup();
        repeats.orderByHand(vehicles, FLAK, 5);
        run(2);
        expect(repeats.cancel(vehicles, FLAK, false)).toBe(1);
        expect(repeats.cancel(vehicles, FLAK, true)).toBe(5);
        send(QueueType.Vehicles, UpdateType.Cancel, FLAK, 5);
        expect(sent.map(({ text }) => text)).toEqual(["Add FV 5", "Cancel FV 5"]);
    });
});
describe("the right button", () => {
    test("holds, and nothing is ordered meanwhile", () => {
        const { repeats, run, sent, vehicles, built } = setup();
        repeats.toggle(TANK);
        run(BUILD_TICKS + 3);
        const { length } = sent;
        vehicles.status = QueueStatus.OnHold;
        run(500);
        expect([sent.length, built.length, repeats.isOn(TANK)]).toEqual([length, 1, true]);
        vehicles.status = QueueStatus.Active;
        run(BUILD_TICKS * 3);
        expect(built.length).toBe(4);
    });
    test("cancels the unit together with the next one, and ends the repetition", () => {
        const { repeats, run, vehicles, send, built } = setup();
        repeats.toggle(TANK);
        run(BUILD_TICKS + 3);
        vehicles.status = QueueStatus.OnHold;
        const quantity = repeats.cancel(vehicles, TANK, false);
        expect([quantity, repeats.isOn(TANK)]).toEqual([2, false]);
        send(QueueType.Vehicles, UpdateType.Cancel, TANK, quantity);
        run(200);
        expect([built.length, vehicles.currentSize]).toEqual([1, 0]);
    });
    test("leaves what was ordered by hand", () => {
        const { repeats, run, vehicles } = setup();
        repeats.toggle(TANK);
        run(3);
        repeats.orderByHand(vehicles, TANK, 4);
        run(2);
        expect(repeats.cancel(vehicles, TANK, false)).toBe(2);
    });
    test("takes back an order that has not arrived", () => {
        const { repeats, run, vehicles, send, built } = setup({ delay: 10 });
        repeats.toggle(TANK);
        run(2);
        const quantity = repeats.cancel(vehicles, TANK, false);
        send(QueueType.Vehicles, UpdateType.Cancel, TANK, quantity);
        run(100);
        expect(built).toEqual([]);
    });
    test("ends a repetition that is only waiting", () => {
        const { repeats, run, vehicles, state } = setup();
        state.isAvailable = false;
        repeats.toggle(TANK);
        run(20);
        expect(repeats.getState(TANK)).toBe(RepeatState.Waiting);
        expect([repeats.cancel(vehicles, TANK, false), repeats.isOn(TANK)]).toEqual([0, false]);
    });
});
describe("waits quietly and goes on", () => {
    test("without money", () => {
        const { repeats, run, player, sent, built } = setup();
        player.credits = 250;
        repeats.toggle(TANK);
        run(1000);
        expect([built.length, sent.length]).toEqual([2, 3]);
        player.credits = 200;
        run(100);
        expect(built.length).toBe(4);
    });
    test("without a building that it needs, for as long as it takes", () => {
        const { repeats, run, state, vehicles, sent, built } = setup();
        repeats.toggle(TANK);
        run(BUILD_TICKS + 3);
        state.isAvailable = false;
        vehicles.pop(TANK, 2);
        const { length } = sent;
        run(3 * MINUTE);
        expect([sent.length, repeats.getState(TANK)]).toEqual([length, RepeatState.Waiting]);
        state.isAvailable = true;
        run(BUILD_TICKS * 2 + 8);
        expect(built.length).toBe(3);
    });
    test("without a factory for a minute, then it ends", () => {
        for (const [ticks, isOn] of [[MINUTE - 20, true], [MINUTE + 10, false]] as const) {
            const { repeats, run, state, vehicles, built } = setup();
            repeats.toggle(TANK);
            run(BUILD_TICKS + 3);
            state.hasFactory = false;
            vehicles.pop(TANK, 2);
            run(ticks);
            state.hasFactory = true;
            run(BUILD_TICKS + 8);
            expect([repeats.isOn(TANK), built.length]).toEqual([isOn, isOn ? 2 : 1]);
        }
    });
    test("a new factory gives the whole minute again", () => {
        const { repeats, run, state } = setup();
        repeats.toggle(TANK);
        for (let i = 0; i < 3; i++) {
            state.hasFactory = false;
            run(MINUTE - 100);
            state.hasFactory = true;
            run(10);
        }
        expect(repeats.isOn(TANK)).toBe(true);
    });
    test("when there are as many as allowed", () => {
        const { repeats, run, owned, sent, built } = setup();
        repeats.toggle(FEW);
        run(500);
        expect([built.length, sent.map(({ text }) => text).join()]).toEqual([3, "Add FEW 2,Add FEW 1"]);
        owned.pop();
        run(50);
        expect(built.length).toBe(4);
    });
    test("when all airfields are full", () => {
        const { repeats, run, jets, owned, sent, built, state } = setup({ pads: 2 });
        repeats.toggle(JET);
        run(500);
        expect([built.length, sent.length, repeats.getState(JET)]).toEqual([2, 1, RepeatState.Waiting]);
        owned.pop();
        jets.maxSize = state.pads - owned.length;
        run(50);
        expect(built.length).toBe(3);
    });
    test("after an order that was refused on its way", () => {
        const { repeats, run, state, sizes, built, sent } = setup({ delay: 10 });
        repeats.toggle(TANK);
        run(5);
        state.isAvailable = false;
        run(20);
        state.isAvailable = true;
        run(120);
        expect(built.length).toBeGreaterThan(1);
        expect(Math.max(...sizes)).toBe(2);
        expect(sent.length).toBeLessThanOrEqual(built.length + 2);
    });
});
describe("the switches", () => {
    test("end with the player and with the match", () => {
        for (const end of [(player: any) => (player.defeated = true), (player: any) => (player.resigned = true), (_: any, game: any) => (game.status = GameStatus.Ended)]) {
            const { repeats, run, player, game, sent, changed } = setup();
            repeats.toggle(TANK);
            run(5);
            end(player, game);
            const orders = sent.length, changes = changed.length;
            run(100);
            expect([repeats.isOn(TANK), sent.length, changed.length]).toEqual([false, orders, changes + 1]);
        }
    });
    test("are plain data that brings them back", () => {
        const first = setup(), second = setup();
        first.repeats.toggle(TANK);
        first.repeats.toggle(FLAK);
        first.run(3);
        const saved = JSON.parse(JSON.stringify(first.repeats.read()));
        expect(saved.kinds).toHaveLength(2);
        second.repeats.write(saved);
        second.run(BUILD_TICKS * 4 + 5);
        expect(second.built.length).toBe(4);
        expect(new Set(second.built).size).toBe(2);
        // The voice says nothing about what the player has not just ordered.
        expect(second.getVoices().loud).toBe(0);
        second.repeats.write({ kinds: [] });
        expect(second.repeats.read()).toEqual({ kinds: [] });
    });
    test("take no nonsense", () => {
        const { repeats, run, sent } = setup();
        for (const value of [undefined, null, 5, "x", {}, { kinds: 3 }, { kinds: [null, 4, {}, { name: "NOPE", type: ObjectType.Vehicle }, { name: "GAPILE", type: ObjectType.Building }, { name: "TANY", type: ObjectType.Infantry }] }]) {
            repeats.write(value);
            run(3);
        }
        expect(sent).toEqual([]);
    });
    test("an error switches the help off and not the match", () => {
        const { repeats, run, player } = setup(), { error } = console;
        console.error = () => { };
        try {
            repeats.toggle(TANK);
            Object.defineProperty(player, "defeated", { get: () => { throw new Error("broken"); } });
            expect(() => run(50)).not.toThrow();
            expect(repeats.read().kinds).toEqual([]);
        }
        finally {
            console.error = error;
        }
    });
});
