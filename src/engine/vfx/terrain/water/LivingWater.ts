import type * as THREE from "three";
import { setCue } from "@/engine/gfx/rehearsal/cues";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { Blast } from "../../core/VfxSignals";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { UnitProfiles } from "../../traffic/UnitProfile";
import type { TileParts } from "../TileParts";
import { Coast } from "./Coast";
import { RippleSources } from "./RippleSources";
import { RiverFlow } from "./RiverFlow";
import { createShoreField, shoreAt } from "./ShoreField";
import { waterAir } from "./WaterAir";
import { WaterLayer } from "./WaterLayer";
/** Detail of the painter per quality level, 0 leaves the pictures of the map as they are. */
const DETAILS: Record<QualityProfile["tier"], number> = {
    [EffectsQuality.Minimal]: 0,
    [EffectsQuality.Low]: 1,
    [EffectsQuality.Medium]: 2,
    [EffectsQuality.High]: 3,
    [EffectsQuality.Ultra]: 3,
};
/** Detail from which on things move the water. */
const RIPPLE_DETAIL = 3;
/** Blasts above this power make no higher waves. */
const MAX_POWER = 4;
/**
 * Rivers, lakes and the sea of the map. An error in here takes the painted water away and leaves
 * the pictures of the map tiles, the rest of the ground goes on.
 */
export class LivingWater {
    /** Missing on a map without water. */
    layer?: WaterLayer;
    private isIn3D = false;
    private sources?: RippleSources;
    private world?: VfxWorld;
    /** Kept until the layer is made of them. */
    private parts?: TileParts;
    /** @param ground Parent of the meshes */
    constructor(private ctx: VfxContext, private ground: THREE.Object3D) { }
    /** The 3D view draws the water with the values of the layer. It needs them on every device, and asks for them right after this. */
    set isDrawnIn3D(isDrawnIn3D: boolean) {
        this.isIn3D = isDrawnIn3D;
        this.run(() => this.prepare());
    }
    /** Whether the water is painted, so that nobody else needs to draw on it. */
    get isShown(): boolean {
        return !!this.layer && this.detail > 0;
    }
    connect(world: VfxWorld, parts: TileParts): void {
        const { blast, splash, ripple } = this.ctx.signals;
        blast.on((event) => this.run(() => this.blow(event)));
        splash.on(({ x, z, size }) => this.run(() => this.splash(x, z, 30 + 9 * size, 6 + 6 * size)));
        ripple.on(({ x, z, radius, height }) => this.run(() => this.splash(x, z, radius, height)));
        this.world = world;
        this.parts = parts;
        this.run(() => this.prepare());
    }
    update(dt: number, time: number): void {
        this.run(() => {
            this.prepare();
            const { layer, detail } = this;
            if (!layer) {
                return;
            }
            layer.root.visible = detail > 0 && !this.isIn3D;
            if (detail > 0) {
                layer.setDetail(detail);
                layer.update(dt, time);
            }
            if (detail >= RIPPLE_DETAIL) {
                this.moveRipples(dt);
            }
        });
    }
    /** Another ground lies in some cells from now on. */
    turn(cells: readonly number[]): void {
        this.run(() => this.layer?.reshape(cells));
    }
    /** The graphics card has forgotten all pictures. */
    invalidate(): void {
        this.run(() => this.layer?.invalidate());
    }
    dispose(): void {
        if (this.layer) {
            this.ground.remove(this.layer.root);
            this.layer.dispose();
            this.layer = this.sources = this.ctx.water.shore = this.ctx.water.current = undefined;
            waterAir.clear();
        }
    }
    private get detail(): number {
        return Math.max(this.isIn3D ? 1 : 0, DETAILS[this.ctx.quality.tier]);
    }
    /** Slow devices are spared the work as long as nobody sees the result. */
    private prepare(): void {
        const { ctx, world, parts } = this;
        if (!world || !parts || !this.detail) {
            return;
        }
        this.parts = undefined;
        const coast = new Coast(ctx.ground, world.game.map.tiles.getAll(), parts);
        const field = createShoreField(coast);
        if (field) {
            this.layer = new WaterLayer(ctx, coast, field);
            this.sources = new RippleSources(ctx, this.layer.ripples, world.scan, new UnitProfiles(world.voxels), (x, z) => shoreAt(field, x, z) > 0);
            this.ground.add(this.layer.root);
            setCue(this.layer.root, (renderer) => this.run(() => this.detail >= RIPPLE_DETAIL && this.layer?.ripples.rehearse(renderer, ctx.view)));
            const { uShore, uField } = this.layer.uniforms;
            ctx.water.shore = { texture: uShore.value, area: uField.value, distanceAt: (x, z) => shoreAt(field, x, z) };
            ctx.water.current = new RiverFlow(field);
        }
    }
    private blow({ x, z, power }: Blast): void {
        const force = Math.min(MAX_POWER, power);
        this.splash(x, z, 46 + 26 * force, 12 + 12 * force);
    }
    private splash(x: number, z: number, radius: number, height: number): void {
        if (this.detail >= RIPPLE_DETAIL) {
            this.sources?.splash(x, z, radius, height);
        }
    }
    private readonly distanceAt = (x: number, z: number): number => shoreAt(this.layer!.field, x, z);
    private moveRipples(dt: number): void {
        const { ripples } = this.layer!;
        for (let left = dt; ripples.advance(left); left = 0) {
            this.sources!.step(ripples.stepSeconds);
            ripples.step(this.world!.renderer.getWebGLRenderer(), this.ctx.view, waterAir.isStirred(this.ctx.view, this.distanceAt));
        }
    }
    private run(action: () => void): void {
        try {
            action();
        }
        catch (error) {
            // Without a layer nothing in here does anything, so this happens only once.
            console.error("The painted water was switched off after an error", error);
            this.dispose();
        }
    }
}
