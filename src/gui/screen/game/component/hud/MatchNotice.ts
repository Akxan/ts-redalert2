import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import type { KeyNames } from "@/gui/screen/game/component/hud/ControlHints";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { Gesture, HintPainter } from "@/gui/screen/game/component/hud/hints/HintPainter";
import { currentPace, PACE_STEPS, PauseReason, type MatchPace } from "@/gui/screen/game/pace/MatchPace";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { drawPixelPanel, HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
type MatchNoticeProps = UiComponentProps & {
    /** Of the battlefield. */
    width: number;
    y: number;
    zIndex?: number;
    keyNames: KeyNames;
    /** The unit that the view goes along with. */
    getFollowedName: () => string | undefined;
    strings: {
        get: (key: string, ...args: unknown[]) => string;
    };
};
/** What the panel tells. */
enum News {
    None = 0,
    Following = 1,
    Speed = 2,
    Paused = 3,
    Away = 4
}
const titles: Record<News, string> = {
    [News.None]: "",
    [News.Following]: "TS:Following",
    [News.Speed]: "TS:PaceSpeed",
    [News.Paused]: "TS:PacePaused",
    [News.Away]: "TS:PaceAway",
};
const WIDTH = 520;
const HEIGHT = 36;
const PADDING = 14;
const GAP = 12;
/** Milliseconds for which a new speed is shown. */
const SPEED_TIME = 1600;
/** Milliseconds after which the panel has gone two thirds of its way. */
const GLIDE = 70;
const STEP_WIDTH = 9;
const STEP_GAP = 3;
const { ink, amber } = PixelRamps;
/** Comes down from the upper edge while the match stands still or the view follows a unit, and for a moment when the speed changes. */
export class MatchNotice extends HudPart<MatchNoticeProps> {
    declare private layer: CanvasLayer;
    declare private panel: UiObject;
    private news = News.None;
    private painted = "";
    /** How far the panel has come out, from 0 to 1. */
    private openness = 0;
    private lastTime?: number;
    private speedChanges = currentPace.value?.speedChanges ?? 0;
    private speedUntil = -Infinity;
    private panelWidth = 0;
    createUiObject(): UiObject {
        const { y, zIndex = 0 } = this.props;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(0, y);
        root.setZIndex(zIndex);
        this.layer = new CanvasLayer(WIDTH, HEIGHT);
        this.panel = new UiObject(this.layer.mesh);
        this.panel.setVisible(false);
        root.add(this.panel);
        return root;
    }
    defineChildren() {
        return [];
    }
    protected animate(now: number): void {
        const pace = currentPace.value, name = this.props.getFollowedName();
        const news = (pace && this.getNews(pace, now)) || (name ? News.Following : News.None);
        if (news) {
            const content = [news, news === News.Following ? name : pace?.version, this.props.keyNames.revision].join();
            this.news = news;
            if (content !== this.painted) {
                this.painted = content;
                this.paint(pace?.step ?? 0, name ?? "");
            }
        }
        this.slide(now, news !== News.None);
    }
    /** On the screen, as soon as it begins to come out. */
    getBounds(): Rect | undefined {
        return this.openness > 0 ? { x: this.panel.getPosition().x, y: this.props.y, width: this.panelWidth, height: HEIGHT } : undefined;
    }
    private getNews(pace: MatchPace, now: number): News {
        if (pace.speedChanges !== this.speedChanges) {
            this.speedChanges = pace.speedChanges;
            this.speedUntil = now + SPEED_TIME;
        }
        return pace.isPausedBy(PauseReason.Away) ? News.Away : now < this.speedUntil ? News.Speed : pace.isPausedBy(PauseReason.Key) ? News.Paused : News.None;
    }
    private slide(now: number, isOpen: boolean): void {
        const elapsed = now - (this.lastTime ?? now), target = Number(isOpen);
        this.lastTime = now;
        this.openness = isUiMotionOn() ? target + (this.openness - target) * Math.exp(-elapsed / GLIDE) : target;
        if (Math.abs(this.openness - target) < 0.01) {
            this.openness = target;
        }
        this.panel.setVisible(this.openness > 0);
        this.panel.setPosition(this.panel.getPosition().x, -(1 - this.openness) * (this.props.y + HEIGHT));
        (this.layer.mesh.material as THREE.Material).opacity = this.openness;
    }
    private paint(step: number, followed: string): void {
        const { layer: { ctx }, news, props: { strings, keyNames } } = this, theme = getActiveHudTheme(), isPause = news >= News.Paused;
        // First the parts from left to right, then the panel behind them, which is as wide as they are.
        this.layer.clear();
        ctx.textBaseline = "middle";
        ctx.globalCompositeOperation = "source-over";
        const painter = new HintPainter(ctx, HEIGHT / 2 + 1, (command) => keyNames.get(command));
        const write = (key: string, x: number, isTitle = false, ...values: string[]): number => {
            ctx.font = `500 ${isTitle ? 15 : 12}px ${HUD_FONT}`;
            return painter.write(strings.get(key, ...values), x, isTitle ? theme.text : theme.textDim);
        };
        const writeKey = (command: KeyCommandType, action: string, x: number): number => {
            const key = painter.getKeyName(command);
            return key ? write(action, painter.paintCap(key, x) + 6) : x - GAP;
        };
        let x = PADDING;
        if (isPause) {
            for (const left of [x, x + 8]) {
                ctx.fillStyle = ink[0];
                ctx.fillRect(left - 1, 11, 7, 15);
                ctx.fillStyle = amber[4];
                ctx.fillRect(left, 12, 5, 13);
            }
            x += 13 + GAP;
        }
        x = write(titles[news], x, true, followed) + GAP;
        switch (news) {
            case News.Following:
                x = writeKey(KeyCommandType.Follow, "TS:FollowEnd", x);
                break;
            case News.Speed:
                x = this.paintSteps(step, x) + GAP - 2;
                ctx.font = `500 13px ${HUD_FONT}`;
                x = painter.write(`${step + 1}/${PACE_STEPS.length}`, x, theme.text);
                break;
            case News.Paused:
                x = writeKey(KeyCommandType.TogglePause, "TS:PaceGoOn", write("TS:PacePausedHint", x) + GAP);
                break;
            case News.Away:
                x = write("TS:PaceAwayHint", painter.paintMouse(Gesture.Click, x) + 7);
                break;
            default:
        }
        const width = this.panelWidth = 2 * Math.ceil((x + PADDING) / 2);
        ctx.globalCompositeOperation = "destination-over";
        this.paintPanel(width, isPause);
        ctx.globalCompositeOperation = "source-over";
        this.layer.commit();
        this.panel.setPosition(Math.round((this.props.width - width) / 2), this.panel.getPosition().y);
    }
    private paintPanel(width: number, isPause: boolean): void {
        const { ctx } = this.layer, { panel, accent } = getActiveHudTheme();
        const sheet = document.createElement("canvas"), { a } = ctx.getTransform();
        sheet.width = width * a;
        sheet.height = HEIGHT * a;
        const back = sheet.getContext("2d")!;
        back.scale(a, a);
        drawPixelPanel(back, 0, 0, width, HEIGHT, isPause ? { ...panel, light: accent[4], dark: accent[2] } : panel);
        ctx.drawImage(sheet, 0, 0, width, HEIGHT);
    }
    private paintSteps(step: number, left: number): number {
        const { ctx } = this.layer, { accent } = getActiveHudTheme();
        PACE_STEPS.forEach((_, i) => {
            // Like a flight of stairs, so that more looks like more.
            const height = 6 + i * 2, x = left + i * (STEP_WIDTH + STEP_GAP), y = HEIGHT / 2 + 9 - height;
            ctx.fillStyle = ink[0];
            ctx.fillRect(x - 1, y - 1, STEP_WIDTH + 2, height + 2);
            ctx.fillStyle = i <= step ? accent[i === step ? 5 : 4] ?? accent[4] : ink[4];
            ctx.fillRect(x, y, STEP_WIDTH, height);
        });
        return left + PACE_STEPS.length * (STEP_WIDTH + STEP_GAP);
    }
    onDispose(): void {
        this.layer.dispose();
    }
}
