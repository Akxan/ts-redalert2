import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxSystem } from '@/engine/vfx/core/VfxSystem';
import { WeatherModule } from '@/engine/vfx/weather/WeatherModule';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { OrderType } from '@/game/order/OrderType';
import { getPuddleLevel } from '@/game/weather/puddles';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { turnTiming } from '@/network/online/gameOptions';
import { MatchAuthority } from '@/network/online/MatchAuthority';
import { MatchSession } from '@/network/online/MatchSession';
import { NetworkTurnManager } from '@/network/online/NetworkTurnManager';
import { computeStartChecksum } from '@/network/online/stateChecksum';
import { PixelFilter } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from '../vfx/fixture';
import { hasGameFiles, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map';
/** A clock that only runs when the test says so, and what is under way on the lines. */
class Timeline {
    now = 0;
    private readonly due: { at: number; run(): void }[] = [];
    at(time: number, run: () => void): void {
        const place = this.due.findIndex(({ at }) => at > time);
        this.due.splice(place < 0 ? this.due.length : place, 0, { at: time, run });
    }
    passUntil(time: number): void {
        while (this.due.length && this.due[0].at <= time) {
            const { at, run } = this.due.shift()!;
            this.now = Math.max(this.now, at);
            run();
        }
        this.now = time;
    }
}
interface Computer {
    /** His own setting on the page of the options. */
    readonly setting: WeatherMode;
    readonly framesPerSecond: number;
    /** Milliseconds from him to the others. */
    readonly way: number;
    /** From and to this time he looks at another page. */
    readonly absence?: readonly [number, number];
}
/** The effects of the battlefield as far as the weather goes. */
function createDisplay(game: any, setting: WeatherMode) {
    const { map } = createMap(32), scene = createScene();
    const settings = { weather: new BoxedVar(setting), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    const weather = { plan: game.weather, get tick() { return game.currentTick; } };
    const system = new VfxSystem({ map, theater: TheaterType.Temperate, lighting: createLighting().source, scene, speed: game.speed, settings, weather } as any);
    const module = new WeatherModule(), scan = { vehicles: [], infantry: [], aircraft: [], buildings: [] };
    system.add(module);
    module.connect({ scan, isRevealed: () => true, guard: (handler: any) => handler, onDispose: () => { } } as unknown as VfxWorld);
    const look = () => {
        const { kind, intensity, rain, snowfall, wetness, snow, ice, soil } = system.ctx.weather, { mud } = soil!;
        return [kind, ...[intensity, rain, snowfall, wetness, snow, ice, mud, getPuddleLevel({ wetness, snow, mud })].map((value) => value.toFixed(9))].join(' ');
    };
    return { system, settings, look, countDrops: () => (module as any).view.rain.count as number };
}
/** Two computers play a match over a line of the internet, each at its own pace and with its own options. */
async function playTogether(options: Partial<GameOpts>, computers: readonly Computer[], seconds: number) {
    const time = new Timeline(), timing = turnTiming(options.gameSpeed ?? 4), splits: number[] = [];
    const authority = new MatchAuthority({
        timing, playerCount: computers.length, reconnectMillis: 60000, patienceMillis: 60000, events: { split: (turn) => void splits.push(turn) },
    }, 0);
    const seats = [];
    for (const [slot, { setting, framesPerSecond, way, absence }] of computers.entries()) {
        const match = await startMatch(MAP, options), { game } = match, actions = new ActionFactory(), queue = new ActionQueue();
        new ActionFactoryReg().register(actions, game, undefined as any);
        // A line that is sometimes a little slower, but no message passes another one.
        const createWay = (arrive: (bytes: Uint8Array) => void) => {
            let last = 0;
            return (bytes: Uint8Array) => time.at(last = Math.max(last, time.now + way * (1 + 0.5 * Math.abs(Math.sin(time.now * 0.37 + slot)))), () => arrive(bytes));
        };
        const link: any = {
            isOpen: true, onOpen: new EventDispatcher(), onBroken: new EventDispatcher(), onMessage: new EventDispatcher(),
            send: createWay((bytes) => authority.receive(slot, bytes, time.now)), close: () => { }, reset: () => { throw new Error('The line was cut'); },
        };
        authority.connect(slot, { writable: true, send: createWay((bytes) => link.onMessage.dispatch(link, bytes)) });
        const session = new MatchSession({ gameId: 'headless', timestamp: 1700000000, gameOpts: game.gameOpts, localSlot: slot }, link, () => time.now);
        const turns = new NetworkTurnManager(game, queue, actions, session);
        turns.init();
        session.start();
        const tanks = computers.map((_, owner) => {
            const { x, y } = game.map.startingLocations[game.getCombatants()[owner].startLocation];
            return { x, y, ids: [0, 1, 2].map((i) => match.spawn('MTNK', owner, x + 3 + i, y + 3).id) };
        });
        const display = createDisplay(game, setting), shown = new Map<number, string>(), hashes = new Map<number, number>();
        const seat = { game, display, shown, hashes, plan: game.weather!, drops: 0 };
        const frame = () => {
            const isAway = !!absence && time.now >= absence[0] && time.now < absence[1];
            turns.setPassiveMode(isAway);
            const { ticks } = turns.scheduleFrame(time.now);
            for (let i = 0; i < ticks && turns.doGameTurn(time.now); i++) {
                if (game.currentTick % 100 === 0) {
                    hashes.set(game.currentTick, game.getHash());
                }
            }
            if (!isAway) {
                display.system.update(time.now);
                shown.set(game.currentTick, display.look());
                seat.drops = Math.max(seat.drops, display.countDrops());
            }
            time.at(time.now + 1000 / framesPerSecond, frame);
        };
        // Everybody drives his tanks to and fro, so that there is a match to play.
        const drive = (turn: number) => {
            const { x, y, ids } = tanks[slot], target = game.createTarget(undefined, game.map.tiles.getByMapCoords(x + 3 + (turn % 2) * 4, y + 5));
            queue.push(Object.assign(actions.create(ActionType.SelectUnits) as any, { unitIds: ids }),
                Object.assign(actions.create(ActionType.OrderUnits) as any, { orderType: OrderType.Move, target }));
            time.at(time.now + 3100 + slot * 900, () => drive(turn + 1));
        };
        time.at(200 + slot * 300, () => session.reportLoaded(computeStartChecksum(game)));
        time.at(1500 + slot * 700, () => drive(0));
        frame();
        seats.push(seat);
    }
    const decide = () => time.at(Math.max(time.now + 1, authority.update(time.now)), decide);
    decide();
    time.passUntil(seconds * 1000);
    seats.forEach(({ display }) => display.system.dispose());
    return { seats, splits, turns: authority.closedTurns };
}

describe.skipIf(!hasGameFiles)('two computers in one match', () => {
    const slow: Computer = { setting: WeatherMode.Off, framesPerSecond: 17, way: 130, absence: [31000, 36000] };
    const quick: Computer = { setting: WeatherMode.Fog, framesPerSecond: 60, way: 12 };

    test('show the same weather and the same puddles, whatever each player has set for himself', async () => {
        const { seats: [first, second], splits, turns } = await playTogether({ weather: WeatherMode.Storm, conduction: true }, [slow, quick], 100);
        expect(turns).toBeGreaterThan(300);
        expect(splits).toEqual([]);
        const both = [...first.hashes.keys()].filter((tick) => second.hashes.has(tick));
        expect(both.length).toBeGreaterThan(25);
        both.forEach((tick) => expect(second.hashes.get(tick)).toBe(first.hashes.get(tick)!));
        const seen = [...first.shown.keys()].filter((tick) => second.shown.has(tick));
        expect(seen.length).toBeGreaterThan(700);
        seen.forEach((tick) => expect(second.shown.get(tick)).toBe(first.shown.get(tick)!));
        expect(first.plan.mode).toBe(WeatherMode.Storm);
        expect(first.plan.wetness).toBeGreaterThan(80);
        // Only what falls is a matter of taste.
        expect(first.drops).toBe(0);
        expect(second.drops).toBeGreaterThan(0);
    }, 120000);
});
