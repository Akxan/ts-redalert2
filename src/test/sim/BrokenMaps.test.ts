import { describe, expect, spyOn, test } from "bun:test";
import { Format5 } from "@/data/encoding/Format5";
import { MiniLzo } from "@/data/encoding/MiniLzo";
import { IniSection } from "@/data/IniSection";
import { TagRepeatType } from "@/data/map/tag/TagRepeatType";
import { TriggerActionType } from "@/data/map/trigger/TriggerActionType";
import { TriggerReader } from "@/data/map/trigger/TriggerReader";
import { getCachedTechnoRules } from "@/game/ai/thirdpartbot/builtIn/bot/logic/common/rulesCache";
import { EventType } from "@/game/event/EventType";
import { GameOptSanitizer } from "@/game/gameopts/GameOptSanitizer";
import { RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from "@/game/gameopts/constants";
import { GameEventBus } from "@/game/GameEventBus";
import { Bridges } from "@/game/map/Bridges";
import { DestroyedAllBuildingsCondition } from "@/game/trigger/condition/DestroyedAllBuildingsCondition";
import { DestroyedAllCondition } from "@/game/trigger/condition/DestroyedAllCondition";
import { TriggerManager } from "@/game/trigger/TriggerManager";

function section(entries: Record<string, string>): IniSection {
    const result = new IniSection("test");
    Object.entries(entries).forEach(([key, value]) => result.set(key, value));
    return result;
}

describe("packed data", () => {
    const letters = [21, 1, 2, 3, 4];
    const packed = [...letters, 17, 0, 0];

    test("is unpacked up to its end mark", () => {
        expect([...MiniLzo.decompress(new Uint8Array(packed), 4)]).toEqual([1, 2, 3, 4]);
        expect([...Format5.decode(new Uint8Array([packed.length, 0, 4, 0, ...packed]), 4)]).toEqual([1, 2, 3, 4]);
    });

    test("that breaks off is an error, not a search without end", () => {
        for (let length = 0; length <= letters.length; length++) {
            expect(() => MiniLzo.decompress(new Uint8Array(letters.slice(0, length)), 4)).toThrow();
        }
        expect(() => Format5.decode(new Uint8Array([100, 0, 4, 0, ...packed]), 4)).toThrow("too early");
    });
});

describe("triggers of a map", () => {
    const trigger = (attached = "<none>") => `Americans,${attached},name,0,1,1,1,0`;
    const read = (triggers: Record<string, string>, tagged: string[]) => new TriggerReader()
        .read(section(triggers), section({}), section({}), tagged.map((triggerId) => ({ id: `tag-${triggerId}`, triggerId, repeatType: TagRepeatType.Repeat })))
        .triggers.map(({ id, tag }: any) => `${id} ${tag.id}`);

    test("hang on the tag of the first one in their row", () => {
        spyOn(console, "warn").mockImplementation(() => { });
        expect(read({ a: trigger("b"), b: trigger("c"), c: trigger(), d: trigger() }, ["a"])).toEqual(["a tag-a", "b tag-a", "c tag-a"]);
        for (const order of [["a", "b"], ["b", "a"]]) {
            const triggers = { [order[0]]: trigger("shared"), [order[1]]: trigger("shared"), shared: trigger() };
            expect(read(triggers, ["a"])).toEqual(["a tag-a"]);
        }
    });

    test("that hang on each other in a circle are left out", () => {
        spyOn(console, "warn").mockImplementation(() => { });
        expect(read({ a: trigger("b"), b: trigger("a"), self: trigger("self"), good: trigger() }, ["a", "good", "self"])).toEqual(["good tag-good"]);
        expect(read({ root: trigger("a"), a: trigger("b"), b: trigger("a") }, ["root"])).toEqual(["root tag-root", "a tag-root", "b tag-root"]);
    });

    test("that force each other act once", () => {
        const forced: string[] = [];
        const force = (id: string, other: string) => ({
            id, events: [], disabled: true, houseName: "", name: id, tag: { id, repeatType: TagRepeatType.Repeat },
            actions: [{ type: TriggerActionType.ForceTrigger, triggerId: id, index: 0, params: [0, other, "0", "0", "0", "0", 0] }],
        });
        const manager = new TriggerManager();
        const context: any = {
            triggers: manager, events: new GameEventBus(), getAllPlayers: () => [],
            map: { getInitialMapObjects: () => ({ technos: [] }), getCellTags: () => [], getVariables: () => [], getTriggers: () => [force("a", "b"), force("b", "a")] },
        };
        manager.init(context);
        const forceTrigger = manager.forceTrigger.bind(manager);
        manager.forceTrigger = (id, game) => {
            forced.push(id);
            forceTrigger(id, game);
        };
        manager.forceTrigger("a", context);
        manager.forceTrigger("a", context);
        expect(forced).toEqual(["a", "b", "a", "a", "b", "a"]);
    });

    test("that count losses do not stumble over a tree", () => {
        const tree = { isBuilding: () => false, isTechno: () => false };
        const owner = { country: { id: 3 }, buildings: { size: 0 }, getOwnedObjects: () => [] };
        const base = { isBuilding: () => true, isTechno: () => true, owner };
        for (const Condition of [DestroyedAllBuildingsCondition, DestroyedAllCondition]) {
            const condition = new Condition({ params: [0, "3"] }, {});
            expect(condition.check(undefined as any, [{ type: EventType.ObjectDestroy, target: tree }])).toBe(false);
            expect(condition.check(undefined as any, [{ type: EventType.ObjectDestroy, target: base }])).toBe(true);
        }
    });
});

test("a bridge of nothing but its two heads has no pieces", () => {
    const tileAt = (rx: number, ry: number) => ({ rx, ry, z: 4, tileNum: 1 });
    const bridges: Bridges = Object.assign(Object.create(Bridges.prototype), {
        tiles: { getByMapCoords: tileAt }, tileSets: { isHighBridgeMiddleTile: () => false }, getPieceAtTile: () => undefined,
    });
    const spec = (endX: number, endY: number): any => ({ start: tileAt(10, 10), end: tileAt(endX, endY), isHigh: true });
    expect(bridges.findDestroyedPieceTiles(spec(11, 10))).toEqual([]);
    expect(bridges.canBeRepaired(spec(10, 11))).toBe(false);
    expect(bridges.findDestroyedPieceTiles(spec(14, 10)).map(({ rx, ry }) => [rx, ry])).toEqual([[11, 10], [12, 10], [13, 10]]);
    expect(bridges.findDestroyedPieceTiles(spec(10, 13)).map(({ rx, ry }) => [rx, ry])).toEqual([[10, 11], [10, 12]]);
});

test("a bot does not judge by the rules of the match before", () => {
    const matchWith = (cost: number): any => {
        const none = new Map();
        return {
            getGameObjectData: (id: number) => id ? { name: "MTNK" } : undefined,
            rulesApi: { aircraftRules: none, buildingRules: none, infantryRules: none, vehicleRules: new Map([["MTNK", { cost }]]) },
        };
    };
    const first = matchWith(700);
    expect(getCachedTechnoRules(first, 1)).toEqual({ cost: 700 } as any);
    expect(getCachedTechnoRules(matchWith(900), 1)).toEqual({ cost: 900 } as any);
    expect(getCachedTechnoRules(first, 1)).toEqual({ cost: 700 } as any);
});

test("a choice that does not exist becomes random", () => {
    const player = (countryId: number, colorId: number, startPos: number) => ({ name: "x", countryId, colorId, startPos, teamId: 0 });
    const options: any = { humanPlayers: [player(9, 8, 4), player(8, 7, 3)], aiPlayers: [undefined, player(RANDOM_COUNTRY_ID, 30, 0)] };
    GameOptSanitizer.sanitizeChoices(options, 9, 8, 4);
    expect(options).toEqual({
        humanPlayers: [player(RANDOM_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_START_POS), player(8, 7, 3)],
        aiPlayers: [undefined, player(RANDOM_COUNTRY_ID, RANDOM_COLOR_ID, 0)],
    });
});

test("a display that fails does not break the turn off", () => {
    const errors = spyOn(console, "error").mockImplementation(() => { });
    const events = new GameEventBus();
    const heard: string[] = [];
    events.subscribe(() => {
        throw new Error("no picture");
    });
    events.subscribe((event) => heard.push(event.type));
    events.subscribe("shot", () => heard.push("typed"));
    events.dispatch({ type: "shot" });
    expect(heard).toEqual(["shot", "typed"]);
    expect(errors).toHaveBeenCalledTimes(1);
    errors.mockRestore();
});
