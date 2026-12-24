import { ChannelType } from '@/engine/sound/ChannelType';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { mapViews } from '@/gui/shell/world';
import { StorageKey } from '@/LocalPrefs';
import { BoxedVar } from '@/util/BoxedVar';
import { OptionsPage } from './component/OptionsPage';
import type { OptionsNeeds, OptionsTab } from './OptionsNeeds';
interface PageController {
    setPage(page: MenuPage): void;
    say(text: string): void;
    leaveCurrentScreen(): void | Promise<void>;
}
export interface OptionsParams {
    /** Folder of the storage that is opened first. */
    startIn?: string;
    /** The weather of this match is not his to choose: others are in it, or it is a recording. */
    isWeatherGiven?: boolean;
}
/** All options on one page with five parts. What is changed works at once and is kept at once. */
export class OptionsScreen {
    title: string;
    private controller?: PageController;
    private tab: OptionsTab;
    private startIn?: string;
    private isWeatherGiven?: boolean;
    /** The rules of the game have changed with its files: it has to begin anew. */
    private needsReload = false;
    /** Opened by another page than the main menu, for one of its parts. */
    private isVisitor = false;
    private readonly boxes: BoxedVar<any>[];
    /** @param firstTab The part that is open when the page comes */
    constructor(private readonly needs: OptionsNeeds, private readonly firstTab: OptionsTab = 'game') {
        const { options, strings } = needs;
        this.title = strings.get('GUI:Options');
        this.tab = firstTab;
        this.boxes = [options, options.graphics, options.performance].flatMap((group) => Object.values(group)).filter((value) => value instanceof BoxedVar);
    }
    setController(controller: PageController): void {
        this.controller = controller;
    }
    onEnter(params?: OptionsParams): void {
        this.tab = this.firstTab;
        this.startIn = params?.startIn;
        this.isWeatherGiven = params?.isWeatherGiven;
        this.isVisitor = this.needs.isInMatch || params?.startIn !== undefined;
        this.needsReload = false;
        this.boxes.forEach((box) => box.onChange.subscribe(this.saveOptions));
        this.needs.mixer.onVolumeChange.subscribe(this.saveVolumes);
        this.show();
    }
    onLeave(): void {
        this.boxes.forEach((box) => box.onChange.unsubscribe(this.saveOptions));
        this.needs.mixer.onVolumeChange.unsubscribe(this.saveVolumes);
    }
    onStack(): void { }
    onUnstack(): void {
        this.show();
    }
    private show(): void {
        const { needs, needsReload } = this, { strings } = needs;
        this.controller?.setPage({
            title: this.title,
            wide: (<OptionsPage needs={needs} tab={this.tab} startIn={this.startIn} isWeatherGiven={this.isWeatherGiven} onTab={(tab) => {
                    this.tab = tab;
                    this.show();
                }} onSay={(text) => this.controller?.say(text)} onFilesChange={() => {
                    this.needsReload = true;
                    this.show();
                }}/>),
            view: mapViews.options(),
            mark: null,
            tip: strings.get('TS:OptionsTip'),
            keys: [{ key: '↑ ↓ ← →', label: strings.get('TS:ShellChoose') }, { key: 'Esc', label: strings.get('TS:ShellBack') }],
            back: needsReload
                ? { label: strings.get('GUI:ExitAndReload'), onClick: () => location.reload() }
                : { label: strings.get(this.isVisitor ? 'TS:ShellBack' : 'TS:ShellMainMenu'), onClick: () => void this.controller?.leaveCurrentScreen() },
        });
    }
    private readonly saveOptions = (): void => void this.needs.prefs.setItem(StorageKey.Options, this.needs.options.serialize());
    private readonly saveVolumes = (): void => {
        const { mixer, prefs } = this.needs;
        prefs.setItem(StorageKey.Mixer, mixer.serialize());
        // Who moves a volume is heard again, also the next time.
        prefs.setItem(StorageKey.Muted, String(mixer.isMuted(ChannelType.Master)));
    };
}
