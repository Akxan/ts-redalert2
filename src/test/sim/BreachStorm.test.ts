import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { DIRECTIONS, findWall } from '@/game/breach/findCut';
import { findRamp } from '@/game/breach/ramps';
import { OrderType } from '@/game/order/OrderType';
import { Prng } from '@/game/Prng';
import { NukeEffect } from '@/game/superweapon/NukeEffect';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, hasWay, type Place, recordBreaches, stepUntil, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map', breakable = { breakableTerrain: true };
setDefaultTimeout(120000);

const planOf = ({ game }: HeadlessMatch) => (game.breachTrait as any).excavation;
/** A wall or a slope somewhere, the same one in every copy of a match that has got the same numbers. */
function findTarget(match: HeadlessMatch, random: Prng, tiles: any[] = match.game.map.tiles.getAll()): Place {
    const { plan } = planOf(match);
    for (; ;) {
        const { rx, ry } = tiles[random.generateRandomInt(0, tiles.length - 1)];
        if (plan.changed.get(plan.indexOf(rx, ry))?.loose || DIRECTIONS.some((direction) => findWall(plan, rx, ry, direction))) {
            return { rx, ry };
        }
    }
}
const launch = (match: HeadlessMatch, target: Place) =>
    new NukeEffect(undefined as any, match.game.getCombatants()[1] as any, tileAt(match, target), 'NukePayload').onStart(match.game);

describe.skipIf(!hasGameFiles)('storms over breakable land', () => {
    test('several nuclear strikes one after the other, the same on two computers', async () => {
        const matches = await Promise.all([0, 1].map(async () => {
            const match = await startMatch(MAP, breakable), random = Prng.factory('nukes', 1);
            match.step(1);
            const open = match.game.map.tiles.getAll().filter((tile: any) => match.game.map.isWithinBounds(tile) && match.game.map.terrain.getPassableSpeed(tile, SpeedType.Wheel, false, false) > 0) as any[];
            const units = Array.from({ length: 24 }, (_, i) => {
                const { rx, ry } = open[random.generateRandomInt(0, open.length - 1)];
                return match.spawn(['MTNK', 'E1', 'HARV', 'LCRF'][i % 4], 0, rx, ry);
            });
            return { match, random, units, open, ...recordBreaches(match) };
        }));
        const before = matches[0].match.game.breachTrait!.cuts.length;
        let most = 0;
        for (let strike = 0; strike < 6; strike++) {
            matches.forEach(({ match, random, units, open }) => {
                units.filter((unit) => !unit.isDestroyed).forEach((unit) => match.order([unit], OrderType.Move, open[random.generateRandomInt(0, open.length - 1)]));
                launch(match, findTarget(match, random));
            });
            for (let tick = 0; tick < (strike < 5 ? 60 : 300); tick++) {
                const { plans } = planOf(matches[0].match), [hash, other] = matches.map(({ match }) => {
                    match.step(1);
                    return match.game.getHash();
                });
                expect(other).toBe(hash);
                most = Math.max(most, planOf(matches[0].match).plans - plans);
            }
        }
        const { match, breaches, units } = matches[0], { plan } = planOf(match);
        expect(match.game.breachTrait!.cuts.length - before).toBeGreaterThan(8);
        expect(breaches.length).toBeGreaterThan(12);
        // No tick has to bear all of it, and nothing is left waiting.
        expect(most).toBeLessThanOrEqual(12);
        expect((match.game.breachTrait!.debugGetState() as any).falls).toEqual([]);
        plan.changed.forEach(({ corners }: any) => expect(findRamp(corners)).toBeDefined());
        units.filter((unit) => !unit.isDestroyed).forEach((unit) => expect(Number.isFinite(unit.position.worldPosition.y)).toBe(true));
    });
    test('a bridge stands and leads to both banks, whatever falls beside it', async () => {
        // A river through the whole map, a high bank on its other side with a gap for the road, and the only bridge.
        const [LEFT, RIGHT] = [44, 51], isGap = (y: number) => y >= 44 && y <= 52;
        const name = (x: number) => `LOBRDG${LEFT - 1 === x ? 21 : RIGHT + 1 === x ? 19 : `0${1 + x % 4}`}`;
        const match = await startMatch(MAP, breakable, {}, {
            size: 48, isWater: (x) => x >= LEFT && x <= RIGHT, level: (x, y) => 4 * Number(x > RIGHT && !isGap(y)),
            overlays: Array.from({ length: 30 }, (_, i) => ({ name: name(LEFT - 1 + Math.floor(i / 3)), rx: LEFT - 1 + Math.floor(i / 3), ry: 47 + i % 3, value: i % 3 })),
        });
        const random = Prng.factory('bridge', 1), { tiles, tileOccupation } = match.game.map, west = at(38, 48), east = at(57, 48), tank = match.spawn('MTNK', 0, west.rx, west.ry);
        match.step(1);
        const all = tiles.getAll() as any[], bridges = all.filter((tile) => tile.onBridgeLandType !== undefined);
        expect(bridges).toHaveLength(30);
        const isNear = (tile: any, margin: number) => bridges.some(({ rx, ry }) => Math.max(Math.abs(rx - tile.rx), Math.abs(ry - tile.ry)) <= margin);
        const read = () => all.filter((tile) => isNear(tile, 2)).map(({ rx, ry, z, rampType, landType, onBridgeLandType, tileNum }) => [rx, ry, z, rampType, landType, onBridgeLandType, tileNum].join());
        const ground = read(), around = all.filter((tile) => isNear(tile, 9));
        expect(hasWay(match, west, east, SpeedType.Track)).toBe(true);
        for (let i = 0; i < 60; i++) {
            bomb(match, findTarget(match, random, around), 3000, 2);
            match.step(3);
        }
        expect(match.game.breachTrait!.cuts.length).toBeGreaterThan(4);
        expect(read()).toEqual(ground);
        bridges.forEach((tile) => expect(tileOccupation.getBridgeOnTile(tile)).toBeTruthy());
        match.order([tank], OrderType.Move, east);
        stepUntil(match, 900, () => tank.tile.rx >= east.rx - 1);
        expect(tank.tile.rx).toBeGreaterThanOrEqual(east.rx - 1);
    });
});
