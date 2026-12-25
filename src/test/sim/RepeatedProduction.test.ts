import { expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionType } from "@/game/action/ActionType";
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { EventType } from "@/game/event/EventType";
import type { GameOpts } from "@/game/gameopts/GameOpts";
import { GameStatus } from "@/game/Game";
import { ZombieLevel } from "@/game/horde/zombieOpts";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { RepeatProduction } from "@/gui/screen/game/production/RepeatProduction";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
import { hasGameFiles, startMatch } from "./headlessMatch";
/** Orders of a slow line arrive this many ticks late. */
const DELAY = 6;
/** A base in a real match without a screen, whose orders take the way through bytes like those of an online match. */
async function setup(options: Partial<GameOpts> = {}) {
    const match = await startMatch("2_reconcile.map", options, {}, { size: 60, level: () => 0 }), { game } = match, [player] = game.getCombatants() as any[];
    const base = ["GACNST", "GAPOWR", "GAPOWR", "GAPOWR", "GAREFN", "GAPILE", "GAWEAP", "GAAIRC"].map((name, i) => match.spawn(name, 0, 36 + 6 * (i % 4), 40 + 8 * Math.floor(i / 4)));
    const actions = new ActionFactory(), built: string[] = [], sent: { at: number; bytes: Uint8Array; text: string }[] = [], repeatedGrowth: boolean[] = [];
    new ActionFactoryReg().register(actions, game, undefined as any);
    game.events.subscribe(EventType.FactoryProduceUnit, ({ target }: any) => target.owner === player && built.push(target.name));
    let count = 0, arrived = 0;
    const send = (queueType: QueueType, updateType: UpdateType, item?: any, quantity?: number) => {
        const action: any = Object.assign(actions.create(ActionType.UpdateQueue), { player, queueType, updateType, item, quantity });
        sent.push({ at: game.currentTick + DELAY, bytes: action.serialize(), text: action.print() });
        count++;
    };
    const repeats = new RepeatProduction(game, player, send, () => { });
    player.production.onQueueUpdate.subscribe((queue: any) => repeatedGrowth.push(repeats.notice(queue)));
    const run = (ticks: number, until = () => false) => {
        for (let i = 0; i < ticks && !until(); i++) {
            for (; sent[arrived]?.at <= game.currentTick; arrived++) {
                const action: any = actions.create(ActionType.UpdateQueue);
                action.unserialize(sent[arrived].bytes);
                action.player = player;
                action.process();
            }
            match.step(1);
            repeats.update();
        }
    };
    const rules = (name: string, type = ObjectType.Infantry): any => game.rules.getObject(name, type);
    player.credits = 100000;
    run(2);
    return { match, game, player, base, built, sent, repeats, run, rules, send, getCount: () => count, infantry: player.production.getQueue(QueueType.Infantry), vehicles: player.production.getQueue(QueueType.Vehicles) };
}
test.skipIf(!hasGameFiles)("ten of a kind come out one after the other, with one order for each", async () => {
    const { repeats, run, rules, built, getCount, infantry, player } = await setup();
    repeats.toggle(rules("E1"));
    run(6000, () => built.length === 10);
    expect(built).toEqual(Array(10).fill("E1"));
    expect(getCount()).toBeLessThanOrEqual(1 + built.length);
    run(DELAY + 2);
    expect(infantry.currentSize).toBe(2);
    expect(player.credits).toBeGreaterThan(100000 - 12 * rules("E1").cost);
    repeats.toggle(rules("E1"));
    run(3000);
    expect([built.length, infantry.currentSize, repeats.read().kinds.length]).toEqual([11, 0, 0]);
}, 60000);
test.skipIf(!hasGameFiles)("two kinds take turns, and an order by hand comes first", async () => {
    const { repeats, run, rules, built, infantry, vehicles } = await setup(), tank = rules("MTNK", ObjectType.Vehicle), flak = rules("FV", ObjectType.Vehicle);
    repeats.toggle(rules("E1"));
    repeats.toggle(rules("ADOG"));
    repeats.toggle(tank);
    run(9000, () => built.filter((name) => name !== "MTNK").length >= 9);
    const soldiers = built.filter((name) => name !== "MTNK");
    // The second one was in the queue before the dogs were switched on.
    expect(soldiers.join(" ")).toBe("E1 E1 ADOG E1 ADOG E1 ADOG E1 ADOG");
    expect(built).toContain("MTNK");
    run(DELAY + 2);
    const seen = built.length;
    repeats.orderByHand(infantry, rules("ENGINEER"), 2);
    repeats.orderByHand(vehicles, flak, 1);
    run(6000, () => built.length > seen + 12);
    const later = built.slice(seen).filter((name) => !["MTNK", "FV"].includes(name)), cars = built.slice(seen).filter((name) => ["MTNK", "FV"].includes(name));
    expect(later.slice(1, 3)).toEqual(["ENGINEER", "ENGINEER"]);
    expect(cars.slice(0, 3)).toEqual(["MTNK", "FV", "MTNK"]);
}, 60000);
test.skipIf(!hasGameFiles)("it stands still without money and goes on when there is some", async () => {
    const { repeats, run, rules, built, player, getCount } = await setup();
    player.credits = Math.round(rules("E1").cost * 2.5);
    repeats.toggle(rules("E1"));
    run(3000);
    const orders = getCount();
    expect([built.length, player.credits]).toEqual([2, 0]);
    run(3000);
    expect([built.length, getCount()]).toEqual([2, orders]);
    player.credits = rules("E1").cost * 3;
    run(3000);
    expect(built.length).toBe(5);
}, 60000);
test.skipIf(!hasGameFiles)("it survives the loss of the barracks for a while, and airfields that are full", async () => {
    const { repeats, run, rules, built, base, game, match, infantry, player } = await setup();
    const jet = rules("ORCA", ObjectType.Aircraft);
    repeats.toggle(jet);
    run(9000, () => built.filter((name) => name === "ORCA").length === 4);
    run(600);
    expect([built.filter((name) => name === "ORCA").length, repeats.getState(jet)]).toEqual([4, RepeatState.Waiting]);
    const [lost] = player.getOwnedObjectsByType(ObjectType.Aircraft, true);
    game.destroyObject(lost, undefined as any);
    run(2000, () => built.filter((name) => name === "ORCA").length === 5);
    expect(built.filter((name) => name === "ORCA").length).toBe(5);
    repeats.toggle(rules("E1"));
    run(60);
    game.destroyObject(base[5], undefined as any);
    run(300);
    expect([infantry.currentSize, repeats.getState(rules("E1"))]).toEqual([0, RepeatState.Waiting]);
    const before = built.length;
    const barracks = match.spawn("GAPILE", 0, 60, 60);
    run(1000);
    expect(built.length).toBeGreaterThan(before + 2);
    expect(infantry.status).not.toBe(QueueStatus.OnHold);
    game.destroyObject(barracks, undefined as any);
    run(1000);
    expect(repeats.isOn(rules("E1"))).toBe(false);
}, 60000);
test.skipIf(!hasGameFiles)("it works against the dead, and ends when the base is lost", async () => {
    const { repeats, run, rules, built, game, player, getCount } = await setup({
        zombies: { level: ZombieLevel.Easy, waves: 2, infection: true, start: 0 }, humanPlayers: [{ name: "one", countryId: 0, colorId: 0, startPos: 0, teamId: 0 }], shortGame: true,
    } as Partial<GameOpts>);
    expect(!!game.hordeTrait).toBe(true);
    repeats.toggle(rules("E1"));
    run(3000, () => built.length === 5);
    expect(built).toEqual(Array(5).fill("E1"));
    // People escape from the ruins and fight on.
    for (let i = 0; i < 20 && !player.defeated; i++) {
        [...player.getOwnedObjects()].forEach((object: any) => object.isDestroyed || game.destroyObject(object, undefined as any));
        run(20);
    }
    const orders = getCount();
    expect([player.defeated || game.status === GameStatus.Ended, repeats.isOn(rules("E1"))]).toEqual([true, false]);
    run(200);
    expect(getCount()).toBe(orders);
}, 60000);
