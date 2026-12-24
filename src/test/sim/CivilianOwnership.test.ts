import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { Country } from "@/game/Country";
import { Game } from "@/game/Game";
import { Player } from "@/game/Player";
import { PlayerList } from "@/game/PlayerList";
import { GarrisonTrait } from "@/game/gameobject/trait/GarrisonTrait";
import { PlayerFactory } from "@/game/player/PlayerFactory";
import { CountryRules } from "@/game/rules/CountryRules";

function createCountryRules(name: string, side: string, multiplay: boolean): any {
    const strings: Record<string, string> = { UIName: `Name:${name}`, UITooltip: `STT:${name}`, Side: side };
    return new CountryRules(name).readIni({
        name,
        getString: (key: string) => strings[key] ?? "",
        getBool: (key: string) => key === "Multiplay" && multiplay,
        getArray: () => [],
    });
}

function createGame() {
    const rules: any = {
        countryRules: new Map([
            ["Russians", createCountryRules("Russians", "Nod", true)],
            ["Neutral", createCountryRules("Neutral", "Civilian", false)],
        ]),
        colors: new Map(),
    };
    const player = new Player("Player", new Country(rules.countryRules.get("Russians")));
    const neutral = new PlayerFactory(rules, {}, []).createNeutral(rules, "@@NEUTRAL@@");
    const playerList = new PlayerList();
    playerList.addPlayer(player);
    playerList.addPlayer(neutral);

    const destroyed: any[] = [];
    const game: any = Object.create(Game.prototype);
    Object.assign(game, {
        playerList,
        traits: { filter: () => [] },
        events: { dispatch: () => { } },
        destroyObject: (obj: any) => destroyed.push(obj),
    });
    return { game, player, neutral, destroyed };
}

function createBuilding(id: string, rules: any = {}, extra: any = {}): any {
    return {
        id,
        name: id,
        type: ObjectType.Building,
        rules,
        isDestroyed: false,
        isBuilding: () => true,
        onOwnerChange: () => { },
        ...extra,
    };
}

describe("civilian ownership", () => {
    test("the neutral player is found by its numeric side", () => {
        const { game, neutral } = createGame();
        expect(game.getCivilianPlayer()).toBe(neutral);
    });

    test("a defeated player's captured tech building goes back to neutral", () => {
        const { game, player, neutral, destroyed } = createGame();
        const derrick = createBuilding("CAOILD", { returnable: true, needsEngineer: true });
        const barracks = createBuilding("NAHAND");
        player.addOwnedObject(derrick);
        player.addOwnedObject(barracks);

        game.removeAllPlayerAssets(player);

        expect(derrick.owner).toBe(neutral);
        expect(neutral.getOwnedObjects()).toEqual([derrick]);
        expect(destroyed).toContain(barracks);
        expect(destroyed).not.toContain(derrick);
    });

    test("a building goes back to neutral once its garrison is gone", () => {
        const { game, player, neutral } = createGame();
        const building = createBuilding("CAWASH01", {}, {
            tile: { rx: 5, ry: 5, z: 0 },
            art: { foundation: { width: 2, height: 2 } },
        });
        player.addOwnedObject(building);
        game.map = { tiles: { getByMapCoords: () => undefined }, mapBounds: {} };
        const garrison: any = new GarrisonTrait(building, 0.25, 10);
        garrison.units.push({ owner: player, rules: { speedType: "Foot" } });

        garrison.evacuate(game);

        expect(garrison.isOccupied()).toBe(false);
        expect(building.owner).toBe(neutral);
    });
});
