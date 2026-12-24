import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { VfxRandom } from "../../core/VfxRandom";
import { viewFrame } from "../../core/ViewFrame";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type * as THREE from "three";
import { KNOTS, LIFE, Plume, type SmokeSource } from "./Plume";
import { RibbonLayer, type Knot, type Strip } from "./RibbonLayer";
import { SmokeShade } from "./SmokeShade";
import { SMOKE_SHADER } from "./smokeShader";
import { createSmokeTexture, setSmooth } from "./smokeTexture";
/** Columns at the same time for each quality tier. */
const LIMITS = [0, 0, 2, 5, 10, 16];
/** Fires closer than this feed the same column, in world units. */
const SAME_FIRE = 620;
/** Smaller fires have only the smoke of the wreck itself. */
const LEAST_SIZE = 0.5;
/** A fire whose smoke is paler by this lets the old smoke burn down first. */
const SAME_SOOT = 0.2;
/** World units above the ground where the smoke of the wreck ends and the column begins. */
const FOOT_HEIGHT = 60;
const JOIN_HEIGHT = 190;
const SEEN_MARGIN = 420;
const LOOK_SECONDS = 0.25;
const OLD_STEP = 0.1;
/** What is left of a column in front of units. */
const POLITE = 0.5;
/** Above the shadows of units and below the weather. */
enum Order {
    Shade = 5.05,
    Smoke = 5.15
}
/** Tall smoke above everything that burns, and its shadow on the ground. */
export class SmokeColumns {
    private plumes: Plume[] = [];
    private limit: number;
    private smoke: RibbonLayer;
    private shade: SmokeShade;
    private uniforms: { uLumps: THREE.IUniform<THREE.DataTexture>; uTime: THREE.IUniform<number> };
    private world?: VfxWorld;
    private clock = 0;
    private knot: Knot = { x: 0, y: 0, z: 0, sideX: 0, sideY: 0, sideZ: 0, density: 0, lift: 0, glow: 0, soot: 0, driftX: 0, driftY: 0 };
    private strip: Strip = { x: 0, y: 0, z: 0, seed: 0, opacity: 1, red: 1, green: 1, blue: 1 };
    constructor(private ctx: VfxContext) {
        this.limit = LIMITS[ctx.quality.tier];
        const most = LIMITS[LIMITS.length - 1];
        this.uniforms = { uLumps: { value: createSmokeTexture(VfxRandom.fromName("smoke")) }, uTime: { value: 0 } };
        this.smoke = new RibbonLayer(most * KNOTS, { fragmentShader: SMOKE_SHADER, uniforms: this.uniforms, renderOrder: Order.Smoke });
        this.shade = new SmokeShade(most, this.uniforms.uLumps, Order.Shade);
        ctx.root.add(this.smoke.mesh, this.shade.mesh);
    }
    get count(): number {
        return this.plumes.length;
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    setQuality(profile: QualityProfile): void {
        this.limit = LIMITS[profile.tier];
        this.plumes.splice(0, Math.max(0, this.plumes.length - this.limit));
    }
    /** Something burns. Fires of the same wreck share one column. */
    add(source: SmokeSource): void {
        if (source.size < LEAST_SIZE || !this.limit) {
            return;
        }
        const start = { ...source, y: source.y + FOOT_HEIGHT };
        const near = this.findNear(source);
        if (near) {
            near.feed(start);
        }
        else if (this.plumes.length < this.limit) {
            this.plumes.push(new Plume(this.ctx, start));
        }
        else {
            (this.plumes.find((plume) => !plume.isBurning) ?? this.plumes[0]).quench();
        }
    }
    /**
     * Something still burns, to be called again and again until it is over.
     * @param share Part of all columns that may be there before, so that there is always room for wrecks
     */
    keep(source: SmokeSource, share: number): void {
        const near = this.findNear(source);
        if (!near) {
            if (this.plumes.length < this.limit * share) {
                this.plumes.push(new Plume(this.ctx, source));
            }
        }
        else if (source.soot > near.source.soot - SAME_SOOT) {
            near.burnOn(source);
        }
    }
    /** Something has been burning there for a while: its smoke already stands in the air. */
    addOld(source: SmokeSource): void {
        if (this.plumes.length < this.limit) {
            const plume = new Plume(this.ctx, { ...source, y: source.y + FOOT_HEIGHT, seconds: source.seconds + LIFE });
            for (let age = 0; age < LIFE; age += OLD_STEP) {
                plume.update(OLD_STEP);
            }
            this.plumes.push(plume);
        }
    }
    /** Explosions push it aside. */
    push(x: number, y: number, z: number, power: number): void {
        for (const plume of this.plumes) {
            plume.push(x, y, z, power);
        }
    }
    update(dt: number, time: number, realDt: number): void {
        this.uniforms.uTime.value = time;
        setSmooth(this.uniforms.uLumps.value, viewFrame.isSolid);
        for (let i = this.plumes.length - 1; i >= 0; i--) {
            this.plumes[i].update(dt);
            if (this.plumes[i].isGone) {
                this.plumes.splice(i, 1);
            }
        }
        this.makeWay(realDt);
        this.draw();
    }
    dispose(): void {
        this.smoke.dispose();
        this.shade.dispose();
        this.uniforms.uLumps.value.dispose();
    }
    private findNear({ x, z }: SmokeSource): Plume | undefined {
        return this.plumes.find(({ isOpen, source }) => isOpen && Math.hypot(source.x - x, source.z - z) < SAME_FIRE);
    }
    /** Smoke gets thinner in front of units. */
    private makeWay(seconds: number): void {
        const { scan } = this.world ?? {};
        this.clock += seconds;
        for (const plume of this.plumes) {
            const goal = this.clock >= LOOK_SECONDS && scan ? (hides(plume, scan, this.ctx) ? POLITE : 1) : plume.opacity;
            plume.opacity += Math.max(-0.2, Math.min(0.2, goal - plume.opacity));
        }
        if (this.clock >= LOOK_SECONDS) {
            this.clock = 0;
        }
    }
    private draw(): void {
        const { ctx, smoke, shade } = this;
        smoke.begin();
        shade.begin();
        for (const plume of this.plumes) {
            const { x, y, z } = plume.source;
            if (ctx.view.contains(x, y + 600, z, SEEN_MARGIN) && plume.count > 1) {
                this.drawPlume(plume);
            }
        }
        smoke.end();
        shade.end();
    }
    private drawPlume(plume: Plume): void {
        const { ctx, knot, strip, smoke, shade } = this;
        const { camera } = ctx.source.scene;
        const axes = camera.matrixWorld.elements;
        const { source, count, x, y, z, vx, vy, vz, age, density, soot } = plume;
        const tint = ctx.light.tintAt(source.x, source.z);
        strip.x = source.x;
        strip.y = source.y;
        strip.z = source.z;
        strip.seed = plume.seed;
        strip.opacity = plume.opacity;
        strip.red = (tint & 255) / 128;
        strip.green = ((tint >> 8) & 255) / 128;
        strip.blue = ((tint >> 16) & 255) / 128;
        const floor = ctx.ground.groundY(source.x, source.z);
        shade.add(plume, floor);
        smoke.cut();
        // The oldest smoke comes first, so that the fresh one covers it.
        for (let i = count - 1; i >= 0; i--) {
            const radius = plume.getRadius(i);
            // Measured over a length like the width: bends that are tighter would fold the ribbon.
            const up = plume.findKnot(i, -1, radius);
            const down = plume.findKnot(i, 1, radius);
            const alongX = x[down] - x[up];
            const alongY = y[down] - y[up];
            const alongZ = z[down] - z[up];
            const height = y[i] - floor;
            knot.x = x[i];
            knot.y = y[i];
            knot.z = z[i];
            // At a right angle to the smoke and to the line of sight, whichever way the camera looks.
            setSide(knot, alongY * axes[10] - alongZ * axes[9], alongZ * axes[8] - alongX * axes[10], alongX * axes[9] - alongY * axes[8], radius);
            knot.lift = Math.min(1, age[i] / LIFE);
            knot.density = density[i] * Math.min(1, Math.max(0, height - FOOT_HEIGHT * 0.5) / (JOIN_HEIGHT - FOOT_HEIGHT)) * (1 - knot.lift * knot.lift);
            knot.glow = i < 5 ? plume.strength * soot[i] : 0;
            knot.soot = soot[i];
            knot.driftX = (vx[i] * axes[0] + vy[i] * axes[1] + vz[i] * axes[2]) / PIXEL_IN_WORLD;
            knot.driftY = -(vx[i] * axes[4] + vy[i] * axes[5] + vz[i] * axes[6]) / PIXEL_IN_WORLD;
            smoke.add(knot, strip);
        }
    }
}
/** Gives the vector the length of `radius`. */
function setSide(knot: Knot, x: number, y: number, z: number, radius: number): void {
    const scale = radius / (Math.hypot(x, y, z) || 1);
    knot.sideX = x * scale;
    knot.sideY = y * scale;
    knot.sideZ = z * scale;
}
/** Whether a unit stands behind the smoke. */
function hides(plume: Plume, { vehicles, infantry }: VfxWorld["scan"], { view }: VfxContext): boolean {
    for (const units of [vehicles, infantry]) {
        for (const unit of units) {
            if (!unit.isSpawned) {
                continue;
            }
            const { x, y, z } = unit.position.worldPosition;
            const right = view.toScreenX(x, z);
            const down = view.toScreenY(x, y, z);
            for (let i = 1; i < plume.count; i += 3) {
                const reach = (plume.getRadius(i) / PIXEL_IN_WORLD) * 1.1;
                if (Math.abs(view.toScreenX(plume.x[i], plume.z[i]) - right) < reach &&
                    Math.abs(view.toScreenY(plume.x[i], plume.y[i], plume.z[i]) - down) < reach + 12) {
                    return true;
                }
            }
        }
    }
    return false;
}
