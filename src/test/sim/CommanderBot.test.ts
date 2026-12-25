import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Architect } from '@/game/bot/commander/Architect';
import { Need, Purse } from '@/game/bot/commander/Purse';
import { BEGINNER, HARD, type Level, MEDIUM } from '@/game/bot/commander/levels';
import { AIR, type Arm, getOdds, KINDS, leaveCrushed } from '@/game/bot/commander/strength';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { QueueStatus } from '@/game/player/production/ProductionQueue';
import { hasGameFiles, startMatch } from './headlessMatch';

const FOLDER = path.join(import.meta.dir, '../../game/bot/commander');
const arm = (hurt: number, range = 5): Arm => ({ hurts: new Array(KINDS).fill(hurt), range, least: 0 });
const soldier = { arm: arm(0.5), kind: 0, hp: 100, rules: { crushable: true, crusher: false } }, tank = { arm: arm(1), kind: 5, hp: 400, rules: { crushable: false, crusher: true } };
const worth = (player: any): number => player.credits + player.getOwnedObjects().reduce((sum: number, { rules }: any) => sum + (rules.cost ?? 0), 0);
/** A match of computers against each other. */
async function fight(first: AiDifficulty, second: AiDifficulty, minutes: number): Promise<{ players: any[]; hash: number; firstWave?: number; ticks: number }> {
    const { log, info, debug, warn } = console;
    Object.assign(console, { log: () => { }, info: () => { }, debug: () => { }, warn: () => { } });
    try {
        const { game, step } = await startMatch('mp03t4.map', {
            shortGame: true, humanPlayers: [], aiPlayers: [{ difficulty: first, countryId: 0, colorId: 0, startPos: 0, teamId: -2 }, { difficulty: second, countryId: 8, colorId: 1, startPos: 1, teamId: -2 }],
        } as any), players = game.getCombatants() as any[], home = game.map.startingLocations[1];
        let firstWave: number | undefined, tick = 0;
        for (; tick < minutes * 900 && !players.some(({ defeated }) => defeated); tick += 30) {
            step(30);
            if (firstWave === undefined && players[0].getOwnedObjects().filter((object: any) => object.isUnit() && object.rules.isSelectableCombatant && Math.hypot(object.tile.rx - home.x, object.tile.ry - home.y) < 25).length > 2) {
                firstWave = tick;
            }
        }
        return { players, hash: game.getHash(), firstWave, ticks: tick };
    }
    finally {
        Object.assign(console, { log, info, debug, warn });
    }
}
describe('what a computer player reckons', () => {
    test('odds: even against its like, better with more, best against nobody', () => {
        expect(getOdds([tank], [tank])).toBeCloseTo(1, 5);
        expect(getOdds([tank, tank], [tank])).toBeCloseTo(2, 5);
        expect(getOdds([tank], [])).toBe(9);
        expect(getOdds([], [tank])).toBe(0);
        // Whoever cannot reach planes has no chance against them.
        expect(getOdds([{ ...tank, arm: { ...tank.arm, hurts: tank.arm.hurts.map((hurt, kind) => kind === AIR ? 0 : hurt) } }], [{ ...soldier, kind: AIR }])).toBe(0);
    });
    test('a tank rolls over some soldiers, and never over tanks', () => {
        const crowd = Array.from({ length: 8 }, () => soldier);
        expect(leaveCrushed([tank], crowd).length).toBeLessThan(8);
        expect(leaveCrushed([tank, tank], crowd)).toHaveLength(0);
        expect(leaveCrushed([soldier], crowd)).toHaveLength(8);
        expect(leaveCrushed([tank], [tank, tank])).toHaveLength(2);
    });
    test('money that is promised cannot be spent twice, and what is on hold is not promised', () => {
        const item = { rules: { cost: 1000 }, quantity: 1, spent: 400 };
        const open = (status: QueueStatus) => { const purse = new Purse({ getQueueData: (queue: number) => queue ? { status: QueueStatus.Idle, items: [] } : { status, items: [item] } } as any); purse.open(1000); return purse; };
        expect([open(QueueStatus.Active).affords(700, Need.Nice), open(QueueStatus.OnHold).affords(700, Need.Nice)]).toEqual([false, true]);
        const purse = open(QueueStatus.OnHold);
        purse.save(2000, Need.Soon);
        expect([purse.affords(700, Need.Useful), purse.affords(700, Need.Urgent)]).toEqual([false, true]);
        purse.spend(900);
        expect(purse.affords(700, Need.Urgent)).toBe(false);
    });
    test('every level is quicker, richer and bolder than the one before it', () => {
        const levels = [BEGINNER, MEDIUM, HARD], grows = (read: (level: Level) => number) => { const [a, b, c] = levels.map(read); expect(a).toBeLessThanOrEqual(b); expect(b).toBeLessThanOrEqual(c); expect(a).toBeLessThan(c); };
        [({ think }: Level) => -think, ({ refineries }: Level) => refineries, ({ mostUnits }: Level) => mostUnits, ({ firstAttack }: Level) => -firstAttack.ticks, ({ pause }: Level) => -pause, ({ engineers }: Level) => engineers, ({ diligence }: Level) => diligence].forEach(grows);
    });
    test('works everything out from the match alone: all computers have to come to the same', () => {
        for (const file of readdirSync(FOLDER)) {
            expect([file, /Math\.random|Date\b|performance\.|localStorage|setTimeout/.test(readFileSync(path.join(FOLDER, file), 'utf8'))]).toEqual([file, false]);
        }
    });
});
describe.skipIf(!hasGameFiles)('computer players in three levels', () => {
    test('the hard one beats the old one', async () => {
        const { players: [hard, old] } = await fight(AiDifficulty.Hard, AiDifficulty.Normal, 16);
        expect(hard.defeated).toBeFalsy();
        expect(old.defeated || worth(hard) > 1.5 * worth(old)).toBe(true);
    }, 180000);
    test('the levels differ, and the easiest one leaves time to build', async () => {
        const [beginner, medium, hard] = await Promise.all([AiDifficulty.Beginner, AiDifficulty.Regular, AiDifficulty.Hard].map((level) => fight(level, AiDifficulty.Easy, 9)));
        // The better ones have beaten an opponent that does nothing by then: what they own says little, the time says all.
        expect([hard, beginner].map(({ players }) => players[1].defeated)).toEqual([true, false]);
        expect(hard.ticks).toBeLessThan(medium.ticks);
        expect(medium.players[1].defeated || worth(medium.players[0]) > worth(beginner.players[0])).toBe(true);
        expect(beginner.players[0].getOwnedObjects().filter((object: any) => object.isBuilding()).length).toBeGreaterThan(4);
        expect(hard.firstWave).toBeDefined();
        expect(beginner.firstWave ?? Infinity).toBeGreaterThan(hard.firstWave!);
    }, 180000);
    test('towers against a crowd of soldiers come before the factory, and only from money that nothing else needs', () => {
        const yard = { rules: { constructionYard: true }, health: 1 }, soldiers = (number: number) => new Map(Array.from({ length: number }, (_, id) => [id, { isArmed: true, rules: { crushable: true }, cost: 100 }]));
        const ask = (credits: number, enemies: number, towers: number, level: Level = HARD): boolean => {
            const production = { getQueueData: () => ({ status: QueueStatus.Idle, items: [] }) } as any, purse = new Purse(production);
            const sight = { credits, army: [], buildings: [yard], enemies: soldiers(enemies), has: () => false, count: () => towers, tick: 0 } as any;
            purse.open(credits);
            return (new Architect(sight, {} as any, production, purse, level) as any).wantsEarlyTower(towers);
        };
        // One in any case, more for a crowd, never from the money for the refinery and the factory, and never too many.
        expect([ask(5000, 0, 0), ask(5000, 0, 1), ask(5000, 20, 1), ask(5000, 20, 4), ask(5000, 90, 4), ask(3900, 20, 0)]).toEqual([true, false, true, false, false, false]);
        // The easiest one does not think that far.
        expect(ask(4500, 20, 0, BEGINNER)).toBe(false);
    });
    test('beside a person it fights the common enemy and leaves its ally alone', async () => {
        const { log, info, debug, warn } = console;
        Object.assign(console, { log: () => { }, info: () => { }, debug: () => { }, warn: () => { } });
        try {
            const { game, step } = await startMatch('mp03t4.map', {
                shortGame: true, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
                aiPlayers: [{ difficulty: AiDifficulty.Hard, countryId: 8, colorId: 1, startPos: 1, teamId: 0 }, { difficulty: AiDifficulty.Easy, countryId: 0, colorId: 2, startPos: 2, teamId: 1 }],
            } as any), players = game.getCombatants() as any[], person = players.find(({ isAi }) => !isAi), foe = players.find(({ aiDifficulty }) => aiDifficulty === AiDifficulty.Easy);
            const before = person.getOwnedObjects().map(({ id }: any) => id);
            let hurt = false;
            for (let tick = 0; tick < 14 * 900 && !foe.defeated; tick += 30) {
                step(30);
                hurt ||= person.getOwnedObjects().some((object: any) => object.healthTrait && object.healthTrait.health < 100);
            }
            expect(foe.defeated).toBe(true);
            expect([person.defeated, hurt, person.getOwnedObjects().map(({ id }: any) => id)]).toEqual([false, false, before]);
        }
        finally {
            Object.assign(console, { log, info, debug, warn });
        }
    }, 180000);
    test('two computers that play the same match see the same', async () => {
        const [one, two] = [await fight(AiDifficulty.Hard, AiDifficulty.Regular, 6), await fight(AiDifficulty.Hard, AiDifficulty.Regular, 6)];
        expect(two.hash).toBe(one.hash);
    }, 180000);
});
