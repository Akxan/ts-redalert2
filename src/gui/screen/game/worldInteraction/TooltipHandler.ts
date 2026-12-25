import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { Tooltip } from './Tooltip';
import { resolveHoverTooltipText } from '@/gui/screen/game/TooltipTextResolver';
import { reportFailure } from '@/engine/gfx/pixel/reportFailure';
import { PixelIcons } from '@/engine/gfx/pixel/PixelIcons';
import type { Invitation } from '@/engine/renderable/entity/pip/Invitation';
import type { TooltipDetails } from './TooltipDetails';
const REFRESH_INTERVAL = 250;
class HoverTarget {
    entity?: any;
    uiObject?: any;
    /** Ground that has something to tell. */
    tile?: any;
    equals(other: HoverTarget): boolean {
        return (this.entity ?? this.uiObject ?? this.tile) === (other.entity ?? other.uiObject ?? other.tile);
    }
    copy(other: HoverTarget): void {
        this.entity = other.entity;
        this.uiObject = other.uiObject;
        this.tile = other.tile;
    }
}
export class TooltipHandler {
    static readonly ZINDEX = 100;
    private readonly disposables = new CompositeDisposable();
    private readonly currentHover = new HoverTarget();
    private readonly lastHover = new HoverTarget();
    private tooltip?: Tooltip;
    private tooltipKey?: string;
    private tooltipAnchor = { x: 0, y: 0 };
    private refreshTime = 0;
    private hoverStartTime?: number;
    private lastUpdateTime?: number;
    private isTouch = false;
    private needsHoverTimeReset = false;
    private paused = false;
    private hasFailed = false;
    constructor(private readonly mapHoverHandler: any, private readonly tooltipTextColor: string, private readonly pointer: any, private readonly uiScene: any, private readonly renderer: any, private readonly strings: any, private readonly debugText: any, private readonly describeGround: (tile: any) => TooltipDetails | undefined = () => undefined) { }
    private readonly handleUiMouseMove = (event: any): void => {
        const intersectionObject = event.intersection?.object;
        let tooltipTarget = intersectionObject;
        while (tooltipTarget && tooltipTarget.userData?.tooltip === undefined) {
            tooltipTarget = tooltipTarget.parent;
        }
        this.currentHover.uiObject = tooltipTarget ?? intersectionObject;
        if (this.hoverStartTime !== undefined) {
            this.needsHoverTimeReset = true;
        }
        this.isTouch = !!event.isTouch;
    };
    private readonly handleMouseDown = (): void => {
        this.paused = true;
        this.reset();
    };
    private readonly handleMouseUp = (event: any): void => {
        this.paused = false;
        this.isTouch = !!event.isTouch;
    };
    private readonly handleMouseWheel = (): void => {
        this.reset();
    };
    private readonly onFrame = (): void => {
        const now = performance.now();
        if (this.lastUpdateTime !== undefined && now - this.lastUpdateTime < 1000 / 15) {
            return;
        }
        this.lastUpdateTime = now;
        const hover = this.mapHoverHandler.getCurrentHover();
        this.currentHover.entity = hover?.entity;
        this.currentHover.tile = hover?.tile;
        if (this.paused) {
            return;
        }
        if (this.currentHover.equals(this.lastHover)) {
            if (this.needsHoverTimeReset) {
                this.needsHoverTimeReset = false;
                this.hoverStartTime = now;
            }
            const hoverDelay = this.currentHover.uiObject && !this.currentHover.entity ? 400 : 800;
            if (!this.isTouch &&
                !this.hasFailed &&
                this.hoverStartTime !== undefined &&
                now - this.hoverStartTime > hoverDelay &&
                now - this.refreshTime >= REFRESH_INTERVAL) {
                this.refreshTime = now;
                this.tryShowTooltip();
            }
            return;
        }
        this.lastHover.copy(this.currentHover);
        this.hoverStartTime = undefined;
        this.destroyTooltip();
        if (this.getTooltipText(this.currentHover) !== undefined || this.getGroundDetails()) {
            this.hoverStartTime = now;
        }
    };
    init(): void {
        this.disposables.add(this.pointer.pointerEvents.addEventListener(this.uiScene.get3DObject(), 'mousemove', this.handleUiMouseMove));
        this.disposables.add(this.pointer.pointerEvents.addEventListener('canvas', 'mousedown', this.handleMouseDown), this.pointer.pointerEvents.addEventListener('canvas', 'wheel', this.handleMouseWheel), this.pointer.pointerEvents.addEventListener('canvas', 'mouseup', this.handleMouseUp));
        this.renderer.onFrame.subscribe(this.onFrame);
        this.disposables.add(() => this.renderer.onFrame.unsubscribe(this.onFrame));
    }
    reset(): void {
        this.destroyTooltip();
        if (this.hoverStartTime !== undefined) {
            this.needsHoverTimeReset = true;
        }
    }
    private getTooltipText(hover: HoverTarget): string | undefined {
        return resolveHoverTooltipText(hover, this.strings, this.debugText.value);
    }
    private getTooltipDetails(): TooltipDetails | undefined {
        const title = this.getTooltipText(this.currentHover);
        if (!title) {
            return this.getGroundDetails();
        }
        const { entity, uiObject } = this.currentHover;
        if (entity) {
            const invitation: Invitation | undefined = entity.pipOverlay?.invitation;
            return {
                title,
                rows: invitation && this.strings.has(invitation.text)
                    ? [{ icon: PixelIcons[invitation.isOpen ? 'arrowRight' : 'warning'], text: this.strings.get(invitation.text), tone: invitation.isOpen ? 'good' : 'bad' }]
                    : [],
            };
        }
        return uiObject?.userData.tooltipDetails?.() || { title, rows: [] };
    }
    /** Rock under the pointer, also when a boulder without a name lies on it. */
    private getGroundDetails(): TooltipDetails | undefined {
        const { entity, uiObject, tile } = this.currentHover;
        return tile && !uiObject && !entity?.gameObject?.isTechno?.() ? this.describeGround(tile) : undefined;
    }
    private tryShowTooltip(): void {
        try {
            this.showTooltip();
        }
        catch (error) {
            this.hasFailed = true;
            this.destroyTooltip();
            reportFailure('Tooltips', error);
        }
    }
    /** Shows the tooltip, or shows it again in the same place when its content has changed. */
    private showTooltip(): void {
        const details = this.getTooltipDetails();
        const key = details && [details.title, details.health?.toFixed(2), ...details.rows.map((row) => row.text), details.note?.text].join('\n');
        if (key === this.tooltipKey) {
            return;
        }
        const animated = !this.tooltip;
        this.destroyTooltip();
        if (details) {
            if (animated) {
                this.tooltipAnchor = { ...this.pointer.getPosition() };
            }
            this.tooltip = new Tooltip(details, this.tooltipTextColor, this.tooltipAnchor, this.uiScene.viewport, animated);
            this.tooltip.setZIndex(TooltipHandler.ZINDEX);
            this.tooltipKey = key;
            this.uiScene.add(this.tooltip);
        }
    }
    private destroyTooltip(): void {
        this.tooltipKey = undefined;
        if (this.tooltip) {
            this.uiScene.remove(this.tooltip);
            this.tooltip.destroy();
            this.tooltip = undefined;
        }
    }
    dispose(): void {
        this.disposables.dispose();
        this.destroyTooltip();
    }
}
