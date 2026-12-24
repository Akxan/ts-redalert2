import * as THREE from 'three';
import { UiObject } from '@/gui/UiObject';
import { CanvasLayer } from '@/engine/gfx/pixel/CanvasLayer';
import { drawPixelPanel, HUD_FONT } from '@/engine/gfx/pixel/PixelPainter';
import { getActiveHudTheme } from '@/gui/screen/game/component/hud/HudTheme';
import { getMeasureContext } from './Tooltip';
const Z_INDEX = 100;
const FONT = `600 13px ${HUD_FONT}`;
const HEIGHT = 24;
const PADDING = 9;
/** Pixels between the pointer and the caption. Tooltips are below the pointer, so this one is above it. */
const DISTANCE = 24;
interface Point {
    x: number;
    y: number;
}
/** A few words that go along with the pointer and say what the next click does. */
export class PointerCaption {
    private name?: string;
    private layer?: CanvasLayer;
    private box?: UiObject;
    constructor(private readonly uiScene: any, private readonly pointer: { getPosition(): Point }, private readonly strings: { get(name: string): string }) { }
    /** @param name Of the text, undefined for nothing at all */
    show(name: string | undefined): void {
        if (name === this.name) {
            return;
        }
        this.dispose();
        this.name = name;
        if (name) {
            const layer = this.layer = this.paint(this.strings.get(name));
            this.box = new UiObject(new THREE.Object3D().add(layer.mesh));
            this.box.setZIndex(Z_INDEX);
            this.follow();
            this.uiScene.add(this.box);
        }
    }
    /** Has to be called for every picture. */
    follow(): void {
        const { box, layer } = this;
        if (box && layer) {
            const { x: left, y: top, width } = this.uiScene.viewport, { x, y } = this.pointer.getPosition(), isAtTop = y - DISTANCE - HEIGHT < top;
            box.setPosition(Math.round(Math.max(left, Math.min(left + width - layer.width, x - layer.width / 2))), Math.round(isAtTop ? y + DISTANCE : y - DISTANCE - HEIGHT));
        }
    }
    dispose(): void {
        this.name = undefined;
        if (this.box) {
            this.uiScene.remove(this.box);
            this.box.destroy();
            this.box = undefined;
            this.layer!.dispose();
            this.layer = undefined;
        }
    }
    private paint(text: string): CanvasLayer {
        const measure = getMeasureContext(), theme = getActiveHudTheme();
        measure.font = FONT;
        const layer = new CanvasLayer(2 * Math.ceil((measure.measureText(text).width + 2 * PADDING) / 2), HEIGHT), { ctx, width } = layer;
        drawPixelPanel(ctx, 0, 0, width, HEIGHT, theme.panel);
        ctx.font = FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.text;
        ctx.fillText(text, width / 2, HEIGHT / 2 + 0.5);
        layer.commit();
        return layer;
    }
}
