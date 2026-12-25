import { AI_CHOICES, NO_TEAM_ID, OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from '@/game/gameopts/constants';
import { AiDifficulty, type AiPlayerInfo, type GameOpts, type HumanPlayerInfo } from '@/game/gameopts/GameOpts';
import { GameSpeed } from '@/game/GameSpeed';
import { readZombieOpts, type ZombieOpts } from '@/game/horde/zombieOpts';
import { isWeatherMode, type WeatherMode } from '@/game/weather/WeatherMode';
import { ProtocolError } from './ByteStream';
import { MAX_PLAYERS } from './matchMessages';

export const MAX_NAME_LENGTH = 24;
export const MAX_TITLE_LENGTH = 40;
/** Original maps are below 1 MB, big ones made by players reach about 3 MB. */
export const MAX_MAP_BYTES = 4 * 1024 * 1024;
const MAX_MAP_NAME_LENGTH = 128;
const MAX_COUNTRY_ID = 31;
const MAX_COLOR_ID = 31;
const MAX_TEAM_ID = 3;
const TARGET_TURN_MILLIS = 1000 / 15;

/** Everything the host decides about a match, except who takes part. */
export type RoomOptions = Omit<GameOpts, 'humanPlayers' | 'aiPlayers' | 'unknown'>;

export interface SeatChoice {
    countryId: number;
    colorId: number;
    startPos: number;
    teamId: number;
}

export const DEFAULT_CHOICE: Readonly<SeatChoice> = Object.freeze({
    countryId: RANDOM_COUNTRY_ID, colorId: RANDOM_COLOR_ID, startPos: RANDOM_START_POS, teamId: NO_TEAM_ID,
});

export function choiceOf({ countryId, colorId, startPos, teamId }: SeatChoice): SeatChoice {
    return { countryId, colorId, startPos, teamId };
}

export interface TurnTiming {
    tickMillis: number;
    ticksPerTurn: number;
    turnMillis: number;
}

/** About fifteen turns a second at any game speed; the slowest speeds have one tick in each turn. */
export function turnTiming(gameSpeed: number): TurnTiming {
    const tickMillis = 1000 / (GameSpeed.computeGameSpeed(gameSpeed) * GameSpeed.BASE_TICKS_PER_SECOND);
    const ticksPerTurn = Math.max(1, Math.round(TARGET_TURN_MILLIS / tickMillis));
    return { tickMillis, ticksPerTurn, turnMillis: tickMillis * ticksPerTurn };
}

/**
 * Names reach the replay file, where commas, colons and line breaks separate fields, and "@@" marks
 * players of the computer.
 */
export function cleanPlayerName(raw: unknown): string {
    const name = String(raw ?? '')
        .normalize('NFC')
        .replace(/[\p{C}\p{Zl}\p{Zp},:;@]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return shorten(name, MAX_NAME_LENGTH);
}

export function uniqueName(wanted: string, taken: Iterable<string>, fallback: string): string {
    const used = new Set([...taken].map((name) => name.toLowerCase()));
    const base = wanted || fallback;
    let name = base;
    for (let number = 2; used.has(name.toLowerCase()); number++) {
        const suffix = ` ${number}`;
        name = shorten(base, MAX_NAME_LENGTH - suffix.length) + suffix;
    }
    return name;
}

export function cleanTitle(raw: unknown): string {
    return shorten(String(raw ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').trim(), MAX_TITLE_LENGTH);
}

/** Lengths count as in a text field, where a rare character or a picture takes two places; none is cut in half. */
function shorten(text: string, maxLength: number): string {
    const isHalf = (text.codePointAt(maxLength - 1) ?? 0) > 0xffff;
    return text.slice(0, isHalf ? maxLength - 1 : maxLength).trimEnd();
}

/**
 * A plain file name: the map is looked up in the player's own folders and kept there. Nothing but maps, because the game
 * reads rules and archives from these folders when it starts.
 */
export function isMapFileName(name: string): boolean {
    return name.length <= MAX_MAP_NAME_LENGTH && /^[^\p{C}\\/:*?"<>|]+\.(map|mpr|yrm)$/iu.test(name) && !name.startsWith('.');
}

export function cleanRoomOptions(raw: unknown): RoomOptions {
    const from = asRecord(raw);
    const mapName = asText(from.mapName, MAX_MAP_NAME_LENGTH, 'mapName');
    if (!isMapFileName(mapName)) {
        throw new ProtocolError('mapName is not a file name');
    }
    const mapDigest = asText(from.mapDigest, 8, 'mapDigest');
    if (!/^[0-9a-f]{1,8}$/.test(mapDigest)) {
        throw new ProtocolError('mapDigest is not a digest');
    }
    return {
        gameMode: asInteger(from.gameMode, 0, 255, 'gameMode'),
        gameSpeed: asInteger(from.gameSpeed, 0, 6, 'gameSpeed'),
        credits: asInteger(from.credits, 0, 1_000_000, 'credits'),
        unitCount: asInteger(from.unitCount, 0, 255, 'unitCount'),
        shortGame: from.shortGame === true,
        superWeapons: from.superWeapons === true,
        buildOffAlly: from.buildOffAlly === true,
        mcvRepacks: from.mcvRepacks === true,
        cratesAppear: from.cratesAppear === true,
        hostTeams: from.hostTeams === true,
        destroyableBridges: from.destroyableBridges === true,
        multiEngineer: from.multiEngineer === true,
        noDogEngiKills: from.noDogEngiKills === true,
        burningTrees: from.burningTrees === true,
        breakableTerrain: from.breakableTerrain === true,
        conduction: from.conduction === true,
        weather: asWeather(from.weather),
        zombies: asZombies(from.zombies),
        instantCapture: from.instantCapture === true,
        delayedOils: from.delayedOils === true,
        balanceChanges: from.balanceChanges === true,
        mapName,
        mapTitle: cleanTitle(from.mapTitle) || mapName,
        mapDigest,
        mapSizeBytes: asInteger(from.mapSizeBytes, 1, MAX_MAP_BYTES, 'mapSizeBytes'),
        maxSlots: asInteger(from.maxSlots, 2, MAX_PLAYERS, 'maxSlots'),
        mapOfficial: from.mapOfficial === true,
    };
}

export function cleanSeatChoice(raw: unknown): SeatChoice {
    const from = asRecord(raw);
    const countryId = asInteger(from.countryId, OBS_COUNTRY_ID, MAX_COUNTRY_ID, 'countryId');
    if (countryId === OBS_COUNTRY_ID) {
        return { ...DEFAULT_CHOICE, countryId };
    }
    if (countryId === -1) {
        throw new ProtocolError('countryId is out of range');
    }
    return {
        countryId,
        colorId: asChoice(from.colorId, RANDOM_COLOR_ID, MAX_COLOR_ID, 'colorId'),
        startPos: asChoice(from.startPos, RANDOM_START_POS, MAX_PLAYERS - 1, 'startPos'),
        teamId: asChoice(from.teamId, NO_TEAM_ID, MAX_TEAM_ID, 'teamId'),
    };
}

/** Difficulties every computer can play; bots a player added himself are only known to him. */
export function cleanAiDifficulty(raw: unknown): AiDifficulty {
    if (raw !== AiDifficulty.Normal && !AI_CHOICES.includes(raw as AiDifficulty)) {
        throw new ProtocolError('Opponent of the computer not available in a network match');
    }
    return raw as AiDifficulty;
}

/** The complete options of a match as they reach a player: a broken one must not get as far as the simulation. */
export function cleanGameOpts(raw: unknown): GameOpts {
    const from = asRecord(raw);
    const humanPlayers = asList(from.humanPlayers, 'humanPlayers').map((player): HumanPlayerInfo => {
        const name = asText(asRecord(player).name, MAX_NAME_LENGTH, 'name');
        if (!name || cleanPlayerName(name) !== name) {
            throw new ProtocolError('Name of a player is not clean');
        }
        return { name, ...cleanSeatChoice(player) };
    });
    if (new Set(humanPlayers.map((player) => player.name)).size !== humanPlayers.length) {
        throw new ProtocolError('Two players with the same name');
    }
    const aiPlayers = asList(from.aiPlayers, 'aiPlayers').map((player): AiPlayerInfo | undefined => player === null || player === undefined
        ? undefined
        : { difficulty: cleanAiDifficulty(asRecord(player).difficulty), ...cleanSeatChoice(player) });
    return { ...cleanRoomOptions(raw), humanPlayers, aiPlayers };
}

export function asRecord(raw: unknown): Record<string, unknown> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new ProtocolError('Not an object');
    }
    return raw as Record<string, unknown>;
}

export function asText(raw: unknown, maxLength: number, field: string): string {
    if (typeof raw !== 'string' || raw.length > maxLength) {
        throw new ProtocolError(`${field} is not a short text`);
    }
    return raw;
}

export function asInteger(raw: unknown, min: number, max: number, field: string): number {
    if (!Number.isInteger(raw) || (raw as number) < min || (raw as number) > max) {
        throw new ProtocolError(`${field} is out of range`);
    }
    return raw as number;
}

/** Without them it is an ordinary match, with wrong ones it must not begin. */
function asZombies(raw: unknown): ZombieOpts | undefined {
    if (raw === undefined || raw === null) {
        return undefined;
    }
    const zombies = readZombieOpts(raw);
    if (!zombies) {
        throw new ProtocolError('zombies are out of range');
    }
    return zombies;
}

/** A host with an older version does not name one, then every display makes its own. */
function asWeather(raw: unknown): WeatherMode | undefined {
    if (raw === undefined) {
        return undefined;
    }
    if (!isWeatherMode(raw)) {
        throw new ProtocolError('weather is unknown');
    }
    return raw;
}

function asChoice(raw: unknown, unset: number, max: number, field: string): number {
    return raw === unset ? unset : asInteger(raw, 0, max, field);
}

/** Nothing in a match has more entries than it has players. */
export function asList(raw: unknown, field: string): unknown[] {
    if (!Array.isArray(raw) || raw.length > MAX_PLAYERS) {
        throw new ProtocolError(`${field} is not a list of at most ${MAX_PLAYERS}`);
    }
    return raw;
}
