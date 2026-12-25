import * as THREE from "three";
import * as jsx from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { clamp } from "@/util/math";
import { ObjectArt } from "@/game/art/ObjectArt";
import { resolveSidebarItemTooltipText } from "@/gui/screen/game/TooltipTextResolver";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PictureSheet } from "@/engine/gfx/pixel/PictureSheet";
import { drawBrackets, drawGlowFrame } from "@/engine/gfx/pixel/PixelPainter";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { getCameoKey, isCameoViewEmpty, MAX_QUANTITY, paintCameoOverlay, READY_PULSE_FRAMES, readCameoView, type CameoTag, type CameoView } from "@/gui/screen/game/component/hud/CameoOverlay";
import { describeSidebarItem } from "@/gui/screen/game/component/hud/SidebarItemTooltip";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { SidebarItemStatus } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
import { SlotIcon } from "@/gui/screen/game/component/hud/icons/SlotIcon";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
import { isRepeatClick } from "@/gui/screen/game/production/repeatClick";
const HORIZONTAL_SPACING = 3;
const VERTICAL_SPACING = 2;
const READY_PULSE_INTERVAL = 180;
const HOVER_STEP_INTERVAL = 50;
/** Length of the corner marks while they close in on the icon under the pointer. */
const HOVER_ARMS = [24, 16, 9];
const HOVER_STEPS = HOVER_ARMS.length;
const HOVER_GLOW = 4;
const TAB_REVEAL_INTERVAL = 20;
const DISABLED_LIGHT = 0.45;
const HOVER_LIGHT = 1.25;
const PRESSED_LIGHT = 0.85;
const REVEAL_LIGHT = 0.2;
const HIDDEN_KEY = -1;
interface SidebarCardProps extends UiComponentProps {
    x?: number;
    y?: number;
    zIndex?: number;
    slots: number;
    slotSize?: {
        width: number;
        height: number;
    };
    cameoImages: any;
    cameoPalette: any;
    sidebarModel: any;
    onSlotClick?: (event: SlotClickEvent) => void;
    cameoNameToIdMap: Map<string, number>;
    strings: any;
    persistentHoverTags?: {
        value: boolean;
    };
}
interface SlotClickEvent {
    target: any;
    button: number;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    isTouch: boolean;
    touchDuration: number;
}
/** What a slot shows right now. Everything is compared before it is drawn again. */
interface SlotState {
    overlayKey: number;
    light: number;
    rules?: any;
    cost?: number;
    tag?: CameoTag;
    paintedTag?: CameoTag;
    captionTop?: number;
}
/** A unit that cannot be built now can still be switched on for later, or off again. */
function isForRepetition({ repeat = RepeatState.Impossible }: any, event: SlotClickEvent): boolean {
    return repeat !== RepeatState.Impossible && isRepeatClick(event) || repeat > RepeatState.Off && event.button === 2;
}
export class SidebarCard extends HudPart<SidebarCardProps> {
    static readonly MAX_QUANTITY = MAX_QUANTITY;
    private slotContainers: any[] = [];
    private slotObjects: any[] = [];
    private slotStates: SlotState[] = [];
    private visible: boolean = true;
    private justCreated: boolean = true;
    private lastItemCount: number = 0;
    private pagingOffset: number = 0;
    /** How far each list was scrolled when the player left it. */
    private readonly leftAt = new Map<any, number>();
    private lastActiveTab?: any;
    private tabShownAt?: number;
    private revealedRows: number = Infinity;
    private lightKey: number = HIDDEN_KEY;
    private pulse: number = 0;
    private hasReadySlot: boolean = false;
    private overlaysDue: boolean = false;
    private hoverSlotIndex?: number;
    private pressedSlotIndex?: number;
    private hoverChangedAt?: number;
    private hoverKey: number = HIDDEN_KEY;
    private scrollKey: number = HIDDEN_KEY;
    private readonly view: CameoView = { status: SidebarItemStatus.Idle, sweep: 0, percent: 0, quantity: 0, pulse: 0 };
    private iconRevision: number = 0;
    private declare iconSheet: PictureSheet;
    private declare icons: SlotIcon[];
    private declare overlays: CanvasLayer[];
    private declare highlight: CanvasLayer;
    private declare highlightObject: UiObject;
    private declare scrollBar: CanvasLayer;
    private readonly handleWheel = (event: any): void => {
        this.scrollToOffset(this.pagingOffset + (0 < event.wheelDeltaY ? 2 : -2));
    };
    createUiObject(): UiObject {
        const { x = 0, y = 0, zIndex = 0, slots } = this.props;
        const { width, height } = this.getSlotSize();
        const uiObject = new UiObject(new THREE.Object3D(), new HtmlContainer());
        uiObject.setPosition(x, y);
        this.highlight = new CanvasLayer(width, height);
        this.highlightObject = new UiObject(this.highlight.mesh);
        this.highlightObject.setVisible(false);
        this.highlightObject.setZIndex(zIndex + 3);
        uiObject.add(this.highlightObject);
        const rows = Math.ceil(slots / 2);
        this.scrollBar = new CanvasLayer(2, Math.max(1, rows * (height + VERTICAL_SPACING) - VERTICAL_SPACING));
        this.scrollBar.mesh.visible = false;
        const scrollBarObject = new UiObject(new THREE.Object3D());
        scrollBarObject.get3DObject()!.add(this.scrollBar.mesh);
        scrollBarObject.setPosition(2 * width + HORIZONTAL_SPACING + 1, 0);
        scrollBarObject.setZIndex(zIndex);
        uiObject.add(scrollBarObject);
        return uiObject;
    }
    defineChildren(): any[] {
        const { slots, cameoImages, cameoPalette, zIndex, } = this.props;
        const slotSize = this.getSlotSize();
        this.iconSheet = new PictureSheet(2 * slotSize.width, Math.ceil(slots / 2) * slotSize.height);
        this.icons = [];
        this.overlays = [];
        const children = [];
        for (let slotIndex = 0; slotIndex < slots; slotIndex++) {
            const overlay = new CanvasLayer(slotSize.width, slotSize.height);
            overlay.mesh.visible = false;
            this.overlays.push(overlay);
            const icon = new SlotIcon(this.iconSheet.add(slotSize.width, slotSize.height));
            this.icons.push(icon);
            this.slotStates.push({ overlayKey: HIDDEN_KEY, light: 1 });
            children.push(jsx.jsx("container", {
                ...this.getSlotPosition(slotIndex),
                zIndex: zIndex,
                ref: (element: any) => this.slotContainers.push(element),
                onWheel: this.handleWheel,
                onClick: (event: any) => this.clickSlot(slotIndex, event),
                onMouseEnter: (event: any) => {
                    if (!event.isTouch && this.getItemAtSlot(slotIndex)) {
                        this.hoverSlotIndex = slotIndex;
                        this.hoverChangedAt = undefined;
                    }
                },
                onMouseLeave: () => {
                    this.pressedSlotIndex = undefined;
                    if (this.hoverSlotIndex === slotIndex) {
                        this.hoverSlotIndex = undefined;
                    }
                },
                onMouseDown: () => {
                    if (this.getItemAtSlot(slotIndex)) {
                        this.pressedSlotIndex = slotIndex;
                    }
                },
                onMouseUp: () => {
                    this.pressedSlotIndex = undefined;
                },
            }, jsx.jsx("mesh", { zIndex: 1 }, overlay.mesh), jsx.jsx("mesh", null, icon.picture.mesh), jsx.jsx("sprite", {
                image: cameoImages,
                palette: cameoPalette,
                ref: (element: any) => this.slotObjects.push(element),
            })));
        }
        return children;
    }
    private clickSlot(slotIndex: number, event: any): void {
        const item = this.getItemAtSlot(slotIndex);
        if (item && (!item.disabled || isForRepetition(item, event))) {
            this.props.onSlotClick?.(this.createSlotClickEvent(item, event));
        }
    }
    createSlotClickEvent(item: any, event: any): SlotClickEvent {
        return {
            target: item.target,
            button: event.button,
            altKey: event.altKey,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            shiftKey: event.shiftKey,
            isTouch: event.isTouch,
            touchDuration: event.touchDuration,
        };
    }
    protected animate(now: number): void {
        const { sidebarModel, slots } = this.props;
        this.getUiObject().get3DObject().visible = this.visible;
        if (!this.visible) {
            return;
        }
        const activeTab = sidebarModel.activeTab;
        const tabChanged = this.lastActiveTab !== activeTab;
        if (this.justCreated || activeTab.needsUpdate || tabChanged) {
            if (tabChanged) {
                this.tabShownAt = this.justCreated || !isUiMotionOn() ? undefined : now;
            }
            if (this.justCreated) {
                this.connectTooltips();
            }
            this.justCreated = false;
            const itemCount = activeTab.items.length;
            if (tabChanged && this.lastActiveTab) {
                // A list must not open in the middle because the one before was scrolled.
                this.leftAt.set(this.lastActiveTab, this.pagingOffset);
                this.pagingOffset = this.leftAt.get(activeTab) ?? 0;
                if (this.pagingOffset > itemCount - slots + 1) {
                    this.pagingOffset = 0;
                }
            }
            else if (this.lastItemCount > itemCount) {
                this.pagingOffset = 0;
            }
            this.lastItemCount = itemCount;
            this.lastActiveTab = activeTab;
            activeTab.needsUpdate = false;
            this.updateSlots(activeTab.items, slots);
        }
    }
    protected decorate(now: number): void {
        if (!this.visible) {
            return;
        }
        const motion = isUiMotionOn();
        const pulse = motion ? Math.floor(now / READY_PULSE_INTERVAL) % READY_PULSE_FRAMES : 1;
        const pulseChanged = pulse !== this.pulse;
        this.pulse = pulse;
        const { revision } = getSidebarIcons();
        if (this.overlaysDue || this.iconRevision !== revision || (pulseChanged && this.hasReadySlot)) {
            this.overlaysDue = false;
            this.iconRevision = revision;
            this.updateOverlays();
        }
        this.updateTabReveal(now);
        this.updateLights();
        this.updateHighlight(now, motion);
    }
    protected clearDecoration(): void {
        this.icons.forEach((icon) => icon.hide());
        for (const { mesh } of [...this.overlays, this.highlight, this.scrollBar]) {
            mesh.visible = false;
        }
        this.revealedRows = Infinity;
        this.hoverSlotIndex = undefined;
        // Shows all icons again, in full light.
        this.lastActiveTab = undefined;
    }
    updateSlots(items: any[], slotCount: number): void {
        for (let slotIndex = 0; slotIndex < slotCount; slotIndex++) {
            const item = items[this.getItemIndexAtSlot(slotIndex)];
            this.slotObjects[slotIndex].get3DObject().visible = !!item;
            if (item) {
                this.updateCameo(item, slotIndex);
                this.updateTooltip(item, slotIndex);
            }
            else {
                this.clearSlot(slotIndex);
            }
        }
        this.overlaysDue = true;
    }
    private updateOverlays(): void {
        this.hasReadySlot = false;
        for (let slotIndex = 0; slotIndex < this.overlays.length; slotIndex++) {
            const item = this.getItemAtSlot(slotIndex);
            if (item) {
                this.updateIcon(item, slotIndex);
                this.updateOverlay(item, slotIndex);
            }
        }
        this.updateScrollBar(this.props.sidebarModel.activeTab.items.length, this.overlays.length);
    }
    private clearSlot(slotIndex: number): void {
        const state = this.slotStates[slotIndex];
        this.icons[slotIndex].hide();
        this.overlays[slotIndex].mesh.visible = false;
        state.overlayKey = HIDDEN_KEY;
        if (state.rules) {
            state.rules = undefined;
            this.slotContainers[slotIndex].setTooltip(undefined);
        }
        if (this.hoverSlotIndex === slotIndex) {
            this.hoverSlotIndex = undefined;
        }
    }
    private updateCameo(item: any, slotIndex: number): void {
        const cameoNameToIdMap = this.props.cameoNameToIdMap;
        const frameId = cameoNameToIdMap.get(item.cameo + ".shp") ??
            cameoNameToIdMap.get(ObjectArt["MISSING_CAMEO"] + ".shp");
        if (frameId === undefined) {
            throw new Error(`Missing cameo placeholder image "${ObjectArt["MISSING_CAMEO"]}.shp"`);
        }
        this.slotObjects[slotIndex].setFrame(frameId);
        this.updateLight(item, slotIndex);
    }
    /** Puts our own icon in the place of the one of the game, if there is one. */
    private updateIcon(item: any, slotIndex: number): void {
        const { name, cost } = this.slotStates[slotIndex].tag!;
        const isShown = this.icons[slotIndex].show({
            cameo: item.cameo,
            name,
            cost: this.props.persistentHoverTags?.value ? cost : undefined,
            disabled: item.disabled,
        });
        this.slotObjects[slotIndex].get3DObject().visible = !isShown;
    }
    private updateLight(item: any, slotIndex: number): void {
        let light = 1;
        if (item.disabled) {
            light = DISABLED_LIGHT;
        }
        else if (Math.floor(slotIndex / 2) >= this.revealedRows) {
            light = REVEAL_LIGHT;
        }
        else if (this.pressedSlotIndex === slotIndex) {
            light = PRESSED_LIGHT;
        }
        else if (this.hoverSlotIndex === slotIndex) {
            light = HOVER_LIGHT;
        }
        const state = this.slotStates[slotIndex];
        if (state.light !== light) {
            state.light = light;
            this.slotObjects[slotIndex].setLightMult(light);
            this.icons[slotIndex].picture.setLight(item.disabled ? 1 : light);
        }
    }
    private updateOverlay(item: any, slotIndex: number): void {
        const view = readCameoView(item, this.pulse, this.view);
        const state = this.slotStates[slotIndex];
        const { captionTop } = this.icons[slotIndex];
        const tag = this.props.persistentHoverTags?.value && captionTop === undefined ? state.tag : undefined;
        const overlay = this.overlays[slotIndex];
        if (view.status === SidebarItemStatus.Ready) {
            this.hasReadySlot = true;
        }
        overlay.mesh.visible = !!tag || !isCameoViewEmpty(view);
        if (!overlay.mesh.visible) {
            return;
        }
        const key = getCameoKey(view);
        if (state.overlayKey !== key || state.paintedTag !== tag || state.captionTop !== captionTop) {
            state.overlayKey = key;
            state.paintedTag = tag;
            state.captionTop = captionTop;
            const { strings } = this.props;
            paintCameoOverlay(overlay.ctx, overlay.width, overlay.height, view, getActiveHudTheme(), {
                ready: strings.get("TXT_READY"),
                hold: strings.get("TXT_HOLD"),
            }, tag, captionTop);
            overlay.commit();
        }
    }
    private updateTooltip(item: any, slotIndex: number): void {
        const { sidebarModel, strings } = this.props;
        const state = this.slotStates[slotIndex];
        const rules = item.target.rules;
        const cost = rules.cost === undefined ? undefined : sidebarModel.computePurchaseCost?.(rules) ?? rules.cost;
        if (state.rules !== rules || state.cost !== cost) {
            state.rules = rules;
            state.cost = cost;
            state.tag = { name: strings.get(rules.uiName), cost };
            this.slotContainers[slotIndex].setTooltip(resolveSidebarItemTooltipText(item, sidebarModel, strings));
        }
    }
    /** The plain tooltip text stays on the slot; the detailed panel is built only when it is shown. */
    private connectTooltips(): void {
        this.slotContainers.forEach((container, slotIndex) => {
            container.get3DObject().userData.tooltipDetails = () => {
                const item = this.getItemAtSlot(slotIndex);
                return item && describeSidebarItem(item, this.props.sidebarModel, this.props.strings);
            };
        });
    }
    /** After a tab change the rows light up from top to bottom. They can be clicked from the first moment. */
    private updateTabReveal(now: number): void {
        if (this.tabShownAt === undefined) {
            this.revealedRows = Infinity;
            return;
        }
        this.revealedRows = Math.floor((now - this.tabShownAt) / TAB_REVEAL_INTERVAL) + 1;
        if (this.revealedRows * 2 >= this.props.slots) {
            this.tabShownAt = undefined;
            this.revealedRows = Infinity;
        }
    }
    private updateLights(): void {
        const reveal = Math.min(this.revealedRows, this.props.slots);
        const key = (reveal * 1024 + (this.hoverSlotIndex ?? 1023)) * 1024 + (this.pressedSlotIndex ?? 1023);
        if (key === this.lightKey) {
            return;
        }
        this.lightKey = key;
        for (let slotIndex = 0; slotIndex < this.slotStates.length; slotIndex++) {
            const item = this.getItemAtSlot(slotIndex);
            if (item) {
                this.updateLight(item, slotIndex);
            }
        }
    }
    private updateHighlight(now: number, motion: boolean): void {
        const slotIndex = this.pressedSlotIndex ?? this.hoverSlotIndex;
        const item = slotIndex === undefined ? undefined : this.getItemAtSlot(slotIndex);
        const active = !!item && !item.disabled;
        if (active !== this.highlightObject.isVisible()) {
            this.highlightObject.setVisible(active);
        }
        if (!active) {
            this.hoverKey = HIDDEN_KEY;
            return;
        }
        this.hoverChangedAt ??= now;
        const step = motion ? Math.min(HOVER_STEPS - 1, Math.floor((now - this.hoverChangedAt) / HOVER_STEP_INTERVAL)) : HOVER_STEPS - 1;
        const pressed = this.pressedSlotIndex === slotIndex;
        const key = slotIndex! * 16 + step * 2 + Number(pressed);
        if (key !== this.hoverKey) {
            this.hoverKey = key;
            const position = this.getSlotPosition(slotIndex!);
            this.highlightObject.setPosition(position.x, position.y);
            this.paintHighlight(step, pressed);
        }
    }
    private paintHighlight(step: number, pressed: boolean): void {
        const { ctx, width, height } = this.highlight;
        const { digits } = getActiveHudTheme();
        this.highlight.clear();
        const inset = pressed ? 1.5 : 0;
        const color = pressed ? digits[3] : digits[step === 0 ? 0 : 1];
        drawGlowFrame(ctx, inset, inset, width - 2 * inset, height - 2 * inset, HOVER_GLOW, color);
        drawBrackets(ctx, inset, inset, width - 2 * inset, height - 2 * inset, HOVER_ARMS[step], 2, color);
        this.highlight.commit();
    }
    /** Thin thumb beside the icons, only while there is something to scroll to. */
    private updateScrollBar(itemCount: number, slotCount: number): void {
        const key = itemCount > slotCount ? itemCount * 1000 + this.pagingOffset : HIDDEN_KEY;
        if (key === this.scrollKey) {
            return;
        }
        this.scrollKey = key;
        this.scrollBar.mesh.visible = key !== HIDDEN_KEY;
        if (this.scrollBar.mesh.visible) {
            const { ctx, width, height } = this.scrollBar;
            const theme = getActiveHudTheme();
            const totalRows = Math.ceil(itemCount / 2);
            const thumb = Math.max(12, Math.round((height * slotCount) / 2 / totalRows));
            const top = Math.round(((height - thumb) * this.pagingOffset) / 2 / Math.max(1, totalRows - slotCount / 2));
            ctx.fillStyle = theme.accent[0];
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = theme.digits[1];
            ctx.fillRect(0, Math.min(height - thumb, top), width, thumb);
            this.scrollBar.commit();
        }
    }
    private getSlotPosition(slotIndex: number): {
        x: number;
        y: number;
    } {
        const { width, height } = this.getSlotSize();
        return {
            x: (HORIZONTAL_SPACING + width) * (slotIndex % 2),
            y: (VERTICAL_SPACING + height) * Math.floor(slotIndex / 2),
        };
    }
    private getItemAtSlot(slotIndex: number): any {
        return this.props.sidebarModel.activeTab.items[this.getItemIndexAtSlot(slotIndex)];
    }
    getItemIndexAtSlot(slotIndex: number): number {
        return slotIndex + this.pagingOffset;
    }
    getCameoSize(): {
        width: number;
        height: number;
    } {
        return {
            width: this.props.cameoImages.width,
            height: this.props.cameoImages.height,
        };
    }
    getSlotSize(): {
        width: number;
        height: number;
    } {
        return this.props.slotSize ?? this.getCameoSize();
    }
    hide(): void {
        this.visible = false;
    }
    show(): void {
        this.visible = true;
    }
    scrollToOffset(offset: number): boolean {
        const oldOffset = this.pagingOffset;
        const maxOffset = Math.max(0, this.props.sidebarModel.activeTab.items.length - this.props.slots);
        this.pagingOffset = clamp(offset, 0, maxOffset);
        if (this.pagingOffset % 2) {
            this.pagingOffset++;
        }
        this.updateSlots(this.props.sidebarModel.activeTab.items, this.props.slots);
        return oldOffset !== this.pagingOffset;
    }
    pageDown(): boolean {
        return this.scrollToOffset(this.pagingOffset + this.props.slots);
    }
    pageUp(): boolean {
        return this.scrollToOffset(this.pagingOffset - this.props.slots);
    }
    onDispose(): void {
        this.iconSheet.dispose();
        this.overlays.forEach((overlay) => overlay.dispose());
        this.highlight.dispose();
        this.scrollBar.dispose();
    }
}
