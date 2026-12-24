import * as THREE from "three";
import * as jsx from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { controlLessons } from "@/gui/screen/game/ControlLessons";
import { HitArea } from "@/gui/screen/game/component/hud/HitArea";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { HintPainter } from "@/gui/screen/game/component/hud/hints/HintPainter";
import { getLessonHints, paintHint } from "@/gui/screen/game/component/hud/hints/lessonHints";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { drawPixelPanel, fitText, HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
interface Point {
    x: number;
    y: number;
}
interface PointerInput {
    pointer: Point;
    isTouch: boolean;
}
/** Names of the keys as the player has set them. */
export interface KeyNames {
    /** Changes with the settings. */
    readonly revision: number;
    get(command: string): string | undefined;
}
type ControlHintsProps = UiComponentProps & {
    x: number;
    /** Lower edge. */
    bottom: number;
    zIndex?: number;
    keyNames: KeyNames;
    strings: {
        get: (key: string) => string;
    };
};
/** Places of the panel that answer to a click. */
enum Place {
    None = 0,
    Fold = 1,
    Back = 2,
    Next = 3
}
/** The least while it is open, and the most there is room for. */
const WIDTH = 286;
const MOST_WIDTH = 360;
const TITLE_HEIGHT = 24;
const ROW_HEIGHT = 26;
/** Below the last row. */
const FOOT = 4;
const MOST_ROWS = 6;
const HEIGHT = TITLE_HEIGHT + ROW_HEIGHT * MOST_ROWS + FOOT;
const PADDING = 10;
const HINTS_LEFT = PADDING + 22;
/** Between the widest signs of a page and its words. */
const LABEL_GAP = 10;
/** Between the longest title and the arrows. */
const TITLE_GAP = 8;
const ARROW_WIDTH = 22;
/** Milliseconds until the next page, and once everything on a page has been tried. */
const PAGE_TIME = 30000;
const FINISHED_TIME = 2000;
/** Milliseconds in which another page or the open panel appears. */
const APPEAR_TIME = 160;
/** Teaches the special controls at the edge of the battlefield. What the player has tried gets a tick. */
export class ControlHints extends HudPart<ControlHintsProps> {
    declare private layer: CanvasLayer;
    declare private hitArea: HitArea;
    declare private panel: UiObject;
    private readonly hints = getLessonHints();
    private version = -1;
    private revision = -1;
    private match = -1;
    /** What is on the panel: the number of the page, or -1 if it is folded up. */
    private shown = -1;
    private wasFinished = false;
    private endsAt = Infinity;
    private appearsAt = -Infinity;
    private hovered = Place.None;
    private painted = Place.None;
    /** Left edges of the arrows, and of what folds the panel. */
    private places = { back: 0, next: 0, fold: 0 };
    createUiObject(): UiObject {
        const { x, bottom, zIndex = 0 } = this.props;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(x, bottom - HEIGHT);
        root.setZIndex(zIndex);
        this.layer = new CanvasLayer(MOST_WIDTH, HEIGHT);
        this.hitArea = new HitArea();
        this.panel = new UiObject(this.layer.mesh);
        this.panel.setVisible(false);
        root.add(this.panel);
        return root;
    }
    defineChildren(): jsx.JsxElement[] {
        return [jsx.jsx("container", {
            ref: (container: UiObject) => container.get3DObject()!.add(this.hitArea.mesh),
            onClick: (event: PointerInput) => {
                this.handleClick(this.findPlace(event.pointer));
                this.hover(event);
            },
            onMouseMove: (event: PointerInput) => this.hover(event),
            onMouseLeave: () => (this.hovered = Place.None),
        })];
    }
    /** Moves up or down when something else needs the corner. */
    setBottom(bottom: number): void {
        const root = this.getUiObject();
        root.setPosition(root.getPosition().x, bottom - HEIGHT);
    }
    /** Whether the battlefield cannot be reached at this point of the screen. */
    covers(point: Point): boolean {
        return this.getUiObject().isVisible() && this.hitArea.mesh.visible && this.hitArea.contains(this.toPanel(point));
    }
    /** On the screen. */
    getBounds(): Rect | undefined {
        const { x, y } = this.getUiObject().getPosition(), { bounds } = this.hitArea;
        return this.hitArea.mesh.visible ? { ...bounds, x: x + bounds.x, y: y + bounds.y } : undefined;
    }
    private toPanel({ x, y }: Point): Point {
        const root = this.getUiObject().getPosition();
        return { x: x - root.x, y: y - root.y };
    }
    private findPlace(point: Point): Place {
        const { x, y } = this.toPanel(point), { back, next, fold } = this.places;
        if (!controlLessons.isOpen) {
            return Place.Fold;
        }
        if (y >= HEIGHT - this.height + TITLE_HEIGHT) {
            return Place.None;
        }
        return controlLessons.pages.length < 2 || x >= fold || x < back ? Place.Fold : x < next ? Place.Back : Place.Next;
    }
    private hover({ pointer, isTouch }: PointerInput): void {
        this.hovered = isTouch ? Place.None : this.findPlace(pointer);
    }
    private handleClick(place: Place): void {
        if (place === Place.Fold) {
            controlLessons.toggle();
        }
        else if (place !== Place.None) {
            controlLessons.turnPage(place === Place.Back ? -1 : 1);
        }
    }
    /** The same for all pages, so that the arrows stay below the pointer. */
    private get height(): number {
        const { isOpen, pages } = controlLessons;
        return TITLE_HEIGHT + (isOpen ? Math.max(...pages.map(({ lessons }) => lessons.length)) * ROW_HEIGHT + FOOT : 0);
    }
    protected animate(now: number): void {
        this.goOn(now);
        const { revision } = this.props.keyNames;
        if (this.version !== controlLessons.version || this.revision !== revision || this.painted !== this.hovered) {
            this.version = controlLessons.version;
            this.revision = revision;
            this.painted = this.hovered;
            const hasLessons = controlLessons.lessons.length > 0;
            this.panel.setVisible(hasLessons);
            if (hasLessons) {
                this.paint();
            }
            else {
                this.hitArea.set(0, 0, 0, 0);
            }
        }
    }
    /** Shows one page after the other, and folds up in the end. */
    private goOn(now: number): void {
        const { match, page, isOpen, isPageFinished, isPinned } = controlLessons, shown = isOpen ? page : -1;
        if (match !== this.match || shown !== this.shown) {
            this.appearsAt = match === this.match ? now : -Infinity;
            this.match = match;
            this.shown = shown;
            this.wasFinished = isPageFinished;
            this.endsAt = isPinned ? Infinity : now + PAGE_TIME;
        }
        if (isPageFinished && !this.wasFinished) {
            this.wasFinished = true;
            this.endsAt = Math.min(this.endsAt, now + FINISHED_TIME);
        }
        if (isOpen && now >= this.endsAt && this.hovered === Place.None) {
            this.endsAt = Infinity;
            if (!controlLessons.goOn()) {
                controlLessons.close();
            }
        }
    }
    protected decorate(now: number): void {
        const time = isUiMotionOn() ? Math.min(1, Math.max(0, (now - this.appearsAt) / APPEAR_TIME)) : 1;
        this.setOpacity(1 - (1 - time) ** 3);
    }
    protected clearDecoration(): void {
        this.setOpacity(1);
    }
    private setOpacity(opacity: number): void {
        (this.layer.mesh.material as THREE.Material).opacity = opacity;
    }
    private paint(): void {
        const { layer: { ctx }, height, props: { strings, keyNames } } = this, { pages, page, lessons, isOpen } = controlLessons;
        const theme = getActiveHudTheme(), top = HEIGHT - height, getKeyName = (command: string) => keyNames.get(command);
        ctx.textBaseline = "middle";
        ctx.font = `500 12px ${HUD_FONT}`;
        const line = new HintPainter(ctx, top + TITLE_HEIGHT / 2 + 1, getKeyName), toggleKey = getKeyName(KeyCommandType.ToggleControlHints);
        const getColor = (place: Place): string => this.hovered === place ? theme.text : theme.textDim;
        const title = strings.get("TS:HintTitle"), capWidth = toggleKey ? line.measureCap(toggleKey) + 6 : 0;
        const signs = isOpen ? this.measureSigns(line) : 0, labels = HINTS_LEFT + signs + LABEL_GAP;
        const width = isOpen ? this.measureWidth(line, labels) : Math.ceil(PADDING * 2 + capWidth + line.measure(title));
        this.layer.clear();
        drawPixelPanel(ctx, 0, top, width, height, theme.panel);
        this.hitArea.set(0, top, width, height);
        if (!isOpen) {
            if (toggleKey) {
                line.paintCap(toggleKey, PADDING);
            }
            line.write(title, PADDING + capWidth, getColor(Place.Fold));
            this.layer.commit();
            return;
        }
        line.write(strings.get(pages[page].title), PADDING, theme.text);
        const action = strings.get("TS:HintHide"), fold = width - PADDING - line.measure(action) - capWidth;
        if (toggleKey) {
            line.paintCap(toggleKey, fold);
        }
        line.write(action, fold + capWidth, getColor(Place.Fold));
        this.places = { back: 0, next: 0, fold: fold - PADDING };
        if (pages.length > 1) {
            this.paintPages(line, PADDING + Math.max(...pages.map(({ title }) => line.measure(strings.get(title)))) + TITLE_GAP, getColor);
        }
        lessons.forEach((lesson, i) => {
            const row = new HintPainter(ctx, top + TITLE_HEIGHT + ROW_HEIGHT * (i + 0.5), getKeyName), isKnown = controlLessons.knows(lesson), hint = this.hints[lesson];
            row.paintBox(isKnown, PADDING);
            paintHint(hint, row, HINTS_LEFT);
            row.write(fitText(ctx, strings.get(hint.label), width - labels - PADDING), labels, isKnown ? theme.textDim : theme.text);
        });
        this.layer.commit();
    }
    /** Width of the widest signs on all pages, so that the words stay in place when a page is turned. Leaves paint behind. */
    private measureSigns(line: HintPainter): number {
        return Math.ceil(Math.max(...controlLessons.pages.flatMap(({ lessons }) => lessons.map((lesson) => paintHint(this.hints[lesson], line, 0)))));
    }
    private measureWidth(line: HintPainter, labels: number): number {
        const words = controlLessons.pages.flatMap(({ lessons }) => lessons.map((lesson) => line.measure(this.props.strings.get(this.hints[lesson].label))));
        return Math.min(MOST_WIDTH, Math.max(WIDTH, Math.ceil(labels + Math.max(...words) + PADDING)));
    }
    /** Two arrows with the number of the page between them. */
    private paintPages(line: HintPainter, left: number, getColor: (place: Place) => string): void {
        const { pages, page } = controlLessons, number = `${page + 1}/${pages.length}`, numberWidth = line.measure(number);
        const center = (text: string, x: number): number => x + (ARROW_WIDTH - line.measure(text)) / 2;
        this.places.back = left;
        line.write("◀", center("◀", left), getColor(Place.Back));
        line.write(number, left + ARROW_WIDTH, getActiveHudTheme().textDim);
        this.places.next = left + ARROW_WIDTH + numberWidth / 2;
        line.write("▶", center("▶", left + ARROW_WIDTH + numberWidth), getColor(Place.Next));
    }
    onDispose(): void {
        this.layer.dispose();
        this.hitArea.dispose();
    }
}
