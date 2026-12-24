import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { drawPixelIcon } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { drawCounter, measureCounter, quantizeCounter } from "@/gui/screen/game/component/hud/CounterPainter";
import { CreditCounter, type CreditCue } from "@/gui/screen/game/component/hud/CreditCounter";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
type SidebarModel = {
    credits: number;
    topTextLeftAlign: boolean;
};
type SidebarCreditsProps = UiComponentProps & {
    width: number;
    height: number;
    zIndex?: number;
    sidebarModel: SidebarModel;
    onTick: (direction: "up" | "down") => void;
};
const LEFT_ALIGN_X = 15;
const DIGIT_HEIGHT = 10;
const { green, red, snow } = PixelRamps;
const CUE_SHADES = {
    gain: [snow[4], green[5], green[4], green[4], green[3]],
    loss: [snow[4], red[5], red[5], red[4], red[4]],
};
/** The HUD is rebuilt on every resize. Without this the counter would run up from zero each time. */
const lastShownCredits = new WeakMap<SidebarModel, number>();
export class SidebarCredits extends HudPart<SidebarCreditsProps> {
    private declare layer: CanvasLayer;
    private counter = new CreditCounter(lastShownCredits.get(this.props.sidebarModel));
    private paintedValue?: number;
    private paintedCue?: CreditCue;
    private paintedDirection = 0;
    private paintedLeftAlign = false;
    createUiObject(): UiObject {
        this.layer = new CanvasLayer(this.props.width, this.props.height);
        return new UiObject(new THREE.Object3D(), new HtmlContainer());
    }
    defineChildren() {
        return jsx("mesh", { zIndex: this.props.zIndex }, this.layer.mesh);
    }
    protected animate(now: number): void {
        const { sidebarModel, onTick } = this.props;
        const direction = this.counter.update(now, sidebarModel.credits);
        if (direction) {
            onTick(direction > 0 ? "up" : "down");
        }
        const value = this.counter.value ?? 0;
        const shown = isUiMotionOn() ? quantizeCounter(value) : Math.floor(value);
        const cue = value === 0 && sidebarModel.credits === 0 ? "loss" : this.counter.cue;
        if (shown !== this.paintedValue ||
            cue !== this.paintedCue ||
            this.counter.direction !== this.paintedDirection ||
            sidebarModel.topTextLeftAlign !== this.paintedLeftAlign) {
            this.paintedValue = shown;
            this.paintedCue = cue;
            this.paintedDirection = this.counter.direction;
            this.paintedLeftAlign = sidebarModel.topTextLeftAlign;
            this.paint(shown, cue === "none" ? getActiveHudTheme().digits : CUE_SHADES[cue]);
        }
    }
    private paint(value: number, shades: readonly string[]): void {
        const { ctx, width, height } = this.layer;
        this.layer.clear();
        const textWidth = measureCounter(value);
        const x = this.props.sidebarModel.topTextLeftAlign ? LEFT_ALIGN_X : Math.floor((width - textWidth) / 2);
        const y = Math.floor((height - DIGIT_HEIGHT) / 2);
        drawCounter(ctx, value, x, y, shades);
        const { direction } = this.counter;
        if (direction) {
            const rising = direction > 0;
            const icon = rising ? PixelIcons.up : PixelIcons.down;
            drawPixelIcon(ctx, icon, x + textWidth + 6, y + (rising ? 1 : 6), 1, [rising ? green[4] : red[4]]);
        }
        this.layer.commit();
    }
    onDispose(): void {
        if (this.counter.value !== undefined) {
            lastShownCredits.set(this.props.sidebarModel, this.counter.value);
        }
        this.layer.dispose();
    }
}
export default SidebarCredits;
