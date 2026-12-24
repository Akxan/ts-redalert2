import * as THREE from "three";
import * as jsx from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { BatchedMesh, BatchMode } from "@/engine/gfx/batch/BatchedMesh";
import { PictureSheet, type SheetPicture } from "@/engine/gfx/pixel/PictureSheet";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
import type { RosterClicks } from "@/gui/screen/game/component/hud/roster/RosterClicks";
import { RosterIcons, type CameoSource } from "@/gui/screen/game/component/hud/roster/RosterIcons";
import { RosterLayout, TILE_GAP, type TileSize } from "@/gui/screen/game/component/hud/roster/RosterLayout";
import { getHealthWidth, paintAlarm, paintRosterTile } from "@/gui/screen/game/component/hud/roster/RosterTile";
import { describeRosterKind } from "@/gui/screen/game/component/hud/roster/RosterTooltip";
import { ALARM_TIME, type RosterKind, type UnitRoster } from "@/gui/screen/game/component/hud/roster/UnitRoster";
const HOVER_LIGHT = 1.15;
const PRESSED_LIGHT = 0.85;
const LEFT_BUTTON = 0;
/** Between the highest tiles and the tooltip. */
const TOOLTIP_DISTANCE = 6;
interface Point {
    x: number;
    y: number;
}
interface PointerInput {
    button: number;
    isTouch: boolean;
    shiftKey: boolean;
    /** What the pointer has found. */
    intersection?: { object: THREE.Object3D };
}
export interface RosterClickEvent {
    kind: RosterKind;
    /** The selection grows instead of being replaced. */
    isAdding: boolean;
}
interface UnitRosterBarProps extends UiComponentProps, CameoSource {
    x: number;
    /** Lower edge. */
    bottom: number;
    maxWidth: number;
    zIndex?: number;
    strings: {
        has(key: string): boolean;
        get(key: string, ...args: unknown[]): string;
    };
    onTileClick: (event: RosterClickEvent) => void;
    onHeightChange: (height: number) => void;
}
const ignorePointer = (): void => { };
/** The gaps on the right and below belong to the picture, so that the pointer cannot slip through between two tiles. */
const addPicture = (sheet: PictureSheet, { width, height }: TileSize): SheetPicture => sheet.add(width + TILE_GAP, height + TILE_GAP);
/** A place on the bar. The kinds move up when one of them is gone. */
class Tile {
    kind?: RosterKind;
    readonly picture: SheetPicture;
    /** Glows for a moment, the same picture for all tiles. */
    private readonly alarm: BatchedMesh;
    private painted = "";
    constructor(private readonly size: TileSize, sheet: PictureSheet, { mesh: { geometry, material, renderOrder } }: SheetPicture) {
        this.picture = addPicture(sheet, size);
        this.alarm = new BatchedMesh(geometry, material as THREE.Material, BatchMode.Merging);
        this.alarm.renderOrder = renderOrder;
        this.alarm.raycast = ignorePointer;
        this.alarm.visible = false;
        const { mesh } = this.picture;
        mesh.add(this.alarm);
        mesh.matrixAutoUpdate = this.alarm.matrixAutoUpdate = false;
    }
    /** @param describe Finds the tooltip of a kind */
    show(kind: RosterKind, board: THREE.Object3D, describe: (kind: RosterKind) => object): void {
        const { mesh } = this.picture;
        if (kind !== this.kind) {
            this.kind = kind;
            Object.assign(mesh.userData, describe(kind));
        }
        if (mesh.parent !== board) {
            board.add(mesh);
        }
    }
    /** The pointer would still find what is only made invisible. */
    remove(): void {
        this.kind = undefined;
        this.picture.mesh.removeFromParent();
    }
    place({ x, y }: Point): void {
        const { mesh } = this.picture;
        mesh.position.set(x, y, 0);
        mesh.updateMatrix();
    }
    paint(icons: RosterIcons, revision: number): void {
        const { size, kind } = this;
        if (!kind) {
            return;
        }
        const key = [kind.name, kind.units.length, kind.selected, kind.aboard, kind.idle, getHealthWidth(size, kind.health), revision].join();
        if (key !== this.painted) {
            this.painted = key;
            this.picture.paint((ctx) => paintRosterTile(ctx, size, kind, getActiveHudTheme(), (width, height) => icons.draw(ctx, kind, width, height)));
        }
    }
    /** @param strength 0 to 1 */
    glow(strength: number): void {
        this.alarm.visible = strength > 0;
        this.alarm.setOpacity(strength);
    }
}
/** Shows in the corner of the battlefield which units the player has and how many. Clicks on the tiles select them. */
export class UnitRosterBar extends HudPart<UnitRosterBarProps> {
    declare private board: UiObject;
    private readonly icons = new RosterIcons(this.props);
    private roster?: UnitRoster;
    private clicks?: Pick<RosterClicks, "update">;
    private layout = new RosterLayout(0, this.props.maxWidth);
    private sheet?: PictureSheet;
    private alarmPicture?: SheetPicture;
    private tiles: Tile[] = [];
    private iconRevision = -1;
    /** Index of the tile below the pointer, or -1. */
    private hovered = -1;
    /** The kind on which the button went down. */
    private pressed?: RosterKind;
    private isHeld = false;
    createUiObject(): UiObject {
        const { x, bottom, zIndex = 0 } = this.props;
        const root = new UiObject(new THREE.Object3D(), new HtmlContainer());
        root.setPosition(x, bottom);
        root.setZIndex(zIndex);
        return root;
    }
    defineChildren(): jsx.JsxElement[] {
        return [jsx.jsx("container", {
            ref: (board: UiObject) => (this.board = board),
            onClick: (event: PointerInput) => this.handleClick(event),
            onMouseDown: (event: PointerInput) => {
                this.pressed = this.tiles[this.findTile(event)]?.kind;
                this.isHeld = true;
            },
            onMouseUp: () => (this.isHeld = false),
            onMouseMove: (event: PointerInput) => (this.hovered = event.isTouch ? -1 : this.findTile(event)),
            onMouseLeave: () => {
                this.hovered = -1;
                this.isHeld = false;
            },
        })];
    }
    /** @param clicks Waits after a click whether another one follows */
    setRoster(roster: UnitRoster, clicks: Pick<RosterClicks, "update">): void {
        this.roster = roster;
        this.clicks = clicks;
    }
    /** Whether the battlefield cannot be reached at this point of the screen. */
    covers({ x, y }: Point): boolean {
        return this.getUiObject().isVisible() && this.layout.covers(x - this.props.x, y - this.props.bottom);
    }
    /** On the screen. */
    getBounds(): Rect | undefined {
        const { props: { x, bottom }, layout: { count, width, height } } = this;
        return count ? { x, y: bottom - height, width, height } : undefined;
    }
    private findTile({ intersection }: PointerInput): number {
        return this.tiles.findIndex(({ picture }) => picture.mesh === intersection?.object);
    }
    private handleClick(event: PointerInput): void {
        const kind = this.tiles[this.findTile(event)]?.kind;
        if (kind && kind === this.pressed && (event.button === LEFT_BUTTON || event.isTouch)) {
            this.props.onTileClick({ kind, isAdding: event.shiftKey });
        }
    }
    private readonly describe = (kind: RosterKind): object =>
        describeRosterKind(kind, this.props.strings, () => this.props.bottom - this.layout.height - TOOLTIP_DISTANCE);
    protected animate(now: number): void {
        const { revision } = getSidebarIcons(), { roster } = this;
        this.clicks?.update(now);
        if (roster && (roster.update(now) || revision !== this.iconRevision)) {
            this.iconRevision = revision;
            this.arrange(roster.kinds);
            this.tiles.forEach((tile) => tile.paint(this.icons, revision));
        }
    }
    protected decorate(now: number): void {
        const hasMotion = isUiMotionOn();
        for (let i = 0; i < this.layout.count; i++) {
            const tile = this.tiles[i], kind = tile.kind!, rest = Math.min(1, Math.max(0, 1 - (now - kind.alarmAt) / ALARM_TIME));
            tile.glow(hasMotion ? rest ** 1.5 : rest && 0.7);
            tile.picture.setLight(i !== this.hovered || !kind.units.length ? 1 : this.isHeld ? PRESSED_LIGHT : HOVER_LIGHT);
        }
    }
    protected clearDecoration(): void {
        for (const tile of this.tiles) {
            tile.glow(0);
            tile.picture.setLight(1);
        }
    }
    /** A place for every kind, with other tiles if these are too big or too small. */
    private arrange(kinds: readonly RosterKind[]): void {
        const { layout, props: { maxWidth, onHeightChange } } = this;
        if (kinds.length !== layout.count) {
            this.layout = new RosterLayout(kinds.length, maxWidth);
            if (this.layout.size !== layout.size) {
                this.removeTiles();
            }
            if (this.layout.height !== layout.height) {
                onHeightChange(this.layout.height);
            }
        }
        const board = this.board.get3DObject()!;
        while (this.tiles.length < kinds.length) {
            this.tiles.push(this.createTile(this.layout.size));
        }
        this.tiles.forEach((tile, i) => {
            if (i < kinds.length) {
                tile.place(this.layout.getPlace(i));
                tile.show(kinds[i], board, this.describe);
            }
            else {
                tile.remove();
            }
        });
    }
    private createTile(size: TileSize): Tile {
        if (!this.sheet) {
            this.sheet = new PictureSheet(8 * (size.width + TILE_GAP), 2 * (size.height + TILE_GAP));
            this.alarmPicture = addPicture(this.sheet, size);
            this.alarmPicture.paint((ctx) => paintAlarm(ctx, size));
        }
        return new Tile(size, this.sheet, this.alarmPicture!);
    }
    private removeTiles(): void {
        this.tiles.forEach((tile) => tile.remove());
        this.tiles = [];
        this.sheet?.dispose();
        this.sheet = undefined;
    }
    onDispose(): void {
        this.removeTiles();
    }
}
