import { describe, expect, test } from 'bun:test';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { OrderType } from '@/game/order/OrderType';
import { SpeedType } from '@/game/type/SpeedType';
import { at, bomb, hasWay, stepUntil } from './breachKit';
import { hasGameFiles, loadBots, startMatch } from './headlessMatch';

const MIDDLE = 48, RIDGE = [44, 49];
const ore = (left: number) => Array.from({ length: 80 }, (_, i) => ({ name: 'TIB01', rx: left + i % 10, ry: 54 + Math.floor(i / 10), value: 11 }));
/** The two players have a ridge between them that goes right across the map. */
const LAND = { size: MIDDLE, level: (x: number) => Number(x >= RIDGE[0] && x <= RIDGE[1]) * 4, overlays: [...ore(20), ...ore(60)] };

describe.skipIf(!hasGameFiles)('computer players on breakable land', () => {
    test.each([['the old one', AiDifficulty.Medium], ['the hard one', AiDifficulty.Hard]])('%s had no way to its enemy and sends its tanks through the first gap in the ridge', async (_, difficulty) => {
        const { log, info, debug, warn } = console;
        Object.assign(console, { log: () => { }, info: () => { }, debug: () => { }, warn: () => { } });
        try {
            const match = await startMatch('mp03t4.map', {
                breakableTerrain: true, credits: 20000, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
                aiPlayers: [{ difficulty, countryId: 8, colorId: 1, startPos: 1, teamId: 1 }],
            } as any, loadBots(), LAND), players = match.game.getCombatants() as any[], bot = players.find((player) => player.isAi), base = players.find((player) => !player.isAi).getOwnedObjects();
            match.step(1);
            match.order(base, OrderType.Deploy, base[0].tile, base[0]);
            match.step(1500);
            const [west, east] = [at(35, MIDDLE), at(60, MIDDLE)];
            expect(hasWay(match, west, east, SpeedType.Track)).toBe(false);
            for (let rx = RIDGE[0]; rx <= RIDGE[1] + 1; rx++) {
                bomb(match, at(rx, MIDDLE), 3000);
                match.step(1);
            }
            expect(hasWay(match, west, east, SpeedType.Track)).toBe(true);
            const tanksOver = () => bot.getOwnedObjects().filter((object: any) => object.isVehicle() && object.tile.rx < RIDGE[0]).length;
            stepUntil(match, 12000, () => tanksOver() > 1);
            expect(tanksOver()).toBeGreaterThan(1);
        }
        finally {
            Object.assign(console, { log, info, debug, warn });
        }
    }, 300000);
});
