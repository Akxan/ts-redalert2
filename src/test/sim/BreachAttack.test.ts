import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { SpeedType } from '@/game/type/SpeedType';
import { findReach } from '@/game/breach/findReach';
import { at, bomb, canStand, hasWay, recordBreaches, tileAt } from './breachKit';
import { hasGameFiles, startMatch } from './headlessMatch';
import type { Landscape } from './landscape';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
/** Low ground in the west, high ground in the east. The wall between them faces west. */
const CLIFF: Landscape = { size: 40, level: (x) => Number(x >= 44) * 4 };
/** A ridge of eight cells from one end of the map to the other. */
const RIDGE: Landscape = { size: 44, level: (x) => Number(x >= 44 && x < 52) * 4 };
const WEST = at(38, 40), EAST = at(58, 40);
setDefaultTimeout(120000);

describe.skipIf(!hasGameFiles)('somebody who wants to break the match', () => {
    test('a helicopter that has landed on a cliff goes down with it', async () => {
        const match = await startMatch(MAP, breakable, {}, CLIFF), helicopter = match.spawn('SHAD', 0, 38, 40);
        match.step(1);
        // It has to come by air: what has never flown was always right.
        match.order([helicopter], OrderType.Move, at(46, 40));
        match.step(300);
        expect([helicopter.tile, helicopter.zone, helicopter.position.tileElevation]).toEqual([tileAt(match, at(46, 40)), ZoneType.Ground, 0]);
        bomb(match, at(43, 40), 2000);
        match.step(1);
        expect(helicopter.tile.z).toBeLessThan(4);
        expect(helicopter.position.tileElevation).toBe(0);
        match.order([helicopter], OrderType.Move, at(38, 40));
        match.step(300);
        expect([helicopter.tile.rx, helicopter.position.worldPosition.y]).toEqual([38, 0]);
    });
    test('one soldier up on a ridge does not stop the way through it, and still gets down', async () => {
        const match = await startMatch(MAP, breakable, {}, RIDGE), { game } = match, guard = match.spawn('E1', 1, 48, 56);
        match.step(1);
        expect(hasWay(match, WEST, EAST, SpeedType.Foot)).toBe(false);
        // Five steps from the west, then hits on both slopes that would take them away if nobody were there.
        for (let hit = 0; hit < 16; hit++) {
            bomb(match, at(44 + Math.min(hit, 6), 40));
            hit > 8 && bomb(match, at(52, 40), 500);
            match.step(31);
        }
        expect(guard.isDestroyed).toBe(false);
        for (const speedType of [SpeedType.Foot, SpeedType.Track, SpeedType.Wheel]) {
            expect(hasWay(match, WEST, EAST, speedType)).toBe(true);
            expect(hasWay(match, guard.tile, EAST, speedType)).toBe(true);
        }
        expect(game.breachTrait!.describe(tileAt(match, at(49, 40)))).toMatchObject({ kind: 'slope', isHeld: true, isNeeded: true });
        // Without him the rest goes as well.
        game.destroyObject(guard);
        for (let hit = 0; hit < 10; hit++) {
            [48, 49, 51].forEach((rx) => bomb(match, at(rx, 40)));
            match.step(31);
        }
        expect(Array.from({ length: 8 }, (_, i) => tileAt(match, at(44 + i, 40)).z)).toEqual(Array(8).fill(0));
    });
    test('a nuclear strike opens a ridge on both sides, whoever stands on it', async () => {
        const match = await startMatch(MAP, breakable, {}, RIDGE), { breaches } = recordBreaches(match);
        match.spawn('E1', 1, 48, 62);
        match.step(1);
        match.game.breachTrait!.strike({ power: 6000, falloff: 0, radius: 10, isTotal: true, tile: tileAt(match, at(44, 40)) });
        match.step(60);
        expect(breaches.length).toBeGreaterThan(1);
        expect(hasWay(match, WEST, EAST, SpeedType.Track)).toBe(true);
        expect((match.game.breachTrait!.debugGetState() as any).falls).toEqual([]);
    });
    test('a ship in a lake keeps half of its water, however often the banks are shot at', async () => {
        const isLake = (x: number, y: number) => x >= 40 && x < 48 && y >= 40 && y < 48;
        const match = await startMatch(MAP, breakable, {}, { size: 44, isWater: isLake, level: (x, y) => Number(!isLake(x, y)) * 4 }), ship = match.spawn('DEST', 0, 44, 44);
        const { tiles } = match.game.map, banks = Array.from({ length: 144 }, (_, i) => at(38 + i % 12, 38 + Math.floor(i / 12))).filter(({ rx, ry }) => !isLake(rx, ry));
        match.step(1);
        for (let hit = 0; hit < 120; hit++) {
            // It never stays at the same place and so holds no bank for long.
            match.order([ship], OrderType.Move, at(40 + hit % 8, 40 + hit * 3 % 8));
            bomb(match, banks[hit * 7 % banks.length]);
            match.step(hit % 6 ? 2 : 31);
        }
        const water = (tiles.getAll() as any[]).filter((tile) => tile.landType === LandType.Water);
        expect(match.game.breachTrait!.cuts.length).toBeGreaterThan(3);
        expect(water.length).toBeLessThan(64);
        expect(water.length).toBeGreaterThanOrEqual(32);
        expect([ship.isDestroyed, ship.tile.landType]).toEqual([false, LandType.Water]);
    });
    test('somebody on a hill gets down whatever is dug around him, and nothing stays closed where a cliff was', async () => {
        const isHill = (x: number, y: number) => x >= 40 && x < 64 && y >= 40 && y < 48;
        const match = await startMatch(MAP, breakable, {}, { size: 52, level: (x, y) => Number(isHill(x, y)) * 4 }), soldier = match.spawn('E1', 0, 62, 44), { game } = match;
        match.step(1);
        const { site, plan } = (game.breachTrait as any).excavation;
        for (const rx of [42, 47, 51, 54, 57]) {
            for (let hit = 0; hit < 14; hit++) {
                [40, 43, 45, 47].forEach((ry) => bomb(match, at(rx, ry)));
                match.step(hit % 3 ? 2 : 31);
            }
        }
        expect(game.breachTrait!.cuts.length).toBeGreaterThan(3);
        expect(soldier.isDestroyed).toBe(false);
        expect(findReach(site, plan.indexOf(soldier.tile.rx, soldier.tile.ry)).size).toBeGreaterThan(3000);
        // The foot of the cliff is a row of cells on which nobody can walk. Some of them lie in front of ground that went down from another side.
        const open = (game.map.tiles.getAll() as any[]).filter(({ rx, ry }) => rx >= 45 && rx <= 57 && ry >= 37 && ry <= 50);
        expect(open.filter((tile) => tile.z === 0 && !canStand(match, tile, SpeedType.Track))).toEqual([]);
    });
});
