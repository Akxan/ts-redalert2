import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { choice, element, key, press } from '@/tools/models/elements';
import { TestToolSupport } from '@/tools/TestToolSupport';
import { KINDS, pickPreset, WEAPONS, type Catalog, type CatalogEntry, type SpawnKind } from './catalog';
/** What the mouse does on the map. */
export enum SandboxTask {
    None = 0,
    Place = 1,
    Demolish = 2,
    Strike = 3,
}
/** What the visitor has set. Stays until the page is loaded anew. */
export interface SandboxChoices {
    kind: SpawnKind;
    /** Name in the rules. */
    name: string;
    isEnemy: boolean;
    level: VeteranLevel;
    /** Percent. */
    health: number;
    count: number;
    /** 1 = normal. */
    pace: number;
    weapon: SuperWeaponType;
}
export const PACES: readonly number[] = [0.25, 1, 2, 4, 8];
const MOST = 100;
interface PanelPlan {
    choices: SandboxChoices;
    /** Something to put on the map has been chosen. */
    onPick(): void;
    onPace(): void;
    /** One of the keys of a task, also the one that is down. */
    onTask(task: SandboxTask): void;
    onClear(): void;
}
const text = (name: string) => TestToolSupport.text(name);
/** The tool box of the sandbox. */
export class SandboxPanel {
    readonly element = element('div', 'fc-plate tool-sandbox');
    private readonly body = element('div', 'tool-sandbox-body');
    private readonly kinds = element('select');
    private readonly objects = element('select');
    private readonly presets = element('div', 'tool-keys');
    private readonly status = element('div', 'fc-well tool-status');
    private readonly tasks: ReadonlyMap<SandboxTask, HTMLButtonElement>;
    private catalog?: Catalog;
    constructor(private readonly plan: PanelPlan) {
        const { choices } = plan, { body } = this;
        this.element.dataset.testid = 'scene-sandbox-panel';
        const fold = key(text('TS:SandboxFold'), () => {
            const isFolded = this.element.dataset.collapsed !== 'true';
            this.element.dataset.collapsed = String(isFolded);
            fold.textContent = text(isFolded ? 'TS:SandboxUnfold' : 'TS:SandboxFold');
        });
        fold.dataset.testid = 'sandbox-collapse';
        this.element.append(element('div', 'fc-titlebar tool-sandbox-title', element('span', '', text('TS:TestSandbox')), fold), body);
        this.kinds.append(...KINDS.map(([label, kind]) => new Option(text(label), kind)));
        this.follow(this.kinds, 'sandbox-kind', (value) => this.pick(value as SpawnKind));
        this.follow(this.objects, 'sandbox-object', (name) => this.pick(choices.kind, name));
        const count = element('input');
        Object.assign(count, { type: 'number', min: '1', max: String(MOST), value: String(choices.count) });
        count.dataset.testid = 'sandbox-count';
        count.addEventListener('input', () => {
            choices.count = Math.max(1, Math.min(MOST, Math.floor(Number(count.value) || 1)));
        });
        count.addEventListener('blur', () => {
            count.value = String(choices.count);
        });
        count.addEventListener('keydown', ({ key: name }) => {
            if (name === 'Enter' || name === 'Escape') {
                count.blur();
            }
        });
        const task = (label: string, id: string, which: SandboxTask, className = '') => {
            const node = key(text(label), () => plan.onTask(which), className);
            node.dataset.testid = id;
            press(node, false);
            return node;
        };
        const place = task('TS:SandboxPlace', 'sandbox-place', SandboxTask.Place, 'wide'), demolish = task('TS:SandboxDemolish', 'sandbox-demolish', SandboxTask.Demolish);
        const strike = task('TS:SandboxStrike', 'sandbox-fire-superweapon', SandboxTask.Strike);
        this.tasks = new Map([[SandboxTask.Place, place], [SandboxTask.Demolish, demolish], [SandboxTask.Strike, strike]]);
        const clear = key(text('TS:SandboxClear'), plan.onClear), weapons = element('select');
        clear.dataset.testid = 'sandbox-clear';
        weapons.append(...WEAPONS.map(([label, type]) => new Option(text(label), String(type), false, type === choices.weapon)));
        this.follow(weapons, 'sandbox-superweapon', (value) => {
            choices.weapon = Number(value);
        });
        this.status.dataset.testid = 'sandbox-status';
        const keys = <T>(answers: readonly (readonly [string, T])[], current: T, onPick: (value: T) => void) => element('div', 'tool-choice', ...choice(answers, current, onPick));
        this.addTitle('TS:SandboxQuick');
        body.append(this.presets);
        this.addRow('TS:SandboxKind', this.kinds);
        this.addRow('TS:SandboxObject', this.objects);
        this.addRow('TS:SandboxSide', keys([[text('TS:SandboxOwn'), false], [text('TS:SandboxEnemy'), true]], choices.isEnemy, (value) => {
            choices.isEnemy = value;
        }));
        this.addRow('TS:SandboxLevel', keys([[text('TS:SandboxRookie'), VeteranLevel.None], [text('TS:SandboxVeteran'), VeteranLevel.Veteran], [text('TS:SandboxElite'), VeteranLevel.Elite]], choices.level, (value) => {
            choices.level = value;
        }));
        this.addRow('TS:SandboxHealth', keys([[text('TS:SandboxFull'), 100], [text('TS:SandboxHalf'), 50], [text('TS:SandboxLow'), 20]], choices.health, (value) => {
            choices.health = value;
        }));
        this.addRow('TS:SandboxCount', count);
        body.append(element('div', 'tool-keys', place, demolish, clear));
        this.addTitle('TS:SandboxWeapon');
        body.append(element('div', 'tool-keys', weapons, strike));
        this.addTitle('TS:SandboxPace');
        body.append(keys(PACES.map((pace) => [`${pace}×`, pace] as const), choices.pace, (pace) => {
            choices.pace = pace;
            plan.onPace();
        }), this.status);
    }
    /** What the rules of a map have to offer. */
    setCatalog(catalog: Catalog): void {
        const { choices, onPick } = this.plan;
        this.catalog = catalog;
        for (const option of this.kinds.options) {
            option.disabled = !catalog[option.value as SpawnKind].length;
        }
        this.presets.replaceChildren(...KINDS.flatMap(([, kind]) => {
            const preset = pickPreset(catalog, kind);
            if (!preset) {
                return [];
            }
            const node = key(preset.label, () => {
                this.choose(kind, preset.name);
                onPick();
            });
            node.dataset.quickKind = kind;
            return [node];
        }));
        this.choose(choices.kind, choices.name);
    }
    /** What is put on the map now. */
    getEntry(): CatalogEntry | undefined {
        const { kind, name } = this.plan.choices;
        return this.catalog?.[kind].find((entry) => entry.name === name);
    }
    /** @param lines One below the other */
    show(task: SandboxTask, ...lines: string[]): void {
        this.tasks.forEach((node, which) => press(node, which === task));
        this.status.textContent = lines.join('\n');
    }
    private pick(kind: SpawnKind, name?: string): void {
        this.choose(kind, name);
        this.plan.onPick();
    }
    /** @param name Without it the one that has a key of its own */
    private choose(kind: SpawnKind, name?: string): void {
        const { choices } = this.plan, catalog = this.catalog;
        if (!catalog) {
            return;
        }
        const entries = catalog[kind], entry = entries.find((one) => one.name === name) ?? pickPreset(catalog, kind);
        choices.kind = kind;
        choices.name = entry?.name ?? '';
        this.kinds.value = kind;
        const groups = new Map<string, HTMLOptGroupElement>();
        for (const { name: code, label, group: { title } } of entries) {
            let group = groups.get(title);
            if (!group) {
                groups.set(title, group = element('optgroup'));
                group.label = text(title);
            }
            group.append(new Option(label === code ? code : `${label} · ${code}`, code));
        }
        this.objects.replaceChildren(...groups.values());
        this.objects.value = choices.name;
    }
    /** Afterwards the keys belong to the map again. */
    private follow(list: HTMLSelectElement, id: string, onChange: (value: string) => void): void {
        list.dataset.testid = id;
        list.addEventListener('change', () => {
            onChange(list.value);
            list.blur();
        });
    }
    private addRow(label: string, control: HTMLElement): void {
        this.body.append(element(control.className ? 'div' : 'label', 'tool-row', element('span', 'tool-label', text(label)), control));
    }
    private addTitle(label: string): void {
        this.body.append(element('div', 'list-title', text(label)));
    }
}
