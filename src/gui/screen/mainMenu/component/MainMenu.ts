import { jsx } from "../../../jsx/jsx";
import { UiObject } from "../../../UiObject";
import { HtmlContainer } from "../../../HtmlContainer";
import { MenuBackdrop, type BackdropAudio, type BackdropOptions, type BackdropPrefs, type MenuBackdropProps } from "../backdrop/MenuBackdrop";
import { SidebarButton } from "./SidebarButton";
import { EventDispatcher } from "../../../../util/event";
import { MenuSlotAnimationRunner, MenuButtonState } from "./MenuSlotAnimationRunner";
import { HtmlView } from "../../../jsx/HtmlView";
import { MenuMpSlotAnimRunner } from "./MenuMpSlotAnimRunner";
import { MenuMpSlotText } from "./MenuMpSlotText";
import { SidebarPreview, type PanelSound } from "./SidebarPreview";
import { MenuTooltip } from "./MenuTooltip";
import { VersionString } from "./VersionString";
import type { OriginalSounds } from "@/engine/sound/OriginalSounds";
import * as THREE from 'three';
export interface Viewport {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface ButtonConfig {
    label: string;
    tooltip?: string;
    disabled?: boolean;
    isBottom?: boolean;
    /** Esc presses this one. Only for ways that lose nothing. */
    isWayBack?: boolean;
    onClick?: () => void;
}
export interface SidebarMpContent {
    text: string;
    icon?: string;
    tooltip?: string;
}
export interface ImageMap {
    get(name: string): any;
}
/** Optional helpers of the menu picture. Without them it still works, only with its defaults. */
export interface MainMenuContext {
    strings?: { get(key: string): string };
    prefs?: BackdropPrefs;
    graphics?: BackdropOptions;
    audio?: BackdropAudio;
    sound?: PanelSound & { readonly originals?: OriginalSounds };
}
export interface JsxRenderer {
    render(jsx: any): UiObject[];
}
export class MainMenu extends UiObject {
    private viewport: Viewport;
    private images: ImageMap;
    private jsxRenderer: JsxRenderer;
    private videoSrc?: string | File;
    private context: MainMenuContext;
    private rootObjects: UiObject[] = [];
    private sidebarObjects: UiObject[] = [];
    private sidebarSlots: any[] = [];
    private sidebarButtons: any[] = [];
    private sidebarButtonConfigs: ButtonConfig[] = [];
    private sidebarButtonsRawConfigs?: ButtonConfig[];
    private sidebarMpSlotEnabled: boolean = false;
    private sidebarCollapsed: boolean = true;
    private sidebarNeedsRefresh?: boolean;
    private sidebarMpSlotContent?: SidebarMpContent;
    private contentComponent?: UiObject;
    private sidebarPreviewInner?: UiObject;
    private _onSidebarToggle = new EventDispatcher<MainMenu, boolean>();
    private mainContainer!: UiObject;
    private statusBar!: UiObject;
    private sidebarContainer!: UiObject;
    private sidebarMpSlotContainer!: UiObject;
    private sidebarMpSlot!: any;
    private sidebarMpSlotContentEl!: any;
    private sidebarPreview!: SidebarPreview;
    private backdrop!: HtmlView;
    private version!: HtmlView;
    constructor(viewport: Viewport, images: ImageMap, jsxRenderer: JsxRenderer, videoSrc?: string | File, context: MainMenuContext = {}) {
        super(new THREE.Object3D(), new HtmlContainer());
        this.viewport = viewport;
        this.images = images;
        this.jsxRenderer = jsxRenderer;
        this.videoSrc = videoSrc;
        this.context = context;
        this.create3DObject();
        document.addEventListener("keydown", this.handleKey);
    }
    private readonly handleKey = (event: KeyboardEvent): void => {
        if (event.repeat || event.defaultPrevented || this.sidebarCollapsed || this.sidebarNeedsRefresh || document.querySelector("[role=dialog]")) {
            return;
        }
        const focused = document.activeElement;
        if (event.key === "Escape") {
            if (focused?.matches("input[type=text], textarea")) {
                (focused as HTMLElement).blur();
            }
            else {
                this.sidebarButtonsRawConfigs?.find((button) => button.isWayBack && !button.disabled)?.onClick?.();
            }
        }
        else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && (!focused || focused === document.body)) {
            // Once a button has the focus, it hands it on to its neighbours itself.
            const buttons = document.querySelectorAll<HTMLElement>(".side-button:not(.disabled)");
            buttons[event.key === "ArrowDown" ? 0 : buttons.length - 1]?.focus();
        }
    };
    get onSidebarToggle() {
        return this._onSidebarToggle;
    }
    setViewport(viewport: Viewport): void {
        this.viewport = viewport;
        this.setPosition(this.viewport.x, this.viewport.y);
        const statusBarImage = this.getImage("lwscrnl.shp");
        this.statusBar.setPosition(0, this.viewport.height - statusBarImage.height);
        const sidebarImage = this.getImage("sdtp.shp");
        const sidebarViewport = this.computeSidebarViewport(sidebarImage);
        this.sidebarContainer.setPosition(sidebarViewport.x, sidebarViewport.y);
        this.sidebarContainer.remove(...this.sidebarObjects);
        this.sidebarObjects.forEach((obj) => obj.destroy());
        this.createSidebarButtons(this.computeSidebarButtonsViewport(sidebarImage));
        this.updateButtons(this.sidebarButtonsRawConfigs ?? []);
        if (!this.sidebarCollapsed) {
            this.showButtons();
        }
    }
    setContentComponent(component?: UiObject): void {
        let container = this.mainContainer;
        if (this.contentComponent) {
            container.remove(this.contentComponent);
            this.contentComponent.destroy();
            this.contentComponent = undefined;
        }
        if (component) {
            container.add(component);
            this.contentComponent = component;
        }
    }
    setSlots(slotCount: number, hasBottomSlot: boolean, mpSlotEnabled: boolean = false): void {
        let totalSlots = this.sidebarSlots.length;
        if (!totalSlots) {
            throw new Error("Cannot call setButtons prior to render");
        }
        this.sidebarMpSlotContainer.setVisible(mpSlotEnabled);
        this.sidebarSlots[0].setVisible(!mpSlotEnabled);
        this.sidebarSlots.forEach((slot, index) => {
            let animRunner = slot.getAnimationRunner();
            if (index < slotCount + (mpSlotEnabled ? 1 : 0)) {
                (animRunner as any).buttonState = MenuButtonState.Unlit;
            }
            else if (index === totalSlots - 1) {
                (animRunner as any).buttonState = hasBottomSlot
                    ? MenuButtonState.Unlit
                    : MenuButtonState.Hidden;
            }
            else {
                (animRunner as any).buttonState = MenuButtonState.Hidden;
            }
        });
    }
    setButtons(buttons: ButtonConfig[], mpSlotEnabled: boolean = false): void {
        this.sidebarButtonsRawConfigs = buttons;
        this.sidebarMpSlotEnabled = mpSlotEnabled;
        this.updateButtons(buttons);
    }
    updateButtons(buttons: ButtonConfig[]): void {
        let mpSlotEnabled = this.sidebarMpSlotEnabled;
        const hasBottomButton = !!buttons.find((btn) => !!btn.isBottom);
        this.setSlots(buttons.length - (hasBottomButton ? 1 : 0), hasBottomButton, mpSlotEnabled);
        this.updateSidebarMpContent();
        this.sidebarButtons.forEach((btn) => btn.applyOptions((options: any) => (options.buttonConfig = undefined)));
        buttons.forEach((buttonConfig, index) => {
            const slotIndex = buttonConfig.isBottom
                ? this.sidebarButtons.length - 1
                : mpSlotEnabled
                    ? index + 1
                    : index;
            this.sidebarButtonConfigs[slotIndex] = buttonConfig;
            if (this.sidebarButtons[slotIndex]) {
                this.sidebarButtons[slotIndex].applyOptions((options: any) => (options.buttonConfig = {
                    label: buttonConfig.label,
                    tooltip: buttonConfig.tooltip,
                    disabled: !!buttonConfig.disabled,
                }));
            }
        });
        this.sidebarNeedsRefresh = true;
    }
    isSidebarCollapsed(): boolean {
        return this.sidebarCollapsed;
    }
    showButtons(): void {
        this.sidebarCollapsed = false;
        this.sidebarNeedsRefresh = true;
        this.sidebarMpSlot.getAnimationRunner().slideIn();
        this.sidebarSlots.forEach((slot) => {
            let animRunner = slot.getAnimationRunner();
            animRunner.slideIn();
        });
    }
    hideButtons(): void {
        this.sidebarCollapsed = true;
        this.updateSidebarButtons();
        this.sidebarNeedsRefresh = true;
        this.sidebarMpSlot.getAnimationRunner().slideOut();
        this.sidebarSlots.forEach((slot) => {
            let animRunner = slot.getAnimationRunner();
            animRunner.slideOut();
        });
        if (document.hidden) {
            // Nobody sees them slide out, and the next pictures of a hidden page may take minutes. A match must not wait for them.
            this._onSidebarToggle.dispatch(this, false);
        }
    }
    setSidebarTitle(title: string): void {
        this.sidebarPreview.setTitle(title);
    }
    toggleSidebarPreview(visible: boolean): void {
        this.sidebarPreview.toggleSidebarPreview(visible);
    }
    setSidebarPreview(preview: UiObject): void {
        if (this.sidebarPreviewInner) {
            this.sidebarPreviewInner.destroy();
        }
        this.sidebarPreview.setPreview(preview);
        this.sidebarPreviewInner = preview;
    }
    getSidebarPreviewSize(): {
        width: number;
        height: number;
    } {
        return this.sidebarPreview.getPreviewSize();
    }
    /** Shows or hides the animated picture behind the home screens. */
    toggleVideo(visible: boolean): void {
        if (!this.backdrop) {
            throw new Error("Cannot call toggleVideo prior to render");
        }
        this.backdrop.getUiObject().setVisible(visible);
        this.backdrop.getElement()?.applyOptions((props: MenuBackdropProps) => (props.active = visible));
    }
    showVersion(version: string): void {
        this.version.getUiObject().setVisible(true);
        this.version.getElement()?.applyOptions((options: any) => (options.value = version));
    }
    hideVersion(): void {
        this.version.getUiObject().setVisible(false);
    }
    setSidebarMpContent(content: SidebarMpContent): void {
        this.sidebarMpSlotContent = content;
        this.updateSidebarMpContent();
    }
    updateSidebarMpContent(): void {
        this.sidebarMpSlotContentEl.applyOptions((options: any) => {
            if (this.sidebarMpSlotContent) {
                options.text = this.sidebarMpSlotContent.text;
                options.icon = this.sidebarMpSlotContent.icon;
                options.tooltip = this.sidebarMpSlotContent.tooltip;
            }
        });
    }
    getImage(name: string): any {
        const image = this.images.get(name);
        if (!image) {
            throw new Error(`Missing image "${name}"`);
        }
        return image;
    }
    create3DObject(): void {
        super.create3DObject();
        if (!this.rootObjects.length) {
            this.setPosition(this.viewport.x, this.viewport.y);
            const mainImage = this.getImage("mnscrnl.shp");
            const statusBarImage = this.getImage("lwscrnl.shp");
            const sidebarImage = this.getImage("sdtp.shp");
            const sidebarAnimImage = this.getImage("sdwrnanm.shp");
            const sidebarViewport = this.computeSidebarViewport(sidebarImage);
            const statusBarY = this.viewport.height - statusBarImage.height;
            this.rootObjects = this.jsxRenderer.render(jsx("fragment", null, jsx("container", {
                width: mainImage.width,
                height: mainImage.height,
                ref: (ref: UiObject) => (this.mainContainer = ref),
            }, jsx("sprite", { image: mainImage, palette: "shell.pal" }), jsx(HtmlView, {
                component: MenuBackdrop,
                props: {
                    width: mainImage.width,
                    height: mainImage.height,
                    active: false,
                    videoSrc: this.videoSrc,
                    strings: this.context.strings,
                    prefs: this.context.prefs,
                    options: this.context.graphics,
                    audio: this.context.audio,
                    originals: this.context.sound?.originals,
                } satisfies MenuBackdropProps,
                hidden: true,
                ref: (ref: HtmlView) => (this.backdrop = ref),
            })), jsx("container", {
                x: 0,
                y: statusBarY,
                ref: (ref: UiObject) => (this.statusBar = ref),
            }, jsx("sprite", { image: statusBarImage, palette: "shell.pal" }), jsx(HtmlView, {
                component: MenuTooltip,
                props: { monitorContainer: this.getHtmlContainer() },
                width: statusBarImage.width,
                height: statusBarImage.height,
            })), jsx("container", {
                x: sidebarViewport.x,
                y: sidebarViewport.y,
                ref: (ref: UiObject) => (this.sidebarContainer = ref),
            }, jsx(SidebarPreview, {
                sdtpImg: sidebarImage,
                sdtpAnimImg: sidebarAnimImage,
                closed: true,
                sound: this.context.sound,
                ref: (ref: SidebarPreview) => (this.sidebarPreview = ref),
            }), jsx(HtmlView, {
                component: VersionString,
                props: { value: "" },
                width: sidebarViewport.width,
                y: sidebarViewport.height - 20,
                ref: (ref: HtmlView) => (this.version = ref),
                hidden: true,
            }))));
            this.add(...this.rootObjects);
            this.createSidebarButtons(this.computeSidebarButtonsViewport(sidebarImage));
        }
    }
    createSidebarButtons(viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    }): void {
        let buttonBgImage = this.getImage("sdbtnbkgd.shp");
        let buttonAnimImage = this.getImage("sdbtnanm.shp");
        const slotCount = Math.floor(viewport.height / buttonBgImage.height);
        let bottomImage = this.getImage("sdbtm.shp");
        const remainingHeight = viewport.height - buttonBgImage.height * slotCount;
        const clippedBottomImage = bottomImage.clip(bottomImage.width, remainingHeight);
        this.sidebarSlots = [];
        this.sidebarButtons = [];
        this.sidebarObjects = this.jsxRenderer.render(jsx("fragment", null, new Array(slotCount).fill(0).map((_, slotIndex) => {
            let animRunner = new MenuSlotAnimationRunner(slotIndex);
            return jsx("fragment", null, jsx("container", { x: viewport.x, y: viewport.y + buttonBgImage.height * slotIndex }, jsx("sprite", { image: buttonBgImage, palette: "shell2.pal" }), !slotIndex
                ? jsx("container", {
                    zIndex: 1,
                    hidden: true,
                    ref: (ref: UiObject) => (this.sidebarMpSlotContainer = ref),
                    x: 12,
                    y: -buttonBgImage.height,
                }, jsx("sprite", {
                    image: "sdmpbtn.shp",
                    palette: "shell.pal",
                    ref: (ref: any) => (this.sidebarMpSlot = ref),
                    animationRunner: new MenuMpSlotAnimRunner(),
                }), jsx(HtmlView, {
                    component: MenuMpSlotText,
                    props: { text: "" },
                    width: 146,
                    height: 2 * buttonBgImage.height,
                    innerRef: (ref: any) => (this.sidebarMpSlotContentEl = ref),
                }))
                : [], jsx("sprite", {
                image: buttonAnimImage,
                palette: "sdbtnanm.pal",
                ref: (ref: any) => this.sidebarSlots.push(ref),
                x: 12,
                animationRunner: animRunner,
            }), jsx(HtmlView, {
                x: 12,
                hidden: true,
                innerRef: (ref: any) => this.sidebarButtons.push(ref),
                component: SidebarButton,
                props: {
                    box: { x: 0, y: 0, width: 146, height: buttonAnimImage.height },
                    buttonConfig: null,
                    onMouseDown: () => {
                        (animRunner as any).buttonState = MenuButtonState.Active;
                        let mouseUpHandler = () => {
                            (animRunner as any).buttonState = MenuButtonState.Normal;
                            document.removeEventListener("mouseup", mouseUpHandler);
                        };
                        document.addEventListener("mouseup", mouseUpHandler);
                    },
                    onClick: () => {
                        this.onSidebarButtonClick(slotIndex);
                    },
                },
            })));
        }), jsx("sprite", {
            image: clippedBottomImage,
            palette: "shell.pal",
            x: viewport.x,
            y: viewport.y + buttonBgImage.height * slotCount,
        })));
        this.sidebarContainer.add(...this.sidebarObjects);
    }
    computeSidebarViewport(sidebarImage: any): {
        x: number;
        y: number;
        width: number;
        height: number;
    } {
        return {
            x: this.viewport.width - sidebarImage.width,
            y: 0,
            width: sidebarImage.width,
            height: this.viewport.height,
        };
    }
    computeSidebarButtonsViewport(sidebarImage: any): {
        x: number;
        y: number;
        width: number;
        height: number;
    } {
        return {
            x: 0,
            y: sidebarImage.height,
            width: sidebarImage.width,
            height: this.viewport.height - sidebarImage.height,
        };
    }
    update(deltaTime: number): void {
        super.update(deltaTime);
        if (this.sidebarNeedsRefresh) {
            let lastSlot = this.sidebarSlots[this.sidebarSlots.length - 1];
            let animRunner = lastSlot.getAnimationRunner();
            if (animRunner.isStopped()) {
                this.updateSidebarButtons();
                this._onSidebarToggle.dispatch(this, !this.sidebarCollapsed);
            }
        }
    }
    updateSidebarButtons(): void {
        if (this.sidebarCollapsed) {
            this.sidebarButtons.forEach((btn) => btn.hide());
            this.sidebarMpSlotContentEl.hide();
            this.sidebarSlots.forEach((slot) => {
                let animRunner = slot.getAnimationRunner();
                if ((animRunner as any).buttonState === MenuButtonState.Normal) {
                    (animRunner as any).buttonState = MenuButtonState.Unlit;
                }
            });
        }
        else {
            this.sidebarButtons.forEach((btn) => btn.show());
            this.sidebarMpSlotContentEl.show();
            this.sidebarSlots.forEach((slot, slotIndex) => {
                let animRunner = slot.getAnimationRunner();
                if ((animRunner as any).buttonState === MenuButtonState.Hidden) {
                    return;
                }
                const buttonConfig = this.sidebarButtonConfigs[slotIndex];
                (animRunner as any).buttonState = buttonConfig?.disabled
                    ? MenuButtonState.Unlit
                    : MenuButtonState.Normal;
            });
        }
        this.sidebarNeedsRefresh = false;
    }
    onSidebarButtonClick(slotIndex: number): void {
        const onClick = this.sidebarButtonConfigs[slotIndex]?.onClick;
        if (onClick) {
            onClick();
        }
    }
    destroy(): void {
        document.removeEventListener("keydown", this.handleKey);
        this.sidebarButtons.length = 0;
        this.remove(...this.rootObjects);
        this.rootObjects.forEach((obj) => obj.destroy());
        this.rootObjects.length = 0;
        super.destroy();
    }
}
