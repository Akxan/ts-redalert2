import { describe, expect, spyOn, test } from 'bun:test';
import { ObjectType } from '@/engine/type/ObjectType';
import { EventType } from '@/game/event/EventType';
import { HordeSignal } from '@/game/horde/hordeSignals';
import { HordePhase } from '@/game/horde/HordeTrait';
import { ZombieLevel, type ZombieOpts } from '@/game/horde/zombieOpts';
import { summarizeScore } from '@/gui/screen/mainMenu/score/scoreSummary';
import { WolGameReportResult } from '@/network/WolGameReport';
import { hasGameFiles, type HeadlessMatch } from './headlessMatch';
import { compare, playBack, playTogether } from './togetherFixture';

const map = 'mp03t4.map', { Win, Loss } = WolGameReportResult;
const short: ZombieOpts = { level: ZombieLevel.Normal, waves: 8, infection: true, start: 60 };
/** Far apart, one behind the other. */
const YARD = [[60, 60], [90, 88]] as const;
const numberOf = ({ game }: HeadlessMatch, name: string): number => game.getCombatants().findIndex((player) => player.name === name);
/** Troops for a player who is still there. */
function arm(match: HeadlessMatch, name: string, unit: string, count: number): void {
    const player = numberOf(match, name), [x, y] = YARD[name === 'one' ? 0 : 1];
    for (let i = 0; player >= 0 && i < count; i++) {
        match.spawn(unit, player, x + (i % 4) * 2, y + Math.floor(i / 4) * 2);
    }
}
/** Breaks are over soon, and it begins with a wave in which most kinds are. */
function hurry({ game }: HeadlessMatch, tick: number, first: number): void {
    const horde = game.hordeTrait as any;
    if (tick === 1) {
        horde.wave = first;
    }
    if (horde.phase === HordePhase.Break && tick - horde.phaseStart === 150) {
        horde.phaseEnd = tick;
    }
}
const tellResult = ({ game }: HeadlessMatch, name?: string) => {
    const { result, rows, horde } = summarizeScore(game as any, name ? game.getPlayerByName(name) as any : undefined);
    return { result, rows: rows.map(({ player, values, winner }) => [player.name, ...values, winner]), waves: horde!.tally.waves, kills: { ...horde!.tally.kills }, infected: horde!.tally.infected };
};
const isWatching = ({ game }: HeadlessMatch, name: string): boolean => { const { defeated, isObserver } = game.getPlayerByName(name) as any; return defeated && isObserver; };

/** Troops come again and again, so that it lasts, but never very many. */
const supply = (match: HeadlessMatch, tick: number, names: readonly string[]): void => {
    if (tick % 400 === 2) {
        names.filter((name) => (match.game.getPlayerByName(name) as any).getOwnedObjects().length < 30).forEach((name) => { arm(match, name, 'E1', 6); arm(match, name, 'HTNK', 5); });
    }
};
/** The dead have taken everything from him. */
const overrun = ({ game }: HeadlessMatch, name: string): void => {
    const by = { player: (game.hordeTrait as any).owner };
    [...(game.getPlayerByName(name) as any).getOwnedObjects()].forEach((object) => game.destroyObject(object, by as any));
};

describe.skipIf(!hasGameFiles)('a match of friends against the dead', () => {
    test('stays in step through several waves, and its recording plays to the same end', async () => {
        const signals = new Set<HordeSignal>(), heard = new WeakSet<object>();
        const direct = (match: HeadlessMatch, tick: number): void => {
            const { game } = match;
            heard.has(game) || (heard.add(game), (game.events as any).subscribe((event: any) => event.type === EventType.HordeSignal && signals.add(event.signal)));
            hurry(match, tick, 7);
            supply(match, tick, ['one', 'two']);
        };
        const { seats: [first, second], splits } = await playTogether({ map, options: { zombies: short, gameSpeed: 6 }, direct, ways: [130, 12], ticks: 30000 });
        const { moments, split } = compare(first, second), end = first.game.getHash(), result = tellResult(first, 'one');
        expect([splits, split]).toEqual([[], undefined]);
        expect(moments).toBeGreaterThan(50);
        expect(second.game.getHash()).toBe(end);
        // They won together, with all that the dead can do and with some of their own on the other side.
        expect([result.result, result.waves, result.rows.length]).toEqual([Win, 2, 2]);
        expect(tellResult(second, 'two')).toEqual(result);
        expect(result.infected).toBeGreaterThan(3);
        expect([...signals]).toContainValues([HordeSignal.VestHit, HordeSignal.Scent, HordeSignal.Puddle, HordeSignal.Burst, HordeSignal.Gas, HordeSignal.Charge, HordeSignal.Slump, HordeSignal.Infected]);
        const warn = spyOn(console, 'warn');
        try {
            expect(second.replay.hashCheckpoints).toEqual(first.replay.hashCheckpoints);
            expect(second.replay.hashCheckpoints.length).toBeGreaterThan(20);
            const again = await playBack(second.replay, { map, direct });
            expect([again.game.currentTick, again.game.getHash()]).toEqual([first.game.currentTick, end]);
            expect(again.replay.gameOpts!.zombies).toEqual(short);
            // Whoever watches has not won, everything else stands on the page as it did.
            expect(tellResult(again)).toEqual({ ...result, result: undefined });
            expect(warn.mock.calls.filter(([text]) => `${text}`.includes('Desync'))).toHaveLength(0);
        }
        finally {
            warn.mockRestore();
        }
    }, 900000);
    test('whoever is overrun watches on, and wins or loses with the friend', async () => {
        const direct = (mustHold: boolean) => (match: HeadlessMatch, tick: number): void => {
            hurry(match, tick, 7);
            (mustHold || tick < 100) && supply(match, tick, ['two']);
            tick === 700 && overrun(match, 'one');
            tick === 1500 && !mustHold && overrun(match, 'two');
        };
        const play = async (mustHold: boolean) => {
            let watched: number | undefined;
            const together = await playTogether({
                map, options: { zombies: short, gameSpeed: 6 }, direct: direct(mustHold), ways: [12, 130], ticks: 40000,
                watch: ([{ game }]) => { watched ??= (game.getPlayerByName('one') as any).defeated ? game.currentTick : undefined; },
            });
            return { ...together, watched };
        };
        const { seats: [fallen, friend], watched, splits } = await play(true);
        expect([splits, compare(fallen, friend).split]).toEqual([[], undefined]);
        expect(watched).toBeGreaterThan(100);
        expect(fallen.game.currentTick - watched!).toBeGreaterThan(1000);
        expect([isWatching(fallen, 'one'), isWatching(friend, 'one'), isWatching(friend, 'two')]).toEqual([true, true, false]);
        expect([tellResult(fallen, 'one').result, tellResult(friend, 'two').result]).toEqual([Win, Win]);
        expect((fallen.game as any).mapShroudTrait.getPlayerShroud(fallen.game.getPlayerByName('one')).isShrouded(fallen.game.map.tiles.getByMapCoords(90, 88))).toBe(false);
        const { seats: [one, two] } = await play(false);
        expect([one.game.getHash(), tellResult(one, 'one').result, tellResult(two, 'two').result]).toEqual([two.game.getHash(), Loss, Loss]);
    }, 900000);
    test('when one goes, the other gets his troops and fights on, and the waves are smaller', async () => {
        let gone: number | undefined, heirs = 0;
        const direct = (match: HeadlessMatch, tick: number): void => { hurry(match, tick, 7); supply(match, tick, ['one', 'two']); };
        const { seats: [stays, goes], splits } = await playTogether({
            map, options: { zombies: short, gameSpeed: 6 }, direct, ways: [12, 60], ticks: 40000,
            watch: ([{ game }, other]) => {
                if (gone === undefined && other.game.currentTick > 900) {
                    gone = other.game.currentTick;
                    heirs = (game.getPlayerByName('one') as any).getOwnedObjectsByType(ObjectType.Vehicle).length;
                    other.leave();
                }
                else if (gone !== undefined && heirs && (game.getPlayerByName('two') as any).defeated) {
                    expect((game.getPlayerByName('one') as any).getOwnedObjectsByType(ObjectType.Vehicle).length).toBeGreaterThan(heirs);
                    heirs = 0;
                }
            },
        });
        expect([splits, heirs, goes.game.currentTick < stays.game.currentTick - 2000]).toEqual([[], 0, true]);
        expect(tellResult(stays, 'one').result).toBe(Win);
        // He left while everybody was still there, that is neither won nor lost.
        expect(tellResult(goes, 'two').result).toBeUndefined();
        const again = await playBack(stays.replay, { map, direct });
        expect(again.game.getHash()).toBe(stays.game.getHash());
    }, 900000);
});
