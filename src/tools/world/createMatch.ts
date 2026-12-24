import { Engine } from '@/engine/Engine';
import { IsoCoords } from '@/engine/IsoCoords';
import { TheaterType } from '@/engine/TheaterType';
import { Coords } from '@/game/Coords';
import { GameFactory } from '@/game/GameFactory';
import { Rules } from '@/game/rules/Rules';
import { TileSets } from '@/game/theater/TileSets';
import { BoxedVar } from '@/util/BoxedVar';
/** Somebody who takes part in the match of a page. */
export interface StagePlayer {
    name: string;
    /** Names in the rules, the first one that is there counts. */
    countries: readonly string[];
    colors: readonly string[];
}
export interface StageMatch {
    game: any;
    /** Played by the visitor. */
    player: any;
    enemy: any;
}
/** @returns Place of the first wanted name, 0 if there is none of them */
export function findNamedIndex(names: readonly string[], wanted: readonly string[]): number {
    const known = names.map((name) => name.toLowerCase());
    return Math.max(0, known.indexOf(wanted.find((name) => known.includes(name.toLowerCase()))?.toLowerCase() ?? ''));
}
/** @returns Places of the country and the colour in the lists of the rules */
export function findChoices(rules: Rules, { countries, colors }: StagePlayer): { countryId: number; colorId: number } {
    return {
        countryId: findNamedIndex(rules.getMultiplayerCountries().map(({ name }) => name), countries),
        colorId: findNamedIndex([...rules.getMultiplayerColors().keys()], colors),
    };
}
/**
 * A match that nobody can win or lose, on a map without fog of war. It has begun already.
 * @param map A map file whose theater has been loaded
 * @param isWatched The visitor has no side and only looks on
 */
export function createMatch(map: any, mapName: string, players: readonly [StagePlayer, StagePlayer], isWatched = false): StageMatch {
    const theaterType = map.theaterType ?? TheaterType.Temperate, activeEngine = Engine.getActiveEngine();
    const tileSets = new TileSets(Engine.getTheaterIni(activeEngine, theaterType));
    tileSets.loadTileData(Engine.getTileData(), Engine.getTheaterSettings(activeEngine, theaterType).extension);
    const modes = Engine.getMpModes(), gameMode = modes.hasId(0) ? 0 : modes.getAll()[0]?.id ?? 0, rules = new Rules(Engine.getRules());
    const lastStart = Math.max(0, (map.startingLocations?.length ?? 0) - 1);
    const options: any = {
        gameMode, gameSpeed: 5, credits: 100000, unitCount: 0, shortGame: false, superWeapons: true, buildOffAlly: false, mcvRepacks: false, cratesAppear: false,
        destroyableBridges: true, multiEngineer: false, noDogEngiKills: false,
        mapName, mapTitle: map.getOrCreateSection?.('Basic')?.getString?.('Name') || mapName, mapDigest: '', mapSizeBytes: 0, maxSlots: 2, mapOfficial: true,
        humanPlayers: players.map((player, i) => ({
            name: player.name, ...findChoices(rules, player), startPos: Math.min(i, lastStart), teamId: i,
        })),
        aiPlayers: [],
    };
    const game: any = GameFactory.create(map, tileSets, Engine.getRules(), Engine.getArt(), Engine.getAi(), Engine.getIni(modes.getById(gameMode).rulesOverride), [], 'TestPage', Date.now(), options, modes as any,
        true, {}, undefined, new BoxedVar(false), new BoxedVar(0));
    const [player, enemy] = players.map(({ name }) => game.getPlayerByName(name));
    // Everything that is placed on the map from now on asks where the map lies in the world.
    IsoCoords.init({ x: 0, y: (game.map.mapBounds.getFullSize().width * Coords.getWorldTileSize()) / 2 });
    game.init(isWatched ? undefined : player);
    for (const owner of [player, enemy]) {
        [...owner.getOwnedObjects()].filter((object: any) => object.isUnit?.()).forEach((unit: any) => remove(game, unit));
    }
    game.checkGameEndConditions = game.updateDefeatedPlayers = () => undefined;
    for (const owner of [player, enemy]) {
        game.mapShroudTrait.revealMap(owner, game);
    }
    game.start();
    return { game, player, enemy };
}
/** Takes something off the map without a death. */
export function remove(game: any, object: any): void {
    try {
        game.unspawnObject(object);
        object.dispose?.();
    }
    catch (error) {
        console.warn('Something could not be taken off the map', object, error);
    }
}
