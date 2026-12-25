import { AirKind, type AirSource, type Flow } from "../../air/AirField";
import { blowHeat } from "../../air/streams";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { VfxRandom } from "../../core/VfxRandom";
import { viewFrame } from "../../core/ViewFrame";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type * as THREE from "three";
import { createRags, KNOTS, LIFE, Plume, type SmokeSource } from "./Plume";
import { RibbonLayer, type Knot, type Strip } from "./RibbonLayer";
import { SmokeBody, type SmokeKnot } from "./SmokeBody";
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
/** Columns closer than this draw each other together, world units, and how fast at most. */
const COMPANY = 1500;
const COMPANY_SPEED = 95;
/** Hot air this wide draws in the smoke of all fires around it: that is the stem of a nuclear cloud, world units. */
const STEM = 300;
/** What is left of a column in front of units. */
const POLITE = 0.5;
const flow: Flow = { x: 0, y: 0, z: 0 };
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
    /** The same in the 3D view. */
    private body: SmokeBody;
    private part: SmokeKnot = { x: 0, y: 0, z: 0, sideX: 0, sideY: 0, sideZ: 0, right: 1, up: 0, radius: 1, pace: 0, born: 0, density: 0, age: 0, glow: 0, soot: 0 };
    private shade: SmokeShade;
    private readonly rags: ReturnType<typeof createRags>;
    private uniforms: { uLumps: THREE.IUniform<THREE.DataTexture>; uTime: THREE.IUniform<number> };
    private world?: VfxWorld;
    private clock = 0;
    private knot: Knot = { x: 0, y: 0, z: 0, sideX: 0, sideY: 0, sideZ: 0, density: 0, lift: 0, glow: 0, soot: 0, driftX: 0, driftY: 0 };
    private strip: Strip = { x: 0, y: 0, z: 0, seed: 0, opacity: 1, red: 1, green: 1, blue: 1 };
    constructor(private ctx: VfxContext) {
        this.limit = LIMITS[ctx.quality.tier];
        const most = LIMITS[LIMITS.length - 1];
        this.rags = createRags(ctx);
        this.uniforms = { uLumps: { value: createSmokeTexture(VfxRandom.fromName("smoke")) }, uTime: { value: 0 } };
        this.smoke = new RibbonLayer(most * KNOTS, { fragmentShader: SMOKE_SHADER, uniforms: this.uniforms, renderOrder: Order.Smoke });
        this.shade = new SmokeShade(most, this.uniforms.uLumps, Order.Shade);
        this.body = new SmokeBody(most * KNOTS, this.uniforms.uTime, Order.Smoke);
        ctx.root.add(this.smoke.mesh, this.shade.mesh, this.body.mesh);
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
            this.plumes.push(new Plume(this.ctx, start, this.rags));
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
                this.plumes.push(new Plume(this.ctx, source, this.rags));
            }
        }
        else if (source.soot > near.source.soot - SAME_SOOT) {
            near.burnOn(source);
        }
    }
    /** Something has been burning there for a while: its smoke already stands in the air. */
    addOld(source: SmokeSource): void {
        if (this.plumes.length < this.limit) {
            const plume = new Plume(this.ctx, { ...source, y: source.y + FOOT_HEIGHT, seconds: source.seconds + LIFE }, this.rags);
            for (let age = 0; age < LIFE; age += OLD_STEP) {
                plume.update(OLD_STEP);
            }
            this.plumes.push(plume);
        }
    }
    /** Explosions push it aside. In the 3D view the field of air does that, when the front gets there. */
    push(x: number, y: number, z: number, power: number): void {
        if (viewFrame.isSolid) {
            return;
        }
        for (const plume of this.plumes) {
            plume.push(x, y, z, power);
        }
    }
    update(dt: number, time: number, realDt: number): void {
        this.uniforms.uTime.value = time;
        if (viewFrame.isSolid && this.plumes.length && dt > 0) {
            this.gather();
        }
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
        this.body.dispose();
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
    /** Every fire draws in the air around it, and the smoke of its neighbours with it: their columns lean towards each other and join high up. */
    private gather(): void {
        const { plumes } = this;
        for (const plume of plumes) {
            const { x, y, z, drawX, drawY, drawZ, count } = plume;
            drawY.fill(0);
            for (let i = 1; i < count; i += 2) {
                let sumX = 0, sumZ = 0;
                for (const other of plumes) {
                    const k = Math.min(i, other.count - 1);
                    if (other === plume || k < 1) {
                        continue;
                    }
                    const wayX = other.x[k] - x[i], wayZ = other.z[k] - z[i], far = Math.hypot(wayX, wayZ, (other.y[k] - y[i]) * 0.7);
                    if (far < COMPANY) {
                        // Those that have met already have nothing left to draw.
                        const pull = COMPANY_SPEED * other.strength * Math.min(1, far / 160) * (1 - far / COMPANY) / Math.max(far, 1);
                        sumX += wayX * pull;
                        sumZ += wayZ * pull;
                    }
                }
                drawX[i] = drawX[i + 1] = sumX;
                drawZ[i] = drawZ[i + 1] = sumZ;
            }
        }
        this.ctx.air.forEachOf(AirKind.Heat, this.drawIn);
    }
    /** What gets into the stem of a nuclear cloud goes up with it. */
    private readonly drawIn = (heat: Readonly<AirSource>): void => {
        if (heat.radius < STEM) {
            return;
        }
        const { plumes, ctx: { wind } } = this;
        for (const { x, y, z, drawX, drawY, drawZ, count } of plumes) {
            for (let i = 1; i < count; i++) {
                flow.x = flow.y = flow.z = 0;
                if (blowHeat(heat, x[i], y[i], z[i], wind.x, wind.z, flow)) {
                    drawX[i] += flow.x;
                    drawY[i] += flow.y;
                    drawZ[i] += flow.z;
                }
            }
        }
    };
    private draw(): void {
        const { ctx, smoke, body, shade } = this;
        smoke.begin();
        body.begin();
        shade.begin();
        for (const plume of this.plumes) {
            const { x, y, z } = plume.source;
            if (ctx.view.contains(x, y + 600, z, SEEN_MARGIN) && plume.count > 1) {
                this.drawPlume(plume);
            }
        }
        smoke.end();
        body.end();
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
        if (viewFrame.isSolid) {
            this.shape(plume, floor);
            return;
        }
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
            knot.density = density[i] * getFoot(height) * (1 - knot.lift * knot.lift);
            knot.glow = i < 5 ? plume.strength * soot[i] : 0;
            knot.soot = soot[i];
            knot.driftX = (vx[i] * axes[0] + vy[i] * axes[1] + vz[i] * axes[2]) / PIXEL_IN_WORLD;
            knot.driftY = -(vx[i] * axes[4] + vy[i] * axes[5] + vz[i] * axes[6]) / PIXEL_IN_WORLD;
            smoke.add(knot, strip);
        }
    }
    /** The same column in the 3D view, where its lumps stick to the smoke and not to the picture. */
    private shape(plume: Plume, floor: number): void {
        const { ctx: { source: { scene: { camera } } }, body, part, strip } = this, axes = camera.matrixWorld.elements, { count, x, y, z, age, density, soot, born, gap } = plume;
        body.cut();
        for (let i = count - 1; i >= 0; i--) {
            const radius = plume.getRadius(i), young = plume.findKnot(i, -1, radius), old = plume.findKnot(i, 1, radius);
            const alongX = x[old] - x[young], alongY = y[old] - y[young], alongZ = z[old] - z[young];
            part.x = x[i];
            part.y = y[i];
            part.z = z[i];
            setSide(part, alongY * axes[10] - alongZ * axes[9], alongZ * axes[8] - alongX * axes[10], alongX * axes[9] - alongY * axes[8], radius);
            part.right = (part.sideX * axes[0] + part.sideY * axes[1] + part.sideZ * axes[2]) / radius;
            part.up = (part.sideX * axes[4] + part.sideY * axes[5] + part.sideZ * axes[6]) / radius;
            part.radius = radius;
            part.pace = Math.hypot(alongX, alongY, alongZ) / Math.max(0.1, born[young] - born[old]);
            part.born = born[i];
            part.age = Math.min(1, age[i] / LIFE);
            // Where it is drawn apart there is nothing left between two of its lumps.
            part.density = density[i] * getFoot(y[i] - floor) * (1 - part.age * part.age) * (1 - Math.max(gap[i], i + 1 < count ? gap[i + 1] : 0));
            part.glow = plume.strength * soot[i];
            part.soot = soot[i];
            body.add(part, strip);
        }
    }
}
/** The smoke of the wreck itself hides the foot of the column. */
const getFoot = (height: number): number => Math.min(1, Math.max(0, height - FOOT_HEIGHT * 0.5) / (JOIN_HEIGHT - FOOT_HEIGHT));
/** Gives the vector the length of `radius`. */
function setSide(knot: Knot | SmokeKnot, x: number, y: number, z: number, radius: number): void {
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
