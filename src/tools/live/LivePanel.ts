import { choice, element, key } from '@/tools/models/elements';
import { TestToolSupport } from '@/tools/TestToolSupport';
import { setText, ToolStats } from '@/tools/ToolPanel';
import type { SideReport } from './LiveBattle';
import type { EventKind, LiveMode, LiveSide, LiveStatus, UnitRole } from './liveEvents';
/** What the live service has to know to join a broadcast. */
export interface LiveWish {
    mode: LiveMode;
    appId?: string;
    accessKeyId?: string;
    accessSecret?: string;
    code?: string;
}
export interface LivePanelPlan {
    /** It has another width now. */
    onFold(): void;
    onConnect(wish: LiveWish): void;
    onDisconnect(): void;
    /** As if a viewer had done something. */
    onTry(kind: EventKind, details: object): void;
    onOverview(): void;
}
/** Pixels of the page. */
const WIDTH = 320, FOLDED_WIDTH = 50;
/** Older ones leave the log. */
const MOST_ENTRIES = 14;
/** What the simulated viewers do. */
const TRIES: readonly (readonly [label: string, kind: EventKind, details: object, theme?: string])[] = [
    ['TS:LiveTryEnter', 'room-enter', { uname: '观众A' }],
    ['TS:LiveTryLike', 'like', { uname: '观众B', likeCount: 3 }],
    ['TS:LiveTryGift', 'gift', { uname: '舰队长', giftName: '辣条', giftNum: 5, price: 100, totalPrice: 500 }],
    ['TS:LiveTryGuard', 'guard', { uname: '总督', guardLevel: 3, totalPrice: 2000 }],
    ['TS:LiveTrySuper', 'super-chat', { uname: '老兵', price: 30, totalPrice: 3000, message: '蓝军冲锋' }],
];
const CHATS: readonly (readonly [label: string, message: string, theme: string])[] = [['TS:LiveTryRed', '红军 上上上', 'soviet'], ['TS:LiveTryBlue', '蓝军 冲锋', 'allied']];
const CHATTER = '弹幕兵', DEFAULT_CHAT = '红军 支援';
const text = (name: string) => TestToolSupport.text(name);
/** The panel beside the battlefield: the broadcast, keys to try it out, how both sides are doing. */
export class LivePanel {
    readonly element = element('div', 'fc-plate live-interaction-panel');
    private readonly status = element('div', 'live-status');
    private readonly log = element('div', 'fc-well live-log');
    private readonly stream = new ToolStats('TS:LiveConnection', ['TS:LiveLink', 'TS:LiveRoom', 'TS:LiveStreamer', 'TS:LiveEvents']);
    private readonly units = new ToolStats('TS:LiveUnits', ['TS:LiveSoldier', 'TS:LiveElite', 'TS:LiveLight', 'TS:LiveHeavy']);
    private readonly sides: Record<LiveSide, { stats: ToolStats; meter: HTMLMeterElement }> = { red: createSide('TS:LiveRedBase', 'soviet'), blue: createSide('TS:LiveBlueBase', 'allied') };
    private isFolded = false;
    constructor(private readonly plan: LivePanelPlan) {
        const fold = key('', () => this.fold(fold), 'live-panel-toggle');
        fold.dataset.livePanelToggle = '1';
        fold.title = text('TS:LiveFold');
        fold.setAttribute('aria-label', fold.title);
        this.status.dataset.liveStatus = '1';
        this.status.setAttribute('role', 'status');
        const causes = new ToolStats('TS:LiveCauses', ['TS:LiveCauseFree', 'TS:LiveCausePaid', 'TS:LiveCauseBlue', 'TS:LiveCauseTank']);
        causes.show(...['TS:LiveHelpRed', 'TS:LiveHelpBlue', 'TS:LiveHelpBlue', 'TS:LiveHelpTank'].map(text));
        this.element.append(fold, element('div', 'live-panel-content',
            element('div', 'list-title', text('TS:HomeLive')), element('p', 'live-intro', text('TS:LiveIntro')), this.status, ...this.createSource(), element('div', 'list-title', text('TS:LiveTry')), ...this.createTries(),
            this.sides.red.stats.element, this.sides.blue.stats.element, element('div', 'list-title', text('TS:LiveLog')), this.log, this.stream.element, this.units.element, causes.element));
        this.element.style.width = `${this.width}px`;
    }
    /** Pixels of the page that it takes from the map. */
    get width(): number {
        return this.isFolded ? FOLDED_WIDTH : WIDTH;
    }
    /** @param trouble What has gone wrong */
    showStatus({ connecting, sessionActive, mode, anchor, eventCount, lastError }: LiveStatus, trouble = lastError): void {
        const room = String(anchor?.roomId ?? '-');
        this.status.dataset.state = trouble ? 'error' : sessionActive || mode === 'mock' ? 'on' : 'off';
        setText(this.status, trouble || (sessionActive ? text('TS:LiveJoined').replace('#1', room) : text(connecting ? 'TS:LiveConnecting' : mode === 'mock' ? 'TS:LiveReady' : 'TS:LiveOff')));
        this.stream.show(text(sessionActive ? 'TS:LiveOn' : 'TS:LiveOff'), room, anchor?.uname ?? '-', eventCount);
    }
    showSide(side: LiveSide, { health, alive, sent, lost, last }: SideReport): void {
        const { stats, meter } = this.sides[side];
        stats.show(`${health}/100`, alive, sent, lost, last ? new Date(last).toLocaleTimeString() : '-');
        if (meter.value !== health) {
            meter.value = health;
        }
    }
    showUnits(names: Record<UnitRole, string>): void {
        this.units.show(names.soldier, names.elite, names.light, names.heavy);
    }
    tell(message: string): void {
        this.log.prepend(element('div', '', element('time', '', new Date().toLocaleTimeString()), message));
        [...this.log.children].slice(MOST_ENTRIES).forEach((entry) => entry.remove());
    }
    private fold(button: HTMLElement): void {
        this.isFolded = !this.isFolded;
        this.element.dataset.collapsed = String(this.isFolded);
        this.element.style.width = `${this.width}px`;
        button.title = text(this.isFolded ? 'TS:LiveUnfold' : 'TS:LiveFold');
        button.setAttribute('aria-label', button.title);
        this.plan.onFold();
    }
    /** Where the viewers come from, and what the live service has to know. */
    private createSource(): HTMLElement[] {
        const { plan } = this;
        let mode: LiveMode = 'mock';
        const field = (label: string, name: string, type = 'text') => {
            const input = element('input');
            input.type = type;
            input.autocomplete = 'off';
            input.dataset.liveInput = name;
            return { input, row: element('label', 'tool-row', element('span', 'tool-label', text(label)), input) };
        };
        const fields = { appId: field('App ID', 'appId'), accessKeyId: field('Access Key', 'accessKeyId'), accessSecret: field('Access Secret', 'accessSecret', 'password'), code: field('TS:LiveCode', 'code') };
        const connect = () => {
            const [appId, accessKeyId, accessSecret, code] = Object.values(fields).map(({ input }) => input.value.trim());
            plan.onConnect({ mode, appId, accessKeyId, accessSecret, code });
        };
        const credentials = element('div', 'live-credentials', ...Object.values(fields).map(({ row }) => row),
            element('div', 'tool-keys', key(text('TS:LiveConnect'), connect), key(text('TS:LiveDisconnect'), plan.onDisconnect)));
        credentials.hidden = true;
        const modes = choice<LiveMode>([[text('TS:LiveMock'), 'mock'], [text('TS:LiveBilibili'), 'live']], mode, (wanted) => {
            if (wanted === mode) {
                return;
            }
            mode = wanted;
            credentials.hidden = mode === 'mock';
            // The simulation needs no more questions.
            if (mode === 'mock') {
                plan.onConnect({ mode });
            }
        });
        return [element('div', 'tool-row', element('span', 'tool-label', text('TS:LiveSource')), element('div', 'tool-choice', ...modes)), credentials];
    }
    /** Keys that do what a viewer would do. */
    private createTries(): HTMLElement[] {
        const { plan } = this, keys = TRIES.map(([label, kind, details]) => key(text(label), () => plan.onTry(kind, details)));
        const chats = CHATS.map(([label, message, theme]) => {
            const node = key(text(label), () => plan.onTry('danmaku', { uname: CHATTER, message }));
            node.dataset.uiSide = theme;
            return node;
        });
        const input = element('input');
        input.type = 'text';
        input.placeholder = text('TS:LiveOwnChat');
        input.dataset.liveInput = 'danmaku';
        const send = () => plan.onTry('danmaku', { uname: CHATTER, message: input.value.trim() || DEFAULT_CHAT });
        input.addEventListener('keydown', (event) => {
            // What is typed here is no order for the match.
            event.stopPropagation();
            if (event.key === 'Enter' && !event.isComposing) {
                send();
            }
            else if (event.key === 'Escape') {
                input.blur();
            }
        });
        return [element('div', 'tool-keys', ...keys, key(text('TS:LiveOverview'), plan.onOverview), ...chats), element('div', 'live-send', input, key(text('TS:LiveSend'), send))];
    }
}
function createSide(titleKey: string, theme: string): { stats: ToolStats; meter: HTMLMeterElement } {
    const stats = new ToolStats(titleKey, ['TS:LiveHealth', 'TS:LiveAlive', 'TS:LiveSent', 'TS:LiveLost', 'TS:LiveLast']), meter = element('meter');
    Object.assign(meter, { max: 100, low: 33, high: 67, optimum: 100, value: 100 });
    stats.element.dataset.uiSide = theme;
    // Below the title.
    stats.element.children[0].after(meter);
    return { stats, meter };
}
