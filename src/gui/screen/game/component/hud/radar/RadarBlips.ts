import { ShroudType } from "@/game/map/MapShroud";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
const MAX_BLIPS = 1500;
const UNIT_SIZE = 3;
const INFANTRY_SIZE = 2;
const SELECTED_COLOR = 0xffffff;
interface BlipOwner {
    color: {
        asHex(): number;
    };
}
export interface BlipUnit {
    name: string;
    owner: BlipOwner;
    tile: {
        dx: number;
        dy: number;
    };
    isSpawned: boolean;
    radarInvisible?: boolean;
    cloakableTrait?: {
        isCloaked(): boolean;
    };
    disguiseTrait?: {
        getDisguise(): {
            owner?: BlipOwner;
        } | undefined;
    };
    isInfantry(): boolean;
}
/** Whose radar it is. Without a viewer (observer, replay) everything is shown. */
export interface BlipViewer {
    player?: any;
    alliances: {
        haveSharedIntel(viewer: any, owner: any): boolean;
    };
    shroud?: {
        getShroudType(tile: any): ShroudType;
    };
    paradropPlane: string;
}
/** Colour of a unit on the radar, or nothing if this player must not see it. The rules are the ones MinimapModel uses for tiles. */
export function getBlipColor(unit: BlipUnit, viewer: BlipViewer): number | undefined {
    if (!unit.isSpawned || unit.radarInvisible) {
        return undefined;
    }
    if (unit.name !== viewer.paradropPlane && viewer.shroud?.getShroudType(unit.tile) === ShroudType.Unexplored) {
        return undefined;
    }
    if (viewer.player && !viewer.alliances.haveSharedIntel(viewer.player, unit.owner)) {
        if (unit.cloakableTrait?.isCloaked()) {
            return undefined;
        }
        const disguise = unit.disguiseTrait?.getDisguise();
        if (disguise && !viewer.player.sharedDetectDisguiseTrait?.has(unit)) {
            return disguise.owner?.color.asHex();
        }
    }
    return unit.owner.color.asHex();
}
/** Dots for everything that moves. On big maps a unit is smaller than one radar pixel and would get lost in the terrain. */
export class RadarBlips {
    readonly layer: CanvasLayer;
    private readonly xs = new Int16Array(MAX_BLIPS);
    private readonly ys = new Int16Array(MAX_BLIPS);
    private readonly sizes = new Uint8Array(MAX_BLIPS);
    private readonly colors = new Uint32Array(MAX_BLIPS);
    private readonly styles = new Map<number, string>();
    private hash = 0;
    constructor(width: number, height: number, private readonly scale: number, private readonly originX: number, private readonly originY: number) {
        this.layer = new CanvasLayer(width, height);
    }
    update(units: Iterable<BlipUnit>, viewer: BlipViewer, isSelected: (unit: BlipUnit) => boolean): void {
        let count = 0;
        let hash = 17;
        for (const unit of units) {
            const color = getBlipColor(unit, viewer);
            if (color === undefined || count >= MAX_BLIPS) {
                continue;
            }
            const size = unit.isInfantry() ? INFANTRY_SIZE : UNIT_SIZE;
            const x = Math.round((unit.tile.dx - this.originX) * this.scale - size / 2);
            const y = Math.round((unit.tile.dy - this.originY) * this.scale - size / 2);
            const shownColor = isSelected(unit) ? SELECTED_COLOR : color;
            this.xs[count] = x;
            this.ys[count] = y;
            this.sizes[count] = size;
            this.colors[count] = shownColor;
            hash = Math.imul(hash ^ (x + y * 512 + size), 16777619) ^ shownColor;
            count++;
        }
        hash ^= count;
        if (hash !== this.hash) {
            this.hash = hash;
            this.paint(count);
        }
    }
    private paint(count: number): void {
        const { ctx } = this.layer;
        this.layer.clear();
        ctx.fillStyle = PixelRamps.ink[0];
        for (let i = 0; i < count; i++) {
            const size = this.sizes[i];
            ctx.fillRect(this.xs[i] - 1, this.ys[i], size + 2, size);
            ctx.fillRect(this.xs[i], this.ys[i] - 1, size, size + 2);
        }
        let lastColor = -1;
        for (let i = 0; i < count; i++) {
            const color = this.colors[i];
            if (color !== lastColor) {
                lastColor = color;
                ctx.fillStyle = this.getStyle(color);
            }
            ctx.fillRect(this.xs[i], this.ys[i], this.sizes[i], this.sizes[i]);
        }
        this.layer.commit();
    }
    private getStyle(color: number): string {
        let style = this.styles.get(color);
        if (!style) {
            style = "#" + color.toString(16).padStart(6, "0");
            this.styles.set(color, style);
        }
        return style;
    }
    dispose(): void {
        this.layer.dispose();
    }
}
