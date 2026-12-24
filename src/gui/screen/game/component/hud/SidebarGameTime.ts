import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { formatTimeDuration } from "@/util/format";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { measurePixelText } from "@/engine/gfx/pixel/PixelFont";
import { drawPixelText } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
type SidebarModel = {
    currentGameTime: number;
    replayTime?: number;
    topTextLeftAlign: boolean;
};
type SidebarGameTimeProps = UiComponentProps & {
    width: number;
    height: number;
    zIndex?: number;
    sidebarModel: SidebarModel;
};
const LEFT_ALIGN_X = 15;
const DIGIT_HEIGHT = 10;
export class SidebarGameTime extends HudPart<SidebarGameTimeProps> {
    private declare layer: CanvasLayer;
    private shownTime?: number;
    private leftAligned?: boolean;
    createUiObject(): UiObject {
        this.layer = new CanvasLayer(this.props.width, this.props.height);
        return new UiObject(new THREE.Object3D(), new HtmlContainer());
    }
    defineChildren() {
        return jsx("mesh", { zIndex: this.props.zIndex }, this.layer.mesh);
    }
    protected animate(): void {
        const { currentGameTime, topTextLeftAlign } = this.props.sidebarModel;
        if (this.shownTime !== currentGameTime || this.leftAligned !== topTextLeftAlign) {
            this.shownTime = currentGameTime;
            this.leftAligned = topTextLeftAlign;
            this.paint();
        }
    }
    private paint(): void {
        const { ctx, width, height } = this.layer;
        const { currentGameTime, replayTime, topTextLeftAlign } = this.props.sidebarModel;
        const theme = getActiveHudTheme();
        const time = formatTimeDuration(currentGameTime);
        const total = replayTime ? " / " + formatTimeDuration(replayTime) : "";
        const textWidth = measurePixelText("counter", time + total);
        const x = topTextLeftAlign ? LEFT_ALIGN_X : Math.floor((width - textWidth) / 2);
        const y = Math.floor((height - DIGIT_HEIGHT) / 2) - (replayTime ? 1 : 0);
        this.layer.clear();
        drawPixelText(ctx, time, x, y, { font: "counter", scale: 1, color: theme.text, shades: theme.digits });
        if (replayTime) {
            drawPixelText(ctx, total.trim(), x + textWidth, y, { font: "counter", scale: 1, color: theme.textDim, align: "right" });
            ctx.fillStyle = PixelRamps.ink[4];
            ctx.fillRect(x, y + DIGIT_HEIGHT + 2, textWidth, 1);
            ctx.fillStyle = theme.digits[1];
            ctx.fillRect(x, y + DIGIT_HEIGHT + 2, Math.round(textWidth * Math.min(1, currentGameTime / replayTime)), 1);
        }
        this.layer.commit();
    }
    onDispose(): void {
        this.layer.dispose();
    }
}
export default SidebarGameTime;
