import type { Invitation } from '@/engine/renderable/entity/pip/Invitation';
import { findInvitation } from './findInvitation';
import { rectContainsPoint } from '@/util/geometry';
import { PointerType } from '@/engine/type/PointerType';
import { ActionFilter } from './DefaultActionHandler';
import { QueryType } from './UnitSelectionHandler';
import { isMacFirefox } from '@/util/userAgent';
import { WheelSteps } from './WheelSteps';
import { controlLessons, Lesson } from '@/gui/screen/game/ControlLessons';
import { getGraphicsHealth } from '@/engine/gfx/recovery/GraphicsHealth';
import type { ViewTurnHandler } from './ViewTurnHandler';
import type { ArmedOrder } from './ArmedOrder';
import type { PointerCaption } from './PointerCaption';
import type { MinimapClick } from '@/gui/screen/game/component/Minimap';
/** The wheel turns the zoom with and without it. Who holds it while the wheel turns does not mean the command it is bound to. */
const ZOOM_KEY = 'Tab';
/** Milliseconds. A shorter press without the wheel does what the key is bound to. */
const LONGEST_TAP = 400;
/** Pixels of the game. An empty frame up to this size is a click of somebody whose hand has slipped, a larger one means nothing. */
const LARGEST_SLIP = 24;
/** Milliseconds. The right button moves the view while it is held, but a short press is a click, even if the mouse was not quite still. */
const LONGEST_CLICK = 200;
/** Pixels. On the minimap a small way is already a long one. */
const LARGEST_MINIMAP_SLIP = 3;
export class WorldInteraction {
    private initialized = false;
    private enabled = true;
    private currentMode?: any;
    /** Waits for a left click. */
    private armedOrder?: ArmedOrder;
    /** What waited when the button went down. */
    private pressedOrder?: ArmedOrder;
    /** It has been used and only goes on waiting because Shift is held. */
    private isArmedForMore = false;
    /** Selected when the tool was taken up. */
    private unitsBeforeMode: any[] = [];
    private clearModeOnSelectionChange = false;
    private clickOrigin = { x: 0, y: 0 };
    private maybePan = false;
    private hasDragged = false;
    private mousePressed?: number;
    private queuedMouseMoveEvent?: any;
    private isMinimapHover = false;
    private minimapHoverTile?: any;
    /** Whether the button that is down went down on the minimap. */
    private isMinimapPressed = false;
    /** The view has already gone where this press is. */
    private hasLooked = false;
    private lastSelectionHash?: number;
    private invitingOverlay?: { setInvitation(invitation?: Invitation): void };
    private lastDefaultActionUpdate?: number;
    private lastFrameTime?: number;
    private lastMouseDownEvent?: any;
    private lastDefaultModeClickDetails?: any;
    private lastKeyboardEvent?: KeyboardEvent;
    /** The press on the battlefield belongs to fingers that zoom, and its end does nothing. */
    private isLetGo = false;
    private lastKeyMods?: KeyboardEvent;
    private hasFaultyCtrlLeftClick = false;
    private readonly wheelSteps = new WheelSteps();
    private zoomKeyPress?: { time: number; isUsed: boolean };
    public chatTypingHandler?: any;
    /** Tells for a point of the screen whether something of the interface keeps the pointer away from the battlefield. */
    public isCovered: (point: { x: number; y: number }) => boolean = () => false;
    constructor(private readonly worldScene: any, private readonly pointer: any, private readonly pointerEvents: any, private readonly cameraPanHandler: any, private readonly mapScrollHandler: any, private readonly mapHoverHandler: any, private readonly tooltipHandler: any, public readonly entityIntersectHelper: any, public readonly unitSelectionHandler: any, public readonly defaultActionHandler: any, public readonly keyboardHandler: any, public readonly arrowScrollHandler: any, public readonly customScrollHandler: any, public readonly minimapHandler: any, private readonly cameraZoom: any, private readonly document: Document, private readonly renderer: any, public readonly targetLines: any, private readonly rightClickMove: any, private readonly rightClickScroll: any, private readonly battleControlApi: any, private readonly viewTurnHandler: ViewTurnHandler, private readonly pointerCaption: PointerCaption) { }
    init(): void {
        if (this.initialized) {
            return;
        }
        this.setupHandlers();
        this.worldScene.add(this.targetLines);
        this.initialized = true;
        this.hasFaultyCtrlLeftClick = isMacFirefox();
        this.battleControlApi?._setWorldInteraction(this);
        this.battleControlApi?._notifyToggle(true);
    }
    setShroud(shroud: any): void {
        this.mapHoverHandler.setShroud(shroud);
        this.minimapHandler.setShroud(shroud);
    }
    private setupHandlers(): void {
        this.pointerEvents.addEventListener('canvas', 'mousemove', this.handleMouseMove);
        this.pointerEvents.addEventListener('canvas', 'mousedown', this.handleMouseDown);
        this.pointerEvents.addEventListener('canvas', 'mouseup', this.handleMouseUp);
        this.pointerEvents.addEventListener('canvas', 'wheel', this.handleWheel);
        this.pointerEvents.letGo = this.letGo;
        this.document.addEventListener('keydown', this.handleKeyDown);
        this.document.addEventListener('keyup', this.handleKeyUp);
        this.document.defaultView?.addEventListener('blur', this.releaseAll);
        this.document.defaultView?.addEventListener('mouseup', this.handleWindowMouseUp);
        if (this.document.defaultView) {
            this.viewTurnHandler.init(this.document.defaultView);
        }
        this.mapHoverHandler.onHoverChange.subscribe(this.handleMapHoverChange);
        this.renderer.onFrame.subscribe(this.handleFrame);
        this.unitSelectionHandler.onUserSelectionChange.subscribe(this.handleSelectionChange);
        this.minimapHandler.minimap.onPress.subscribe(this.handleMinimapPress);
        this.minimapHandler.minimap.onClick.subscribe(this.handleMinimapClick);
        this.minimapHandler.minimap.onMouseOver.subscribe(this.handleMinimapMouseOver);
        this.minimapHandler.minimap.onMouseMove.subscribe(this.handleMinimapMouseMove);
        this.minimapHandler.minimap.onMouseOut.subscribe(this.handleMinimapMouseOut);
        this.tooltipHandler.init();
    }
    private teardownHandlers(): void {
        this.pointerEvents.removeEventListener('canvas', 'mousemove', this.handleMouseMove);
        this.pointerEvents.removeEventListener('canvas', 'mousedown', this.handleMouseDown);
        this.pointerEvents.removeEventListener('canvas', 'mouseup', this.handleMouseUp);
        this.pointerEvents.removeEventListener('canvas', 'wheel', this.handleWheel);
        this.pointerEvents.letGo = undefined;
        this.document.removeEventListener('keydown', this.handleKeyDown);
        this.document.removeEventListener('keyup', this.handleKeyUp);
        this.document.defaultView?.removeEventListener('blur', this.releaseAll);
        this.document.defaultView?.removeEventListener('mouseup', this.handleWindowMouseUp);
        this.viewTurnHandler.dispose();
        this.zoomKeyPress = undefined;
        this.mapHoverHandler.onHoverChange.unsubscribe(this.handleMapHoverChange);
        this.renderer.onFrame.unsubscribe(this.handleFrame);
        this.unitSelectionHandler.onUserSelectionChange.unsubscribe(this.handleSelectionChange);
        this.unitSelectionHandler.cancelBoxSelect();
        this.minimapHandler.minimap.onPress.unsubscribe(this.handleMinimapPress);
        this.minimapHandler.minimap.onClick.unsubscribe(this.handleMinimapClick);
        this.minimapHandler.minimap.onMouseOver.unsubscribe(this.handleMinimapMouseOver);
        this.minimapHandler.minimap.onMouseMove.unsubscribe(this.handleMinimapMouseMove);
        this.minimapHandler.minimap.onMouseOut.unsubscribe(this.handleMinimapMouseOut);
        // Nobody tells when the pointer leaves it meanwhile.
        this.leaveMinimap();
        this.tooltipHandler.dispose();
        this.mapScrollHandler.cancel();
        this.arrowScrollHandler.cancel();
        this.customScrollHandler.cancel();
    }
    dispose(): void {
        if (this.initialized && this.enabled) {
            this.teardownHandlers();
            this.pointer.setPointerType(PointerType.Default);
            this.battleControlApi?._setWorldInteraction(undefined);
            this.battleControlApi?._notifyToggle(false);
        }
        this.currentMode?.dispose?.();
        this.pointerCaption.dispose();
        this.minimapHandler.dispose();
        this.mapScrollHandler.dispose();
        this.cameraPanHandler.dispose();
        this.mapHoverHandler.dispose();
        this.unitSelectionHandler.dispose();
        this.chatTypingHandler?.dispose?.();
        this.keyboardHandler.dispose();
        this.worldScene.remove(this.targetLines);
        this.targetLines.dispose?.();
        this.tooltipHandler.dispose();
    }
    setEnabled(enabled: boolean): void {
        if (this.enabled === enabled) {
            return;
        }
        this.enabled = enabled;
        if (enabled) {
            this.setupHandlers();
        }
        else {
            this.teardownHandlers();
            this.armOrder(undefined);
            this.cancelMouseUp();
            this.cancelKeyUp();
            this.keyboardHandler.releaseAll();
            this.pointer.setPointerType(PointerType.Default);
            this.invite();
            this.chatTypingHandler?.endTyping?.();
        }
        this.battleControlApi?._setWorldInteraction(enabled ? this : undefined);
        this.battleControlApi?._notifyToggle(enabled);
    }
    isEnabled(): boolean {
        return this.enabled;
    }
    /**
     * @param order What the next left click orders, undefined for the usual things
     * @returns False if nobody is there to do it
     */
    armOrder(order: ArmedOrder | undefined): boolean {
        if (order && this.currentMode) {
            this.setMode(undefined);
        }
        const isPossible = !order || this.hasOwnUnits(this.unitSelectionHandler.getSelectedUnits());
        if (isPossible) {
            this.isArmedForMore = false;
        }
        if (isPossible && order !== this.armedOrder) {
            this.armedOrder = order;
            this.pointerCaption.show(order?.caption);
            this.applyKeyModifiers(this.lastKeyMods);
        }
        return isPossible;
    }
    getArmedOrder(): ArmedOrder | undefined {
        return this.armedOrder;
    }
    /**
     * Takes back whatever waits for a click, an order or a tool.
     * @returns False if there was nothing
     */
    cancelAim(): boolean {
        if (!this.armedOrder && !this.currentMode) {
            return false;
        }
        this.armOrder(undefined);
        this.setMode(undefined);
        return true;
    }
    private get isDraggingView(): boolean {
        return this.viewTurnHandler.isTurning || (this.hasDragged && (this.maybePan || this.isMinimapPressed));
    }
    private hasOwnUnits(selection: any[]): boolean {
        return selection.some((unit) => unit.isUnit?.() && unit.owner === this.unitSelectionHandler.player);
    }
    setMode(mode: any): void {
        if (mode && !this.currentMode) {
            this.unitsBeforeMode = this.unitSelectionHandler.getSelectedUnits();
        }
        if (this.currentMode !== mode) {
            this.currentMode?.cancel?.();
            this.pointer.setPointerType(PointerType.Default);
        }
        if (!mode) {
            this.endMode();
            return;
        }
        this.currentMode = mode;
        if (mode) {
            this.invite();
        }
        this.clearModeOnSelectionChange = false;
        this.armOrder(undefined);
        this.unitSelectionHandler.cancelBoxSelect();
        this.unitSelectionHandler.deselectAll();
        this.clearModeOnSelectionChange = true;
        mode.enter();
        this.hoverMap(this.pointer.getPosition(), true);
        const hover = this.getCurrentHover();
        if (hover) {
            mode.hover(hover, this.isMinimapHover);
        }
    }
    getMode(): any {
        return this.currentMode;
    }
    /** The tool is put away, and the player has the same units in hand as before. */
    private endMode(): void {
        const units = this.unitsBeforeMode;
        this.currentMode = undefined;
        this.unitsBeforeMode = [];
        this.clearModeOnSelectionChange = false;
        // A selected yard would pack up with the next click.
        const isStillThere = (unit: any): boolean => unit.isUnit?.() && unit.isSpawned && !unit.isDestroyed && !unit.isCrashing && !unit.isDisposed && unit.owner === this.unitSelectionHandler.player;
        if (units.some(isStillThere)) {
            this.unitSelectionHandler.selectQuietly(units.filter(isStillThere));
        }
    }
    getLastKeyModifiers(): KeyboardEvent | undefined {
        return this.lastKeyMods;
    }
    registerKeyCommand(type: string, command: any): this {
        this.keyboardHandler.registerCommand(type, command);
        return this;
    }
    unregisterKeyCommand(type: string): this {
        this.keyboardHandler.unregisterCommand(type);
        return this;
    }
    applyKeyModifiers(modifiers: any): void {
        this.lastKeyMods = modifiers;
        if (!this.currentMode && !this.isDraggingView && !this.mapScrollHandler.isScrolling()) {
            this.updateDefaultAction(this.getCurrentHover(), this.unitSelectionHandler.getSelectedUnits(), modifiers);
        }
    }
    private updateDefaultAction(hover: any, selection: any[], keyboardEvent: any): void {
        const scrolling = this.mapScrollHandler.isScrolling();
        if (this.armedOrder && !this.hasOwnUnits(selection)) {
            this.armedOrder = undefined;
            this.pointerCaption.show(undefined);
        }
        if (hover) {
            this.defaultActionHandler.update(hover, selection, this.isRightClickMove(), this.armedOrder?.keys ?? keyboardEvent, this.isMinimapHover);
            if (!scrolling) {
                const pointerType = this.defaultActionHandler.getPointerType(this.isMinimapHover);
                this.pointer.setPointerType(pointerType);
                this.invite(this.isMinimapHover ? undefined : hover.entity, pointerType);
            }
        }
        else if (!scrolling) {
            this.pointer.setPointerType(this.isMinimapHover ? PointerType.Mini : PointerType.Default);
            this.invite();
        }
        this.lastDefaultActionUpdate = this.lastFrameTime;
    }
    /** Marks what the selected units can go into, as long as the pointer rests on it. */
    private invite(entity?: any, pointerType = PointerType.Default): void {
        const overlay = entity?.pipOverlay;
        if (overlay !== this.invitingOverlay) {
            this.invitingOverlay?.setInvitation(undefined);
            this.invitingOverlay = overlay;
        }
        overlay?.setInvitation(findInvitation(pointerType, this.defaultActionHandler.getOrderType(), entity.gameObject));
    }
    private readonly handleSelectionChange = (): void => {
        if (this.clearModeOnSelectionChange) {
            // The player has chosen others.
            this.unitsBeforeMode = [];
            this.setMode(undefined);
        }
        this.armOrder(undefined);
    };
    private readonly handleKeyDown = (event: KeyboardEvent): void => {
        if (getGraphicsHealth().isBroken) {
            // Nobody can see what a command does now, and the browser needs its own keys, like F5.
            return;
        }
        this.handleKeyModifierChange(event);
        if (event.key === ZOOM_KEY && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            // The browser would move the focus away from the battlefield.
            event.preventDefault();
            this.zoomKeyPress ??= { time: event.timeStamp, isUsed: false };
        }
        else {
            this.keyboardHandler.handleKeyDown(event);
        }
        this.arrowScrollHandler.handleKeyDown(event);
        this.chatTypingHandler?.handleKeyDown?.(event);
    };
    private readonly handleKeyUp = (event: KeyboardEvent): void => {
        this.handleKeyModifierChange(event);
        const press = event.key === ZOOM_KEY ? this.zoomKeyPress : undefined;
        if (press) {
            this.zoomKeyPress = undefined;
            if (!press.isUsed && event.timeStamp - press.time < LONGEST_TAP) {
                // Its command had to wait until it was clear that the wheel stays still.
                this.keyboardHandler.handleKeyDown(event);
            }
        }
        this.keyboardHandler.handleKeyUp(event);
        this.arrowScrollHandler.handleKeyUp(event);
        this.chatTypingHandler?.handleKeyUp?.(event);
        this.tooltipHandler.reset();
    };
    /** When the window loses the focus: the browser does not tell that a key or a button was released meanwhile. */
    private readonly releaseAll = (): void => {
        this.zoomKeyPress = undefined;
        this.arrowScrollHandler.cancel();
        this.cancelMouseUp();
        this.keyboardHandler.releaseAll();
        if (this.isArmedForMore) {
            this.armOrder(undefined);
        }
        this.applyKeyModifiers(undefined);
    };
    private handleKeyModifierChange(event: KeyboardEvent): void {
        const previous = this.lastKeyMods;
        this.lastKeyMods = event;
        this.lastKeyboardEvent = event;
        if (this.isArmedForMore && !event.shiftKey) {
            this.armOrder(undefined);
        }
        if (this.currentMode ||
            this.isDraggingView ||
            this.mapScrollHandler.isScrolling() ||
            event.repeat ||
            (event.shiftKey === previous?.shiftKey && event.ctrlKey === previous?.ctrlKey && event.altKey === previous?.altKey)) {
            return;
        }
        this.updateDefaultAction(this.getCurrentHover(), this.unitSelectionHandler.getSelectedUnits(), event);
    }
    private readonly handleMapHoverChange = (hover: any): void => {
        this.currentMode?.hover?.(hover, this.isMinimapHover);
        if (!this.isMinimapHover && !this.currentMode) {
            this.updateDefaultAction(hover, this.unitSelectionHandler.getSelectedUnits(), this.lastKeyMods);
        }
    };
    private readonly handleMouseMove = (event: any): void => {
        this.queuedMouseMoveEvent = event;
    };
    private readonly handleFrame = (time: number): void => {
        this.lastFrameTime = time;
        this.pointerCaption.follow();
        this.targetLines.showRoutes(!this.currentMode && !!this.lastKeyMods?.shiftKey);
        let shouldRefreshDefaultAction = false;
        const selectionHash = this.unitSelectionHandler.getHash();
        if (selectionHash !== this.lastSelectionHash && !this.currentMode && !this.isDraggingView) {
            this.lastSelectionHash = selectionHash;
            shouldRefreshDefaultAction = true;
        }
        if (this.queuedMouseMoveEvent) {
            const event = this.queuedMouseMoveEvent;
            this.queuedMouseMoveEvent = undefined;
            this.processMouseMove(event);
        }
        if ((this.lastDefaultActionUpdate === undefined || time - this.lastDefaultActionUpdate >= 1000 / 15) &&
            !this.currentMode &&
            !this.mapScrollHandler.isScrolling() &&
            !this.isDraggingView) {
            shouldRefreshDefaultAction = true;
        }
        if (shouldRefreshDefaultAction) {
            this.updateDefaultAction(this.getCurrentHover(), this.unitSelectionHandler.getSelectedUnits(), this.lastKeyMods);
        }
    };
    /** Whoever draws a frame or drags something to its place already goes on with that. */
    private readonly letGo = (pointer: { x: number; y: number }): boolean => {
        const isFree = this.mousePressed !== undefined && !this.isMinimapPressed && (this.maybePan || !this.hasDragged && this.isClickRange(pointer));
        this.isLetGo ||= isFree;
        return isFree;
    };
    private readonly handleMouseDown = (event: any): void => {
        if (!rectContainsPoint(this.worldScene.viewport, event.pointer) || this.mousePressed !== undefined || this.isCovered(event.pointer)) {
            return;
        }
        if (this.hasFaultyCtrlLeftClick && event.ctrlKey && event.button === 2) {
            event.button = 0;
        }
        this.mapScrollHandler.cancel();
        this.pointerEvents.intersectionsEnabled = false;
        this.pressedOrder = this.armedOrder;
        this.clickOrigin = event.pointer;
        this.mousePressed = event.button;
        this.lastMouseDownEvent = event;
        this.hasDragged = this.isLetGo = false;
        const mayTurn = event.button === 2 && !event.isTouch && this.viewTurnHandler.canTurn;
        if (mayTurn) {
            this.viewTurnHandler.begin(event.timeStamp);
        }
        else if ((event.button === 2 && this.isRightClickPanAllowed()) || event.button === 1) {
            this.maybePan = true;
            this.cameraPanHandler.start(event.pointer);
        }
        if (event.button === 2) {
            // Fingers may be about to zoom. If they only tap, their end takes the selection away.
            if (!event.isTouch && !mayTurn && !this.isRightClickPanAllowed() && !this.isRightClickMove() && !this.armedOrder) {
                this.unitSelectionHandler.deselectAll();
            }
            this.chatTypingHandler?.endTyping?.();
        }
    };
    private readonly handleMouseUp = (event: any): void => {
        if (this.hasFaultyCtrlLeftClick && event.ctrlKey && event.button === 2) {
            event.button = 0;
        }
        if (this.mousePressed !== event.button) {
            return;
        }
        if (this.isMinimapPressed) {
            this.releaseMinimap(event);
            return;
        }
        if (event.isTouch && this.lastKeyMods && this.lastKeyMods !== this.lastKeyboardEvent) {
            event.ctrlKey = this.lastKeyMods.ctrlKey;
            event.shiftKey = this.lastKeyMods.shiftKey;
            event.altKey = this.lastKeyMods.altKey;
        }
        this.pointerEvents.intersectionsEnabled = true;
        this.mousePressed = undefined;
        this.resumeScroll(event);
        const wasPanning = this.maybePan;
        this.maybePan = false;
        if (wasPanning) {
            this.cameraPanHandler.finish();
        }
        if (this.isLetGo) {
            this.isLetGo = false;
            return;
        }
        const isSlip = this.isClickRange(event.pointer, LARGEST_SLIP);
        const isShortPress = event.button === 2 && isSlip && event.timeStamp - this.lastMouseDownEvent.timeStamp < LONGEST_CLICK;
        const wasTurning = event.button === 2 && this.viewTurnHandler.finish();
        if (wasTurning || (wasPanning && this.hasDragged && !isShortPress)) {
            this.mapHoverHandler.update(event.pointer, true);
            this.currentMode?.hover?.(this.getCurrentHover(), this.isMinimapHover);
            return;
        }
        if (event.button === 1) {
            if (!event.isTouch && this.isClickRange(event.pointer)) {
                this.viewTurnHandler.reset();
            }
            return;
        }
        if (this.currentMode) {
            if (event.button === 0) {
                this.mapHoverHandler.update(event.pointer, true);
                if (this.currentMode.execute(this.getCurrentHover(), this.isMinimapHover) !== false) {
                    this.endMode();
                }
            }
            else if (event.button === 2 && (isShortPress || this.isClick(event))) {
                this.setMode(undefined);
            }
            return;
        }
        if (this.pressedOrder) {
            if (event.button === 0) {
                // The hand may already be on its way to the next place.
                this.mapHoverHandler.update(this.clickOrigin, true);
                this.executeArmedOrder(this.mapHoverHandler.getCurrentHover(), false, event.shiftKey);
            }
            else if (event.button === 2 && (isShortPress || this.isClick(event))) {
                this.armOrder(undefined);
            }
            return;
        }
        let boxSelectionHandled = false;
        if (event.button === 0 && this.hasDragged) {
            boxSelectionHandled = this.unitSelectionHandler.finishBoxSelect(event.pointer, !event.shiftKey);
            if (!boxSelectionHandled) {
                if (!isSlip) {
                    // Nothing was in the frame, so nothing happens. As a click it would send the army away.
                    return;
                }
                this.mapHoverHandler.update(event.pointer, true);
            }
        }
        if (event.button !== 0 && event.button !== 2) {
            return;
        }
        const rightClickMove = this.isRightClickMove();
        const executeDefaultClick = event.button === (rightClickMove ? 2 : 0);
        const isClick = event.button === 0 ? isSlip : isShortPress || this.isClick(event);
        let isDoubleSameClick = false;
        const isTouchLongPress = isClick && event.isTouch && event.timeStamp - this.lastMouseDownEvent.timeStamp >= 500;
        if (isClick) {
            this.mapHoverHandler.update(event.pointer, true);
        }
        const hover = this.mapHoverHandler.getCurrentHover();
        if (isClick) {
            const lastClick = this.lastDefaultModeClickDetails;
            const currentClick = {
                mouseUpEvent: event,
                hoverObject: hover?.gameObject,
                selectionHash: this.unitSelectionHandler.getHash(),
                time: Date.now(),
            };
            if (lastClick) {
                isDoubleSameClick =
                    currentClick.mouseUpEvent.button === lastClick.mouseUpEvent.button &&
                        currentClick.hoverObject === lastClick.hoverObject &&
                        currentClick.selectionHash === lastClick.selectionHash &&
                        currentClick.time - lastClick.time < 500;
            }
            this.lastDefaultModeClickDetails = isDoubleSameClick ? undefined : currentClick;
        }
        if (isDoubleSameClick && event.button === 0 && this.selectSameKind(hover?.gameObject, event)) {
            return;
        }
        if (!executeDefaultClick && (!rightClickMove || !event.shiftKey || event.ctrlKey) && (!rightClickMove || !isDoubleSameClick)) {
            if (!isClick) {
                return;
            }
            this.unitSelectionHandler.deselectAll();
        }
        if (!boxSelectionHandled && (executeDefaultClick || event.button === 0)) {
            this.handleDefaultClickAction(rightClickMove, executeDefaultClick, isDoubleSameClick, isTouchLongPress, event, hover);
            if (this.lastDefaultModeClickDetails) {
                this.lastDefaultModeClickDetails.selectionHash = this.unitSelectionHandler.getHash();
            }
        }
    };
    /** A long turn can end outside of the battlefield, where the canvas does not hear of it. */
    private readonly handleWindowMouseUp = ({ button }: MouseEvent): void => {
        if (button === 2 && this.viewTurnHandler.isTurning) {
            this.viewTurnHandler.release();
            this.pointerEvents.intersectionsEnabled = true;
            this.mousePressed = undefined;
            this.arrowScrollHandler.resume();
        }
    };
    private readonly handleWheel = (event: any): void => {
        const { viewport } = this.worldScene;
        if (rectContainsPoint(viewport, event.pointer)) {
            if (this.zoomKeyPress) {
                this.zoomKeyPress.isUsed = true;
            }
            this.isLetGo ||= !!event.isTouch && this.mousePressed !== undefined;
            controlLessons.learn(Lesson.Zoom);
            this.wheelSteps.turn(this.cameraZoom, event, {
                x: event.pointer.x - viewport.x - viewport.width / 2,
                y: event.pointer.y - viewport.y - viewport.height / 2,
            });
        }
    };
    private readonly handleMinimapPress = ({ tile, button, isTouch, pointer }: MinimapClick): void => {
        if (this.mousePressed !== undefined) {
            return;
        }
        this.mapScrollHandler.cancel();
        this.pointerEvents.intersectionsEnabled = false;
        this.mousePressed = button;
        this.isMinimapPressed = true;
        this.clickOrigin = pointer;
        this.hasDragged = false;
        this.hasLooked = !this.isMinimapCommand(button, isTouch);
        if (this.hasLooked) {
            this.minimapHandler.panToTile(tile);
        }
    };
    /** Every press stops the view. Whatever has moved it before goes on after that: an edge below the pointer, or a key. */
    private resumeScroll({ pointer, isTouch }: any): void {
        if (!isTouch) {
            this.mapScrollHandler.update(pointer);
        }
        this.arrowScrollHandler.resume();
    }
    private releaseMinimap(event: any): void {
        const { pointer, isTouch } = event;
        this.pointerEvents.intersectionsEnabled = true;
        this.mousePressed = undefined;
        this.isMinimapPressed = false;
        this.resumeScroll(event);
        if (isTouch || !this.minimapHandler.minimap.covers(pointer)) {
            this.leaveMinimap();
            this.mapHoverHandler.update(pointer, true);
        }
    }
    private leaveMinimap(): void {
        this.isMinimapHover = false;
        this.minimapHoverTile = undefined;
    }
    private readonly handleMinimapClick = ({ tile, button, isTouch }: MinimapClick): void => {
        if (!this.hasDragged && !this.hasLooked) {
            this.executeMinimapClickCommand(tile, button, isTouch);
        }
    };
    private readonly handleMinimapMouseOver = (): void => {
        this.isMinimapHover = true;
    };
    private readonly handleMinimapMouseMove = (tile: any): void => {
        if (this.isMinimapPressed) {
            return;
        }
        this.isMinimapHover = true;
        this.minimapHoverTile = tile;
        const hover = this.minimapHandler.getHover(tile);
        if (this.currentMode) {
            this.currentMode.hover(hover, true);
        }
        else {
            this.updateDefaultAction(hover, this.unitSelectionHandler.getSelectedUnits(), this.lastKeyMods);
        }
    };
    private readonly handleMinimapMouseOut = (): void => {
        this.pointer.setPointerType(PointerType.Default);
        this.leaveMinimap();
    };
    private processMouseMove(event: any): void {
        if (this.isMinimapPressed) {
            this.hasDragged ||= !this.isClickRange(event.pointer, LARGEST_MINIMAP_SLIP);
            if (this.hasDragged) {
                this.pointer.setPointerType(PointerType.Mini);
                this.minimapHandler.follow(event.pointer);
                controlLessons.learn(Lesson.Minimap);
            }
            return;
        }
        if (this.viewTurnHandler.isHeld || this.isLetGo && !this.maybePan) {
            return;
        }
        const scrolling = this.mapScrollHandler.isScrolling();
        if (this.mousePressed === undefined) {
            if (!event.isTouch) {
                this.mapScrollHandler.update(event.pointer);
            }
        }
        else if (!this.hasDragged && !this.isClickRange(event.pointer)) {
            this.hasDragged = true;
            if (!this.currentMode && !this.pressedOrder && this.mousePressed === 0) {
                this.unitSelectionHandler.startBoxSelect(this.clickOrigin);
            }
        }
        if (this.currentMode &&
            !this.mapScrollHandler.isScrolling() &&
            !(this.maybePan && this.hasDragged)) {
            if (!this.isMinimapHover && scrolling) {
                this.pointer.setPointerType(PointerType.Default);
            }
            this.hoverMap(event.pointer);
            this.currentMode.hover(this.getCurrentHover(), this.isMinimapHover);
        }
        if (this.mousePressed === undefined) {
            if (!this.mapScrollHandler.isScrolling()) {
                this.hoverMap(event.pointer);
                if (!this.currentMode) {
                    this.updateDefaultAction(this.getCurrentHover(), this.unitSelectionHandler.getSelectedUnits(), event);
                }
            }
            return;
        }
        if (!this.hasDragged ||
            (((this.currentMode || (this.isRightClickMove() && this.mousePressed === 2)) && !this.maybePan))) {
            this.mapHoverHandler.update(event.pointer);
        }
        else {
            this.mapHoverHandler.finish();
        }
        if (!this.hasDragged) {
            return;
        }
        if (this.maybePan) {
            this.cameraPanHandler.update(event.pointer, event.isTouch);
            return;
        }
        if (!this.currentMode && !this.pressedOrder && !(this.isRightClickMove() && this.mousePressed === 2)) {
            this.pointer.setPointerType(PointerType.Default);
            this.unitSelectionHandler.updateBoxSelect(event.pointer);
        }
    }
    /** A press that began on the battlefield goes on below the interface, everything else ends there. */
    private hoverMap(point: { x: number; y: number }, immediate = false): void {
        if (this.mousePressed === undefined && this.isCovered(point)) {
            this.mapHoverHandler.finish();
        }
        else {
            this.mapHoverHandler.update(point, immediate);
        }
    }
    /**
     * The second click selects all units of a kind on the screen, with Shift in addition to the others.
     * @returns False if there is only this one. Then the click does what it always does, like unfolding the base.
     */
    private selectSameKind(gameObject: any, { shiftKey, ctrlKey, altKey }: any): boolean {
        const { unitSelectionHandler } = this;
        if (ctrlKey || altKey || !gameObject?.isUnit?.() || gameObject.owner !== unitSelectionHandler.player) {
            return false;
        }
        const units = unitSelectionHandler.getSameOnScreen(gameObject);
        if (units.length < 2) {
            return false;
        }
        unitSelectionHandler.selectMultipleUnits(units, { queryType: QueryType.OnScreen }, !shiftKey);
        controlLessons.learn(Lesson.SameKind);
        return true;
    }
    private handleDefaultClickAction(rightClickMove: boolean, executeDefaultClick: boolean, allowTypeSelect: boolean, touchForceAttack: boolean, event: any, hover: any): void {
        if (!hover) {
            return;
        }
        const selection = this.unitSelectionHandler.getSelectedUnits();
        const filter = rightClickMove
            ? executeDefaultClick
                ? ActionFilter.NoSelect
                : ActionFilter.SelectOnly
            : ActionFilter.All;
        this.defaultActionHandler.execute(hover, selection, filter, rightClickMove && !executeDefaultClick, allowTypeSelect, touchForceAttack ? { ...event, ctrlKey: true } : event);
    }
    private cancelMouseUp(): void {
        if (this.mousePressed === undefined) {
            return;
        }
        this.pointerEvents.intersectionsEnabled = true;
        this.viewTurnHandler.release();
        this.mousePressed = undefined;
        this.isMinimapPressed = this.isLetGo = false;
        if (this.maybePan) {
            this.maybePan = false;
            this.cameraPanHandler.finish();
        }
        if (this.currentMode) {
            this.setMode(undefined);
        }
        this.unitSelectionHandler.cancelBoxSelect();
    }
    private cancelKeyUp(): void {
        if (this.lastKeyboardEvent?.type !== 'keydown') {
            return;
        }
        const synthetic = new KeyboardEvent('keyup', {
            key: this.lastKeyboardEvent.key,
            keyCode: this.lastKeyboardEvent.keyCode,
            ctrlKey: this.lastKeyboardEvent.ctrlKey,
            altKey: this.lastKeyboardEvent.altKey,
            shiftKey: this.lastKeyboardEvent.shiftKey,
            metaKey: this.lastKeyboardEvent.metaKey,
        });
        this.handleKeyUp(synthetic);
    }
    /** A press of the right button that has not turned the view is a click, even if the hand slipped. */
    private isClick({ button, isTouch, pointer }: any): boolean {
        return this.isClickRange(pointer) || (button === 2 && !isTouch && this.viewTurnHandler.canTurn);
    }
    private isClickRange(pointer: {
        x: number;
        y: number;
    }, range = 7): boolean {
        return Math.abs(pointer.x - this.clickOrigin.x) <= range && Math.abs(pointer.y - this.clickOrigin.y) <= range;
    }
    private isRightClickPanAllowed(): boolean {
        return this.rightClickScroll.value;
    }
    private isRightClickMove(): boolean {
        return this.rightClickMove.value;
    }
    /** @param isQueued With Shift, which also lets the order wait for one more place */
    private executeArmedOrder(hover: any, isMinimap: boolean, isQueued: boolean): void {
        const { armedOrder } = this;
        if (armedOrder && hover) {
            this.defaultActionHandler.execute(hover, this.unitSelectionHandler.getSelectedUnits(), ActionFilter.NoSelect, false, false, { ...armedOrder.keys, isQueued }, isMinimap);
            if (isQueued) {
                this.isArmedForMore = true;
            }
            else {
                this.armOrder(undefined);
            }
        }
    }
    /** Whether a click on the minimap means more than to look there. A finger only looks, unless an order waits for it. */
    private isMinimapCommand(button: number, isTouch: boolean): boolean {
        if (this.armedOrder) {
            return true;
        }
        if (this.currentMode) {
            return !isTouch;
        }
        return (isTouch || button === 2) === this.isRightClickMove() && this.unitSelectionHandler.getSelectedUnits().some((unit: any) => unit.owner === this.unitSelectionHandler.player);
    }
    private executeMinimapClickCommand(tile: any, button: number, isTouch: boolean): void {
        const isAiming = !!(this.armedOrder || this.currentMode);
        if (isAiming && button === 2 && !isTouch) {
            this.cancelAim();
            return;
        }
        const hover = this.minimapHandler.getHover(tile);
        if (this.armedOrder) {
            this.executeArmedOrder(hover, true, !!this.lastKeyMods?.shiftKey);
        }
        else if (!this.currentMode) {
            if (!this.defaultActionHandler.execute(hover, this.unitSelectionHandler.getSelectedUnits(), ActionFilter.All, false, false, this.lastKeyMods, true)) {
                this.minimapHandler.panToTile(tile);
            }
        }
        else if (this.currentMode.execute(hover, true) !== false) {
            this.endMode();
        }
        else {
            this.minimapHandler.panToTile(tile);
        }
    }
    private getCurrentHover(): any {
        if (this.isMinimapHover) {
            return this.minimapHoverTile ? this.minimapHandler.getHover(this.minimapHoverTile) : undefined;
        }
        return this.mapHoverHandler.getCurrentHover();
    }
}
