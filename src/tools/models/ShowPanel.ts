import { Surface } from '@/engine/vfx/core/GroundModel';
import { choice, element, key, press, slider, type Slider, type Text } from './elements';
import { DEFAULT_SETTINGS, type ModelStage, type StageSettings } from './ModelStage';
import { listActions, listClips, listStates, type Action } from './movements';
/** Colours of the players. */
const COLORS: readonly (readonly [color: number, name: string])[] = [
    [0xc22018, 'TS:ShowRed'], [0x2a55c8, 'TS:ShowBlue'], [0x2f9a3a, 'TS:ShowGreen'], [0xd9b020, 'TS:ShowYellow'], [0xe0701c, 'TS:ShowOrange'], [0x7a3cc0, 'TS:ShowPurple'], [0x45b6d8, 'TS:ShowSky'], [0xe06a9c, 'TS:ShowPink'],
];
const GROUNDS: readonly (readonly [ground: Surface, name: string])[] = [
    [Surface.Grass, 'TS:ShowGrass'], [Surface.Soil, 'TS:ShowSoil'], [Surface.Sand, 'TS:ShowSand'], [Surface.Hard, 'TS:ShowConcrete'], [Surface.Snow, 'TS:ShowSnow'], [Surface.Water, 'TS:ShowWater'],
];
type Share = 'hour' | 'rust' | 'soot' | 'mud' | 'snow' | 'wet';
const SHARES: readonly (readonly [share: Share, name: string])[] = [
    ['hour', 'TS:ShowHour'], ['rust', 'TS:ShowRust'], ['soot', 'TS:ShowSoot'], ['mud', 'TS:ShowMud'], ['snow', 'TS:ShowSnowCover'], ['wet', 'TS:ShowRain'],
];
/** What each kind of machine calls its way ahead. */
const GOING: Partial<Record<string, string>> = { ship: 'TS:ShowSail', aircraft: 'TS:ShowFly' };
const ACTIONS: Record<Exclude<Action, 'drives' | 'builds'>, string> = { aims: 'TS:ShowAim', fires: 'TS:ShowFire', works: 'TS:ShowWork', opens: 'TS:ShowOpen' };
/** All switches beside the stage. */
export class ShowPanel {
    readonly element = element('section', 'show-panel');
    private readonly moves = element('div', 'show-some');
    private readonly looks = element('div', 'show-some');
    private readonly colors = element('div', 'show-colors');
    private readonly grounds = element('div', 'tool-chips');
    private readonly sliders = new Map<Share, Slider>();
    private readonly circles: HTMLButtonElement;
    private readonly companion: HTMLButtonElement;
    constructor(private readonly stage: ModelStage, private readonly text: Text) {
        this.circles = this.toggle('TS:ShowCircle', 'circles');
        this.companion = this.toggle('TS:ShowCompanion', 'hasCompanion');
        for (const [color, name] of COLORS) {
            const swatch = key('', () => {
                this.stage.settings.color = color;
                this.markColor();
            }, 'show-color');
            swatch.style.setProperty('--show-color', `#${color.toString(16).padStart(6, '0')}`);
            swatch.title = this.text(name);
            swatch.setAttribute('aria-label', swatch.title);
            this.colors.append(swatch);
        }
        const view = element('div', 'tool-chips', this.circles, this.companion, key(this.text('TS:ShowResetView'), () => this.resetView()), key(this.text('TS:ShowResetAll'), () => this.resetAll()));
        this.element.append(this.moves, this.looks, this.field('TS:ShowColors', this.colors), this.field('TS:ShowGround', this.grounds), this.field('TS:ShowView', view));
        for (const [share, name] of SHARES) {
            const control = slider(this.text(name), (value) => (this.stage.settings[share] = value));
            this.sliders.set(share, control);
            this.element.append(element('label', 'show-slider', element('span', '', this.text(name)), control.element));
        }
        this.markColor();
    }
    /** After another exhibit has come on the stage. */
    fill(): void {
        const { stage } = this, { settings, models } = stage;
        const states = listStates(models), clips = listClips(models), actions = listActions(models), known = clips.flatMap((group) => group.clips);
        settings.state = states.includes(settings.state) ? settings.state : '';
        settings.clip = known.includes(settings.clip) ? settings.clip : known.includes('Ready') || !known.length ? 'Ready' : known[0];
        for (const action of ['drives', 'aims', 'fires', 'works'] as const) {
            settings[action] &&= actions.includes(action);
        }
        settings.opens = false;
        const fields: HTMLElement[] = [];
        if (actions.length) {
            fields.push(this.field('TS:ShowActions', element('div', 'tool-chips', ...actions.map((action) => this.actionKey(action)))));
        }
        const buttons: HTMLButtonElement[] = [];
        for (const group of clips) {
            const row = element('div', 'tool-chips');
            for (const clip of group.clips) {
                const button = key(this.text(`TS:ShowClip${clip}`), () => {
                    settings.clip = clip;
                    buttons.forEach((other) => press(other, other === button));
                    this.markGround();
                });
                press(button, clip === settings.clip);
                buttons.push(button);
                row.append(button);
            }
            fields.push(this.field(group.title, row));
        }
        this.moves.replaceChildren(...fields);
        this.looks.replaceChildren(...states.length < 2 ? [] : [this.field('TS:ShowCondition', element('div', 'tool-chips',
            ...choice(states.map((state) => [this.text(`TS:ShowState${state ? state[0].toUpperCase() + state.slice(1) : 'Normal'}`), state] as const), settings.state, (state) => (settings.state = state))))]);
        this.fillGrounds();
    }
    /** The visitor has turned the view by hand. */
    stopCircling(): void {
        this.stage.settings.circles = false;
        press(this.circles, false);
    }
    /** Back to the usual view, which stays then. */
    resetView(): void {
        this.stopCircling();
        this.stage.resetView();
    }
    /** Everything as it was at first, except for the exhibit. */
    private resetAll(): void {
        const { stage } = this, { settings } = stage;
        Object.assign(settings, DEFAULT_SETTINGS);
        stage.look(0);
        stage.resetView();
        this.sliders.forEach((control, share) => control.set(settings[share]));
        press(this.circles, settings.circles);
        press(this.companion, settings.hasCompanion);
        this.markColor();
        this.fill();
    }
    private fillGrounds(): void {
        const { stage } = this;
        // Who has walked a tank onto the water does not want the next one there as well.
        if (stage.settings.ground === Surface.Water) {
            stage.settings.ground = undefined;
        }
        this.grounds.replaceChildren(...GROUNDS.map(([ground, name]) => {
            const button = key(this.text(name), () => {
                stage.settings.ground = ground;
                this.markGround();
            });
            button.dataset.ground = String(ground);
            return button;
        }));
        this.markGround();
    }
    private markGround(): void {
        const { shownGround, isFloating } = this.stage;
        for (const button of this.grounds.children as HTMLCollectionOf<HTMLButtonElement>) {
            const ground = Number(button.dataset.ground);
            press(button, ground === shownGround);
            button.disabled = isFloating && ground !== Surface.Water;
        }
    }
    private markColor(): void {
        COLORS.forEach(([color], i) => press(this.colors.children[i] as HTMLElement, color === this.stage.settings.color));
    }
    private actionKey(action: Action): HTMLButtonElement {
        if (action === 'builds') {
            return key(this.text('TS:ShowBuild'), () => this.stage.build());
        }
        return this.toggle(action === 'drives' ? GOING[this.stage.models[0].def.kind] ?? 'TS:ShowDrive' : ACTIONS[action], action);
    }
    private toggle(name: string, setting: { [K in keyof StageSettings]: StageSettings[K] extends boolean ? K : never }[keyof StageSettings] & string): HTMLButtonElement {
        const { settings } = this.stage;
        const node = key(this.text(name), () => {
            settings[setting] = !settings[setting];
            press(node, settings[setting]);
        });
        press(node, settings[setting]);
        return node;
    }
    private field(title: string, content: HTMLElement): HTMLElement {
        return element('div', 'show-field', element('h3', '', this.text(title)), content);
    }
}
