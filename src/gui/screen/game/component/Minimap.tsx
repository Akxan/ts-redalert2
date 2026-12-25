import { UiObject } from "../../../UiObject";
import { SpriteUtils } from "../../../../engine/gfx/SpriteUtils";
import * as geometry from "../../../../util/geometry";
import { clamp } from "../../../../util/math";
import { MinimapRenderer } from "../../../../engine/renderable/entity/map/MinimapRenderer";
import { MapTileIntersectHelper } from "../../../../engine/util/MapTileIntersectHelper";
import { IsoCoords } from "../../../../engine/IsoCoords";
import { CompositeDisposable } from "../../../../util/disposable/CompositeDisposable";
import { EventDispatcher } from "../../../../util/event";
import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import { EventType } from "../../../../game/event/EventType";
import { getPingStyle, MinimapPing, type PingStyle, RadarRules as MinimapPingRadarRules, WAVE_PING } from "./MinimapPing";
import { type HordeEvent, HordeNews } from "../../../../game/event/HordeEvent";
import { RadarEventType } from "../../../../game/rules/general/RadarRules";
import { MinimapModel } from "../../../../engine/renderable/entity/map/MinimapModel";
import { GameSpeed } from "../../../../game/GameSpeed";
import { CanvasLayer, cropRectGeometry } from "../../../../engine/gfx/pixel/CanvasLayer";
import { drawBrackets, strokeNotched } from "../../../../engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "../../../../engine/gfx/pixel/PixelRamps";
import { QuadPainter } from "../../../../engine/gfx/pixel/QuadPainter";
import { reportFailure } from "../../../../engine/gfx/pixel/reportFailure";
import { isUiMotionOn } from "../../../../engine/gfx/pixel/UiMotion";
import { onCanvasEmptied } from "../../../../engine/gfx/recovery/onCanvasEmptied";
import { EffectsQuality } from "../../../../performance/quality/VisualQuality";
import { getVisualQuality } from "../../../../performance/quality/QualityManager";
import { getActiveHudTheme } from "./hud/HudTheme";
import { RadarBlips, type BlipUnit, type BlipViewer } from "./hud/radar/RadarBlips";
import { RadarSweep } from "./hud/radar/RadarSweep";
import * as THREE from "three";
/** So long the marks of a wave stay after it has begun, in ticks. */
const WAVE_MARK_TICKS = 150;
interface Size {
    width: number;
    height: number;
}
interface Position {
    x: number;
    y: number;
}
interface Rect extends Position, Size {
}
interface MinimapPingData {
    obj: MinimapPing;
    startTime: number | undefined;
    duration: number;
}
interface TileUpdateEvent {
    tiles: any[];
}
interface ShroudUpdateEvent {
    type: string;
    coords?: any[];
}
interface ObjectChangeEvent {
    target: any;
}
interface RadarEvent {
    target: any;
    tile: any;
    radarEventType: RadarEventType;
}
interface PointerEvent {
    button: number;
    isTouch: boolean;
    pointer: Position;
    intersection: {
        uv: {
            x: number;
            y: number;
        };
    };
}
/** A button on the minimap. */
export interface MinimapClick {
    readonly tile: any;
    /** 2 for the right one. */
    readonly button: number;
    readonly isTouch: boolean;
    readonly pointer: Position;
}
interface ExtendedRadarRules extends MinimapPingRadarRules {
    getEventVisibilityDuration(eventType: RadarEventType): number;
}
const CANVAS_SCALE = 2;
const FRAME = 2;
const VIEW_ARM = 8;
/** Room for the outline of a turned view, dot by dot, twice. */
const MARK_QUADS = 2400;
const REVEAL_DURATION = 420;
const REVEAL_CELL = 4;
/** Milliseconds between two redraws of map and blips. */
const REDRAW_INTERVALS = new Map<EffectsQuality, number>([
    [EffectsQuality.Minimal, 400],
    [EffectsQuality.Low, 250],
    [EffectsQuality.Medium, 125],
]);
const DEFAULT_REDRAW_INTERVAL = 100;
/** The whole picture goes to the graphics card for each tile that is uncovered: that stops the card, so the land may lag behind the marks. */
const PICTURE_INTERVAL = 300;
const { ink } = PixelRamps;
export class Minimap extends UiObject {
    private game: any;
    private localPlayer: any;
    private frameColor: string;
    private radarRules: ExtendedRadarRules;
    private disposables = new CompositeDisposable();
    private meshListeners = new CompositeDisposable();
    private tilesForRecalc = new Set<any>();
    private tilesForRedraw = new Set<any>();
    private needsFullRedraw = false;
    private pings: MinimapPingData[] = [];
    private units = new Set<BlipUnit>();
    private _onClick = new EventDispatcher<any>();
    private _onPress = new EventDispatcher<any>();
    private _onMouseOver = new EventDispatcher<any>();
    private _onMouseMove = new EventDispatcher<any>();
    private _onMouseOut = new EventDispatcher<any>();
    private shroud: any;
    private minimapModel: MinimapModel;
    private blipViewer: BlipViewer;
    private fitSize?: Size;
    private mesh?: THREE.Mesh;
    private texture?: THREE.Texture;
    private wrapperObj?: THREE.Object3D;
    private size?: Size;
    private frame?: CanvasLayer;
    private blips?: RadarBlips;
    private sweep?: RadarSweep;
    private viewMarks?: QuadPainter;
    private worldScene?: any;
    private mapTileIntersectHelper?: MapTileIntersectHelper;
    private minimapRenderer?: MinimapRenderer;
    private lastRedraw?: number;
    private lastPicture?: number;
    private stopWaiting?: () => void;
    private hasFailed = false;
    private revealStart?: number;
    private revealing = false;
    private lastPan?: Position;
    private lastViewport?: Rect;
    private lastZoom?: number;
    private lastRigVersion?: number;
    private queuedHoverUv?: {
        x: number;
        y: number;
    };
    private readonly origin = new THREE.Vector3();
    private readonly isUnitSelected = (unit: BlipUnit): boolean => !!this.game.unitSelection?.isSelected(unit);
    get onClick() {
        return this._onClick.asEvent();
    }
    /** A button goes down. */
    get onPress() {
        return this._onPress.asEvent();
    }
    get onMouseOver() {
        return this._onMouseOver.asEvent();
    }
    get onMouseMove() {
        return this._onMouseMove.asEvent();
    }
    get onMouseOut() {
        return this._onMouseOut.asEvent();
    }
    constructor(game: any, localPlayer: any, frameColor: number | string, radarRules: ExtendedRadarRules) {
        super(new THREE.Object3D());
        this.game = game;
        this.localPlayer = localPlayer;
        this.frameColor = typeof frameColor === "number" ? "#" + frameColor.toString(16).padStart(6, "0") : frameColor;
        this.radarRules = radarRules;
        this.shroud = this.findShroud();
        this.minimapModel = this.createModel();
        this.blipViewer = this.createBlipViewer();
    }
    get map() {
        return this.game.map;
    }
    private findShroud(): any {
        return this.localPlayer && this.game.mapShroudTrait.getPlayerShroud(this.localPlayer);
    }
    private createModel(): MinimapModel {
        return new MinimapModel(this.map.tiles, this.map.tileOccupation, this.shroud, this.localPlayer, this.game.alliances, this.game.rules.general.paradrop);
    }
    private createBlipViewer(): BlipViewer {
        return {
            player: this.localPlayer,
            alliances: this.game.alliances,
            shroud: this.shroud,
            paradropPlane: this.game.rules.general.paradrop.paradropPlane,
        };
    }
    private readonly handleTileUpdate = ({ tiles }: TileUpdateEvent): void => {
        for (const tile of tiles) {
            this.tilesForRecalc.add(tile);
            this.tilesForRedraw.add(tile);
        }
    };
    /** High ground beside a cut looks different too, now that there is a wall below it. */
    private readonly handleBreach = ({ cells }: TerrainBreachEvent): void => {
        this.handleTileUpdate({ tiles: cells.flatMap(({ tile }) => [tile, ...this.map.tiles.getAllNeighbourTiles(tile)]) });
    };
    private readonly handleShroudUpdate = (event: ShroudUpdateEvent, mapTileIntersectHelper: any): void => {
        if (event.type === "incremental") {
            event.coords?.forEach((coord) => {
                for (const tile of mapTileIntersectHelper.findTilesAtShroudCoords(coord, this.map.tiles)) {
                    this.tilesForRedraw.add(tile);
                }
            });
        }
        else {
            this.needsFullRedraw = true;
        }
    };
    private readonly handleObjectChange = (event: ObjectChangeEvent): void => {
        if (event.target.isSpawned) {
            this.updateObjectTiles(event.target);
        }
    };
    private readonly handleObjectDestroy = (event: ObjectChangeEvent): void => {
        if (event.target.isBuilding() && event.target.rules.leaveRubble) {
            this.updateObjectTiles(event.target);
        }
    };
    private updateObjectTiles(object: any): void {
        this.handleTileUpdate({ tiles: this.map.tileOccupation.calculateTilesForGameObject(object.tile, object) });
    }
    private readonly handleObjectSpawned = (object: any): void => {
        if (object.isTechno() && !object.isBuilding()) {
            this.units.add(object);
        }
    };
    private readonly handleObjectRemoved = (object: any): void => {
        this.units.delete(object);
    };
    /** From where the next wave of the dead comes, until it is there, and where the last ones are. */
    private readonly handleHorde = ({ news, places }: HordeEvent): void => {
        if (news === HordeNews.Near) {
            const { currentTick, hordeTrait: { phaseEnd } } = this.game, duration = Math.max(0, phaseEnd - currentTick) + WAVE_MARK_TICKS;
            places.forEach((tile) => this.mark(tile, WAVE_PING, duration));
        }
        else if (news === HordeNews.Few) {
            places.forEach((tile) => this.mark(tile, WAVE_PING, WAVE_MARK_TICKS));
        }
    };
    private readonly handleRadarEvent = (event: RadarEvent): void => {
        if (event.target === this.localPlayer) {
            this.ping(event.radarEventType, event.tile);
        }
    };
    /** Marks a place for a while. */
    ping(type: RadarEventType, tile: any): void {
        this.mark(tile, getPingStyle(type), this.radarRules.getEventVisibilityDuration(type));
    }
    private mark(tile: any, style: PingStyle, duration: number): void {
        if (!this.wrapperObj || this.hasFailed) {
            return;
        }
        const canvasPos = this.minimapRenderer!.dxyToCanvas(tile.dx, tile.dy);
        const x = Math.round(canvasPos.x);
        const y = Math.round(canvasPos.y);
        const ping = new MinimapPing(this.radarRules, style, { x: FRAME - x, y: FRAME - y, width: this.size!.width - 2 * FRAME, height: this.size!.height - 2 * FRAME });
        ping.setPosition(this.wrapperObj.position.x + x, this.wrapperObj.position.y + y);
        ping.setZIndex(1);
        this.pings.push({
            obj: ping,
            startTime: undefined,
            duration,
        });
    }
    setFitSize(size: Size): void {
        const oldFitSize = this.fitSize;
        this.fitSize = size;
        if (size.width !== oldFitSize?.width || size.height !== oldFitSize?.height) {
            this.forceRerender();
        }
    }
    forceRerender(): void {
        if (this.wrapperObj && this.fitSize) {
            this.get3DObject()!.remove(this.wrapperObj);
            this.destroyMesh();
            this.renderMinimap(this.fitSize);
        }
    }
    initWorld(worldScene: any): void {
        this.worldScene = worldScene;
        this.mapTileIntersectHelper = new MapTileIntersectHelper(this.map, worldScene);
    }
    changeLocalPlayer(localPlayer: any): void {
        this.localPlayer = localPlayer;
        this.shroud?.onChange.unsubscribe(this.handleShroudUpdate);
        this.shroud = this.findShroud();
        this.shroud?.onChange.subscribe(this.handleShroudUpdate);
        this.minimapModel = this.createModel();
        this.blipViewer = this.createBlipViewer();
        this.forceRerender();
    }
    /** The picture runs in behind the sweep line, for the moment when the radar comes online. */
    playReveal(): void {
        this.revealing = isUiMotionOn();
        this.revealStart = undefined;
    }
    create3DObject(): void {
        super.create3DObject();
        if (!this.mesh) {
            if (!this.fitSize) {
                throw new Error("setFitSize must be called before first render");
            }
            this.renderMinimap(this.fitSize);
            const { events } = this.game;
            const world = this.game.getWorld();
            world.getAllObjects().forEach(this.handleObjectSpawned);
            world.onObjectSpawned.subscribe(this.handleObjectSpawned);
            world.onObjectRemoved.subscribe(this.handleObjectRemoved);
            this.map.tileOccupation.onChange.subscribe(this.handleTileUpdate);
            this.shroud?.onChange.subscribe(this.handleShroudUpdate);
            this.disposables.add(() => {
                world.onObjectSpawned.unsubscribe(this.handleObjectSpawned);
                world.onObjectRemoved.unsubscribe(this.handleObjectRemoved);
                this.map.tileOccupation.onChange.unsubscribe(this.handleTileUpdate);
            }, events.subscribe(EventType.ObjectOwnerChange, this.handleObjectChange), events.subscribe(EventType.ObjectDisguiseChange, this.handleObjectChange), events.subscribe(EventType.ObjectDestroy, this.handleObjectDestroy), events.subscribe(EventType.RadarEvent, this.handleRadarEvent), events.subscribe(EventType.Horde, this.handleHorde), events.subscribe(EventType.TerrainBreach, this.handleBreach));
        }
    }
    private renderMinimap(fitSize: Size): void {
        const renderer = this.minimapRenderer = new MinimapRenderer(this.map, this.minimapModel, fitSize, ink[0], CANVAS_SCALE);
        this.minimapModel.computeAllColors();
        const canvas = renderer.renderFull();
        this.stopWaiting = onCanvasEmptied(canvas, () => this.forceRerender());
        const width = canvas.width / CANVAS_SCALE;
        const height = canvas.height / CANVAS_SCALE;
        const texture = this.createTexture(canvas);
        const mesh = this.createMesh(texture, width, height);
        const wrapperObj = new THREE.Object3D();
        wrapperObj.matrixAutoUpdate = false;
        wrapperObj.position.x = Math.floor((fitSize.width - width) / 2);
        wrapperObj.position.y = Math.floor((fitSize.height - height) / 2);
        wrapperObj.updateMatrix();
        wrapperObj.add(mesh);
        this.mesh = mesh;
        this.texture = texture;
        this.wrapperObj = wrapperObj;
        this.size = { width, height };
        this.createOverlays(width, height);
        this.get3DObject()!.add(wrapperObj);
        this.setupListeners(mesh);
        this.needsFullRedraw = false;
        this.tilesForRecalc.clear();
        this.tilesForRedraw.clear();
        this.lastViewport = undefined;
        this.lastRedraw = this.lastPicture = undefined;
    }
    /** Everything above the map picture, from the bottom up: blips, sweep line, view marks, frame. */
    private createOverlays(width: number, height: number): void {
        const theme = getActiveHudTheme();
        const origin = this.minimapRenderer!.canvasToDxy(0, 0);
        const scale = this.minimapRenderer!.dxyToCanvas(origin.x + 1, origin.y).x;
        this.blips = new RadarBlips(width, height, scale, origin.x, origin.y);
        this.sweep = new RadarSweep(width, height, theme);
        this.viewMarks = new QuadPainter(MARK_QUADS);
        this.viewMarks.setClip(FRAME, FRAME, width - 2 * FRAME, height - 2 * FRAME);
        this.frame = new CanvasLayer(width, height);
        strokeNotched(this.frame.ctx, 0, 0, width, height, FRAME, theme.accent[3]);
        drawBrackets(this.frame.ctx, 0, 0, width, height, 10, FRAME, this.frameColor);
        this.frame.commit();
        [this.blips.layer.mesh, this.sweep.layer.mesh, this.viewMarks.mesh, this.frame.mesh].forEach((mesh, index) => {
            mesh.position.z = -0.1 * (index + 1);
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            this.wrapperObj!.add(mesh);
        });
    }
    createTexture(canvas: HTMLCanvasElement): THREE.Texture {
        const texture = new THREE.Texture(canvas);
        texture.needsUpdate = true;
        texture.flipY = false;
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
    }
    createMesh(texture: THREE.Texture, width: number, height: number): THREE.Mesh {
        const geometry = SpriteUtils.createRectGeometry(width, height);
        SpriteUtils.addRectUvs(geometry, { x: 0, y: 0, width, height }, { width, height });
        geometry.translate(width / 2, height / 2, 0);
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        return mesh;
    }
    setupListeners(mesh: THREE.Mesh): void {
        const pointerEvents = (this as any).pointerEvents;
        if (!pointerEvents) {
            throw new Error("Must call setPointerEvents before rendering");
        }
        const passOn = (dispatcher: EventDispatcher<any>) => ({ button, isTouch, pointer, intersection }: PointerEvent): void => {
            const tile = this.computeIntersectionTile(intersection.uv);
            if (tile && (button === 0 || button === 2)) {
                dispatcher.dispatch(this, { tile, button, isTouch, pointer } satisfies MinimapClick);
            }
        };
        this.meshListeners.add(pointerEvents.addEventListener(mesh, "mousedown", passOn(this._onPress)), pointerEvents.addEventListener(mesh, "click", passOn(this._onClick)), pointerEvents.addEventListener(mesh, "mouseover", () => this._onMouseOver.dispatch(this)), pointerEvents.addEventListener(mesh, "mousemove", (event: PointerEvent) => this.queuedHoverUv = event.intersection.uv), pointerEvents.addEventListener(mesh, "mouseout", () => this._onMouseOut.dispatch(this)));
    }
    computeIntersectionTile(uv: {
        x: number;
        y: number;
    }): any {
        return this.canvasCoordsToTile(uv.x * this.size!.width, uv.y * this.size!.height);
    }
    /** Whether a point of the screen lies on the minimap. */
    covers(point: Position): boolean {
        const { x, y } = this.toMinimap(point);
        return !!this.size && x >= 0 && y >= 0 && x < this.size.width && y < this.size.height;
    }
    /** The place of the map below a point of the screen, or the one at the border next to it. */
    getClosestTile(point: Position): any {
        const { size } = this, { x, y } = this.toMinimap(point);
        return size && this.canvasCoordsToTile(clamp(x, FRAME, size.width - FRAME), clamp(y, FRAME, size.height - FRAME));
    }
    private toMinimap({ x, y }: Position): Position {
        this.wrapperObj?.getWorldPosition(this.origin);
        return { x: x - this.origin.x, y: y - this.origin.y };
    }
    canvasCoordsToTile(x: number, y: number): any {
        const coords = this.minimapRenderer!.canvasToDxy(x, y);
        coords.x = Math.round(coords.x);
        coords.y = Math.round(coords.y);
        return this.map.tiles.getByDisplayCoords(coords.x, coords.y + ((coords.x % 2) - (coords.y % 2)));
    }
    update(time: number): void {
        const interval = REDRAW_INTERVALS.get(getVisualQuality().profile.value.tier) ?? DEFAULT_REDRAW_INTERVAL;
        const isRedrawDue = this.lastRedraw === undefined || time - this.lastRedraw >= interval;
        if (isRedrawDue) {
            this.lastRedraw = time;
            if (this.needsFullRedraw || this.lastPicture === undefined || time - this.lastPicture >= PICTURE_INTERVAL) {
                this.lastPicture = time;
                this.redrawTiles();
            }
        }
        this.updateHover();
        if (this.hasFailed) {
            return;
        }
        try {
            super.update(time);
            this.updateMarks(time, isRedrawDue);
        }
        catch (error) {
            this.hasFailed = true;
            this.hideMarks();
            reportFailure("Radar marks", error);
        }
    }
    private updateHover(): void {
        if (this.queuedHoverUv) {
            const tile = this.computeIntersectionTile(this.queuedHoverUv);
            if (tile) {
                this._onMouseMove.dispatch(this, tile);
            }
            this.queuedHoverUv = undefined;
        }
    }
    /** Everything that lies on top of the map and moves. */
    private updateMarks(time: number, isRedrawDue: boolean): void {
        if (isRedrawDue) {
            this.blips!.update(this.units, this.blipViewer, this.isUnitSelected);
        }
        if (this.worldScene) {
            this.updateView();
        }
        this.updateSweep(time);
        this.updatePings(time);
    }
    /** The map stays usable without its marks. */
    private hideMarks(): void {
        const { width } = this.size!;
        cropRectGeometry(this.mesh!.geometry, width, 0, width);
        for (const mesh of [this.blips?.layer.mesh, this.sweep?.layer.mesh, this.viewMarks?.mesh]) {
            if (mesh) {
                mesh.visible = false;
            }
        }
        for (const { obj } of this.pings.splice(0)) {
            this.remove(obj);
            obj.destroy();
        }
    }
    private redrawTiles(): void {
        if (this.tilesForRecalc.size) {
            this.minimapModel.updateColors(Array.from(this.tilesForRecalc));
            this.tilesForRecalc.clear();
        }
        if (this.needsFullRedraw) {
            this.minimapRenderer!.renderFull();
        }
        else if (this.tilesForRedraw.size) {
            this.minimapRenderer!.renderIncremental(Array.from(this.tilesForRedraw));
        }
        else {
            return;
        }
        this.texture!.needsUpdate = true;
        this.needsFullRedraw = false;
        this.tilesForRedraw.clear();
    }
    private updateSweep(time: number): void {
        const { width } = this.size!;
        if (!this.revealing) {
            this.sweep!.update(time, isUiMotionOn());
            return;
        }
        this.revealStart ??= time;
        const progress = (time - this.revealStart) / REVEAL_DURATION;
        this.revealing = progress < 1;
        const edge = this.revealing ? REVEAL_CELL * Math.floor((progress * width) / REVEAL_CELL) : width;
        cropRectGeometry(this.mesh!.geometry, width, 0, edge);
        this.sweep!.show(this.revealing ? edge : -1);
        this.sweep!.rest(time);
        this.blips!.layer.mesh.visible = !this.revealing;
        this.viewMarks!.mesh.visible = !this.revealing;
    }
    private updatePings(time: number): void {
        const ticksPerMs = (GameSpeed.BASE_TICKS_PER_SECOND / 1000) * this.game.speed.value;
        for (let i = this.pings.length - 1; i >= 0; i--) {
            const ping = this.pings[i];
            if (ping.startTime === undefined) {
                ping.startTime = time;
                this.add(ping.obj);
            }
            else if (time - ping.startTime > ping.duration / ticksPerMs) {
                this.remove(ping.obj);
                ping.obj.destroy();
                this.pings.splice(i, 1);
            }
        }
    }
    private updateView(): void {
        const pan = this.worldScene.cameraPan.getPan();
        const viewport = this.worldScene.viewport;
        const zoom = this.worldScene.cameraZoom?.getZoom?.() ?? 1;
        const rig = this.worldScene.rig;
        if (geometry.pointEquals(pan, this.lastPan) &&
            this.lastRigVersion === rig?.version &&
            this.lastViewport &&
            geometry.rectEquals(viewport, this.lastViewport) &&
            this.lastZoom !== undefined &&
            Math.abs(zoom - this.lastZoom) <= 0.001) {
            return;
        }
        this.lastPan = pan;
        this.lastViewport = viewport;
        this.lastZoom = zoom;
        this.lastRigVersion = rig?.version;
        const origin = IsoCoords.worldToScreen(0, 0);
        if (rig && !rig.isClassic) {
            const across = viewport.width / (2 * zoom), down = viewport.height / (2 * zoom);
            this.paintTurnedViewMarks([[-across, -down], [across, -down], [across, down], [-across, down]].map(([x, y]) => {
                const way = rig.screenToPan(x, y);
                const tile = IsoCoords.screenToScreenTile(origin.x + pan.x + way.x, origin.y + pan.y + way.y);
                return this.minimapRenderer!.dxyToCanvas(tile.x, tile.y);
            }));
            return;
        }
        const left = origin.x + pan.x - viewport.width / (2 * zoom);
        const top = origin.y + pan.y - viewport.height / (2 * zoom);
        const topLeftTile = IsoCoords.screenToScreenTile(left, top);
        const bottomRightTile = IsoCoords.screenToScreenTile(left + viewport.width / zoom, top + viewport.height / zoom);
        const topLeft = this.minimapRenderer!.dxyToCanvas(topLeftTile.x, topLeftTile.y);
        const bottomRight = this.minimapRenderer!.dxyToCanvas(bottomRightTile.x, bottomRightTile.y);
        const x = Math.floor(topLeft.x);
        const y = Math.floor(topLeft.y);
        this.paintViewMarks(x, y, Math.round(bottomRight.x - topLeft.x), Math.round(bottomRight.y - topLeft.y));
    }
    /** Thin sides with strong corners, so the marks stay readable on any ground. */
    private paintViewMarks(x: number, y: number, width: number, height: number): void {
        const painter = this.viewMarks!;
        const theme = getActiveHudTheme();
        const arm = Math.max(4, Math.min(VIEW_ARM, Math.floor(Math.min(width, height) / 3)));
        painter.begin();
        painter.fillStyle = theme.digits[4];
        painter.fillRect(x + arm, y, width - 2 * arm, 1);
        painter.fillRect(x + arm, y + height - 1, width - 2 * arm, 1);
        painter.fillRect(x, y + arm, 1, height - 2 * arm);
        painter.fillRect(x + width - 1, y + arm, 1, height - 2 * arm);
        drawBrackets(painter, x - 1, y - 1, width + 2, height + 2, arm + 2, 4, ink[0]);
        drawBrackets(painter, x, y, width, height, arm, 2, theme.digits[0]);
        painter.end();
    }
    /** The same marks around a view that has been turned: a thin outline with strong corners, the near side brighter. */
    private paintTurnedViewMarks(corners: { x: number; y: number }[]): void {
        const painter = this.viewMarks!, { digits } = getActiveHudTheme();
        const dots: [number, number, string][] = [];
        corners.forEach((from, side) => {
            const to = corners[(side + 1) % 4];
            const steps = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))));
            const arm = Math.min(VIEW_ARM, Math.max(4, Math.floor(steps / 3)));
            for (let step = 0; step < steps; step++) {
                const x = Math.round(from.x + (to.x - from.x) * step / steps), y = Math.round(from.y + (to.y - from.y) * step / steps);
                const isCorner = step < arm || step >= steps - arm;
                dots.push([x, y, side === 2 || isCorner ? digits[0] : digits[4]]);
            }
        });
        painter.begin();
        painter.fillStyle = ink[0];
        dots.forEach(([x, y]) => painter.fillRect(x - 1, y - 1, 3, 3));
        for (const [x, y, color] of dots) {
            painter.fillStyle = color;
            painter.fillRect(x, y, 1, 1);
        }
        painter.end();
    }
    destroy(): void {
        super.destroy();
        this.destroyMesh();
        this.shroud?.onChange.unsubscribe(this.handleShroudUpdate);
        this.disposables.dispose();
    }
    private destroyMesh(): void {
        this.stopWaiting?.();
        this.meshListeners.dispose();
        this.meshListeners = new CompositeDisposable();
        if (this.mesh) {
            this.mesh.geometry.dispose();
            (this.mesh.material as THREE.Material).dispose();
        }
        this.texture?.dispose();
        this.blips?.dispose();
        this.sweep?.dispose();
        this.viewMarks?.dispose();
        this.frame?.dispose();
    }
}
