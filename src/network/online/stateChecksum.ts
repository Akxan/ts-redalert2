import type { Game } from '@/game/Game';
import { fnv32a } from '@/util/math';
import type { Checksum } from './matchMessages';

/** The state between two ticks. Equal on all computers, or they no longer play the same battle. */
export function computeChecksum(game: Game): Checksum {
    return game.getHashParts();
}

/** Before the first turn the ground counts too: it comes from the files of each player and never changes later. */
export function computeStartChecksum(game: Game): Checksum {
    const ground = game.map.tiles.getAll().flatMap((tile: any) => [
        tile.rx, tile.ry, tile.z, tile.tileNum, tile.subTile, tile.terrainType, tile.landType, tile.rampType,
    ]);
    return [...game.getHashParts(), fnv32a(ground)];
}
