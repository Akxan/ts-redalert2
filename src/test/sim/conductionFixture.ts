import { TerrainType } from '@/engine/type/TerrainType';
import type { ConductionEvent, ConductionStep } from '@/game/event/ConductionEvent';
import { EventType } from '@/game/event/EventType';
import type { Game } from '@/game/Game';
import type { GameMap } from '@/game/GameMap';
import type { Tile } from '@/game/map/TileCollection';
import { getLandType, LandType } from '@/game/type/LandType';
import type { HeadlessMatch } from './headlessMatch';

/** Kinds of ground as letters, so that a test shows its land as a picture. Ore and walls are objects on the ground of a real map. */
const LAND: Record<string, { terrainType?: TerrainType; landType?: LandType; z?: number; hasHouse?: boolean; hasBridge?: boolean }> = {
    '~': { terrainType: TerrainType.Water },
    'b': { terrainType: TerrainType.Shore },
    '.': { terrainType: TerrainType.Clear },
    '=': { terrainType: TerrainType.Pavement },
    '^': { terrainType: TerrainType.Rock1 },
    '/': { terrainType: TerrainType.Cliff },
    '$': { landType: LandType.Tiberium },
    '#': { landType: LandType.Wall },
    /** Water a level and a whole cliff higher. */
    's': { terrainType: TerrainType.Water, z: 1 },
    'W': { terrainType: TerrainType.Water, z: 4 },
    /** Water and grass below a bridge, a house in the water and one on the grass. */
    'u': { terrainType: TerrainType.Water, hasBridge: true },
    'n': { terrainType: TerrainType.Clear, hasBridge: true },
    'y': { terrainType: TerrainType.Water, hasHouse: true },
    'h': { terrainType: TerrainType.Clear, hasHouse: true },
};
const landTypeOf = (letter: string) => LAND[letter].landType ?? getLandType(LAND[letter].terrainType!);
const HOUSE = { isBuilding: () => true };

/** A piece of land without a match around it. The first letter is the cell 0, 0. */
export function createLand(rows: string[]): GameMap {
    const width = rows[0].length;
    const cells = rows.flatMap((row, ry) => [...row].map((letter, rx) => {
        const { z = 0, hasBridge } = LAND[letter];
        return { rx, ry, z, landType: landTypeOf(letter), onBridgeLandType: hasBridge ? LandType.Road : undefined };
    }));
    return {
        tiles: {
            // Like the real one: a negative place ends up at the other side.
            getByMapCoords: (rx: number, ry: number) => rx >= width || ry >= rows.length ? undefined : cells[rx + ry * width],
        },
        getObjectsOnTile: ({ rx, ry }: Tile) => LAND[rows[ry][rx]].hasHouse ? [HOUSE] : [],
    } as unknown as GameMap;
}
/** Gives a part of a real map this ground, the first letter goes to the cell at `rx`, `ry`. */
export function paint({ map }: Game, at: { rx: number; ry: number }, rows: string[]): void {
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
        Object.assign(map.tiles.getByMapCoords(at.rx + x, at.ry + y)!, { terrainType: LAND[letter].terrainType, landType: landTypeOf(letter) });
    }));
}
/** What arrives in every cell, in percent of the shot. Dots are cells without current. */
export function drawPath(path: readonly ConductionStep[], width: number, height: number): string[] {
    const shares = new Map(path.map(({ tile, share }) => [`${tile.rx} ${tile.ry}`, Math.round(share * 100)]));
    return Array.from({ length: height }, (_, ry) =>
        Array.from({ length: width }, (_, rx) => String(shares.get(`${rx} ${ry}`) ?? '.').padStart(2)).join(' '));
}
/** A bolt that is there at once, out of the weapon of a unit that may stand anywhere. */
export function fireAt({ game }: HeadlessMatch, shooter: any, target: any, weapon = shooter.primaryWeapon): void {
    const isObject = !!target.position, tile = isObject ? target.tile : target;
    const bolt = game.createProjectile(weapon.projectileRules.name, shooter, weapon, game.createTarget(isObject ? target : undefined, tile), false);
    bolt.position.moveToLeptons(shooter.position.getMapPosition());
    game.spawnObject(bolt, bolt.position.tile);
    game.update();
}
/** Collects the currents of a match from now on. */
export function listen(game: Game): ConductionEvent[] {
    const events: ConductionEvent[] = [];
    game.events.subscribe(EventType.Conduction as any, (event: any) => events.push(event));
    return events;
}
