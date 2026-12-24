import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { readTabActivity, TabLamp, type TabActivity } from "@/gui/screen/game/component/hud/TabActivity";
import { KeyState, paintHudKey } from "@/gui/screen/game/component/hud/icons/HudKey";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
type TabImage = {
    width: number;
    height: number;
};
type Tab = {
    disabled: boolean;
    flashing?: boolean;
    items: any[];
};
type SidebarTabsProps = UiComponentProps & {
    aggregatedImageData: {
        file: any;
        imageIndexes: Map<TabImage, number>;
    };
    images: TabImage[];
    palette: any;
    tabSpacing: number;
    onTabClick?: (tab: Tab) => void;
    sidebarModel: {
        tabs: Tab[];
        activeTab: Tab;
    };
    strings: {
        get: (key: string) => string;
    };
};
const FLASH_INTERVAL = 250;
const HOVER_LIGHT = 1.35;
const HOVER_ARM = 6;
const TAB_CHAMFER = 5;
const TAB_SYMBOLS = ["structures", "defences", "infantry", "vehicles"] as const;
const LAMP_RADIUS = 2;
const LAMP_MARGIN = 5.5;
const { ink, steel, amber, green, red } = PixelRamps;
function fillCircle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
}
export class SidebarTabs extends HudPart<SidebarTabsProps> {
    private readonly tabObjects: any[] = [];
    private readonly tabStates: KeyState[] = [];
    private readonly activity: TabActivity = { lamp: TabLamp.Off, progress: 0 };
    private readonly tabKeys: number[] = [];
    private flashing: boolean = false;
    private lastFlashUpdate?: number;
    private hoveredTab?: number;
    private needsPaint = false;
    private declare lamps: CanvasLayer;
    createUiObject() {
        const { x = 0, y = 0, images, tabSpacing } = this.props;
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(x, y);
        this.lamps = new CanvasLayer(4 * images[0].width + 3 * tabSpacing, images[0].height);
        return obj;
    }
    defineChildren() {
        const { aggregatedImageData, images, palette, tabSpacing, onTabClick, sidebarModel, strings, } = this.props;
        const children = [];
        for (let index = 0; index < 4; index++) {
            const img = images[index];
            if (!aggregatedImageData.imageIndexes.has(img)) {
                throw new Error(`Tab ${index} image not found in aggregated file`);
            }
            children.push(jsx("container", {
                x: (tabSpacing + img.width) * index,
                ref: (element: any) => element.setTooltip(strings.get("Tip:Tab" + (index + 1))),
                onClick: (e: MouseEvent) => {
                    if (e.button === 0) {
                        const tab = sidebarModel.tabs[index];
                        if (!tab.disabled) {
                            onTabClick?.(tab);
                        }
                    }
                },
                onMouseEnter: (event: any) => this.setHoveredTab(event.isTouch ? undefined : index),
                onMouseLeave: () => this.setHoveredTab(undefined),
            }, jsx("sprite", {
                image: aggregatedImageData.file,
                palette: palette,
                ref: (element: any) => this.tabObjects.push(element),
            })));
        }
        children.push(jsx("mesh", { zIndex: 1 }, this.lamps.mesh));
        return children;
    }
    protected animate(now: number): void {
        const { images, aggregatedImageData } = this.props;
        if (this.lastFlashUpdate === undefined || now - this.lastFlashUpdate >= FLASH_INTERVAL) {
            this.lastFlashUpdate = now;
            this.flashing = !this.flashing;
            this.needsPaint = true;
        }
        this.updateFrames(images, aggregatedImageData.imageIndexes);
    }
    protected decorate(): void {
        if (this.needsPaint) {
            this.needsPaint = false;
            this.paintTabs();
        }
    }
    protected clearDecoration(): void {
        this.lamps.mesh.visible = false;
        this.tabObjects.forEach((tab) => tab.setVisible(true));
    }
    private paintTabs(): void {
        const { sidebarModel, images } = this.props;
        const isDrawn = getSidebarIcons().enabled;
        let changed = false;
        sidebarModel.tabs.forEach((tab, index) => {
            const { lamp, progress } = readTabActivity(tab.items, this.activity);
            const lit = this.flashing || !isUiMotionOn();
            const steps = Math.floor((progress * (images[index].width - 6)) / 2);
            const isHovered = index === this.hoveredTab && !tab.disabled;
            const key = (((steps * 8 + lamp) * 4 + 2 * Number(isHovered) + Number(lit && lamp > TabLamp.Idle)) * 4 + this.tabStates[index]) * 2 + Number(isDrawn);
            if (this.tabKeys[index] !== key) {
                this.tabKeys[index] = key;
                changed = true;
                this.tabObjects[index].setVisible(!isDrawn);
                this.paintTab(index, lamp, lit, steps, isHovered, isDrawn);
            }
        });
        if (changed) {
            this.lamps.commit();
        }
    }
    private updateFrames(images: TabImage[], imageIndexes: Map<TabImage, number>): void {
        const { tabs, activeTab } = this.props.sidebarModel;
        for (let index = 0; index < this.tabObjects.length; index++) {
            const tab = tabs[index];
            let state = KeyState.Normal;
            if (tab.flashing && this.flashing) {
                state = KeyState.Flashing;
            }
            else if (tab.disabled) {
                state = KeyState.Disabled;
            }
            else if (activeTab === tab) {
                state = KeyState.Active;
            }
            if (this.tabStates[index] !== state) {
                this.tabStates[index] = state;
                this.needsPaint = true;
                // The pictures of the game are in the order of KeyState.
                this.tabObjects[index].setFrame(imageIndexes.get(images[index])! + state);
            }
        }
    }
    private setHoveredTab(index: number | undefined): void {
        if (this.hoveredTab !== undefined) {
            this.tabObjects[this.hoveredTab].setLightMult(1);
        }
        this.hoveredTab = index;
        this.needsPaint = true;
        if (index !== undefined && !this.props.sidebarModel.tabs[index].disabled) {
            this.tabObjects[index].setLightMult(HOVER_LIGHT);
        }
    }
    /** Our own tab if they are switched on, a lamp in its corner and, while something is being built, a thin progress line at its foot. */
    private paintTab(index: number, lamp: TabLamp, lit: boolean, steps: number, isHovered: boolean, isDrawn: boolean): void {
        const { ctx, height } = this.lamps;
        const { images, tabSpacing } = this.props;
        const { width } = images[index];
        const left = (width + tabSpacing) * index;
        ctx.clearRect(left, 0, width, height);
        if (isDrawn) {
            paintHudKey(ctx, { symbol: TAB_SYMBOLS[index], x: left, width, height, chamfer: TAB_CHAMFER, state: this.tabStates[index], hovered: isHovered }, getActiveHudTheme());
        }
        else if (isHovered) {
            ctx.fillStyle = getActiveHudTheme().digits[1];
            for (const [x, inner] of [[left, left], [left + width - HOVER_ARM, left + width - 2]]) {
                ctx.fillRect(x, height - 2, HOVER_ARM, 2);
                ctx.fillRect(inner, height - HOVER_ARM, 2, HOVER_ARM - 2);
            }
        }
        if (lamp === TabLamp.Off || lamp === TabLamp.Idle) {
            return;
        }
        const lampX = left + LAMP_MARGIN;
        const lampY = LAMP_MARGIN;
        fillCircle(ctx, lampX, lampY, LAMP_RADIUS + 1, ink[0]);
        fillCircle(ctx, lampX, lampY, LAMP_RADIUS, this.getLampColor(lamp, lit));
        if (lit) {
            fillCircle(ctx, lampX - 0.6, lampY - 0.6, 0.7, steel[4]);
        }
        if (lamp !== TabLamp.Ready) {
            const barWidth = width - 6;
            ctx.fillStyle = ink[0];
            ctx.fillRect(left + 3, height - 4, barWidth, 2);
            ctx.fillStyle = lamp === TabLamp.OnHold ? amber[3] : getActiveHudTheme().digits[1];
            ctx.fillRect(left + 3, height - 4, steps * 2, 2);
        }
    }
    private getLampColor(lamp: TabLamp, lit: boolean): string {
        switch (lamp) {
            case TabLamp.Ready:
                return green[lit ? 4 : 2];
            case TabLamp.OnHold:
                return red[lit ? 4 : 2];
            default:
                return amber[lit ? 3 : 1];
        }
    }
    onDispose(): void {
        this.lamps.dispose();
    }
}
