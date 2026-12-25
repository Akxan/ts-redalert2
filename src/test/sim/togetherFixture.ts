import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { type Game, GameStatus } from '@/game/Game';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { turnTiming } from '@/network/online/gameOptions';
import { MatchAuthority } from '@/network/online/MatchAuthority';
import { MatchSession } from '@/network/online/MatchSession';
import { NetworkTurnManager } from '@/network/online/NetworkTurnManager';
import { computeStartChecksum } from '@/network/online/stateChecksum';
import { EventDispatcher } from '@/util/event';
import { type HeadlessMatch, startMatch } from './headlessMatch';
/** Every so many ticks the states of two computers are compared. */
const COMPARED = 100;
export interface Seat extends HeadlessMatch {
    readonly name: string;
    readonly hashes: Map<number, number>;
    readonly replay: Replay;
    /** He goes back to the menu, as `GameScreen` does it. */
    leave(): void;
}
interface TogetherOptions {
    readonly map: string;
    readonly options: Partial<GameOpts>;
    readonly bots?: any;
    /** Before each tick, on every computer and in the recording alike. The match must not see a difference between them. */
    direct(match: HeadlessMatch, tick: number): void;
    /** Milliseconds from each player to the others. */
    readonly ways: readonly number[];
    readonly ticks: number;
    /** About every tenth of a second, with the seats in their order. */
    watch?(seats: readonly Seat[]): void;
}
const hasEnded = ({ game }: HeadlessMatch): boolean => game.status === GameStatus.Ended;
/** Lets `direct` speak before every tick of the match. */
function guide(match: HeadlessMatch, direct: TogetherOptions['direct']): void {
    const { game } = match, update = game.update.bind(game);
    game.update = () => { hasEnded(match) || direct(match, game.currentTick); update(); };
}
/** Several computers play one match, each over its own line and with its own local player. Every one of them records it. */
export async function playTogether({ map, options, bots, direct, ways, ticks, watch }: TogetherOptions): Promise<{ seats: Seat[]; splits: number[] }> {
    const due: { at: number; run(): void }[] = [], splits: number[] = [], timing = turnTiming(options.gameSpeed ?? 4), gone = new Set<number>();
    let now = 0;
    const at = (time: number, run: () => void): void => { const place = due.findIndex((other) => other.at > time); due.splice(place < 0 ? due.length : place, 0, { at: time, run }); };
    const authority = new MatchAuthority({ timing, playerCount: ways.length, reconnectMillis: 60000, patienceMillis: 60000, events: { split: (turn) => void splits.push(turn) } }, 0), seats: Seat[] = [];
    for (const [slot, way] of ways.entries()) {
        const match = await startMatch(map, options, bots), { game } = match, { name } = game.gameOpts.humanPlayers[slot], actions = new ActionFactory(), queue = new ActionQueue(), replay = createReplay(game);
        (game as any).localPlayer = game.getPlayerByName(name);
        new ActionFactoryReg().register(actions, game, name);
        guide(match, direct);
        // Sometimes a little slower, but no message passes another one.
        const createWay = (arrive: (bytes: Uint8Array) => void) => { let last = 0; return (bytes: Uint8Array) => at(last = Math.max(last, now + way * (1 + 0.5 * Math.abs(Math.sin(now * 0.37 + slot)))), () => arrive(bytes)); };
        const link: any = {
            isOpen: true, onOpen: new EventDispatcher(), onBroken: new EventDispatcher(), onMessage: new EventDispatcher(),
            send: createWay((bytes) => authority.receive(slot, bytes, now)), close: () => { }, reset: () => { throw new Error('The line was cut'); },
        };
        authority.connect(slot, { writable: true, send: createWay((bytes) => link.onMessage.dispatch(link, bytes)) });
        const session = new MatchSession({ gameId: 'headless', timestamp: 1700000000, gameOpts: game.gameOpts, localSlot: slot }, link, () => now), hashes = new Map<number, number>();
        const turns = new NetworkTurnManager(game, queue, actions, session, undefined, new ReplayRecorder(game, replay));
        turns.init();
        session.start();
        const leave = (): void => {
            turns.setErrorState();
            session.giveOrders([{ type: ActionType.ResignGame, payload: new Uint8Array() }]);
            session.leave();
            gone.add(slot);
            replay.finish(game.currentTick);
        };
        // The rest of the tick in which it ends is still played, nothing after it.
        game.onEnd.subscribe(() => { turns.setErrorState(); gone.add(slot); replay.finish(game.currentTick); });
        const frame = (): void => {
            for (let { ticks: left } = turns.scheduleFrame(now); left > 0 && turns.doGameTurn(now); left--) {
                game.currentTick % COMPARED === 0 && hashes.set(game.currentTick, game.getHash());
            }
            gone.has(slot) || at(now + 1000 / (slot ? 60 : 17), frame);
        };
        at(200 + slot * 300, () => session.reportLoaded(computeStartChecksum(game)));
        frame();
        seats.push({ ...match, name, hashes, replay, leave });
    }
    const decide = (): void => at(Math.max(now + 1, authority.update(now)), decide), look = (): void => { watch?.(seats); at(now + 100, look); };
    decide();
    look();
    while (gone.size < seats.length && seats.some(({ game }) => game.currentTick < ticks)) {
        const { at: time, run } = due.shift()!;
        now = Math.max(now, time);
        run();
    }
    seats.forEach(({ replay, game }, slot) => gone.has(slot) || replay.finish(game.currentTick));
    return { seats, splits };
}
function createReplay(game: Game): Replay {
    return Object.assign(new Replay(), { gameId: 'headless', gameTimestamp: 1700000000, engineVersion: '0.85.0', modHash: '0', gameOpts: game.gameOpts });
}
/** Saves a recording, reads it again and plays it to its end. */
export async function playBack(recorded: Replay, { map, bots, direct }: Pick<TogetherOptions, 'map' | 'bots' | 'direct'>): Promise<HeadlessMatch & { replay: Replay }> {
    const replay = new Replay();
    replay.unserialize(recorded.serialize());
    const match = await startMatch(map, replay.gameOpts as any, bots), actions = new ActionFactory();
    // Nobody plays, everybody is only watched.
    (match.game as any).localPlayer = undefined;
    new ActionFactoryReg().register(actions, match.game, undefined as any);
    guide(match, direct);
    const turns = new ReplayTurnManager(match.game, replay, actions);
    turns.init();
    while (turns.doGameTurn(0)) { }
    return { ...match, replay };
}
/** At how many moments two computers can be compared, and where they first differ. */
export function compare(one: Seat, other: Seat): { moments: number; split?: number } {
    const ticks = [...one.hashes.keys()].filter((tick) => other.hashes.has(tick));
    return { moments: ticks.length, split: ticks.find((tick) => one.hashes.get(tick) !== other.hashes.get(tick)) };
}
