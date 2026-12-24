import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { HUD_FONT, wrapText } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
type DebugTextProps = UiComponentProps & {
    x?: number;
    y?: number;
    width: number;
    height: number;
    zIndex?: number;
    text: {
        value: string;
    };
    visible: {
        value: boolean;
    };
};
const LINE_HEIGHT = 18;
export class DebugText extends HudPart<DebugTextProps> {
    private layer?: CanvasLayer;
    private lastText?: string;
    private isHidden = false;
    createUiObject(): UiObject {
        const { x = 0, y = 0 } = this.props;
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(x, y);
        return obj;
    }
    defineChildren() {
        return [];
    }
    protected animate(): void {
        const { text, visible } = this.props;
        const isVisible = visible.value && !this.isHidden;
        if (isVisible !== this.getUiObject().isVisible()) {
            this.getUiObject().setVisible(isVisible);
        }
        if (isVisible && text.value !== this.lastText) {
            this.lastText = text.value;
            this.paint(this.layer ?? this.createLayer(), text.value);
        }
    }
    show(): void {
        this.isHidden = false;
    }
    hide(): void {
        this.isHidden = true;
        this.getUiObject().setVisible(false);
    }
    private createLayer(): CanvasLayer {
        const { width, height, zIndex = 0 } = this.props;
        this.layer = new CanvasLayer(width, height);
        const object = new UiObject(this.layer.mesh);
        object.setZIndex(zIndex);
        this.getUiObject().add(object);
        return this.layer;
    }
    private paint(layer: CanvasLayer, text: string): void {
        const { ctx, width, height } = layer;
        layer.clear();
        ctx.font = `400 12px ${HUD_FONT}`;
        ctx.textBaseline = "middle";
        const lines = text ? wrapText((part) => ctx.measureText(part).width, text, width - 12) : [];
        lines.slice(0, Math.floor(height / LINE_HEIGHT)).forEach((line, index) => {
            ctx.fillStyle = "rgba(5, 6, 8, 0.7)";
            ctx.fillRect(0, index * LINE_HEIGHT, Math.ceil(ctx.measureText(line).width) + 12, LINE_HEIGHT);
            ctx.fillStyle = PixelRamps.steel[4];
            ctx.fillText(line, 6, index * LINE_HEIGHT + LINE_HEIGHT / 2 + 1);
        });
        layer.commit();
    }
    onDispose() {
        this.layer?.dispose();
    }
}
