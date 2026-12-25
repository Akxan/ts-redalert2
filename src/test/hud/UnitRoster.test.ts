import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { InflictDamageEvent } from "@/game/event/InflictDamageEvent";
import type { Game } from "@/game/Game";
import { ALARM_TIME, type RosterKind, UnitRoster } from "@/gui/screen/game/component/hud/roster/UnitRoster";
import { spawnUnit, startMatch } from "../sim/matchFixture";
const { Aircraft, Infantry, Vehicle } = ObjectType;
function start(): { game: Game; player: any; roster: UnitRoster; place: (type: ObjectType, name: string) => any } {
    const game = startMatch(), player = game.localPlayer as any, roster = new UnitRoster(game, player);
    let column = 0;
    roster.init();
    return { game, player, roster, place: (type, name) => spawnUnit(game, type, name, 30 + (column++ % 12), 12 + Math.floor(column / 12)) };
}
const list = (roster: UnitRoster): string[] => roster.kinds.map(({ name, units, aboard }) => `${name} ${units.length}${aboard ? "+" + aboard : ""}`);
const find = (roster: UnitRoster, name: string): RosterKind => roster.kinds.find((kind) => kind.name === name)!;
describe("UnitRoster", () => {
    test("shows soldiers, vehicles, aircraft and ships, in the same order whatever comes first", () => {
        const { roster, place } = start();
        for (const [type, name] of [[Vehicle, "DEST"], [Aircraft, "ORCA"], [Vehicle, "HARV"], [Vehicle, "MTNK"], [Infantry, "DOG"], [Infantry, "E1"], [Infantry, "E1"]] as const) {
            place(type, name);
        }
        roster.count(0);
        expect(list(roster)).toEqual(["E1 2", "DOG 1", "HARV 1", "MTNK 1", "AMCV 1", "ORCA 1", "DEST 1"]);
        const { game, roster: other, place: placeOther } = start();
        for (const [type, name] of [[Infantry, "E1"], [Vehicle, "MTNK"], [Infantry, "DOG"], [Vehicle, "HARV"], [Aircraft, "ORCA"], [Vehicle, "DEST"]] as const) {
            placeOther(type, name);
        }
        other.count(0);
        expect(other.kinds.map(({ name }) => name)).toEqual(roster.kinds.map(({ name }) => name));
        expect(find(other, "MTNK").cameo).toBe((game.art.getObject("MTNK", Vehicle) as any).cameo);
    });
    test("units inside of something are counted apart, and those of others or without a place in any selection not at all", () => {
        const { game, roster, place } = start();
        const soldiers = [place(Infantry, "E1"), place(Infantry, "E1"), place(Infantry, "E1")];
        game.limboObject(soldiers[0], { selected: false, controlGroup: undefined, inTransport: true });
        game.changeObjectOwner(soldiers[1], game.getPlayerByName("Two"));
        // Comes with planes that only it can send out.
        place(Vehicle, "CARRIER");
        place(Aircraft, "HORNET");
        roster.count(0);
        expect(list(roster)).toEqual(["E1 1+1", "AMCV 1", "CARRIER 1"]);
        game.limboObject(soldiers[2], { selected: false, controlGroup: undefined, inTransport: true });
        roster.count(0);
        expect(find(roster, "E1")).toMatchObject({ units: [], aboard: 2 });
    });
    test("tells how many are selected and how they are", () => {
        const { game, roster, place } = start();
        const [first, second] = [place(Vehicle, "MTNK"), place(Vehicle, "MTNK")];
        game.getUnitSelection().addToSelection(second);
        first.healthTrait.health = 50;
        roster.count(0);
        expect(find(roster, "MTNK")).toMatchObject({ selected: 1, health: 0.75 });
    });
    test("an empty kind keeps its place for a moment, so that no click hits the next one", () => {
        const { game, roster, place } = start();
        const dog = place(Infantry, "DOG");
        roster.count(0);
        game.destroyObject(dog);
        roster.count(1000);
        expect(list(roster)).toEqual(["DOG 0", "AMCV 1"]);
        roster.count(3900);
        expect(list(roster)).toEqual(["DOG 0", "AMCV 1"]);
        roster.count(4000);
        expect(list(roster)).toEqual(["AMCV 1"]);
        place(Infantry, "DOG");
        roster.count(4100);
        expect(list(roster)).toEqual(["DOG 1", "AMCV 1"]);
    });
    test("counts again only when something has changed, or after a while because of repairs", () => {
        const { game, roster, place } = start();
        expect(roster.update(0)).toBe(true);
        expect([10, 20, 249].map((now) => roster.update(now))).toEqual([false, false, false]);
        expect(roster.update(250)).toBe(true);
        const tank = place(Vehicle, "MTNK");
        expect([260, 270].map((now) => roster.update(now))).toEqual([true, false]);
        game.getUnitSelection().addToSelection(tank);
        expect([280, 290].map((now) => roster.update(now))).toEqual([true, false]);
        game.changeObjectOwner(tank, game.getPlayerByName("Two"));
        expect([300, 310].map((now) => roster.update(now))).toEqual([true, false]);
        roster.dispose();
        place(Vehicle, "MTNK");
        expect(roster.update(320)).toBe(false);
    });
    test("a hit starts the alarm of the kind, the next one waits until it is over", () => {
        const { game, roster, place } = start();
        const tank = place(Vehicle, "MTNK"), dog = place(Infantry, "DOG");
        const hit = (): void => game.events.dispatch(new InflictDamageEvent(tank, undefined as any, 10, 90, 100));
        roster.update(0);
        hit();
        roster.update(1000);
        hit();
        roster.update(1000 + ALARM_TIME - 1);
        expect([tank, dog].map(({ name }) => find(roster, name).alarmAt)).toEqual([1000, -Infinity]);
        hit();
        roster.update(1000 + ALARM_TIME);
        expect(find(roster, "MTNK").alarmAt).toBe(1000 + ALARM_TIME);
    });
    test("leaves the match as it is", () => {
        const { game, player, roster } = start();
        const getTypes = (): unknown[] => [...player.objectsByType.keys()], types = getTypes(), hash = game.getHash();
        expect(types).not.toContain(Aircraft);
        roster.update(0);
        roster.count(1);
        expect(getTypes()).toEqual(types);
        expect(game.getHash()).toBe(hash);
    });
});
