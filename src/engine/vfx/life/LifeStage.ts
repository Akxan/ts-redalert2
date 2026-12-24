import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { GroundModel } from "../core/GroundModel";
import { BatchMode, NEARER_PER_DEPTH, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
const SOLID_CAPACITY = 384;
const GLOW_CAPACITY = 192;
const LIGHT_CAPACITY = 12;
/** In front of everything that stands around, for signs that have to be read. */
export const ON_TOP = 400;
/** Sprites that are steered every frame instead of being thrown once: lamps, signs, birds. */
export class LifeStage {
    readonly solid: SpriteBatch;
    readonly glow: SpriteBatch;
    /** Light on the ground, none on weak devices. */
    readonly lights: SpriteBatch;
    private ground: GroundModel;
    constructor({ sprites, palette, root, ground, lamps }: VfxContext) {
        this.ground = ground;
        this.solid = new SpriteBatch(SOLID_CAPACITY, sprites, palette, BatchMode.Solid, 3);
        this.glow = new SpriteBatch(GLOW_CAPACITY, sprites, palette, BatchMode.Glow, 8);
        this.lights = new SpriteBatch(LIGHT_CAPACITY, sprites, palette, BatchMode.Light, 6, { depthTest: false, lamps });
        for (const { mesh } of this.batches) {
            root.add(mesh);
        }
    }
    applyQuality(profile: QualityProfile): void {
        this.lights.limit = Math.min(LIGHT_CAPACITY, Math.floor(profile.groundLights * 0.75));
    }
    begin(): void {
        for (const batch of this.batches) {
            batch.begin();
        }
    }
    /** Adds something solid, in its own size unless told otherwise. It stays visible in a crater, where the flat map would cover it. */
    put(sprite: SpriteRef, image: number, palette: number, x: number, y: number, z: number, coverage: number, tint: number,
        nearer: number, flags: number = SpriteFlag.None, scale = 1): void {
        this.solid.add(sprite, image, palette, x, y, z, scale, 0, coverage, tint, nearer + this.ground.depthBelow(x, y, z) * NEARER_PER_DEPTH, flags);
    }
    end(): void {
        for (const batch of this.batches) {
            batch.end();
        }
    }
    dispose(): void {
        for (const batch of this.batches) {
            batch.mesh.removeFromParent();
            batch.dispose();
        }
    }
    private get batches(): readonly SpriteBatch[] {
        return [this.solid, this.glow, this.lights];
    }
}
