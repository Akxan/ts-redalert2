import React from 'react';
import type { Strings } from '@/data/Strings';
import type { MapManifest } from '@/engine/MapManifest';
import { Button, ColourChip, Field, Plate, Select } from '@/gui/shell/parts';
import { mapViews, placeOf, type ListedMap, type Place } from '@/gui/shell/world';
import { LiveBridge, NoServiceError } from '@/tools/live/LiveBridge';
import type { LiveMode, LiveSide, LiveStatus } from '@/tools/live/liveEvents';
import type { Screen } from '../../Controller';
import type { MainMenuController } from '../MainMenuController';
import './live.css';
import { listLiveRules } from './liveRules';
/** The page with the battle itself. It takes over whatever broadcast the local service is connected with. */
const BATTLE_ROUTE = '/liveinteraction';
const SIDES: Record<LiveSide, { key: string; colour: string }> = { red: { key: 'TS:LiveRed', colour: '#c8352b' }, blue: { key: 'TS:LiveBlue', colour: '#3a78d6' } };
/** What the service has to know to join a broadcast, by the key of its words. */
const access = [['appId', 'TS:LiveAppId'], ['accessKeyId', 'TS:LiveAccessKey'], ['accessSecret', 'TS:LiveAccessSecret'], ['code', 'TS:LiveCode']] as const;
type Access = Record<(typeof access)[number][0], string>;
export interface LiveSources {
    /** The battlefield, if it is in the list of the maps. */
    getMap(): (ListedMap & Pick<MapManifest, 'getFullMapTitle'>) | undefined;
    createBridge?(hearer: ConstructorParameters<typeof LiveBridge>[0]): Pick<LiveBridge, 'open' | 'isOpen' | 'connect' | 'disconnect' | 'dispose'>;
}
const FAR: Place = { lon: 44.4, lat: 33.3 };
/** Before a battle in which the viewers of a broadcast take part: who sends what into it, and where the viewers come from. */
export class LiveScreen implements Screen {
    readonly title: string;
    private controller?: MainMenuController;
    private readonly rules = listLiveRules();
    private mode: LiveMode = 'mock';
    /** Only as long as the page lives: a secret does not belong into the store of a browser. */
    private wish: Access = { appId: '', accessKeyId: '', accessSecret: '', code: '' };
    private bridge?: ReturnType<NonNullable<LiveSources['createBridge']>>;
    private status?: LiveStatus;
    /** `undefined` while it has not answered yet. */
    private isServiceThere?: boolean;
    private isWorking = false;
    private trouble?: string;
    constructor(private readonly strings: Strings, private readonly sources: LiveSources) {
        this.title = strings.get('TS:HomeLive');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(): void {
        const hearer = {
            onStatus: (status: LiveStatus) => {
                this.status = status;
                this.trouble = status.lastError || undefined;
                this.mode = status.sessionActive ? 'live' : this.mode;
                this.show();
            },
            onEvent: () => undefined,
            onLoss: () => {
                this.status = undefined;
                this.isServiceThere = false;
                this.trouble = this.strings.get('TS:LiveServiceLost');
                this.show();
            },
        };
        const bridge = this.bridge = this.sources.createBridge?.(hearer) ?? new LiveBridge(hearer);
        this.isServiceThere = this.trouble = undefined;
        this.show();
        void bridge.open().then((isThere) => {
            if (this.bridge === bridge) {
                this.isServiceThere = isThere;
                this.show();
            }
        });
    }
    onLeave(): void {
        this.bridge?.dispose();
        this.bridge = this.status = undefined;
    }
    onStack(): void {
        this.onLeave();
    }
    onUnstack(): void {
        this.onEnter();
    }
    private readonly show = (): void => {
        const { controller, strings, mode } = this, map = this.sources.getMap(), place = map ? placeOf(map) : FAR;
        if (!this.bridge || !controller) {
            return;
        }
        controller.setPage({
            title: this.title,
            work: (<Plate className="shell-fill shell-pad live-rules" title={strings.get('TS:LiveCauses')}>
              <div className="live-rule live-rule-head" aria-hidden="true"><span>{strings.get('TS:LiveRuleDeed')}</span><span>{strings.get('TS:LiveRuleSide')}</span><span>{strings.get('TS:LiveRuleUnits')}</span></div>
              <div className="live-rule-list" role="table" aria-label={strings.get('TS:LiveCauses')}>
                {this.rules.map(({ key, side, units, isVeteran }) => (<div key={key} role="row" className="live-rule">
                  <span role="cell">{strings.get(key)}</span>
                  <span role="cell"><ColourChip colour={SIDES[side].colour}/>{strings.get(SIDES[side].key)}</span>
                  <span role="cell">{units.map(({ key: unit, count }) => `${strings.get(unit)} ×${count}`).join(' + ')}{isVeteran && <small>{strings.get('TS:LiveVeteran')}</small>}</span>
                </div>))}
              </div>
            </Plate>),
            side: (<Plate className="shell-pad live-source" title={strings.get('TS:LiveSource')}>
              <Select label={strings.get('TS:LiveSource')} value={mode} options={[{ value: 'mock' as LiveMode, text: strings.get('TS:LiveMock') }, { value: 'live' as LiveMode, text: strings.get('TS:LiveBilibili') }]} onChange={this.choose}/>
              {mode === 'mock' ? <p>{strings.get('TS:LiveMockDesc')}</p> : this.connection()}
              <p className="live-state" role="status" data-state={this.trouble ? 'error' : this.status?.sessionActive ? 'on' : undefined}>{this.trouble ?? this.describe()}</p>
            </Plate>),
            primary: { label: strings.get('TS:LiveStart'), disabled: mode === 'live' && !this.status?.sessionActive, why: this.describe(), onClick: this.start },
            view: mapViews.battlefield(place),
            mark: place,
            tip: strings.get('TS:LiveIntro'),
            tipTitle: this.title,
            keys: [{ key: 'Enter', label: strings.get('TS:LiveStart') }, { key: 'Esc', label: strings.get('GUI:MainMenu') }],
            back: { label: strings.get('GUI:MainMenu'), onClick: () => void controller.leaveCurrentScreen() },
        });
        controller.world.ring(place, { title: map ? map.getFullMapTitle(strings) : this.title, text: strings.get('TS:HomeLiveNote') });
    };
    private connection(): React.ReactNode {
        const { strings, wish, isWorking } = this, isOn = !!this.status?.sessionActive, isMissing = access.some(([name]) => !wish[name].trim());
        return (<form className="live-access" onSubmit={(event) => {
            event.preventDefault();
            void this.connect();
        }}>
          {access.map(([name, key]) => (<Field key={name} caption label={strings.get(key)} kind={name === 'accessSecret' ? 'password' : 'text'} value={wish[name]} disabled={isOn} onSubmit={() => void this.connect()} onChange={(value) => {
                this.wish = { ...wish, [name]: value };
                this.show();
            }}/>))}
          {isOn ? <Button icon="stop" label={strings.get('TS:LiveDisconnect')} onClick={() => void this.work(() => this.bridge!.disconnect())}/>
            : <Button icon="link" type="submit" label={strings.get(isWorking || this.status?.connecting ? 'TS:LiveConnecting' : 'TS:LiveConnect')} disabled={isMissing || isWorking || this.isServiceThere === false} why={strings.get(this.isServiceThere === false ? 'TS:LiveNoService' : 'TS:LiveAccessMissing')} onClick={() => undefined}/>}
        </form>);
    }
    private describe(): string {
        const { strings, status, mode, isServiceThere } = this;
        if (status?.sessionActive) {
            return strings.get('TS:LiveJoined').replace('#1', String(status.anchor?.uname || status.anchor?.roomId || ''));
        }
        return strings.get(mode === 'mock' ? 'TS:LiveReady' : isServiceThere === false ? 'TS:LiveNoService' : 'TS:LiveOff');
    }
    private readonly choose = (mode: LiveMode): void => {
        this.mode = mode;
        this.trouble = undefined;
        // The service goes back to what it does without a broadcast.
        if (mode === 'mock' && this.status?.sessionActive) {
            void this.work(() => this.bridge!.disconnect());
        }
        this.show();
    };
    private async connect(): Promise<void> {
        if (access.every(([name]) => this.wish[name].trim()) && !this.isWorking) {
            const wish = Object.fromEntries(access.map(([name]) => [name, this.wish[name].trim()]));
            await this.work(() => this.bridge!.connect({ mode: 'live', ...wish }));
        }
    }
    private async work(call: () => Promise<void>): Promise<void> {
        this.isWorking = true;
        this.trouble = undefined;
        this.show();
        try {
            await call();
        }
        catch (error) {
            this.isServiceThere = !(error instanceof NoServiceError);
            this.trouble = this.isServiceThere ? String((error as Error)?.message ?? error) : this.strings.get('TS:LiveNoService');
        }
        this.isWorking = false;
        this.show();
    }
    private readonly start = (): void => {
        window.location.hash = BATTLE_ROUTE;
    };
}
