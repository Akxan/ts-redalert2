import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { EventType } from "@/game/event/EventType";
import type { Game } from "@/game/Game";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { OrderType } from "@/game/order/OrderType";
import { isWooden, TreeFireTrait } from "@/game/trait/TreeFireTrait";
import { SpeedType } from "@/game/type/SpeedType";
import { getTile, orderUnit, plant, run, spawnUnit, startMatch } from "./matchFixture";

const TICKS_PER_SECOND = 15;
/** Where nothing else stands on the test map. */
const [X, Y] = [41, 26];

function start(timestamp: number = 7): Game {
    return startMatch({ burningTrees: true }, timestamp);
}

/** As if a weapon had taken hit points from the tree. */
function hit(game: Game, tree: any, warhead: string, damage: number): void {
    game.treeFireTrait!.onHit(tree, damage, game.rules.getWarhead(warhead), game as any);
}

function getBurning(game: Game): any[] {
    return [...game.treeFireTrait!.fires].map(({ tree }) => tree);
}

describe("what sets a tree on fire", () => {
    const game = start();
    const tree = plant(game, "TREE01", X, Y);
    /** Share of hits that light the tree. */
    const getChance = (warhead: string, damage: number) => {
        let lit = 0;
        for (let i = 0; i < 1000; i++) {
            hit(game, tree, warhead, damage);
            lit += getBurning(game).length;
            (game.treeFireTrait as any).burning.clear();
        }
        return lit / 1000;
    };

    test.each([["burning oil", "OilExplosionWH", 60], ["a terrorist", "TerrorBombWH", 100], ["a nuclear missile", "NUKE", 180]])("%s nearly always", (_, warhead, damage) => {
        expect(getChance(warhead, damage)).toBeGreaterThan(0.95);
    });

    test("tesla bolts often, the more so the stronger they are", () => {
        expect(getChance("Electric", 67)).toBeWithin(0.45, 0.62);
        expect(getChance("Shock", 25)).toBeWithin(0.14, 0.27);
    });

    test("shells and missiles sometimes", () => {
        expect(getChance("AP", 58)).toBeWithin(0.14, 0.27);
        expect(getChance("ORCAAP", 150)).toBeWithin(0.45, 0.6);
        expect(getChance("GrandCannonWH", 75)).toBeWithin(0.18, 0.35);
        expect(getChance("CometWH", 60)).toBeWithin(0.14, 0.27);
    });

    test("bullets hardly ever", () => {
        expect(getChance("SA", 11)).toBeWithin(0, 0.03);
        expect(getChance("SSA", 60)).toBeWithin(0, 0.03);
    });

    test.each(["ChronoBeam", "SonicWarhead", "Mechanical", "Controller"])("%s never", (warhead) => {
        expect(getChance(warhead, 200)).toBe(0);
    });
});

describe("what burns", () => {
    const { rules } = start();

    test.each(["TREE01", "TREE30", "POLE01"])("%s does", (name) => {
        expect(isWooden(rules.getObject(name, ObjectType.Terrain))).toBe(true);
    });

    // The rules declare crates and ice indestructible.
    test.each(["TIBTRE01", "LT_GEN01", "SIGN01", "TRFF01", "SPKR01", "HDSTN01", "BOXES01", "ICE01"])("%s does not", (name) => {
        expect(isWooden(rules.getObject(name, ObjectType.Terrain))).toBe(false);
    });
});

describe("a wreck", () => {
    /** Trees around a unit that dies on a cell of its own, as many times as there is room. */
    const wreck = (name: string, type: ObjectType, change: (unit: any) => void = () => { }) => {
        const game = start();
        let [near, far] = [0, 0];
        for (let i = 0; i < 30; i++) {
            const [x, y] = [X - 10 + (i % 6) * 4, Y - 8 + Math.floor(i / 6) * 4];
            const unit = spawnUnit(game, type, name, x, y);
            const trees = [plant(game, "TREE01", x + 1, y), plant(game, "TREE02", x, y + 2)];
            change(unit);
            game.destroyObject(unit);
            near += getBurning(game).includes(trees[0]) ? 1 : 0;
            far += getBurning(game).includes(trees[1]) ? 1 : 0;
            trees.forEach((tree) => game.destroyObject(tree));
        }
        return { near, far };
    };

    test.each([["a tank", "HTNK", ObjectType.Vehicle], ["an aircraft", "ORCA", ObjectType.Aircraft]])("of %s lights some of the trees beside it", (_, name, type) => {
        const { near, far } = wreck(name, type);
        expect(near).toBeWithin(4, 16);
        expect(far).toBe(0);
    });

    test("does not exist when somebody was erased, sank, is carried or was never made of steel", () => {
        const none = { near: 0, far: 0 };
        for (const change of [{ deathType: DeathType.Temporal }, { deathType: DeathType.Sink }, { zone: ZoneType.Air }]) {
            expect(wreck("HTNK", ObjectType.Vehicle, (unit) => Object.assign(unit, change))).toEqual(none);
        }
        expect(wreck("E1", ObjectType.Infantry)).toEqual(none);
        expect(wreck("V3ROCKET", ObjectType.Aircraft)).toEqual(none);
    });

    test("in a wood does not light more trees than there may be", () => {
        const game = start();
        const tanks: any[] = [];
        for (let y = -6; y < 7; y++) {
            for (let x = -8; x < 9; x++) {
                if (x % 3 || y % 3) {
                    plant(game, "TREE01", X + x, Y + y);
                }
                else {
                    tanks.push(spawnUnit(game, ObjectType.Vehicle, "HTNK", X + x, Y + y));
                }
            }
        }
        tanks.forEach((tank) => game.destroyObject(tank));
        expect(getBurning(game).length).toBe(24);
    });
});

describe("a burning tree", () => {
    test("loses its health step by step without an attacker and is gone after 15 to 30 seconds", () => {
        for (let seed = 1; seed <= 6; seed++) {
            const game = start(seed);
            const tree = plant(game, "TREE01", X, Y);
            const attackers: unknown[] = [];
            const losses: number[] = [];
            game.events.subscribe(EventType.ObjectDestroy, (event: any) => attackers.push(event.attackerInfo));
            hit(game, tree, "TankOGas", 100);
            const litAt = game.currentTick;
            while (!tree.isDestroyed) {
                const before = tree.healthTrait.getHitPoints();
                game.update();
                losses.push(before - tree.healthTrait.getHitPoints());
            }
            const steps = losses.filter((loss) => loss > 0);
            expect((game.currentTick - litAt) / TICKS_PER_SECOND).toBeWithin(15, 30.1);
            expect(steps.length).toBeGreaterThan(14);
            expect(Math.max(...steps)).toBeLessThan(30);
            expect(attackers).toEqual([undefined]);
            expect(getBurning(game)).toEqual([]);
        }
    });

    test("burns as long when it was nearly shot down, and is gone at once when the rest is shot away", () => {
        const game = start();
        const [weak, shot] = [plant(game, "TREE01", X, Y), plant(game, "TREE01", X + 3, Y)];
        weak.healthTrait.setHitPoints(3);
        hit(game, weak, "TankOGas", 100);
        hit(game, shot, "TankOGas", 100);
        run(game, 100);
        game.destroyObject(shot);
        expect(getBurning(game)).toEqual([weak]);
        run(game, 14 * TICKS_PER_SECOND - 100);
        expect(weak.isDestroyed).toBe(false);
        run(game, 17 * TICKS_PER_SECOND);
        expect(weak.isDestroyed).toBe(true);
    });

    test("leaves a cell that tanks can drive through", () => {
        const game = start();
        const tree = plant(game, "TREE01", X, Y);
        const getSpeed = () => game.map.terrain.getPassableSpeed(getTile(game, X, Y), SpeedType.Track, false, false);
        const isBlocked = () => game.map.terrain.findObstacles({ tile: getTile(game, X, Y), onBridge: undefined }, spy).length > 0;
        const spy = spawnUnit(game, ObjectType.Vehicle, "HTNK", X + 6, Y);
        expect(getSpeed() === 0 || isBlocked()).toBe(true);
        hit(game, tree, "TankOGas", 100);
        run(game, 31 * TICKS_PER_SECOND);
        expect(getSpeed()).toBeGreaterThan(0);
        expect(isBlocked()).toBe(false);
        orderUnit(game, spy, OrderType.Move, getTile(game, X, Y));
        run(game, 20 * TICKS_PER_SECOND);
        expect([spy.tile.rx, spy.tile.ry]).toEqual([X, Y]);
    });

    test("lights some of the trees next to it, but none farther away", () => {
        const game = start();
        const places = Array.from({ length: 20 }, (_, i) => [X - 10 + (i % 5) * 5, Y - 6 + Math.floor(i / 5) * 5]);
        const lamp = plant(game, "LT_GEN01", X - 10, Y - 5);
        const near: any[] = [];
        const far: any[] = [];
        for (const [x, y] of places) {
            hit(game, plant(game, "TREE01", x, y), "TankOGas", 100);
            near.push(plant(game, "TREE02", x + 1, y + 1));
            far.push(plant(game, "TREE02", x - 2, y));
        }
        run(game, 31 * TICKS_PER_SECOND);
        expect(near.filter((tree) => tree.isDestroyed || getBurning(game).includes(tree)).length).toBeWithin(2, 14);
        expect([...far, lamp].map((object) => object.healthTrait.getHitPoints())).toEqual([...far.map(() => 200), 200]);
    });

    test("is one of a limited number", () => {
        const game = start();
        for (let i = 0; i < 60; i++) {
            hit(game, plant(game, "TREE01", X - 8 + (i % 10) * 2, Y + Math.floor(i / 10) * 2), "TankOGas", 100);
        }
        expect(getBurning(game).length).toBe(24);
        run(game, 40 * TICKS_PER_SECOND);
        expect(getBurning(game)).toEqual([]);
    });
});

describe("attacking a tree on purpose", () => {
    const attack = (name: string, type: ObjectType, options: { burningTrees?: boolean }, seconds: number) => {
        const game = startMatch(options, 7);
        const tree = plant(game, "TREE01", X, Y);
        const unit = spawnUnit(game, type, name, X, Y + 4);
        run(game, TICKS_PER_SECOND);
        orderUnit(game, unit, OrderType.ForceAttack, getTile(game, X, Y));
        run(game, seconds * TICKS_PER_SECOND);
        return { tree, unit };
    };

    test.each([["E1", ObjectType.Infantry], ["SHK", ObjectType.Infantry], ["SREF", ObjectType.Vehicle]])("%s needs the option for it", (name, type) => {
        expect(attack(name, type, {}, 40).tree.healthTrait.getHitPoints()).toBe(200);
        const { tree, unit } = attack(name, type, { burningTrees: true }, 40);
        expect(tree.isDestroyed).toBe(true);
        expect(unit.unitOrderTrait.hasTasks()).toBe(false);
    });

    test.each([undefined, true])("a tank does it in any case (option: %p)", (burningTrees) => {
        expect(attack("HTNK", ObjectType.Vehicle, { burningTrees }, 40).tree.isDestroyed).toBe(true);
    });

    test("bullets for a soldier next to the trunk do not hurt the tree", () => {
        const game = start();
        const tree = plant(game, "TREE01", X, Y);
        const [unit, other] = [spawnUnit(game, ObjectType.Infantry, "E1", X, Y + 4), spawnUnit(game, ObjectType.Infantry, "E1", X, Y)];
        game.changeObjectOwner(other, game.getPlayerByName("Two"));
        run(game, 10 * TICKS_PER_SECOND);
        expect(other.isDestroyed || other.healthTrait.health < 100).toBe(true);
        expect(unit.isDestroyed).toBe(false);
        expect(tree.healthTrait.getHitPoints()).toBe(200);
    });
});

describe("the option", () => {
    const play = (options: { burningTrees?: boolean }) => {
        const game = startMatch(options, 7);
        const trees = [[X, Y], [X + 1, Y], [X, Y + 1], [X + 1, Y + 1]].map(([x, y]) => plant(game, "TREE01", x, y));
        const units = ["HTNK", "TTNK"].map((name, i) => spawnUnit(game, ObjectType.Vehicle, name, X + 5 * i - 2, Y + 4));
        run(game, TICKS_PER_SECOND);
        units.forEach((unit) => orderUnit(game, unit, OrderType.ForceAttack, getTile(game, X, Y)));
        const hashes = Array.from({ length: 60 }, () => {
            run(game, TICKS_PER_SECOND);
            return game.getHash();
        });
        return { game, trees, hashes };
    };

    test("matches without it have no fires and the same state as before", () => {
        const { game, hashes } = play({});
        expect(game.treeFireTrait).toBeUndefined();
        expect(play({ burningTrees: false }).hashes).toEqual(hashes);
    });

    test("two players with it see the same fires", () => {
        const [one, two] = [play({ burningTrees: true }), play({ burningTrees: true })];
        expect(one.trees.some((tree) => tree.isDestroyed)).toBe(true);
        expect(two.hashes).toEqual(one.hashes);
        expect(play({}).hashes).not.toEqual(one.hashes);
    });

    test("two players see the same trees catch fire beside the same wrecks", () => {
        const fight = () => {
            const game = start(1);
            const isLit = new Set<number>();
            for (let i = 0; i < 9; i++) {
                if (i !== 4) {
                    plant(game, "TREE01", X - 1 + (i % 3), Y - 1 + Math.floor(i / 3));
                }
            }
            const victim = spawnUnit(game, ObjectType.Vehicle, "FV", X, Y);
            game.changeObjectOwner(victim, game.getPlayerByName("Two"));
            [-4, 4].forEach((away) => spawnUnit(game, ObjectType.Vehicle, "HTNK", X + away, Y + 4));
            const hashes = Array.from({ length: 40 }, () => {
                run(game, TICKS_PER_SECOND);
                getBurning(game).forEach(({ id }) => isLit.add(id));
                return game.getHash();
            });
            return { victim, hashes, isLit };
        };
        const [one, two] = [fight(), fight()];
        expect(one.victim.isDestroyed).toBe(true);
        expect(one.isLit.size).toBeWithin(1, 9);
        expect(two.isLit).toEqual(one.isLit);
        expect(two.hashes).toEqual(one.hashes);
    });

    test("the fires are a part of the state that players compare", () => {
        const game = start();
        const tree = plant(game, "TREE01", X, Y);
        const { treeFireTrait } = game;
        const before = treeFireTrait!.getHash();
        hit(game, tree, "TankOGas", 100);
        const lit = treeFireTrait!.getHash();
        run(game, TICKS_PER_SECOND);
        expect(new Set([before, lit, treeFireTrait!.getHash()]).size).toBe(3);
        expect(game.debugGetState().traits.TreeFireTrait).toEqual([{ id: tree.id, stepsLeft: expect.any(Number) }]);
    });
});

describe("the weather and a burning tree", () => {
    const air = { rain: 0, snowfall: 0, wind: 80 };

    /** Trees in rows with a gap between them, all alight at the same time. @returns How many burnt down, were put out, and catch fire beside them */
    function burn(weather: Partial<typeof air>, isOld = false) {
        const game = start(), trait = new TreeFireTrait(isOld ? undefined : { air: { ...air, ...weather } });
        game.traits.remove(game.treeFireTrait!);
        game.treeFireTrait = trait;
        game.traits.add(trait);
        const trees = Array.from({ length: 20 }, (_, i) => plant(game, "TREE01", X - 8 + (i % 5) * 4, Y - 6 + Math.floor(i / 5) * 3));
        const others = trees.map(({ tile }) => plant(game, "TREE01", tile.rx + 1, tile.ry));
        for (let round = 0; round < 60; round++) {
            trees.filter((tree) => !getBurning(game).includes(tree)).forEach((tree) => hit(game, tree, "TankOGas", 200));
        }
        const lit = trees.filter((tree) => getBurning(game).includes(tree)).length, caught = new Set<unknown>();
        for (let second = 0; second < 35; second++) {
            run(game, TICKS_PER_SECOND);
            getBurning(game).filter((tree) => others.includes(tree)).forEach((tree) => caught.add(tree));
        }
        return { lit, burnt: trees.filter((tree) => tree.isDestroyed).length, caught: caught.size };
    }

    test("a cloudburst puts it out before it falls, snow does so more slowly, in dry air it burns down", () => {
        const [dry, wet, snowy] = [burn({}), burn({ rain: 1 }), burn({ snowfall: 1 })];
        expect(dry).toMatchObject({ lit: 20, burnt: 20 });
        expect(wet).toMatchObject({ lit: 20, burnt: 0, caught: 0 });
        expect(snowy.burnt).toBeLessThanOrEqual(3);
    });

    test("a storm carries the fire to the next trees", () => {
        expect(burn({ wind: 600 }).caught).toBeGreaterThan(burn({}).caught + 4);
    });

    test("old recordings know nothing of it", () => {
        expect(burn({ rain: 1, wind: 600 }, true)).toMatchObject({ lit: 20, burnt: 20 });
    });
});
