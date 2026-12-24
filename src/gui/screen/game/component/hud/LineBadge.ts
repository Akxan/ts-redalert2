import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { getPingQuality, PingQuality } from "@/gui/component/pingQuality";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { drawPixelPanel, drawPixelText, fitText, HUD_FONT, type RectPainter } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
/** The line of this computer to the match. */
export interface LineInfo {
    readonly isOnline: boolean;
    /** There and back; not known in the first seconds. */
    readonly roundTripMillis?: number;
    /** Less than 100 while the match waits a little for a slow computer. */
    readonly speedPercent: number;
}
type LineBadgeProps = UiComponentProps & {
    x?: number;
    y?: number;
    line: LineInfo;
    strings: {
        get: (key: string, ...args: any[]) => string;
    };
};
export const LINE_BADGE_WIDTH = 92;
const LINE_HEIGHT = 24;
const SPEED_HEIGHT = 18;
const PADDING = 8;
const BARS = 4;
const BAR_WIDTH = 4;
const BAR_STEP = 6;
const { ink, steel, amber, red, green } = PixelRamps;
const looks: Record<PingQuality, {
    bars: number;
    color: string;
}> = {
    [PingQuality.Good]: { bars: 4, color: green[4] },
    [PingQuality.Average]: { bars: 3, color: amber[3] },
    [PingQuality.Bad]: { bars: 1, color: red[4] },
};
/** Bars like those of a phone and the time an order takes. A broken line has neither. */
export function paintLine(ctx: RectPainter, line: LineInfo): void {
    const millis = line.isOnline ? line.roundTripMillis : undefined;
    const look = millis === undefined ? undefined : looks[getPingQuality(millis)];
    for (let i = 0; i < BARS; i++) {
        ctx.fillStyle = look && i < look.bars ? look.color : ink[4];
        ctx.fillRect(PADDING + i * BAR_STEP, 14 - i * 2, BAR_WIDTH, 4 + i * 2);
    }
    drawPixelText(ctx, millis === undefined ? "--" : `${Math.round(millis)}MS`, LINE_BADGE_WIDTH - PADDING, 8, {
        color: look?.color ?? (line.isOnline ? steel[2] : red[4]), align: "right",
    });
}
/** Small panel in the corner beside the sidebar, only in a match over a network. */
export class LineBadge extends HudPart<LineBadgeProps> {
    declare private layer: CanvasLayer;
    private painted = "";
    createUiObject(): UiObject {
        const { x = 0, y = 0 } = this.props;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(x, y);
        this.layer = new CanvasLayer(LINE_BADGE_WIDTH, LINE_HEIGHT + SPEED_HEIGHT);
        root.add(new UiObject(this.layer.mesh));
        return root;
    }
    defineChildren() {
        return [];
    }
    protected animate(): void {
        const { line } = this.props;
        const state = `${line.isOnline} ${line.roundTripMillis} ${line.speedPercent}`;
        if (state !== this.painted) {
            this.painted = state;
            this.paint(line);
        }
    }
    private paint(line: LineInfo): void {
        const { ctx } = this.layer;
        const { panel } = getActiveHudTheme();
        const isSlow = line.speedPercent < 100;
        this.layer.clear();
        drawPixelPanel(ctx, 0, 0, LINE_BADGE_WIDTH, LINE_HEIGHT + (isSlow ? SPEED_HEIGHT : 0), line.isOnline ? panel : { ...panel, light: red[4], dark: red[2] });
        paintLine(ctx, line);
        if (isSlow) {
            ctx.font = `500 12px ${HUD_FONT}`;
            ctx.textBaseline = "middle";
            ctx.fillStyle = amber[4];
            ctx.fillText(fitText(ctx, this.props.strings.get("TS:MatchSpeed", line.speedPercent), LINE_BADGE_WIDTH - 2 * PADDING), PADDING, LINE_HEIGHT + 6);
        }
        this.layer.commit();
    }
    onDispose(): void {
        this.layer.dispose();
    }
}
