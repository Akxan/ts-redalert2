import type { Veil } from "@/engine/view3d/pipeline/Veil";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { MistField } from "./MistField";
import { MistLayer, type MistStyle } from "./MistLayer";
const FOG: MistStyle = { depth: 270, cover: 0.6, torn: 2.4, size: 1500, stretch: 1, color: [0.86, 0.9, 0.9] };
/** Above snow it is as white as that. */
const WHITE_FOG: MistStyle = { ...FOG, color: [0.92, 0.96, 1] };
/** Blown sand is drawn out along the wind, thickest near the ground and torn by the gusts. */
const SAND: MistStyle = { depth: 230, cover: 0.58, torn: 1.5, size: 1500, stretch: 3.6, color: [0.9, 0.74, 0.48] };
/** Share of a hole in it that fills again per second in calm air, and the wind that doubles it. Blown sand fills it at once. */
const FOG_CLOSING = 0.045;
const CLOSING_WIND = 160;
const SAND_CLOSING = 1.1;
/** Share of the wind with which fog drifts: it lies on the ground. */
const FOG_PACE = 0.75;
/** What the numbers of the weather are here, 0 to 1. */
const FOG_SHARE = 0.72;
const SAND_SHARE = 0.78;
interface Parts {
    readonly field: MistField;
    readonly layer: MistLayer;
}
/** What is in the air, 0 to 1 each. */
export interface MistAir {
    readonly fog: number;
    readonly sand: number;
}
/** Steady wind in world units per second, and how much stronger it is right now. */
export interface MistWind {
    readonly steadyX: number;
    readonly steadyZ: number;
    readonly force: number;
}
/** Fog and blown sand of the 3D view: one air full of it that rotors, explosions and engines tear open, and that streams and closes again. */
export class Mist {
    private parts?: Parts;
    private tier = -1;
    private way = 0;
    private time = 0;
    private isUsed = false;
    /**
     * @param veil What it is drawn into
     * @param direction Radians, where the wind blows during the whole match
     */
    constructor(private readonly ctx: VfxContext, private readonly veil: Veil, private readonly direction: number, private readonly renderOrder: number) { }
    /**
     * @param dt Seconds at match speed
     * @returns True if whatever stands or moves in it should `stir` it now
     */
    update(dt: number, { fog, sand }: MistAir, { steadyX, steadyZ, force }: MistWind): boolean {
        if (!viewFrame.isSolid) {
            this.close();
            return false;
        }
        const { field, layer } = this.prepare(), { quality, ground } = this.ctx, isFoggy = fog >= sand;
        // The weakest devices have an even haze instead.
        const amount = quality.fogLayers > 0 ? (isFoggy ? fog * FOG_SHARE : sand * SAND_SHARE) : 0, wind = Math.sqrt(steadyX * steadyX + steadyZ * steadyZ);
        this.time += dt;
        this.way += wind * (isFoggy ? FOG_PACE : force) * dt;
        layer.update(amount, !isFoggy ? SAND : ground.isSnowy ? WHITE_FOG : FOG, this.way, this.time);
        if (amount <= 0.01 || dt <= 0) {
            if (this.isUsed && amount <= 0.01) {
                this.isUsed = false;
                field.clear();
            }
            return false;
        }
        this.isUsed = true;
        const pace = isFoggy ? FOG_PACE : 1;
        return field.update(dt, isFoggy ? FOG_CLOSING * (1 + wind / CLOSING_WIND) : SAND_CLOSING, steadyX * pace, steadyZ * pace);
    }
    /** See `MistField`. Nothing happens without fog. */
    stir(x: number, z: number, radius: number, strength: number): void {
        if (this.isUsed) {
            this.parts?.field.stir(x, z, radius, strength);
        }
    }
    blow(x: number, z: number, radius: number): void {
        if (this.isUsed) {
            this.parts?.field.blow(x, z, radius);
        }
    }
    onContextRestored(): void {
        this.parts?.field.invalidate();
    }
    /** Its shader is built behind the loading screen, long before the first fog. */
    rehearse(): void {
        if (viewFrame.isSolid) {
            this.prepare();
        }
    }
    dispose(): void {
        this.close();
    }
    private prepare(): Parts {
        const parts = this.parts ??= this.open(), { tier } = this.ctx.quality;
        if (this.tier !== tier) {
            parts.layer.setQuality(this.tier = tier);
        }
        return parts;
    }
    private open(): Parts {
        const { ctx: { ground, air, view }, veil, direction, renderOrder } = this, field = new MistField(ground, air, view);
        const layer = new MistLayer(veil, field, ground.width * 256, ground.height * 256, Math.cos(direction), Math.sin(direction), renderOrder);
        this.tier = -1;
        return { field, layer };
    }
    private close(): void {
        if (this.parts) {
            this.parts.layer.dispose();
            this.parts.field.dispose();
            this.parts = undefined;
            this.isUsed = false;
        }
    }
}
