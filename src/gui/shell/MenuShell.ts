import * as THREE from 'three';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundKey } from '@/engine/sound/SoundKey';
import { HtmlContainer } from '@/gui/HtmlContainer';
import { HtmlReactElement } from '@/gui/HtmlReactElement';
import { UiObject } from '@/gui/UiObject';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { CoverWatch } from './CoverWatch';
import { MenuFrame, type MenuFrameProps } from './MenuFrame';
import { MenuKeys } from './MenuKeys';
import { MenuPad } from './MenuPad';
import type { MenuPage } from './MenuPage';
import { dressOldPage, OLD_SIZE, type OldButton, type OldNote, type OldPageHost, type OldState } from './OldPage';
import { findFocusable, PageScope } from './PageScope';
import { ShellModel, type Way } from './ShellModel';
import type { ShellOptions } from './ShellOptions';
import { createWorldMap, type WorldMap } from './world';
const NO_OLD_PAGE: OldState = { title: '', buttons: [], isCollapsed: true, note: undefined, hasContent: false, showsPreview: false };
/** Time of the camera to another page, and to another view of the same page. */
const FLIGHT_MS = 720, LOOK_MS = 620;
/** A page fades so long when a match begins. */
const DEPART_MS = 200;
const SAY_MS = 5000;
/** So long after an action of the player the page that follows belongs to it. */
const ANSWER_MS = 1000;
/**
 * Frame of all menus before a match. It fills the window: the living map, over it one page after the other, at the top the way back
 * and the title, at the foot the ruler. There is one as long as the menu is open.
 * Pages made for it hand over a `MenuPage`. For all others it understands the calls of the frame with the red column.
 */
export class MenuShell extends UiObject implements OldPageHost {
    readonly model = new ShellModel();
    readonly world: WorldMap = createWorldMap();
    /** Pages of the old frame. */
    readonly old: OldPageHost['old'];
    readonly oldContent: HTMLElement;
    readonly oldPreview: HTMLElement;
    private oldState = NO_OLD_PAGE;
    private readonly oldListeners = new Set<() => void>();
    private readonly contentHost = createHost(OLD_SIZE.width, OLD_SIZE.height);
    private readonly previewHost = createHost('100%', '100%');
    private content?: UiObject;
    private preview?: UiObject;
    private readonly _onSidebarToggle = new EventDispatcher<MenuShell, boolean>();
    readonly said = new BoxedVar('');
    private saidTimer?: number;
    private keys?: MenuKeys;
    private pad?: MenuPad;
    private covers?: CoverWatch;
    private readonly rootSize = new ResizeObserver(() => this.fit());
    /** Until when the page that comes next is one step back. */
    private backUntil = 0;
    private view: MenuPage['view'];
    private viewVisit = 0;
    /** The part of the window that the page leaves free. */
    private freePart?: HTMLElement | null;
    private flightEnd = 0;
    private seenVisit?: number;
    /** What had the focus when a page was left, by the title of the page. */
    private readonly lastFocus = new Map<string, string>();
    /** @param jsxRenderer Pages of the old frame look for it here */
    constructor(readonly options: ShellOptions, readonly jsxRenderer?: unknown) {
        super(new THREE.Object3D(), new HtmlContainer());
        this.old = {
            get: () => this.oldState,
            subscribe: (listener) => {
                this.oldListeners.add(listener);
                return () => this.oldListeners.delete(listener);
            },
        };
        this.oldContent = this.contentHost.getHtmlContainer()!.getElement()!;
        this.oldPreview = this.previewHost.getHtmlContainer()!.getElement()!;
        const frame = new UiObject(new THREE.Object3D(), HtmlReactElement.factory<MenuFrameProps>(MenuFrame, { shell: this }));
        frame.getHtmlContainer()!.setSize('100%', '100%');
        this.add(this.contentHost, this.previewHost, frame);
        this.model.subscribe(this.handlePages);
        const { profile } = getVisualQuality();
        this.setQuality(profile.value);
        profile.onChange.subscribe(this.setQuality);
    }
    create3DObject(): void {
        if (this.keys) {
            return super.create3DObject();
        }
        super.create3DObject();
        const element = this.getHtmlContainer()!.getElement()!;
        element.classList.add('shell-root');
        // Not in view before a page of the old frame takes them.
        this.oldContent.remove();
        this.oldPreview.remove();
        const scope = new PageScope(element, this);
        this.keys = new MenuKeys(scope);
        this.covers = new CoverWatch(scope, element);
        document.addEventListener('keydown', this.keys.note, true);
        document.addEventListener('keydown', this.keys.handle);
        this.pad = new MenuPad(this.keys);
        window.addEventListener('resize', this.fit);
    }
    /** To be called when it stands in the page. */
    open(): void {
        const root = this.element!.closest<HTMLElement>('#ra2web-root') ?? document.body;
        this.rootSize.observe(root);
        this.covers!.start(root);
        this.fit();
    }
    /** Shows a page, or the present one with other contents. */
    showPage(page: MenuPage): void {
        this.model.show(page);
    }
    /** To be called when another screen is entered: the page it shows takes the place of the present one. */
    beginVisit(way: Way): void {
        const isOld = this.isOldPage, { current } = this.model, focused = document.activeElement;
        if (current && focused && this.element?.contains(focused)) {
            this.lastFocus.set(current.page.title, nameOf(focused));
        }
        this.model.beginVisit(performance.now() < this.backUntil ? 'back' : way);
        this.oldState = NO_OLD_PAGE;
        if (isOld) {
            // Its contents are taken away by whoever opens the next one.
            this.model.leave();
        }
    }
    /** Whether another page is on its way. */
    isBusy(): boolean {
        const { isWaiting, isDeparting } = this.model.get();
        return isWaiting || isDeparting;
    }
    /** Pages that are only passed on the way somewhere else are not shown. */
    passPages(isPassing: boolean): void {
        this.model.pass(isPassing);
    }
    /** A match begins: everything but the ruler fades. Resolves when nothing of the page is left. */
    depart(): Promise<void> {
        this.model.depart();
        return new Promise((resolve) => setTimeout(resolve, DEPART_MS));
    }
    /** What Esc and the arrow at the left do. */
    goBack(): void {
        const back = this.model.current?.page.back;
        if (back && !this.isBusy()) {
            this.backUntil = performance.now() + ANSWER_MS;
            back.onClick();
        }
    }
    /** Turns the camera to what the page wants to show, in the part of the window that it leaves free. */
    showView(view: MenuPage['view'], freePart: HTMLElement | null, ms?: number): void {
        const isFirst = !this.view, isOther = this.viewVisit !== this.model.current?.visit;
        this.view = view ?? this.view;
        this.viewVisit = this.model.current?.visit ?? 0;
        this.freePart = freePart;
        this.turnCamera(isFirst ? 0 : ms ?? (isOther ? FLIGHT_MS : LOOK_MS));
    }
    /** The page or the window has another size: the camera goes on flying if it does, otherwise it stands in the right place at once. */
    readonly keepView = (): void => {
        const box = JSON.stringify(this.freePart?.getBoundingClientRect());
        if (box !== this.shownBox) {
            this.turnCamera(Math.max(0, this.flightEnd - performance.now()));
        }
    };
    private shownBox?: string;
    private turnCamera(ms: number): void {
        const { view } = this, box = this.freePart?.getBoundingClientRect();
        this.shownBox = JSON.stringify(box);
        this.world.setFreePart(box && box.width > 1 && box.height > 1 ? { x: box.left, y: box.top, width: box.width, height: box.height } : undefined);
        if (view) {
            this.flightEnd = performance.now() + ms;
            this.world.flyTo(typeof view === 'function' ? view() : view, ms);
        }
    }
    /** Gives the focus to what the player most likely wants: what led away from here when he comes back, otherwise what the page has marked. */
    focusPage(page: HTMLElement): void {
        const { current } = this.model, things = findFocusable(page);
        const last = current?.way === 'back' ? this.lastFocus.get(current.page.title) : undefined;
        const target = (last !== undefined ? things.find((element) => nameOf(element) === last) : undefined)
            ?? things.find((element) => element.matches('[data-autofocus]'))
            ?? things.find((element) => element.matches('.shell-primary'))
            // A text field would open the keyboard of a telephone.
            ?? things.find((element) => element.matches('button'));
        target?.focus({ preventScroll: true });
    }
    get isMuted(): boolean {
        return !!this.options.mixer?.isMuted(ChannelType.Master);
    }
    /** Gives back whether all is silent now. */
    toggleMuted(): boolean {
        this.options.mixer?.setMuted(ChannelType.Master, !this.isMuted);
        return this.isMuted;
    }
    async toggleFullScreen(): Promise<void> {
        try {
            await this.options.fullScreen?.toggleAsync();
        }
        catch (error) {
            console.warn('The browser refuses the full screen', error);
            const { fullScreen, strings } = this.options;
            this.say(strings.get(fullScreen?.isFullScreen() ? 'TS:FullscreenLeaveFailed' : 'TS:FullscreenEnterFailed'));
        }
    }
    /** The foot says it for a while, whatever the pointer rests on. */
    say(text: string): void {
        this.said.value = text;
        clearTimeout(this.saidTimer);
        this.saidTimer = window.setTimeout(() => {
            this.said.value = '';
        }, SAY_MS);
    }
    /** The menu fills the window, whatever part of it the game has. */
    setViewport(_viewport?: unknown): void {
        this.fit();
    }
    // ------------------------------------------------------------ calls of the old frame
    get onSidebarToggle() {
        return this._onSidebarToggle;
    }
    setContentComponent(component?: UiObject): void {
        if (this.content) {
            this.contentHost.remove(this.content);
            this.content.destroy();
        }
        this.content = component;
        if (component) {
            this.contentHost.add(component);
        }
        this.setOld({ hasContent: !!component });
    }
    setButtons(buttons: OldButton[], hasNote = false): void {
        this.setOld({ buttons, note: hasNote ? this.oldState.note : undefined });
    }
    isSidebarCollapsed(): boolean {
        return this.isOldPage ? this.oldState.isCollapsed : !this.model.current || this.model.get().isWaiting;
    }
    showButtons(): void {
        this.setOld({ isCollapsed: false });
        this._onSidebarToggle.dispatch(this, true);
    }
    hideButtons(): void {
        this.setOld({ isCollapsed: true });
        this._onSidebarToggle.dispatch(this, false);
    }
    setSidebarTitle(title: string): void {
        this.setOld({ title });
    }
    toggleSidebarPreview(showsPreview: boolean): void {
        this.setOld({ showsPreview });
    }
    setSidebarPreview(preview?: UiObject): void {
        if (this.preview) {
            this.previewHost.remove(this.preview);
            this.preview.destroy();
        }
        this.preview = preview;
        if (preview) {
            this.previewHost.add(preview);
        }
    }
    getSidebarPreviewSize(): { width: number; height: number } {
        return { width: 146, height: 112 };
    }
    setSidebarMpContent(note: OldNote): void {
        this.setOld({ note });
    }
    toggleVideo(_isVisible: boolean): void { }
    showVersion(_version: string): void { }
    hideVersion(): void { }
    destroy(): void {
        clearTimeout(this.saidTimer);
        window.removeEventListener('resize', this.fit);
        if (this.keys) {
            document.removeEventListener('keydown', this.keys.note, true);
            document.removeEventListener('keydown', this.keys.handle);
        }
        this.pad?.dispose();
        this.covers?.stop();
        this.rootSize.disconnect();
        getVisualQuality().profile.onChange.unsubscribe(this.setQuality);
        this.setContentComponent();
        this.setSidebarPreview();
        super.destroy();
        this.world.dispose();
    }
    private get element(): HTMLElement | undefined {
        return this.getHtmlContainer()?.getElement();
    }
    /** Is it one of the pages that know nothing of this frame? */
    private get isOldPage(): boolean {
        return !!this.model.current?.isOld;
    }
    private setOld(change: Partial<OldState>): void {
        this.oldState = { ...this.oldState, ...change };
        this.oldListeners.forEach((listener) => listener());
        const { isCollapsed, hasContent, buttons } = this.oldState;
        // A page shows itself with its contents or with its buttons, whatever comes first.
        if (hasContent || (!isCollapsed && buttons.length > 0) || (this.isOldPage && !this.model.isNew)) {
            this.model.show(dressOldPage(this), true);
        }
    }
    /** Every page finds the map empty, and is heard once when it comes. The first one is not. */
    private readonly handlePages = (): void => {
        const { current } = this.model, { seenVisit, world } = this;
        if (current && current.visit !== seenVisit) {
            this.seenVisit = current.visit;
            world.ring();
            world.lead();
            world.light([]);
            world.flags([]);
            world.points([]);
            if (seenVisit !== undefined) {
                this.options.sound?.play(current.way === 'in' ? SoundKey.GUIMoveInSound : SoundKey.GUIMoveOutSound, ChannelType.Ui);
            }
        }
    };
    private readonly setQuality = ({ tier }: QualityProfile): void => this.world.setQuality(tier);
    /** The game may be smaller than the window, stand in its middle or be scaled down for a phone. The menus always fill the window. */
    private readonly fit = (): void => {
        const element = this.getHtmlContainer()?.getElement(), parent = element?.parentElement;
        if (!element || !parent) {
            return;
        }
        const root = element.closest<HTMLElement>('#ra2web-root'), scale = (root && root.getBoundingClientRect().width / root.offsetWidth) || 1;
        const { left, top } = parent.getBoundingClientRect();
        Object.assign(element.style, {
            left: `${-left / scale}px`,
            top: `${-top / scale}px`,
            width: `${window.innerWidth}px`,
            height: `${window.innerHeight}px`,
            transform: scale === 1 ? '' : `scale(${1 / scale})`,
            transformOrigin: '0 0',
        });
        this.world.resize();
        this.shownBox = undefined;
        this.keepView();
    };
}
/** Things are made anew with every visit, their words stay. */
function nameOf(element: Element): string {
    return element.getAttribute('aria-label') ?? element.textContent ?? '';
}
/** An element for things that are made without React. It exists from the beginning, so that a page can already show it. */
function createHost(width: number | string, height: number | string): UiObject {
    const container = new HtmlContainer();
    container.setElement(document.createElement('div'));
    container.setSize(width, height);
    return new UiObject(new THREE.Object3D(), container);
}
