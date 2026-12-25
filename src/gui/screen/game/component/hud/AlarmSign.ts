import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import type { Point, Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import type { Fight } from "@/gui/screen/game/alarm/FightWatch";
import type { Crowd } from "@/gui/screen/game/alarm/WaveWatch";
import { HitArea } from "@/gui/screen/game/component/hud/HitArea";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { Gesture, HintPainter } from "@/gui/screen/game/component/hud/hints/HintPainter";
import { getHealthWidth, paintAlarm, paintHealth, shadeFoot } from "@/gui/screen/game/component/hud/roster/RosterTile";
import { CanvasLayer, cropRectGeometry } from "@/engine/gfx/pixel/CanvasLayer";
import { drawPixelPanel, fitText, HUD_FONT, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { getOutputScale } from "@/engine/gfx/OutputScale";
/** Picture of whoever is attacked. */
export const ALARM_TILE = { width: 56, height: 46 };
const FRAME = 2;
/** Edge length of the picture with the arrow. */
const ARROW = 32;
/** From the rim of the tile to the middle of the arrow. */
const ARROW_DISTANCE = 13;
/** How far the arrow swings out. */
const ARROW_SWING = 3;
/** Between the tile and the edge of the battlefield, for the arrow. */
export const ALARM_GAP = 30;
const TEXT_WIDTH = 300;
const TEXT_HEIGHT = 44;
/** Between the tile and the text, wide enough for the arrow. */
const TEXT_GAP = 5;
const PADDING = 11;
/** Milliseconds of a breath. */
const PULSE = 950;
/** Pixels that a sign comes in from the edge. */
const WAY_IN = 34;
/** The arrow is painted again if it has turned by this angle. */
const ANGLE_STEP = Math.PI / 180;
const { ink, steel, red, amber } = PixelRamps;
export interface AlarmText {
    title: string;
    /** Leads to the place. Without one it is the mouse. */
    key?: string;
    action: string;
}
/** Red for an attack, amber for somebody who is on his way. */
export type SignTone = "attack" | "warning";
const TONES = {
    attack: { frame: red[3], light: red[3], dark: red[1], arrow: [red[4], red[3], amber[3]] },
    warning: { frame: amber[2], light: amber[2], dark: amber[0], arrow: [amber[3], amber[2], amber[4]] },
} as const;
interface Movement {
    /** Upper left corner of the tile. */
    place: Point;
    /** From the tile to the fight. */
    angle: number;
    /** From the middle of the tile to its rim in that direction. */
    rim: number;
    /** Share of its way that the sign still has before it. */
    rest: number;
    isOpen: boolean;
    isTextOpen: boolean;
    isHovered: boolean;
    /** 1 at the last hit, 0 when it is over. */
    heat: number;
    now: number;
    view: Rect;
    hasMotion: boolean;
}
const setOpacity = ({ mesh }: CanvasLayer, opacity: number): void => {
    (mesh.material as THREE.Material).opacity = opacity;
};
const glide = (value: number, target: number, rest: number): number => {
    const next = target + (value - target) * rest;
    return Math.abs(next - target) < 0.004 ? target : next;
};
/** Everything stays as sharp as the screen, the way in between is only as fine as its pixels. */
const snap = (value: number): number => Math.round(value * getOutputScale()) / getOutputScale();
/** Picture of somebody who is attacked out of sight, with an arrow that points there, and for a while with words. */
export class AlarmSign {
    readonly object = new UiObject(new THREE.Object3D());
    readonly hitArea = new HitArea();
    /** On the clock of the pictures. */
    textUntil = -Infinity;
    private readonly picture = new CanvasLayer(ALARM_TILE.width, ALARM_TILE.height);
    private readonly glow = new CanvasLayer(ALARM_TILE.width, ALARM_TILE.height);
    private readonly arrow = new CanvasLayer(ARROW, ARROW);
    private readonly text = new CanvasLayer(TEXT_WIDTH, TEXT_HEIGHT);
    private readonly parts: Record<"text" | "arrow" | "picture" | "glow", UiObject>;
    private place?: Point;
    private openness = 0;
    private textOpenness = 0;
    private textWidth = 0;
    private isTextLeft?: boolean;
    private paintedPicture = "";
    private paintedText = "";
    private paintedAngle?: number;
    private isClosing = false;
    constructor(readonly cause: Fight | Crowd, private readonly tone: SignTone = "attack") {
        this.parts = {
            text: new UiObject(this.text.mesh),
            arrow: new UiObject(this.arrow.mesh),
            picture: new UiObject(this.picture.mesh),
            glow: new UiObject(this.glow.mesh),
        };
        Object.values(this.parts).forEach((part, i) => {
            part.setZIndex(i);
            this.object.add(part);
        });
        if (tone === "attack") {
            paintAlarm(this.glow.ctx, ALARM_TILE);
            this.glow.commit();
        }
    }
    get isGone(): boolean {
        return this.isClosing && this.openness === 0;
    }
    contains(point: Point): boolean {
        return !this.isClosing && this.hitArea.mesh.visible && this.hitArea.contains(point);
    }
    paintPicture(name: string, health: number, drawIcon: (ctx: CanvasRenderingContext2D, width: number, height: number) => void): void {
        const key = [name, health && getHealthWidth(ALARM_TILE, health)].join();
        if (key === this.paintedPicture) {
            return;
        }
        this.paintedPicture = key;
        const { ctx } = this.picture, { width, height } = ALARM_TILE, innerWidth = width - 2 * FRAME, innerHeight = height - 2 * FRAME;
        this.picture.clear();
        ctx.save();
        ctx.beginPath();
        ctx.rect(FRAME, FRAME, innerWidth, innerHeight);
        ctx.clip();
        ctx.translate(FRAME, FRAME);
        drawIcon(ctx, innerWidth, innerHeight);
        shadeFoot(ctx, innerWidth, innerHeight);
        ctx.restore();
        strokeNotched(ctx, 0, 0, width, height, 1, ink[0]);
        strokeNotched(ctx, 1, 1, width - 2, height - 2, 1, TONES[this.tone].frame);
        this.tone === "attack" && paintHealth(ctx, ALARM_TILE, health);
        this.picture.commit();
    }
    paintText({ title, key, action }: AlarmText): void {
        const content = [title, key, action].join("\n");
        if (content === this.paintedText) {
            return;
        }
        this.paintedText = content;
        const { ctx } = this.text, theme = getActiveHudTheme(), titleFont = `500 14px ${HUD_FONT}`;
        this.text.clear();
        ctx.globalCompositeOperation = "source-over";
        ctx.textBaseline = "middle";
        ctx.font = titleFont;
        const upper = new HintPainter(ctx, 14, () => undefined), fitting = fitText(ctx, title, TEXT_WIDTH - 2 * PADDING);
        const right = upper.write(fitting, PADDING, steel[4]);
        ctx.font = `500 12px ${HUD_FONT}`;
        const lower = new HintPainter(ctx, 31, () => undefined);
        const left = key ? lower.paintCap(key, PADDING) : lower.paintMouse(Gesture.Click, PADDING);
        const end = lower.write(action, left + 7, theme.textDim);
        this.textWidth = 2 * Math.ceil((Math.max(right, end) + PADDING) / 2);
        ctx.globalCompositeOperation = "destination-over";
        this.paintPanel(this.textWidth);
        ctx.globalCompositeOperation = "source-over";
        this.text.commit();
    }
    private paintPanel(width: number): void {
        const { ctx } = this.text, { light, dark } = TONES[this.tone], scale = getOutputScale(), sheet = document.createElement("canvas");
        sheet.width = width * scale;
        sheet.height = TEXT_HEIGHT * scale;
        const back = sheet.getContext("2d")!;
        back.scale(scale, scale);
        drawPixelPanel(back, 0, 0, width, TEXT_HEIGHT, { ...getActiveHudTheme().panel, light, dark });
        ctx.drawImage(sheet, 0, 0, width, TEXT_HEIGHT);
    }
    move({ place, angle, rim, rest, isOpen, isTextOpen, isHovered, heat, now, view, hasMotion }: Movement): void {
        const { parts } = this, middleX = view.x + view.width / 2;
        this.isClosing = !isOpen;
        this.place = this.place ? { x: glide(this.place.x, place.x, rest), y: glide(this.place.y, place.y, rest) } : { ...place };
        this.openness = glide(this.openness, Number(isOpen), rest);
        // It comes from the side where the fight is.
        const outside = (1 - this.openness) * WAY_IN, x = snap(this.place.x + Math.cos(angle) * outside), y = snap(this.place.y + Math.sin(angle) * outside);
        const breath = hasMotion ? 0.5 + 0.5 * Math.cos((now / PULSE) * 2 * Math.PI) : 1;
        parts.picture.setPosition(x, y);
        parts.glow.setPosition(x, y);
        setOpacity(this.picture, this.openness);
        setOpacity(this.glow, this.openness * (0.25 + 0.75 * breath) * (0.35 + 0.65 * heat));
        (this.picture.mesh.material as THREE.MeshBasicMaterial).color.setScalar(isHovered ? 1.3 : 1);
        this.moveArrow(x, y, angle, rim + ARROW_DISTANCE + (hasMotion ? ARROW_SWING * (breath - 0.5) : 0));
        this.moveText(x, y, isTextOpen && isOpen, rest, middleX);
    }
    private moveArrow(x: number, y: number, angle: number, distance: number): void {
        if (this.paintedAngle === undefined || Math.abs(angle - this.paintedAngle) >= ANGLE_STEP) {
            this.paintedAngle = angle;
            this.arrow.clear();
            paintArrow(this.arrow.ctx, angle, TONES[this.tone].arrow);
            this.arrow.commit();
        }
        const { width, height } = ALARM_TILE;
        this.parts.arrow.setPosition(snap(x + width / 2 + Math.cos(angle) * distance - ARROW / 2), snap(y + height / 2 + Math.sin(angle) * distance - ARROW / 2));
        setOpacity(this.arrow, this.openness);
    }
    /** The words stand on the side of the middle of the view, where there is room, and unfold from the tile. */
    private moveText(x: number, y: number, isOpen: boolean, rest: number, middleX: number): void {
        const { textWidth, parts: { text } } = this;
        if (this.textOpenness === 0 || this.isTextLeft === undefined) {
            this.isTextLeft = x + ALARM_TILE.width / 2 > middleX;
        }
        this.textOpenness = glide(this.textOpenness, Number(isOpen), rest);
        const shown = snap(textWidth * this.textOpenness), left = this.isTextLeft ? textWidth - shown : 0;
        const textX = this.isTextLeft ? x - TEXT_GAP - textWidth : x + ALARM_TILE.width + TEXT_GAP, textY = y + (ALARM_TILE.height - TEXT_HEIGHT) / 2;
        text.setVisible(shown > 0);
        cropRectGeometry(this.text.mesh.geometry, TEXT_WIDTH, left, left + shown);
        text.setPosition(textX, textY);
        setOpacity(this.text, this.openness * this.textOpenness);
        const width = ALARM_TILE.width + (shown && shown + TEXT_GAP);
        this.hitArea.set(this.isTextLeft && shown ? textX + left : x, y, width, ALARM_TILE.height);
    }
    dispose(): void {
        for (const layer of [this.picture, this.glow, this.arrow, this.text]) {
            layer.dispose();
        }
        this.hitArea.mesh.removeFromParent();
        this.hitArea.dispose();
    }
}
/** With a bright and a dark half, like a tip of polished metal. */
function paintArrow(ctx: CanvasRenderingContext2D, angle: number, [middle, shade, light]: readonly string[]): void {
    const half = (side: number): void => {
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, 10 * side);
        ctx.lineTo(-2.5, 0);
        ctx.closePath();
    };
    ctx.save();
    ctx.translate(ARROW / 2, ARROW / 2);
    ctx.rotate(angle);
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = ink[0];
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, 10);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-7, -10);
    ctx.closePath();
    ctx.stroke();
    // The light comes from above, wherever the arrow points.
    const isUpperLeft = Math.cos(angle) >= 0;
    ctx.fillStyle = middle;
    ctx.fill();
    half(isUpperLeft ? 1 : -1);
    ctx.fillStyle = shade;
    ctx.fill();
    half(isUpperLeft ? -1 : 1);
    ctx.fillStyle = light;
    ctx.fill();
    ctx.restore();
}
