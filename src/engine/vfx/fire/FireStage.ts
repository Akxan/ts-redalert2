import { setLate } from "@/engine/gfx/rehearsal/cues";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { FRONT_LIGHTS } from "./grass/FrontLights";
const MAX_FLAMES = 1600;
const MAX_LIGHTS = 8 + Math.max(...FRONT_LIGHTS);
/** Flames, licks of burning grass and glowing spots for each quality tier. */
const FLAMES = [120, 260, 480, 800, 1200, MAX_FLAMES];
/** Lamps of burning trees for each quality tier. Those of burning grass have places of their own, or a tree would put them out. The explosions have their own. */
const LIGHTS = [0, 0, 1, 3, 5, 8];
/** Draws all fires with a few draw calls. It is filled again in every frame. */
export class FireStage {
    /** Trees with their char maps, the coverage of a sprite says how far it has burnt. */
    readonly trees: SpriteBatch;
    readonly flames: SpriteBatch;
    /** The strongest have to come first. */
    readonly lights: SpriteBatch;
    private batches: readonly SpriteBatch[];
    constructor(private ctx: VfxContext, burnPainter: string, maxTrees: number) {
        const { sprites, palette, root, quality, lamps } = ctx;
        this.trees = new SpriteBatch(maxTrees, sprites, palette, BatchMode.Solid, 3, { painter: burnPainter });
        setLate(this.trees.mesh, true);
        this.flames = new SpriteBatch(MAX_FLAMES, sprites, palette, BatchMode.Solid, 3);
        this.lights = new SpriteBatch(MAX_LIGHTS, sprites, palette, BatchMode.Light, 6, { depthTest: false, lamps });
        this.batches = [this.trees, this.flames, this.lights];
        for (const { mesh } of this.batches) {
            root.add(mesh);
        }
        this.applyQuality(quality);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.flames.limit = FLAMES[tier];
        this.lights.limit = LIGHTS[tier] + FRONT_LIGHTS[tier];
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
            this.ctx.root.remove(batch.mesh);
            batch.dispose();
        }
    }
}
