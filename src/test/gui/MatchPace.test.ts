import { describe, expect, test } from 'bun:test';
import { GameSpeed } from '../../game/GameSpeed';
import { GameStatus } from '../../game/Game';
import { MatchPace, PACE_STEPS, PauseReason } from '../../gui/screen/game/pace/MatchPace';
import { SoloPlayTurnManager } from '../../network/gamestate/SoloPlayTurnManager';
import { BoxedVar } from '../../util/BoxedVar';

function start(speed = GameSpeed.computeGameSpeed(4)) {
    const log: string[] = [], records: [number, string[]][] = [];
    const game = {
        speed: new BoxedVar(speed), desiredSpeed: new BoxedVar(speed), currentTime: 0, currentTick: 0, status: GameStatus.Started,
        update() { log.push(`turn ${game.currentTick++}`); game.currentTime += 1000 / GameSpeed.BASE_TICKS_PER_SECOND; },
    };
    const queue: any[] = [], order = (name: string): any => ({ name, process: () => log.push(name) });
    const recorder = { recordActions: (tick: number, actions: any[]) => void records.push([tick, actions.map(({ name }) => name)]) };
    const turns = new SoloPlayTurnManager(game, { name: 'me' }, { dequeueAll: () => queue.splice(0) }, undefined, recorder);
    turns.init();
    return { game, turns, log, records, give: (name: string) => queue.push(order(name)), pace: new MatchPace(game, turns) };
}

describe('the pace of a match', () => {
    test('stops and goes on between two turns, not one turn later', () => {
        const { game, turns, pace, log } = start();
        const heard: boolean[] = [];
        pace.onPause.subscribe((isPaused) => heard.push(isPaused));
        turns.doGameTurn(0);
        const length = turns.getTurnMillis();
        pace.setPaused(PauseReason.Key, true);
        expect(turns.getTurnMillis()).toBeGreaterThan(1e12);
        expect(game.speed.value).toBe(Number.EPSILON);
        pace.setPaused(PauseReason.Key, false);
        expect(turns.getTurnMillis()).toBe(length);
        expect(log).toEqual(['turn 0']);
        expect(heard).toEqual([true, false]);
    });

    test('goes on only when nothing holds it any more', () => {
        const { game, pace } = start();
        const heard: boolean[] = [];
        pace.onPause.subscribe((isPaused) => heard.push(isPaused));
        pace.setPaused(PauseReason.Key, true);
        pace.setPaused(PauseReason.Menu, true);
        pace.setPaused(PauseReason.Key, false);
        expect(pace.isPaused).toBe(true);
        expect(game.speed.value).toBe(Number.EPSILON);
        pace.setPaused(PauseReason.Menu, false);
        expect(pace.isPaused).toBe(false);
        expect(game.speed.value).toBe(PACE_STEPS[4]);
        expect(heard).toEqual([true, false]);
    });

    test('has the speeds of the lobby, and one that is chosen during a pause counts afterwards', () => {
        const { game, pace } = start();
        expect(pace.step).toBe(4);
        expect(pace.changeStep(1)).toBe(true);
        expect(game.speed.value).toBe(PACE_STEPS[5]);
        pace.setPaused(PauseReason.Key, true);
        expect(pace.changeStep(1)).toBe(true);
        expect(game.speed.value).toBe(Number.EPSILON);
        expect(pace.step).toBe(6);
        expect(pace.changeStep(1)).toBe(false);
        pace.setPaused(PauseReason.Key, false);
        expect(game.speed.value).toBe(PACE_STEPS[6]);
        for (let i = 0; i < 6; i++) {
            expect(pace.changeStep(-1)).toBe(true);
        }
        expect(pace.changeStep(-1)).toBe(false);
        expect(game.speed.value).toBe(PACE_STEPS[0]);
    });

    test('takes orders during a pause and records them for the turn that comes next, in their order', () => {
        const { turns, pace, log, records, give } = start();
        turns.doGameTurn(0);
        give('ignored by nobody');
        pace.update();
        expect(log).toEqual(['turn 0']);
        pace.setPaused(PauseReason.Key, true);
        pace.update();
        give('b');
        pace.update();
        give('c');
        pace.setPaused(PauseReason.Key, false);
        pace.update();
        turns.doGameTurn(0);
        expect(log).toEqual(['turn 0', 'ignored by nobody', 'b', 'c', 'turn 1']);
        expect(records).toEqual([[1, ['ignored by nobody']], [1, ['b']], [1, ['c']]]);
    });

    test('knows how long the player has played by the clock on the wall', () => {
        const { turns, pace } = start(GameSpeed.computeGameSpeed(2));
        const play = (seconds: number): void => {
            for (let i = Math.round(seconds * 1000 / turns.getTurnMillis()); i > 0; i--) {
                turns.doGameTurn(0);
            }
        };
        play(10);
        pace.changeStep(1);
        play(6);
        pace.setPaused(PauseReason.Menu, true);
        pace.setPaused(PauseReason.Menu, false);
        play(3);
        pace.setPaused(PauseReason.Away, true);
        expect(pace.playedSeconds).toBeCloseTo(19, 3);
        pace.dispose();
    });
});
