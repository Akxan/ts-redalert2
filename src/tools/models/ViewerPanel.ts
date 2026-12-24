import { Surface } from '@/engine/vfx/core/GroundModel';
import type { ModelStage } from './ModelStage';
import { CLIP_NAMES, GROUPS, nameOf, STATE_NAMES } from './modelNames';
const COLORS: readonly [number, string][] = [
    [0xc22018, '红'], [0x2a55c8, '蓝'], [0x2f9a3a, '绿'], [0xd9b020, '黄'], [0xe0701c, '橙'], [0x7a3cc0, '紫'], [0x45b6d8, '天蓝'], [0xe06a9c, '粉'],
];
type Children = (Node | string)[];
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Children): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    node.append(...children);
    return node;
}
function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
}
/** List of the models and all switches around the stage. */
export class ViewerPanel {
    readonly list = element('nav', 'list');
    readonly bar = element('section', 'bar');
    readonly title = element('div', 'title');
    private readonly states = element('div', 'chips');
    private readonly clips = element('div', 'chips');
    private readonly actions = element('div', 'chips');
    private readonly grounds = element('div');
    private readonly items = new Map<string, HTMLButtonElement>();
    private selected = '';
    constructor(private readonly stage: ModelStage) {
        this.fillList();
        this.fillBar();
    }
    /** @param names One model, or all of a group */
    async open(names: readonly string[], title: string): Promise<void> {
        const { stage } = this;
        const key = names.length === 1 ? names[0] : title;
        this.selected = key;
        this.items.forEach((item, id) => item.classList.toggle('is-on', id === key));
        this.title.textContent = `${title} … 正在载入`;
        if (!await stage.show(names)) {
            return;
        }
        stage.settings.state = '';
        stage.fit();
        this.changeGround(names);
        this.title.replaceChildren(element('b', '', title), names.length === 1 ? ` ${names[0]}` : ` ${names.length} 个`);
        this.fillChoices(names);
        location.replace(`#${encodeURIComponent(names.length === 1 ? names[0] : `*${title}`)}`);
    }
    /** Opens what the address names. */
    openAddress(): void {
        const wanted = decodeURIComponent(location.hash.slice(1)), group = GROUPS.find(({ title }) => `*${title}` === wanted);
        if (group) {
            void this.open(this.membersOf(group), group.title);
        }
        else {
            const id = this.stage.library.has(wanted) ? wanted : 'TTNK';
            void this.open([id], nameOf(id));
        }
    }
    /** Ships belong on the water, and nothing else does. */
    private changeGround(names: readonly string[]): void {
        const { settings, library } = this.stage, isShip = library.get(names[0])?.def.kind === 'ship';
        if (isShip !== (settings.ground === Surface.Water)) {
            const label = isShip ? '水面' : '草地';
            [...this.grounds.children].find(({ textContent }) => textContent === label)?.dispatchEvent(new MouseEvent('click'));
        }
    }
    private membersOf({ packs, pick }: typeof GROUPS[number]): string[] {
        return this.stage.library.list().filter(({ name }) => packs.includes(name))
            .sort((a, b) => packs.indexOf(a.name) - packs.indexOf(b.name)).flatMap(({ models }) => models).filter((id) => !pick || pick.test(id));
    }
    private fillList(): void {
        const search = element('input', 'search');
        search.type = 'search';
        search.placeholder = '搜索名字，例如 磁能';
        this.list.append(search);
        const folds: { fold: HTMLDetailsElement; rows: { id: string; row: HTMLElement }[] }[] = [];
        for (const group of GROUPS) {
            const members = this.membersOf(group);
            if (!members.length) {
                continue;
            }
            const fold = element('details', 'group'), rows: { id: string; row: HTMLElement }[] = [];
            fold.append(element('summary', '', group.title, element('i', '', String(members.length))));
            const all = button('全部放在一起看', () => void this.open(members, group.title), 'all');
            this.items.set(group.title, all);
            fold.append(all);
            for (const id of members) {
                const row = button(nameOf(id), () => void this.open([id], nameOf(id)));
                row.append(element('small', '', id));
                this.items.set(id, row);
                rows.push({ id, row });
                fold.append(row);
            }
            folds.push({ fold, rows });
            this.list.append(fold);
        }
        if (folds.length) {
            folds[0].fold.open = true;
        }
        search.addEventListener('input', () => {
            const text = search.value.trim().toUpperCase();
            for (const { fold, rows } of folds) {
                let found = 0;
                for (const { id, row } of rows) {
                    const fits = !text || id.includes(text) || nameOf(id).toUpperCase().includes(text);
                    row.hidden = !fits;
                    found += fits ? 1 : 0;
                }
                fold.hidden = !found;
                fold.open = text ? found > 0 : rows.some(({ id }) => id === this.selected);
            }
        });
    }
    private fillBar(): void {
        const { settings } = this.stage;
        const colors = element('div', 'colors');
        COLORS.forEach(([color, name]) => {
            const swatch = button('', () => {
                settings.color = color;
                [...colors.children].forEach((other) => other.classList.toggle('is-on', other === swatch));
            }, color === settings.color ? 'is-on' : '');
            swatch.style.background = `#${color.toString(16).padStart(6, '0')}`;
            swatch.title = name;
            colors.append(swatch);
        });
        this.bar.append(
            this.row('阵营颜色', colors), this.row('状态', this.states), this.row('动作', this.clips), this.row('操作', this.actions),
            this.slider('锈迹', (v) => (settings.rust = v)), this.slider('焦黑', (v) => (settings.soot = v)), this.slider('泥巴', (v) => (settings.mud = v)),
            this.slider('积雪', (v) => (settings.snow = v)), this.slider('雨水', (v) => (settings.wet = v)),
            this.row('时间', this.choice([['白天', 'day'], ['黄昏', 'dusk'], ['夜晚', 'night']], (value) => (settings.dayTime = value))),
            this.row('地面', this.choice([['草地', Surface.Grass], ['泥土', Surface.Soil], ['沙地', Surface.Sand], ['水泥', Surface.Hard], ['雪地', Surface.Snow], ['水面', Surface.Water]], (value) => (settings.ground = value), this.grounds)),
        );
    }
    private fillChoices(names: readonly string[]): void {
        const { stage } = this, { settings, library } = stage;
        const models = names.flatMap((name) => library.get(name) ?? []);
        const collect = (read: (model: typeof models[number]) => string[]) => [...new Set(models.flatMap(read))];
        const states = ['', ...collect(({ def }) => Object.keys(def.states ?? {}))];
        this.states.replaceChildren(...this.chips(states.map((state) => [STATE_NAMES[state] ?? state, state]), settings.state, (state) => (settings.state = state)));
        const clips = Object.keys(CLIP_NAMES).filter((clip) => models.some((model) => model.clip(clip)));
        settings.clip = clips.includes(settings.clip) ? settings.clip : clips.includes('Ready') ? 'Ready' : clips[0] ?? 'Ready';
        this.clips.replaceChildren(...this.chips(clips.map((clip) => [CLIP_NAMES[clip], clip]), settings.clip, (clip) => {
            settings.clip = clip;
            stage.restartClip();
        }));
        const anims = collect(({ def }) => Object.keys(def.anims ?? {})), parts = collect(({ def }) => def.parts.map(({ name }) => name));
        const isMachine = models.some(({ def: { kind } }) => kind === 'vehicle' || kind === 'ship' || kind === 'aircraft');
        settings.drives = settings.drives && isMachine;
        const actions = [this.toggle('自动转圈', 'circles'), this.toggle('动画', 'moves')];
        if (isMachine) {
            actions.push(this.toggle(models.some(({ def }) => def.kind === 'aircraft') ? '飞行' : '行驶', 'drives'));
        }
        if (parts.includes('turret')) {
            actions.push(this.toggle('转动炮塔', 'turretTurns'));
        }
        if (anims.some((name) => /^(cutter|conveyor|pour|spark|field|mixer|saw)/.test(name))) {
            actions.push(this.toggle('工作', 'works'));
        }
        if (stage.hasDoor) {
            actions.push(button('开门 / 关门', () => stage.toggleDoor()));
        }
        if (models.some(({ def }) => def.kind === 'building')) {
            actions.push(button('播放建造过程', () => stage.build()));
        }
        actions.push(button('恢复视角', () => {
            stage.settings.circles = false;
            stage.resetView();
            stage.fit();
            this.fillChoices(names);
        }));
        this.actions.replaceChildren(...actions);
        this.bar.classList.toggle('has-clips', clips.length > 1);
    }
    private toggle(label: string, key: 'circles' | 'moves' | 'drives' | 'works' | 'turretTurns'): HTMLButtonElement {
        const { settings } = this.stage;
        const node = button(label, () => {
            settings[key] = !settings[key];
            node.classList.toggle('is-on', settings[key]);
        }, settings[key] ? 'is-on' : '');
        node.dataset.key = key;
        return node;
    }
    /** The view has been turned by hand. */
    stopCircling(): void {
        this.stage.settings.circles = false;
        this.actions.querySelector('[data-key=circles]')?.classList.remove('is-on');
    }
    private chips<T>(entries: (readonly [string, T])[], current: T, onPick: (value: T) => void): HTMLButtonElement[] {
        const nodes = entries.map(([label, value]) => button(label, () => {
            onPick(value);
            nodes.forEach((node, i) => node.classList.toggle('is-on', entries[i][1] === value));
        }, value === current ? 'is-on' : ''));
        return nodes;
    }
    private choice<T>(entries: (readonly [string, T])[], onPick: (value: T) => void, box = element('div')): HTMLElement {
        box.className = 'chips';
        box.append(...this.chips(entries, entries[0][1], onPick));
        return box;
    }
    private slider(label: string, onChange: (value: number) => void): HTMLElement {
        const input = element('input');
        input.type = 'range';
        input.min = '0';
        input.max = '100';
        input.value = '0';
        input.addEventListener('input', () => onChange(Number(input.value) / 100));
        return this.row(label, input);
    }
    private row(label: string, content: HTMLElement): HTMLElement {
        return element('label', 'row', element('span', '', label), content);
    }
}
