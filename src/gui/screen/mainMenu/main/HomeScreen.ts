import { createElement } from 'react';
import { Screen } from '../../Controller';
import { MainMenuScreenType } from '../../ScreenType';
import { MainMenuController } from '../MainMenuController';
import { Strings } from '../../../../data/Strings';
import { MusicType } from '../../../../engine/sound/Music';
import type { OnlineLobby } from '@/gui/screen/mainMenu/online/OnlineLobby';
import { HomeMenu, type HomeEntry } from '@/gui/shell/HomeMenu';
import { homeView } from '@/gui/shell/homeView';
import type { SkirmishParams } from '../lobby/SkirmishScreen';
import type { HomeNotes } from './HomeNotes';
export interface HomeParams {
    /** After the first click day breaks slowly, coming from another page the camera only moves over. */
    isMorning?: boolean;
}
const MORNING_MS = 1300;
/** What was chosen last. The menu is built anew after every match, and the player goes on where he was. */
let lastEntry = 'skirmish';
export class HomeScreen implements Screen {
    private controller?: MainMenuController;
    private isMorning = false;
    private isOpen = false;
    public readonly title: string;
    public readonly musicType = MusicType.Intro;
    constructor(private readonly strings: Strings, private readonly appVersion: string, private readonly notes: HomeNotes, private readonly onlineLobby?: OnlineLobby) {
        this.title = this.strings.get("GUI:MainMenu") || "Main Menu";
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(params?: HomeParams): void {
        console.log('[HomeScreen] Entering home screen');
        this.isMorning = !!params?.isMorning;
        this.show();
        this.isMorning = false;
        this.onlineLobby?.onChange.subscribe(this.show);
        void this.onlineLobby?.checkServer();
        this.isOpen = true;
        this.notes.load()
            .then(() => this.isOpen && this.show())
            .catch((error) => console.warn('[HomeScreen] There is nothing to say about the recordings', error));
    }
    onLeave(): void {
        console.log('[HomeScreen] Leaving home screen');
        this.isOpen = false;
        this.onlineLobby?.onChange.unsubscribe(this.show);
    }
    onStack(): void {
        this.onLeave();
    }
    onUnstack(): void {
        this.onEnter();
    }
    update(_deltaTime: number): void {
    }
    destroy(): void {
    }
    /** Again whenever another entry is looked at, and when the server that was not there answers. */
    private readonly show = (): void => {
        const { controller, strings } = this;
        if (!controller) {
            return;
        }
        const entries = this.getEntries(), entry = entries.find(({ id }) => id === lastEntry) ?? entries[0], { place, label, about } = entry;
        controller.setPage({
            title: this.title,
            whole: createElement(HomeMenu, {
                name: strings.get('TS:ShellName'),
                version: `v${this.appVersion}`,
                entries,
                chosen: entry.id,
                world: controller.world,
                onLook: ({ id }: HomeEntry) => {
                    lastEntry = id;
                    this.show();
                },
            }),
            view: () => homeView(place),
            flight: this.isMorning ? MORNING_MS : undefined,
            mark: place,
            // The first entry has its sentence below itself, there is room for a tip.
            ...(entry !== entries[0] && { tipTitle: label, tip: about }),
            keys: [{ key: '↑ ↓', label: strings.get('TS:ShellChoose') }, { key: 'Enter', label: strings.get('TS:ShellConfirm') }],
        });
    };
    private getEntries(): HomeEntry[] {
        const { strings, notes, onlineLobby } = this, open = (type: MainMenuScreenType) => () => void this.controller?.pushScreen(type);
        return [
            {
                id: 'skirmish',
                label: strings.get('TS:HomeSkirmish'),
                about: strings.get('TS:HomeSkirmishDesc'),
                place: notes.battlefield(),
                note: notes.skirmish(),
                onChoose: () => this.controller?.goToScreen(MainMenuScreenType.Skirmish),
            },
            {
                id: 'zombies',
                label: strings.get('TS:HomeZombies'),
                about: strings.get('TS:HomeZombiesDesc'),
                // Near Pittsburgh they got up for the first time.
                place: { lon: -79.9, lat: 40.8 },
                note: notes.zombies(),
                onChoose: () => this.controller?.goToScreen(MainMenuScreenType.Skirmish, { zombies: true } satisfies SkirmishParams),
            },
            ...(onlineLobby?.isReachable ? [{
                    id: 'online',
                    label: strings.get('TS:HomeOnline'),
                    about: strings.get('TS:HomeOnlineDesc'),
                    place: { lon: -21.9, lat: 64.1 },
                    note: { title: strings.get('TS:HomeServerOnline'), text: strings.get('TS:HomeYourName', onlineLobby.name) },
                    onChoose: () => this.controller?.goToScreen(MainMenuScreenType.Online),
                }] : []),
            {
                id: 'lan',
                label: strings.get('TS:HomeLan'),
                about: strings.get('TS:HomeLanDesc'),
                place: { lon: -3.7, lat: 40.4 },
                note: notes.lan(),
                onChoose: open(MainMenuScreenType.LanSetup),
            },
            {
                id: 'replays',
                label: strings.get('TS:HomeReplays'),
                about: strings.get('TS:HomeReplaysDesc'),
                place: { lon: 30.5, lat: 50.4 },
                note: notes.replays(),
                onChoose: open(MainMenuScreenType.ReplaySelection),
            },
            {
                id: 'live',
                label: strings.get('TS:HomeLive'),
                about: strings.get('TS:HomeLiveDesc'),
                place: { lon: 44.4, lat: 33.3 },
                note: { title: strings.get('TS:HomeLiveNote') },
                onChoose: open(MainMenuScreenType.Live),
            },
            {
                id: 'options',
                label: strings.get('GUI:Options') || 'Options',
                about: strings.get('TS:HomeOptionsDesc'),
                place: { lon: 2.35, lat: 48.86 },
                note: notes.options(),
                onChoose: open(MainMenuScreenType.Options),
            },
            {
                id: 'mods',
                label: strings.get('GUI:Mods'),
                about: strings.get('STT:Mods'),
                place: { lon: 24.9, lat: 60.2 },
                note: { title: strings.get('GUI:Mods'), text: notes.mod() },
                isQuiet: true,
                onChoose: open(MainMenuScreenType.ModSelection),
            },
            {
                id: 'about',
                label: strings.get('TS:About'),
                about: strings.get('TS:AboutDesc'),
                place: { lon: 6.1, lat: 46.2 },
                note: { title: strings.get('TS:AboutNewIn', this.appVersion) },
                isQuiet: true,
                onChoose: open(MainMenuScreenType.About),
            },
            {
                id: 'tests',
                label: strings.get('TS:TestTools'),
                about: strings.get('TS:TestToolsDesc'),
                place: { lon: 77.7, lat: 49.8 },
                note: { title: strings.get('TS:HomeTestsNote'), text: strings.get('TS:HomeTestsNoteMore') },
                isQuiet: true,
                onChoose: open(MainMenuScreenType.TestEntry),
            },
        ];
    }
}
