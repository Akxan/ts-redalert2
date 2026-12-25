import type { Language } from '@/tools/models/modelNames';
import { createNaming } from '@/tools/models/readLabels';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import type { StagePlayer } from '@/tools/world/createMatch';
import { MapPage } from '@/tools/world/MapPage';
import type { WorldStage } from '@/tools/world/WorldStage';
import { buildHomes, LiveBattle, ROLES, SIDES, type Homes } from './LiveBattle';
import { LiveBridge, NoServiceError } from './LiveBridge';
import { planWave, shortenName, type EventKind, type LiveEvent, type LiveSide, type LiveStatus, type UnitRole } from './liveEvents';
import { LivePanel } from './LivePanel';
import { LivePlate } from './LivePlate';
/** Windows below this size have no room for the panel and the map. */
const LEAST = { width: 960, height: 540 };
/** Milliseconds between two looks at the numbers of the panel. */
const REFRESH = 500;
const SIDE_NAMES: Record<LiveSide, string> = { red: 'TS:LiveRed', blue: 'TS:LiveBlue' }, BASE_NAMES: Record<LiveSide, string> = { red: 'TS:LiveRedBase', blue: 'TS:LiveBlueBase' };
const text = (name: string) => TestToolSupport.text(name);
/** A battle for a broadcast: whatever the viewers do sends units into it. */
export class LiveShow {
    battle?: LiveBattle;
    readonly page: MapPage;
    private readonly panel: LivePanel;
    private readonly bridge: LiveBridge;
    private homes?: Homes;
    private status: LiveStatus = { mode: 'mock', connected: false, connecting: false, sessionActive: false, eventCount: 0 };
    private unitNames?: Record<UnitRole, string>;
    /** Bases whose end has been told. */
    private readonly fallen = new Set<LiveSide>();
    /** @param onReady Told whether there is a battlefield */
    constructor(private readonly strings: any, context: TestToolRuntimeContext, private readonly language: Language, private readonly onReady: (isReady: boolean) => void) {
        const { tell } = this;
        this.panel = new LivePanel({
            onFold: () => this.page.layOut(), onOverview: () => this.battle?.showAll(),
            onConnect: (wish) => this.attempt(this.bridge.connect(wish), wish.mode === 'mock'), onDisconnect: () => this.attempt(this.bridge.disconnect()),
            onTry: (kind, details) => void this.simulate(kind, details),
        });
        this.bridge = new LiveBridge({
            onStatus: this.showStatus, onEvent: this.handle,
            onLoss: () => {
                this.showStatus({ ...this.status, connected: false, sessionActive: false, mode: 'mock' }, text('TS:LiveServiceLost'));
                tell(text('TS:LiveServiceLost'));
            },
        });
        const players: readonly [StagePlayer, StagePlayer] = [
            { name: text(SIDE_NAMES.red), countries: ['Americans', 'America', 'British'], colors: ['DarkRed', 'Red', 'Orange'] },
            { name: text(SIDE_NAMES.blue), countries: ['Russians', 'Russia', 'Confederation'], colors: ['DarkBlue', 'Blue', 'SkyBlue'] },
        ];
        this.page = new MapPage({
            context, strings, players, title: 'TS:HomeLive', hint: 'TS:LiveHint', least: LEAST, isWatched: true, panel: this.panel.element, getMargin: () => this.panel.width,
            createPlate: (host) => {
                onReady(false);
                return new LivePlate(strings, text('TS:HomeLive'), players, host, this.panel.width);
            },
            prepare: (match) => {
                this.homes = buildHomes(match);
            },
            onOpen: this.begin,
            onError: (error) => tell(text('TS:LiveFailed').replace('#1', String(error))),
        });
        this.showStatus(this.status);
    }
    async open(): Promise<void> {
        await this.page.open();
        // Simulated viewers need no service, so nobody has to wait for its answer.
        void this.bridge.open();
    }
    /** As if a viewer had done something. */
    async simulate(kind: EventKind, details: object): Promise<void> {
        await this.bridge.simulate(kind, details).catch(this.complain);
    }
    dispose(): void {
        this.bridge.dispose();
        this.page.dispose();
        this.onReady(false);
    }
    private readonly begin = (stage: WorldStage): void => {
        const battle = this.battle = new LiveBattle(stage, this.homes!, { red: text(BASE_NAMES.red), blue: text(BASE_NAMES.blue) });
        const nameOf = createNaming(this.strings, this.language);
        this.unitNames = Object.fromEntries(ROLES.map(([role, type]) => [role, nameOf(battle.units[role], type)])) as Record<UnitRole, string>;
        this.panel.showUnits(this.unitNames);
        this.fallen.clear();
        battle.showAll();
        const timer = window.setInterval(this.report, REFRESH);
        stage.own(() => {
            window.clearInterval(timer);
            this.battle = undefined;
        });
        this.report();
        this.tell(text('TS:LiveOpened'));
        this.onReady(true);
    };
    private readonly report = (): void => {
        for (const side of SIDES) {
            const report = this.battle!.report(side);
            this.panel.showSide(side, report);
            if (!report.health && !this.fallen.has(side)) {
                this.fallen.add(side);
                this.tell(text('TS:LiveFallen').replace('#1', text(BASE_NAMES[side])));
            }
        }
    };
    private readonly handle = (event: LiveEvent): void => {
        const { battle, unitNames } = this;
        this.showStatus({ ...this.status, eventCount: this.status.eventCount + 1 });
        if (!battle || !unitNames) {
            return;
        }
        const wave = planWave(event), viewer = shortenName(event.uname), cause = `${viewer || text('TS:LiveAnonymous')} ${wave ? text(wave.reason) : event.cmd}`, arrived = wave && battle.send(wave, viewer);
        this.tell(arrived?.size ? text('TS:LiveWave').replace('#1', cause).replace('#2', text(SIDE_NAMES[wave!.side])).replace('#3', [...arrived].map(([role, count]) => `${unitNames[role]} ×${count}`).join(' + '))
            : text('TS:LiveNobody').replace('#1', cause));
        this.report();
    };
    private readonly showStatus = (status: LiveStatus, trouble = status.lastError): void => {
        this.status = status;
        this.panel.showStatus(status, trouble);
    };
    private readonly tell = (message: string): void => this.panel.tell(message);
    private readonly complain = (error: unknown): void => {
        const trouble = error instanceof NoServiceError ? text('TS:LiveNoService') : String((error as Error)?.message ?? error);
        this.showStatus(this.status, trouble);
        this.tell(trouble);
    };
    /** @param canFail Without the service it goes on in the page itself */
    private attempt(call: Promise<void>, canFail = false): void {
        call.catch((error) => {
            if (canFail && error instanceof NoServiceError) {
                this.showStatus({ ...this.status, lastError: null });
                return;
            }
            this.complain(error);
        });
    }
}
