import { afterEach, beforeEach, expect, test } from "bun:test";
import { idleUnits } from "@/engine/renderable/entity/pip/idleUnits";
import { HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { IdleMiners } from "@/gui/screen/game/idle/IdleMiners";
import { pickFromBox } from "@/gui/screen/game/worldInteraction/boxSelection";
let now: number, game: { speed: { value: number } }, miners: any[], watch: IdleMiners;
const miner = (name: string, status = HarvesterStatus.Idle, isResting = true): any => ({ name, harvesterTrait: { status }, unitOrderTrait: { isIdle: () => isResting } });
const wait = (time: number): void => {
    for (const end = now + time; now < end;) {
        watch.update(now += 50);
    }
};
beforeEach(() => {
    now = 0;
    game = { speed: { value: 2 } };
    miners = [];
    const kinds = [{ rules: { harvester: true }, units: miners }, { rules: { harvester: false }, units: [miner("tank")] }];
    watch = new IdleMiners(game, { kinds: kinds as any });
});
afterEach(() => watch.dispose());
test("a miner that stands around for ten seconds is idle, a pause does not count", () => {
    miners.push(miner("a"), miner("b", HarvesterStatus.Harvesting), miner("c", HarvesterStatus.LookingForOreSite, false), miner("d", HarvesterStatus.LookingForOreSite));
    wait(9000);
    game.speed.value = Number.EPSILON;
    wait(60000);
    expect(idleUnits.size).toBe(0);
    game.speed.value = 2;
    wait(1600);
    expect([...idleUnits]).toEqual([miners[0], miners[3]]);
    expect(watch.getNext()).toBe(miners[0]);
    expect(watch.getNext(miners[0])).toBe(miners[3]);
    expect(watch.getNext(miners[3])).toBe(miners[0]);
});
test("it is over as soon as the miner works again or is gone, and with the match", () => {
    miners.push(miner("a"), miner("b"), miner("c"));
    wait(11000);
    expect(idleUnits.size).toBe(3);
    miners[0].harvesterTrait.status = HarvesterStatus.MovingToOreSite;
    miners.splice(1, 1);
    wait(300);
    expect([...idleUnits]).toEqual([miners[1]]);
    miners[0].harvesterTrait.status = HarvesterStatus.Idle;
    wait(5000);
    expect(idleUnits.size).toBe(1);
    watch.dispose();
    expect(idleUnits.size).toBe(0);
    expect(watch.getNext()).toBeUndefined();
});
test("a frame leaves workers alone if there are fighters among them", () => {
    const unit = (name: string, rules: object, isArmed = false, isBuilding = false) => ({ name, rules: { isSelectableCombatant: true, ...rules }, attackTrait: isArmed ? {} : undefined, isUnit: () => !isBuilding, isBuilding: () => isBuilding });
    const tank = unit("tank", {}, true), warMiner = unit("war miner", { harvester: true }, true), engineer = unit("engineer", { engineer: true }, true), yard = unit("base vehicle", { deploysInto: "GACNST" });
    const transport = unit("transport", { isSelectableCombatant: false }), dog = unit("dog", {}, true), plant = unit("plant", {}, false, true), siege = unit("siege", { deploysInto: "X" }, true);
    const pick = (...units: any[]): string[] => pickFromBox(units).map(({ name }) => name);
    expect(pick(tank, warMiner, engineer, yard, transport, dog, plant, siege)).toEqual(["tank", "transport", "dog", "siege"]);
    expect(pick(warMiner, engineer, yard, transport, plant)).toEqual(["war miner", "engineer", "base vehicle", "transport"]);
    expect(pick(warMiner)).toEqual(["war miner"]);
    expect(pick(plant)).toEqual(["plant"]);
    expect(pick(plant, plant)).toEqual([]);
});
