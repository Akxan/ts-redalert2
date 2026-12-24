import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import type { Game } from "@/game/Game";
import { OrderType } from "@/game/order/OrderType";
import { getTile, orderUnit, plant, run, spawnUnit, startMatch } from "./matchFixture";

const TICKS_PER_SECOND = 15;
/** Where nothing else stands on the test map. */
const [X, Y] = [41, 26];

/** Has units fire at a tree and tells after how many seconds it fell, or undefined. */
function shootAt(game: Game, tree: any, shooters: any[], limit: number): number | undefined {
    // The shroud has to lift first.
    run(game, TICKS_PER_SECOND);
    for (const unit of shooters) {
        orderUnit(game, unit, OrderType.ForceAttack, getTile(game, tree.tile.rx, tree.tile.ry));
    }
    for (let second = 0; second < limit; second++) {
        run(game, TICKS_PER_SECOND);
        if (tree.isDestroyed) {
            return second;
        }
    }
    return undefined;
}

describe("a tree somebody fires at on purpose", () => {
    test.each([
        ["GI", "E1", 60], ["conscript", "E2", 60], ["SEAL", "GHOST", 30], ["Tanya", "TANY", 30], ["sniper", "SNIPE", 120],
        ["tesla trooper", "SHK", 60], ["flak trooper", "FLAKT", 120],
    ])("falls to a %s", (_, name, limit) => {
        const game = startMatch({ burningTrees: true });
        const tree = plant(game, "TREE01", X, Y);
        const soldier = spawnUnit(game, ObjectType.Infantry, name, X + 2, Y);
        expect(shootAt(game, tree, [soldier], limit)).toBeDefined();
        // As long as it takes to load again.
        run(game, 12 * TICKS_PER_SECOND);
        expect(soldier.unitOrderTrait.hasTasks()).toBe(false);
    });

    test.each([["tank destroyer", "TNKD", 60], ["grizzly", "MTNK", 60], ["IFV", "FV", 60]])("falls to a %s", (_, name, limit) => {
        const game = startMatch({ burningTrees: true });
        const tree = plant(game, "TREE01", X, Y);
        expect(shootAt(game, tree, [spawnUnit(game, ObjectType.Vehicle, name, X + 4, Y)], limit)).toBeDefined();
    });

    test("falls sooner to a squad", () => {
        const time = (count: number) => {
            const game = startMatch({ burningTrees: true });
            const tree = plant(game, "TREE01", X, Y);
            const squad = Array.from({ length: count }, (_, i) => spawnUnit(game, ObjectType.Infantry, "E1", X + 2, Y - 2 + i));
            return shootAt(game, tree, squad, 90)!;
        };
        expect(time(4)).toBeLessThan(time(1) / 2);
    });
});

test("bullets at a soldier do not harm the tree beside", () => {
    const game = startMatch({ burningTrees: true });
    const tree = plant(game, "TREE01", X, Y);
    const enemy = game.createUnitForPlayer(game.rules.getObject("E2", ObjectType.Infantry), game.getPlayerByName("Two"));
    game.spawnObject(enemy, getTile(game, X, Y));
    spawnUnit(game, ObjectType.Infantry, "E1", X + 2, Y);
    run(game, 20 * TICKS_PER_SECOND);
    expect(enemy.healthTrait.health).toBeLessThan(100);
    expect(tree.healthTrait.health).toBe(100);
});
