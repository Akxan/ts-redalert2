import React from 'react';
import type { Strings } from '@/data/Strings';
import { homeView } from '@/gui/shell/homeView';
import { Button, Field, Question, Select, type QuestionButton } from '@/gui/shell/parts';
import type { Place } from '@/gui/shell/world';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import type { Screen } from '../../Controller';
import type { MainMenuController } from '../MainMenuController';
import { MainMenuRoute } from '../MainMenuRoute';
import { MainMenuScreenType } from '../../ScreenType';
import './account.css';
import { AccountError, type AccountQueue, type AccountRegion, type AccountService, type AccountWish } from './AccountService';
interface Route {
    screenType: number;
    params?: any;
}
export interface AccountParams {
    /** Nobody shall be let in with the words from last time. */
    clearCredentials?: boolean;
    useCredentials?: AccountWish;
    /** Only this player can go on, for example into the match he has lost the connection to. */
    forceUser?: string;
    /** Where to go then. A `MainMenuRoute` stays in the menus. */
    afterLogin(messages: unknown[]): Route;
}
const PLACE: Place = { lon: -21.9, lat: 64.1 }, NAME = /^[A-Za-z0-9_-]+$/, MINUTE = 60, HOUR = 3600;
/** As long as the page lives, so that one is asked only once. Never written down. */
let last: AccountWish | undefined;
/** Lets a player into a server with accounts, or makes an account for him: one question over the map. */
export class AccountScreen implements Screen {
    readonly title: string;
    private controller?: MainMenuController;
    private params!: AccountParams;
    private isNew = false;
    /** `undefined` while they are asked for. */
    private regions?: AccountRegion[];
    private readonly silent = new Set<string>();
    private regionId = '';
    private fields = { user: '', pass: '', again: '' };
    private trouble?: string;
    private news?: string;
    private queue?: AccountQueue;
    private isWorking = false;
    /** Grows with every visit and every attempt: what comes too late is not heard. */
    private turn = 0;
    constructor(private readonly strings: Strings, private readonly service: AccountService, private readonly prefs: Pick<LocalPrefs, 'getItem' | 'setItem'>, private readonly rootController: { goToScreen(type: number, params?: any): void }) {
        this.title = strings.get('GUI:Login');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    async onEnter(params: AccountParams): Promise<void> {
        const turn = ++this.turn;
        this.params = params;
        this.isNew = this.isWorking = false;
        this.trouble = this.queue = undefined;
        last = params.clearCredentials ? undefined : params.useCredentials ?? last;
        this.fields = { user: params.forceUser ?? '', pass: '', again: '' };
        this.service.news?.().then((news) => {
            this.news = news.trim();
            turn === this.turn && this.show();
        }).catch((error) => console.info('[AccountScreen] There is no news', error));
        await this.refresh();
        if (last && turn === this.turn && this.regions?.some(({ id, available }) => available && id === last!.regionId)) {
            await this.login(last);
        }
    }
    onLeave(): void {
        this.turn++;
        this.isWorking && this.service.cancel();
        this.isWorking = false;
    }
    onStack(): void {
        this.onLeave();
    }
    onUnstack(): void {
        void this.onEnter(this.params);
    }
    /** Fetches the list of the servers and asks each of them whether it is there. */
    private readonly refresh = async (): Promise<void> => {
        const turn = this.turn;
        this.regions = this.trouble = undefined;
        this.silent.clear();
        this.show();
        try {
            const regions = await this.service.listRegions();
            if (turn !== this.turn) {
                return;
            }
            this.regions = regions;
        }
        catch (error) {
            console.error('[AccountScreen] There is no list of servers', error);
            if (turn === this.turn) {
                this.regions = [];
                this.trouble = this.strings.get('TXT_NO_SERV_LIST');
                this.show();
            }
            return;
        }
        const wanted = this.regionId || this.prefs.getItem(StorageKey.PreferredServerRegion);
        this.regionId = (this.open.find(({ id }) => id === wanted) ?? this.open[0])?.id ?? '';
        this.trouble = this.regionId ? undefined : this.strings.get('GUI:NoServersAvailable');
        this.show();
        for (const region of this.open) {
            void this.service.isAnswering(region).catch(() => false).then((isThere) => {
                if (!isThere && turn === this.turn) {
                    this.silent.add(region.id);
                    this.regionId = this.regionId === region.id ? this.open[0]?.id ?? '' : this.regionId;
                    this.show();
                }
            });
        }
    };
    /** The servers one can go to. */
    private get open(): AccountRegion[] {
        return this.regions?.filter(({ id, available }) => available && !this.silent.has(id)) ?? [];
    }
    private readonly show = (): void => {
        const { controller, strings, isNew, isWorking, queue } = this, title = strings.get(isNew ? 'GUI:NewAccount' : 'GUI:Login');
        if (!controller) {
            return;
        }
        const back = isNew ? () => this.change(false) : () => void controller.goToScreen(MainMenuScreenType.Home), send = () => void this.submit();
        const cancel: QuestionButton = { label: strings.get('GUI:Cancel'), onClick: this.cancel };
        const buttons: QuestionButton[] = isWorking || !this.regions ? [cancel] : [
            { label: strings.get('GUI:Back'), onClick: back },
            ...(isNew ? [] : [{ label: strings.get('GUI:NewAccount'), disabled: !!this.params.forceUser, onClick: () => this.change(true) }]),
            { label: title, main: true, disabled: !this.regionId, onClick: send },
        ];
        controller.setPage({
            title,
            whole: (<Question title={title} kind={isWorking || !this.regions ? 'wait' : 'input'} buttons={buttons} onClose={isWorking || !this.regions ? this.cancel : back} turn={Number(isWorking) + 2 * Number(isNew) + 4 * Number(!this.regions)} className="account">
              {queue ? this.waiting(queue) : isWorking || !this.regions ? <p>{strings.get('TXT_CONNECTING')}</p> : this.form(send)}
            </Question>),
            view: () => homeView(PLACE),
            mark: PLACE,
        });
    };
    private form(send: () => void): React.ReactNode {
        const { strings, isNew, fields, params, trouble, news, service: { limits } } = this;
        const field = (name: 'user' | 'pass' | 'again', key: string, maxLength: number) => (<Field label={strings.get(key)} caption kind={name === 'user' ? 'text' : 'password'} value={fields[name]} maxLength={maxLength} readOnly={name === 'user' && !!params.forceUser} autoFocus={name === (params.forceUser ? 'pass' : 'user')} onSubmit={send} onChange={(value) => {
            this.fields = { ...this.fields, [name]: value };
            this.trouble = undefined;
            this.show();
        }}/>);
        return (<>
          <div className="account-region">
            <Select label={strings.get('TS:Region')} value={this.regionId} disabled={!!params.forceUser || !this.regions?.length} options={(this.regions ?? []).map(({ id, label, available }) => {
                const isThere = available && !this.silent.has(id);
                return { value: id, text: label, more: strings.get(isThere ? 'TS:ServerOnline' : 'TS:ServerOffline'), disabled: !isThere };
            })} onChange={(id) => {
                this.regionId = id;
                this.show();
            }}/>
            <Button label={strings.get('TS:AccountRefresh')} onClick={() => void this.refresh()}/>
          </div>
          {field('user', 'GUI:Nickname', limits.maxName)}
          {field('pass', 'GUI:Password', limits.maxPassword)}
          {isNew && field('again', 'GUI:PasswordConfirm', limits.maxPassword)}
          {trouble && <p className="account-trouble" role="alert">{trouble}</p>}
          {news && !isNew && <section><h3>{strings.get('GUI:BreakingNews')}</h3><p>{news}</p></section>}
        </>);
    }
    private waiting({ position, avgWaitSeconds: seconds }: AccountQueue): React.ReactNode {
        const { strings } = this, isKnown = seconds > 0 && seconds < HOUR;
        return (<>
          <p>{strings.get('TS:ServerFull')}</p>
          <p>{strings.get('TS:LoginPositionInQueue', position)}<br/>{strings.get('TS:LoginAvgWaitTime')}{isKnown ? strings.get('TS:LoginAvgWaitTimeMinutes', seconds < MINUTE ? '<1' : `~${Math.ceil(seconds / MINUTE)}`) : strings.get('TS:LoginAvgWaitTimeUnavail')}</p>
        </>);
    }
    /** The other question; what was written stays. */
    private change(isNew: boolean): void {
        this.isNew = isNew;
        this.trouble = undefined;
        this.show();
    }
    private readonly cancel = (): void => {
        this.onLeave();
        if (this.regions) {
            this.queue = undefined;
            this.show();
        }
        else {
            void this.controller?.goToScreen(MainMenuScreenType.Home);
        }
    };
    private async submit(): Promise<void> {
        const { isNew, regionId, fields: { user, pass, again }, service: { limits } } = this, wish = { regionId, user, pass };
        const wrong = !NAME.test(user) || user.length < limits.minName || user.length > limits.maxName ? 'TS:BadNickname' : !pass ? 'TXT_BADPASS' : isNew && pass !== again ? 'TXT_PASSWORD_VERIFY' : undefined;
        if (wrong || !regionId) {
            this.trouble = wrong && this.strings.get(wrong);
            this.show();
        }
        else if (!isNew || await this.work(() => this.service.create(wish).then(() => true))) {
            this.isNew = false;
            await this.login(wish);
        }
    }
    private async login(wish: AccountWish): Promise<void> {
        const messages = await this.work((turn) => this.service.login(wish, (queue) => {
            if (turn === this.turn) {
                this.queue = queue;
                this.show();
            }
        }));
        if (messages) {
            last = wish;
            this.prefs.setItem(StorageKey.PreferredServerRegion, wish.regionId);
            const route = this.params.afterLogin(messages);
            if (route instanceof MainMenuRoute) {
                void this.controller?.goToScreen(route.screenType, route.params);
            }
            else {
                this.rootController.goToScreen(route.screenType, route.params);
            }
        }
    }
    /** @returns What came of it, nothing if it was refused or nobody waits for it any more */
    private async work<T>(call: (turn: number) => Promise<T>): Promise<T | undefined> {
        const turn = ++this.turn, { strings } = this;
        this.isWorking = true;
        this.trouble = this.queue = undefined;
        this.show();
        let answer: T | undefined;
        try {
            answer = await call(turn);
        }
        catch (error) {
            if (turn === this.turn) {
                console.info('[AccountScreen] The server does not let the player in', error);
                last = undefined;
                this.trouble = error instanceof AccountError ? error.key ? strings.get(error.key) : error.message : strings.get('TS:ConnectFailed');
            }
        }
        if (turn !== this.turn) {
            return undefined;
        }
        this.isWorking = false;
        this.queue = undefined;
        // Whoever is let in goes on at once.
        answer === undefined && this.show();
        return answer;
    }
}
