import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { UiObject } from "@/gui/UiObject";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import type { PictureSheet, SheetPicture } from "@/engine/gfx/pixel/PictureSheet";
import { drawBrackets } from "@/engine/gfx/pixel/PixelPainter";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { KeyState, paintHudKey } from "@/gui/screen/game/component/hud/icons/HudKey";
import type { HudSymbolName } from "@/gui/screen/game/component/hud/icons/hudSymbols";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
export type SidebarIconButtonProps = UiComponentProps & {
    image: any;
    imageFrameOffset?: number;
    palette?: any;
    /** Drawn on `sheet` instead of `image` while our own icons are switched on. */
    symbol?: HudSymbolName;
    sheet?: PictureSheet;
    /** There is no picture of the game, so the symbol is always shown. */
    isOwnIdea?: boolean;
    x?: number;
    y?: number;
    /** Size of the picture when it is part of a bigger file. */
    width?: number;
    height?: number;
    onClick?: () => void;
    tooltip?: string;
    toggle?: boolean;
    disabled?: boolean;
};
const HOVER_LIGHT = 1.2;
const FLASH_LIGHT = 1.7;
const PRESSED_LIGHT = 0.85;
const FLASH_DURATION = 120;
const KEY_FLASH_LIGHT = 1.35;
export class SidebarIconButton extends HudPart<SidebarIconButtonProps> {
    private sprite: any;
    private toggle?: boolean;
    private disabled: boolean;
    private hovered = false;
    private pressed = false;
    private light = 1;
    private flashStart?: number;
    private clicked = false;
    private brackets?: CanvasLayer;
    private key?: SheetPicture;
    private paintedKey?: number;
    private readonly handleMouseDown = (): void => {
        if (this.disabled) {
            return;
        }
        this.pressed = true;
        this.updateFrame();
        document.addEventListener("mouseup", this.handleRelease);
        document.addEventListener("touchend", this.handleRelease);
        document.addEventListener("touchcancel", this.handleRelease);
    };
    private readonly handleRelease = (): void => {
        this.pressed = false;
        this.updateFrame();
        this.removeReleaseListeners();
    };
    constructor(props: SidebarIconButtonProps) {
        super(props);
        this.toggle = props.toggle;
        this.disabled = !!props.disabled;
    }
    createUiObject(): UiObject {
        const { x = 0, y = 0 } = this.props;
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(x, y);
        return obj;
    }
    defineChildren() {
        const { image, palette, onClick, tooltip, symbol, sheet, width, height } = this.props;
        this.key = symbol && sheet?.add(width!, height!);
        return jsx("container", {
            onClick: (event: any) => {
                if (event.button === 0 && !this.disabled) {
                    this.clicked = true;
                    onClick?.();
                }
            },
            onMouseDown: this.handleMouseDown,
            onMouseEnter: (event: any) => (this.hovered = !event.isTouch),
            onMouseLeave: () => (this.hovered = false),
            ref: (e: any) => e.setTooltip(tooltip),
        }, jsx("sprite", {
            image,
            palette,
            frame: this.getFrameNo(),
            ref: (e: any) => (this.sprite = e),
        }), this.key && jsx("mesh", null, this.key.mesh));
    }
    protected animate(now: number): void {
        if (this.clicked) {
            this.clicked = false;
            this.flashStart = isUiMotionOn() ? now : undefined;
        }
        if (this.flashStart !== undefined && now - this.flashStart >= FLASH_DURATION) {
            this.flashStart = undefined;
        }
        const light = this.getLight();
        if (light !== this.light) {
            this.light = light;
            this.sprite.setLightMult(light);
        }
    }
    protected decorate(): void {
        const isMarked = !this.disabled && (this.hovered || !!this.toggle);
        const hasKey = !!this.key && (this.props.isOwnIdea || getSidebarIcons().enabled);
        this.sprite.setVisible(!hasKey);
        if (this.key) {
            this.key.mesh.visible = hasKey;
        }
        if (hasKey) {
            this.updateKey(isMarked);
        }
        const hasBrackets = isMarked && !hasKey;
        if (hasBrackets !== !!this.brackets?.mesh.visible) {
            this.showBrackets(hasBrackets);
        }
    }
    protected clearDecoration(): void {
        this.sprite.setVisible(true);
        for (const part of [this.key, this.brackets]) {
            if (part) {
                part.mesh.visible = false;
            }
        }
    }
    private updateKey(isMarked: boolean): void {
        const { width, height } = this.key!;
        const state = this.getState();
        const picture = 2 * state + Number(isMarked);
        if (this.paintedKey !== picture) {
            this.paintedKey = picture;
            this.key!.paint((ctx) => paintHudKey(ctx, { symbol: this.props.symbol!, width, height, state, hovered: isMarked }, getActiveHudTheme()));
        }
        this.key!.setLight(this.flashStart !== undefined ? KEY_FLASH_LIGHT : this.pressed ? PRESSED_LIGHT : 1);
    }
    private getLight(): number {
        if (this.disabled) {
            return 1;
        }
        if (this.flashStart !== undefined) {
            return FLASH_LIGHT;
        }
        if (this.pressed) {
            return PRESSED_LIGHT;
        }
        return this.hovered ? HOVER_LIGHT : 1;
    }
    /** Corner marks for the button under the pointer and for modes that are switched on. */
    private showBrackets(visible: boolean): void {
        if (!this.brackets) {
            const { width, height } = this.sprite.getSize();
            this.brackets = new CanvasLayer(this.props.width ?? width, this.props.height ?? height);
            const { ctx } = this.brackets;
            drawBrackets(ctx, 0, 0, this.brackets.width, this.brackets.height, 6, 2, getActiveHudTheme().digits[1]);
            this.brackets.commit();
            const obj = new UiObject(this.brackets.mesh);
            obj.setZIndex(1);
            this.getUiObject().add(obj);
        }
        this.brackets.mesh.visible = visible;
    }
    private getState(): KeyState {
        if (this.disabled) {
            return KeyState.Disabled;
        }
        return this.toggle || this.pressed ? KeyState.Active : KeyState.Normal;
    }
    /** The pictures of the game are in the order of KeyState. */
    private getFrameNo(): number {
        return (this.props.imageFrameOffset ?? 0) + this.getState();
    }
    private updateFrame(): void {
        this.sprite.setFrame(this.getFrameNo());
    }
    private removeReleaseListeners(): void {
        document.removeEventListener("mouseup", this.handleRelease);
        document.removeEventListener("touchend", this.handleRelease);
        document.removeEventListener("touchcancel", this.handleRelease);
    }
    setToggleState(toggle: boolean) {
        if (this.toggle !== toggle) {
            this.toggle = toggle;
            this.updateFrame();
        }
    }
    setDisabled(disabled: boolean) {
        if (disabled !== this.disabled) {
            this.disabled = disabled;
            this.updateFrame();
        }
    }
    onDispose() {
        this.removeReleaseListeners();
        this.brackets?.dispose();
    }
}
