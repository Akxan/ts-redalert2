import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from "three";
import { getPoisonRamps, readRadColor } from "../core/poisonColors";
import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { FLOOR_RANGE, landPoison } from "../terrain/paint/LandPoison";
import { Contamination } from "./Contamination";
import { DeadSheet } from "./DeadSheet";
import { Desolators } from "./Desolators";
import { LeafFall } from "./LeafFall";
import { PoisonAir } from "./PoisonAir";
import { PoisonFog } from "./PoisonFog";
import { getPoisonParticles, type PoisonParticles } from "./poisonParticles";
import { Sufferers } from "./Sufferers";
import { XRay } from "./XRay";
/** Level at which somebody takes the full damage, if the rules do not know it. */
const FULL_LEVEL = 500;
/** World units around somebody that the fog is parted in, and how much a vehicle parts it. */
const PERSON_REACH = 150;
const HULL_REACH = 330;
/** What radiation does to the land, to the air above it and to everybody in it. The match only knows a level per tile. */
export class RadiationModule implements VfxModule {
    readonly name = "radiation";
    readonly comesLate = true;
    land!: Contamination;
    private ctx!: VfxContext;
    private floor!: DataTexture;
    private fog!: PoisonFog;
    private sheet!: DeadSheet;
    private air!: PoisonAir;
    private sufferers!: Sufferers;
    private xray!: XRay;
    private desolators?: Desolators;
    private leaves?: LeafFall;
    private types!: PoisonParticles;
    private world?: VfxWorld;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.floor = createFloor(ctx);
        this.land = new Contamination(ctx.ground.width, ctx.ground.height, this.floor);
        this.fog = new PoisonFog(ctx, this.land);
        this.sheet = new DeadSheet(ctx, this.land);
        const types = this.types = getPoisonParticles(ctx);
        this.air = new PoisonAir(ctx, this.land, types);
        this.sufferers = new Sufferers(ctx, types);
        this.xray = new XRay((ctx as VfxContext & { models: ModelPlaces }).models, ctx.random);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.air.isRevealed = world.isRevealed;
        this.leaves = new LeafFall(this.ctx, this.types, world.game.map, world.isRevealed);
        this.desolators = new Desolators(this.ctx, this.types, world.isRevealed);
        const { mapRadiationTrait: radiation, rules } = world.game;
        if (!radiation) {
            return;
        }
        const color = readRadColor(rules);
        landPoison.setHue(color);
        for (const [name, colors] of Object.entries(getPoisonRamps(color))) {
            this.ctx.palette.repaint(name, colors);
        }
        const full = rules.radiation?.radLevelMax || FULL_LEVEL;
        const handleRadiation = world.guard((tiles: Iterable<any>) => {
            for (const tile of tiles) {
                this.land.set(tile.rx, tile.ry, (radiation.getRadLevel(tile) ?? 0) / full);
            }
        });
        radiation.onChange.subscribe(handleRadiation);
        world.onDispose(() => radiation.onChange.unsubscribe(handleRadiation));
    }
    update({ dt, time }: VfxFrame): void {
        const { land, fog, air, sufferers, world } = this;
        land.update(dt);
        landPoison.update(dt);
        this.xray.update(dt);
        fog.update(dt, time);
        this.sheet.update(time);
        air.update(dt, time);
        if (world) {
            sufferers.update(dt, world.scan, land.hot.length > 0);
            this.leaves?.update(dt, land.hot);
            this.desolators?.update(dt, world.scan.infantry);
        }
        if (land.hot.length && fog.close(dt)) {
            this.stir();
        }
    }
    onContextRestored(): void {
        this.land.invalidate();
        this.floor.needsUpdate = true;
    }
    dispose(): void {
        this.sufferers.clear();
        this.desolators?.clear();
        this.xray.clear();
        this.air.dispose();
        this.fog.dispose();
        this.sheet.dispose();
        this.land.dispose();
        this.floor.dispose();
    }
    /** Whoever goes through the fog leaves a gap in it. */
    private stir(): void {
        const { fog: { field }, world } = this;
        if (!world) {
            return;
        }
        for (const [units, reach] of [[world.scan.infantry, PERSON_REACH], [world.scan.vehicles, HULL_REACH]] as const) {
            for (const unit of units) {
                const { x, z } = unit.position.worldPosition;
                if (unit.isSpawned && landPoison.glowAt(x, z) > 0) {
                    field.stir(x, z, reach, 0.62);
                }
            }
        }
    }
}
/** A picture of how high the land lies, for the light that comes from it. */
function createFloor({ ground }: VfxContext): DataTexture {
    const { width, height } = ground, heights = new Uint8Array(width * height), corners = [0, 0, 0, 0];
    for (let index = 0; index < heights.length; index++) {
        ground.corners(index, corners);
        heights[index] = Math.round(Math.min(1, (corners[0] + corners[1] + corners[2] + corners[3]) / 4 / FLOOR_RANGE) * 255);
    }
    const texture = new DataTexture(heights, width, height, RedFormat, UnsignedByteType);
    texture.magFilter = texture.minFilter = LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return texture;
}
