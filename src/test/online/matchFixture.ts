import { ActionType } from "@/game/action/ActionType";
import { GameStatus } from "@/game/Game";
import type { GameOpts } from "@/game/gameopts/GameOpts";
import { Prng } from "@/game/Prng";
import { ProtocolError } from "@/network/online/ByteStream";
import { turnTiming } from "@/network/online/gameOptions";
import { MatchAuthority, PATIENCE_MILLIS, type MatchAuthorityOptions } from "@/network/online/MatchAuthority";
import type { MatchLink } from "@/network/online/MatchLink";
import { MatchSession } from "@/network/online/MatchSession";
import { NetworkTurnManager } from "@/network/online/NetworkTurnManager";
import { computeStartChecksum } from "@/network/online/stateChecksum";
import { EventDispatcher } from "@/util/event";
import { fnv32a } from "@/util/math";

export const GAME_ID = "3f0e1c9a-0000-4000-8000-2f6b7c8d9e0f";

export function createGameOpts(names: string[], gameSpeed = 6): GameOpts {
    return {
        gameMode: 1, gameSpeed, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true, buildOffAlly: false,
        mcvRepacks: true, cratesAppear: false, hostTeams: false, destroyableBridges: true, multiEngineer: false,
        noDogEngiKills: false, instantCapture: false, delayedOils: false, balanceChanges: false, burningTrees: false, breakableTerrain: false, conduction: false, mapName: "test.map",
        mapTitle: "Test", mapDigest: "ab12", mapSizeBytes: 1000, maxSlots: 8, mapOfficial: true,
        humanPlayers: names.map((name) => ({ name, countryId: 0, colorId: -2, startPos: -2, teamId: -2 })),
        aiPlayers: [],
    };
}

/** A battle of numbers: random, and different as soon as one order comes in another tick or in another order. */
export class ToyGame {
    currentTick = 0;
    status = GameStatus.Started;
    state = 1;
    readonly random = Prng.factory(GAME_ID, 1);
    readonly hashByTick = new Map<number, number>();
    readonly orders: string[] = [];
    readonly map = { tiles: { getAll: () => [{ rx: 1, ry: 2, z: 0, tileNum: 3, subTile: 0, terrainType: 0, landType: 0, rampType: 0 }] } };

    constructor(private readonly names: string[]) { }

    getPlayerByName(name: string) {
        return { name, index: this.names.indexOf(name) };
    }

    execute(player: { index: number }, type: number, payload: Uint8Array): void {
        this.orders.push(`${this.currentTick}:${player.index}:${type}:${[...payload].join(".")}`);
        this.state = fnv32a([this.state, player.index, type, this.random.generateRandomInt(0, 9999), ...payload]);
    }

    update(): void {
        this.state = fnv32a([this.state, this.random.generateRandomInt(0, 9999)]);
        this.currentTick++;
        this.hashByTick.set(this.currentTick, this.state);
    }

    getHashParts(): number[] {
        return [fnv32a([this.random.getLastRandom() * 1e9 | 0]), 0, this.state, 0, 0, 0];
    }
}

export interface LineQuality {
    delay: number;
    jitter: number;
}

/** Messages arrive late and unevenly but in order, as over a WebSocket. */
class FakeLink implements MatchLink {
    readonly onOpen = new EventDispatcher<this, void>();
    readonly onBroken = new EventDispatcher<this, void>();
    readonly onMessage = new EventDispatcher<this, Uint8Array>();
    isOpen = false;
    resets = 0;
    private generation = 0;
    private arrivals = [0, 0];

    constructor(private readonly net: FakeNetwork, private readonly slot: number, private readonly quality: LineQuality) { }

    open(): void {
        const generation = ++this.generation;
        this.isOpen = true;
        this.net.authority.connect(this.slot, {
            writable: true,
            send: (bytes) => this.deliver(0, () => this.net.players[this.slot].whenIdle(() =>
                generation === this.generation && this.isOpen && this.onMessage.dispatch(this, bytes))),
        });
        this.onOpen.dispatch(this);
    }

    /** What is under way is lost in both directions. */
    break(): void {
        if (this.isOpen) {
            this.isOpen = false;
            this.generation++;
            this.net.authority.disconnect(this.slot, this.net.now);
            this.onBroken.dispatch(this);
        }
    }

    send(message: Uint8Array): void {
        const generation = this.generation;
        this.deliver(1, () => generation === this.generation && this.isOpen && this.hand(message));
    }

    reset(): void {
        this.resets++;
        this.break();
        this.open();
    }

    close(): void {
    }

    private hand(message: Uint8Array): void {
        try {
            this.net.authority.receive(this.slot, message, this.net.now);
        }
        catch (error) {
            if (!(error instanceof ProtocolError)) {
                throw error;
            }
            this.net.events.push(`refused ${this.slot} ${error.message}`);
            this.break();
        }
    }

    private deliver(direction: number, action: () => void): void {
        const wanted = this.net.now + this.quality.delay + this.net.random() * this.quality.jitter;
        this.arrivals[direction] = Math.max(this.arrivals[direction], wanted);
        this.net.at(this.arrivals[direction], action);
    }
}

/** One computer of a match: its link, its simulation, its speed. */
export class FakePlayer<Link extends MatchLink = MatchLink> {
    session!: MatchSession;
    manager!: NetworkTurnManager;
    game!: ToyGame;
    input: { type: ActionType; payload: Uint8Array }[] = [];
    /** Time this computer needs for one tick, and for the picture of one frame. */
    tickMillis = 1;
    renderMillis = 4;
    hidden = false;
    readonly tickTimes: number[] = [];
    private busyUntil = 0;
    private readonly held: (() => void)[] = [];

    constructor(private readonly clock: FakeClock, readonly slot: number, readonly link: Link, private readonly gameOpts: GameOpts) {
        this.begin();
    }

    /** Everything is forgotten except the seat. The line has to be broken before. */
    reload(): void {
        this.manager.dispose();
        this.session.dispose();
        this.begin();
    }

    private begin(): void {
        this.session = new MatchSession({ gameId: GAME_ID, timestamp: 1, gameOpts: this.gameOpts, localSlot: this.slot, taunts: true }, this.link, () => this.clock.now);
        this.game = new ToyGame(this.gameOpts.humanPlayers.map((player) => player.name));
        const factory = {
            create: (type: ActionType) => {
                const action = {
                    player: undefined as any,
                    payload: new Uint8Array(),
                    unserialize: (payload: Uint8Array) => { action.payload = payload; },
                    process: () => this.game.execute(action.player, type, action.payload),
                    print: () => "",
                };
                return action;
            },
        };
        this.manager = new NetworkTurnManager(this.game as any, { dequeueAll: () => this.takeInput() }, factory, this.session);
        this.manager.init();
        this.session.start();
    }

    order(value: number, type = ActionType.OrderUnits): void {
        this.input.push({ type, payload: new Uint8Array([value]) });
    }

    finishLoading(): void {
        this.session.reportProgress(100);
        this.session.reportLoaded(computeStartChecksum(this.game as any));
    }

    /** What comes in while this computer calculates has to wait. */
    whenIdle(action: () => void): void {
        this.held.push(action);
        if (this.held.length === 1) {
            this.wake();
        }
    }

    /** Takes in what has waited. */
    wake(): void {
        while (this.held.length && this.clock.now >= this.busyUntil) {
            this.held.shift()!();
        }
    }

    get isBusy(): boolean {
        return this.clock.now < this.busyUntil;
    }

    /** Keeps this computer from everything else for a while. */
    block(millis: number): void {
        this.busyUntil = this.clock.now + millis;
    }

    frame(): void {
        if (this.clock.now < this.busyUntil) {
            return;
        }
        this.manager.setPassiveMode(this.hidden);
        const { ticks, budgetMillis } = this.manager.scheduleFrame(this.clock.now);
        let spent = 0;
        for (let i = 0; i < ticks && spent < budgetMillis; i++) {
            if (!this.manager.doGameTurn(this.clock.now)) {
                break;
            }
            spent += this.tickMillis;
            this.tickTimes.push(this.clock.now);
        }
        this.block(spent + this.renderMillis);
    }

    private takeInput(): any[] {
        return this.input.splice(0).map(({ type, payload }) => ({ actionType: type, serialize: () => payload }));
    }
}

/** Time that passes in steps of 4 ms, with everything that is due and one frame every 16 ms. */
export abstract class FakeClock {
    now = 0;
    abstract readonly players: FakePlayer[];
    private readonly prng = Prng.factory(7, 7);
    private readonly due: { at: number; order: number; action: () => void }[] = [];
    private planned = 0;

    random(): number {
        return this.prng.generateRandom();
    }

    at(at: number, action: () => void): void {
        this.due.push({ at, order: this.planned++, action });
        this.due.sort((a, b) => a.at - b.at || a.order - b.order);
    }

    /** `each` is called once per step. */
    run(millis: number, each?: () => void): void {
        const end = this.now + millis;
        while (this.now < end) {
            this.now += 4;
            while (this.due.length && this.due[0].at <= this.now) {
                this.due.shift()!.action();
            }
            this.update();
            if (this.now % 16 === 0) {
                this.players.forEach((player) => player.frame());
            }
            this.players.forEach((player) => player.wake());
            each?.();
        }
    }

    /** Ticks that two or more players reached with different states. */
    differences(): number[] {
        const [first, ...others] = this.players.map((player) => player.game.hashByTick);
        return [...first].filter(([tick, hash]) => others.some((other) => other.has(tick) && other.get(tick) !== hash)).map(([tick]) => tick);
    }

    protected abstract update(): void;
}

/** An authority and its players in one process, as over the server. */
export class FakeNetwork extends FakeClock {
    readonly players: FakePlayer<FakeLink>[];
    readonly events: string[] = [];
    readonly authority: MatchAuthority;
    private nextUpdate = 0;

    constructor(playerCount: number, quality: LineQuality | LineQuality[], gameSpeed = 6, options: Partial<MatchAuthorityOptions> = {}) {
        super();
        this.authority = new MatchAuthority({
            timing: turnTiming(gameSpeed), playerCount, reconnectMillis: 120000, patienceMillis: PATIENCE_MILLIS,
            events: {
                started: () => this.events.push("started"),
                playerGone: (slot, reason) => this.events.push(`gone ${slot} ${reason}`),
                split: (turn) => this.events.push(`split ${turn}`),
            },
            ...options,
        }, 0);
        const gameOpts = createGameOpts(Array.from({ length: playerCount }, (_, index) => `Player ${index + 1}`), gameSpeed);
        this.players = gameOpts.humanPlayers.map((_, slot) =>
            new FakePlayer(this, slot, new FakeLink(this, slot, Array.isArray(quality) ? quality[slot] : quality), gameOpts));
    }

    start(): void {
        this.players.forEach((player) => player.link.open());
        this.run(500);
        this.players.forEach((player) => player.finishLoading());
        this.run(1500);
    }

    protected update(): void {
        if (this.now >= this.nextUpdate) {
            this.nextUpdate = this.authority.update(this.now);
        }
    }
}
