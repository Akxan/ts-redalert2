import { afterEach, expect, test } from 'bun:test';
import { GameSpeed } from '@/game/GameSpeed';
import { GameStatus } from '@/game/Game';
import { PauseReason } from '@/gui/screen/game/pace/MatchPace';
import { PaceControl } from '@/gui/screen/game/pace/PaceControl';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';

let control: PaceControl | undefined;
afterEach(() => control?.dispose());
/** The interface is there before the match begins, as on the game screen. */
function open(isHidden: boolean, status = GameStatus.NotStarted) {
    const page = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { hidden: isHidden }) }) as unknown as Window;
    const speed = GameSpeed.computeGameSpeed(4), game: any = { speed: new BoxedVar(speed), desiredSpeed: new BoxedVar(speed), currentTime: 0, status };
    const turns = new SoloPlayTurnManager(game, {}, { dequeueAll: () => [] });
    turns.init();
    control = new PaceControl({
        game, turns, worldInteraction: { registerKeyCommand: () => { } }, renderer: { onFrame: new EventDispatcher() }, mixer: { setMuted: () => { } }, sound: { play: () => { } },
    }, page);
    control.init();
    return { page, game, speed, pace: control.pace };
}

test('a match that was loaded in a hidden tab waits for the player', () => {
    const { page, game, speed, pace } = open(true);
    game.status = GameStatus.Started;
    expect(pace.isPausedBy(PauseReason.Away)).toBe(true);
    expect(game.speed.value).toBe(Number.EPSILON);
    page.dispatchEvent(new Event('mousedown'));
    page.dispatchEvent(new Event('mouseup'));
    expect(pace.isPaused).toBe(false);
    expect(game.speed.value).toBe(speed);
});

test('it begins at once for a player who is there, and nothing holds it after its end', () => {
    expect(open(false).pace.isPaused).toBe(false);
    control!.dispose();
    const { page, pace } = open(false, GameStatus.Ended);
    page.dispatchEvent(new Event('blur'));
    expect(pace.isPaused).toBe(false);
});
