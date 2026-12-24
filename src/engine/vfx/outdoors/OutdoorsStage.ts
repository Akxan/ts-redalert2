import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { BatchMode, NEARER_PER_DEPTH, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import type { Point } from "../life/Facade";
/** Sprites at once by quality level from Minimal to Ultra, the glowing ones are few. */
const SOLID = [0, 0, 340, 900, 1800, 2400];
const GLOW = [0, 0, 24, 90, 180, 260];
const LIGHTS = [0, 0, 0, 10, 20, 28];
/** What is steered in every frame: loose things in the air, water that falls from roofs, snow that hangs there and lies at walls. */
export class OutdoorsStage {
    readonly solid: SpriteBatch;
    readonly glow: SpriteBatch;
    /** Light on the ground, none on weak devices. Houses in front of it hide it. */
    readonly lights: SpriteBatch;
    private readonly master: number;
    constructor(private readonly ctx: VfxContext) {
        const { sprites, palette, root, lamps } = ctx;
        this.solid = new SpriteBatch(Math.max(...SOLID), sprites, palette, BatchMode.Solid, 3);
        this.glow = new SpriteBatch(Math.max(...GLOW), sprites, palette, BatchMode.Glow, 8);
        this.lights = new SpriteBatch(Math.max(...LIGHTS), sprites, palette, BatchMode.Light, 6, { lamps });
        this.master = palette.row("master");
        root.add(...this.batches.map(({ mesh }) => mesh));
    }
    applyQuality({ tier }: QualityProfile): void {
        this.solid.limit = SOLID[tier];
        this.glow.limit = GLOW[tier];
        this.lights.limit = LIGHTS[tier];
    }
    begin(): void {
        for (const batch of this.batches) {
            batch.begin();
        }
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
    /** Adds something that belongs to the picture of a thing, see `put`. Models have their snow, their cloth and their panes on themselves. */
    stick(...args: Parameters<OutdoorsStage["put"]>): void {
        if (!this.ctx.models.isShown) {
            this.put(...args);
        }
    }
    /** Adds something in the light of its place. It stays visible in a crater, where the flat map would cover it. */
    put(sprite: SpriteRef, image: number, { x, y, z }: Readonly<Point>, nearer: number, { row = this.master, coverage = 1, flags = SpriteFlag.None, rotation = 0,
        length = 1, squash = 1 }: { row?: number; coverage?: number; flags?: number; rotation?: number; length?: number; squash?: number } = {}): void {
        const { ground, light } = this.ctx;
        this.solid.add(sprite, image, row, x, y, z, 1, rotation, coverage, light.tintAt(x, z),
            nearer + ground.depthBelow(x, y, z) * NEARER_PER_DEPTH, flags, length, squash);
    }
    private get batches(): readonly SpriteBatch[] {
        return [this.solid, this.glow, this.lights];
    }
}
