import { WeatherMode } from '@/performance/quality/VisualQuality';
import { choice, element } from '@/tools/models/elements';
import { TestToolSupport } from '@/tools/TestToolSupport';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { DAY_TIMES, setMapLight, WEATHERS, type MapLight } from './surroundings';
import { WorldStage, type StagePlan } from './WorldStage';
/** One map of each kind of land. */
const MAPS = [['TS:ShowGrass', 'mp03t4.map'], ['TS:ShowSnow', 'mp15s4.map'], ['TS:ShowCity', 'mp33u4.map']] as const;
type Answers<T> = readonly (readonly [label: string, value: T])[];
export interface MapPagePlan extends Pick<StagePlan, 'context' | 'strings' | 'players' | 'least' | 'isWatched' | 'getMargin' | 'createPlate' | 'prepare' | 'onOrder' | 'onError'> {
    /** Text keys for the name of the page, and for the line that tells how to use it. */
    title: string;
    hint: string;
    /** Lies over the map, below the bar. */
    panel?: HTMLElement;
    /** A map is there. */
    onOpen(stage: WorldStage): void;
}
/** A test page with a map in the size of the window. Land, light and weather are chosen in the bar above it. */
export class MapPage {
    /** What the visitor has chosen stays until the page is loaded anew. */
    private static map: (typeof MAPS)[number][1] = MAPS[0][1];
    private static weather = WeatherMode.Off;
    private static light: MapLight = DAY_TIMES[0][1];
    stage?: WorldStage;
    private readonly element = element('div', 'tool-page world-page');
    private readonly head = element('header', 'tool-head');
    private readonly disposables = new CompositeDisposable();
    /** Goes up with every map, so that a slow one notices that it is not wanted any more. */
    private visit = 0;
    constructor(private readonly plan: MapPagePlan) {
        this.layOut();
        this.head.append(TestToolSupport.addToolBar(plan.context, plan.title, this.disposables));
        this.element.append(this.head, element('div', 'world-body', ...plan.panel ? [plan.panel] : []), element('p', 'world-hint', TestToolSupport.text(plan.hint)));
        this.addKeys('TS:WorldMap', MAPS, MapPage.map, (map) => {
            MapPage.map = map;
            void this.open();
        });
        this.addKeys('TS:WorldTime', DAY_TIMES, MapPage.light, (light) => {
            MapPage.light = light;
            if (this.stage) {
                setMapLight(this.stage.game, light);
            }
        });
        this.addList('TS:GfxWeather', WEATHERS, MapPage.weather, (weather) => {
            MapPage.weather = weather;
            if (this.stage) {
                this.stage.options.graphics.weather.value = weather;
            }
        });
    }
    /** Shows the chosen map from the beginning. */
    async open(): Promise<void> {
        const { plan } = this, visit = ++this.visit, mapName = MapPage.map;
        this.close();
        const stage = await WorldStage.open({
            ...plan, mapName, page: this.element, getCovered: () => this.head.offsetHeight,
            loadMap: () => TestToolSupport.loadMap(plan.context.mapResourceLoader!, mapName), isLeft: () => visit !== this.visit,
            // A change of the weather takes its time, so the chosen one has to be there from the start.
            adjust: ({ graphics }) => {
                graphics.weather.value = MapPage.weather;
            },
            prepare: (match) => {
                setMapLight(match.game, MapPage.light);
                plan.prepare?.(match);
            },
        });
        if (stage) {
            this.stage = stage;
            plan.onOpen(stage);
        }
    }
    /** A question in the bar and its answers side by side. */
    addKeys<T>(labelKey: string, answers: Answers<T>, current: T | undefined, onPick: (value: T) => void): HTMLButtonElement[] {
        const keys = choice(answers.map(([label, value]) => [TestToolSupport.text(label), value] as const), current as T, onPick);
        this.addGroup(labelKey, ...keys);
        return keys;
    }
    addGroup(labelKey: string, ...controls: HTMLElement[]): void {
        this.head.append(element('div', 'world-group', element('span', '', TestToolSupport.text(labelKey)), ...controls));
    }
    /** The panel at the right edge is wider or narrower now. */
    layOut(): void {
        this.element.style.setProperty('--world-margin', `${this.plan.getMargin?.() ?? 0}px`);
        this.stage?.layOut();
    }
    dispose(): void {
        this.visit++;
        this.close();
        this.disposables.dispose();
    }
    /** For a question with many answers. */
    private addList<T>(labelKey: string, answers: Answers<T>, current: T, onPick: (value: T) => void): void {
        const list = element('select', '', ...answers.map(([label], i) => {
            const option = element('option', '', TestToolSupport.text(label));
            option.value = String(i);
            return option;
        }));
        list.setAttribute('aria-label', TestToolSupport.text(labelKey));
        list.value = String(answers.findIndex(([, value]) => value === current));
        list.addEventListener('change', () => {
            onPick(answers[Number(list.value)][1]);
            // The arrow keys move the map again.
            list.blur();
        });
        this.addGroup(labelKey, list);
    }
    private close(): void {
        this.stage?.dispose();
        this.stage = undefined;
    }
}
