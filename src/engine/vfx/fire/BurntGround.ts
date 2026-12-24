import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { BatchMode, NEARER_PER_DEPTH, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import { Demise } from "../core/Terrain";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { RemainsSprites } from "./sprites/remainsSprites";
const CAPACITY = 900;
/** Patches at the same time for each quality tier. */
const LIMITS = [0, 60, 150, 350, 600, CAPACITY];
/** Below all other marks on the ground. */
const RENDER_ORDER = -0.65;
/** Share of its time after which a patch gets green again. */
const HEALING = 0.5;
/** Seconds until a new patch is all black. */
const DARKEN_SECONDS = 1.4;
/** Seconds in which every patch is looked at once. */
const REFRESH_SECONDS = 1;
const COVERAGE_STEPS = 16;
/** Heavy snowfall covers about two thirds of a patch in this time. */
const SNOW_SECONDS = 75;
/** World units by which patches are off their place, so that their edges do not line up. */
const SCATTER = 26;
/** The middle and the edges of a patch in world units, and the depth of a crater above which it would hang there. */
const SPOTS = [[0, 0], [-56, 0], [56, 0], [0, -56], [0, 56]] as const;
const HOLE = -12;
/** The 3D view paints soot into the ground: world units around a patch, and how strong it is after so many steps of `DARKEN_SECONDS`. */
const SOOT_RADIUS = 96;
const SOOT = [0.35, 0.65, 0.95];
/** Black ground behind a fire. It gets green again after some minutes and costs next to nothing until then. */
export class BurntGround {
    private batch: SpriteBatch;
    private x = new Float32Array(CAPACITY);
    private z = new Float32Array(CAPACITY);
    private born = new Float32Array(CAPACITY);
    private life = new Float32Array(CAPACITY);
    /** `fallen` when it was placed. */
    private since = new Float32Array(CAPACITY);
    private image = new Uint8Array(CAPACITY);
    /** Steps of soot that are in the ground already. */
    private blackened = new Uint8Array(CAPACITY);
    /** Coverage on the screen in steps, first of the patch, then of the green on it. */
    private shown = new Uint8Array(CAPACITY * 2);
    private time = 0;
    /** Snow that came down since the start, and what of it was gone when the ground was last bare. */
    private fallen = 0;
    private melted = 0;
    private next = 0;
    private used = 0;
    private limit = 0;
    private cursor = 0;
    private lightVersion = 0;
    constructor(private ctx: VfxContext, private sprites: RemainsSprites, private row: number) {
        // Every patch has two slots: the burnt ground and the first green on it.
        this.batch = new SpriteBatch(CAPACITY * 2, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER, { depthWrite: false });
        ctx.root.add(this.batch.mesh);
        this.applyQuality(ctx.quality);
    }
    /** Patches that can be seen. */
    get count(): number {
        return this.life.reduce((sum, life, i) => sum + (this.time - this.born[i] < life ? 1 : 0), 0);
    }
    applyQuality({ tier }: QualityProfile): void {
        this.limit = LIMITS[tier];
        if (this.used > this.limit) {
            this.life.fill(0, this.limit);
            this.used = this.limit;
            this.batch.show(this.used * 2);
        }
        this.next %= this.limit;
    }
    /** The oldest patch makes room when there are too many. @param seconds Until it is all green again */
    add(x: number, z: number, seconds: number): void {
        const { random } = this.ctx;
        const i = this.next;
        this.next = (this.next + 1) % this.limit;
        this.used = Math.max(this.used, i + 1);
        this.x[i] = x + random.spread(SCATTER);
        this.z[i] = z + random.spread(SCATTER);
        this.born[i] = this.time;
        this.blackened[i] = viewFrame.isSolid ? 0 : SOOT.length;
        if (!viewFrame.isSolid) {
            // The patch is the soot of the classic view. When it fades the grass has to grow first.
            this.ctx.terrain.killTurf(x, z, SOOT_RADIUS, 0.95, Demise.Burnt);
        }
        this.since[i] = this.fallen;
        this.life[i] = seconds;
        this.image[i] = random.int(0, this.sprites.burnt.variants * this.sprites.shoot.variants - 1);
        this.place(i);
        this.batch.show(this.used * 2);
    }
    update(dt: number): void {
        const { light, weather, ground } = this.ctx;
        this.time += dt;
        this.batch.mesh.visible = !viewFrame.isSolid;
        if (viewFrame.isSolid) {
            this.blacken();
        }
        this.fallen += (weather.snowfall * dt) / SNOW_SECONDS;
        if (weather.snow < 0.02 && !ground.isSnowy) {
            this.melted = this.fallen;
        }
        if (ground.motion.touched.length || ground.motion.turned.length) {
            this.ride();
        }
        if (this.lightVersion !== light.version) {
            this.lightVersion = light.version;
            for (let i = 0; i < this.used; i++) {
                this.place(i);
            }
        }
        for (let n = Math.ceil((this.used * dt) / REFRESH_SECONDS); n > 0; n--) {
            this.cursor = (this.cursor + 1) % this.used;
            this.refresh(this.cursor);
        }
    }
    clear(): void {
        this.life.fill(0);
        this.blackened.fill(SOOT.length);
        this.used = this.next = 0;
        this.batch.show(0);
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** Patches go down with breaking ground, and with its surface they are gone. */
    private ride(): void {
        const { x, z, life, ctx: { ground } } = this;
        for (let i = 0; i < this.used; i++) {
            const isGone = ground.breaksAt(x[i], z[i]);
            if (isGone) {
                life[i] = 0;
                this.blackened[i] = SOOT.length;
            }
            if (isGone || ground.motion.stepAt(x[i], z[i])) {
                this.place(i);
            }
        }
    }
    /** The ground takes the soot bit by bit. It heals, is washed off and snowed over there by itself. */
    private blacken(): void {
        const { ctx: { terrain }, blackened, born, time, x, z } = this;
        for (let i = 0; i < this.used; i++) {
            const step = blackened[i];
            if (step < SOOT.length && time - born[i] >= (step * DARKEN_SECONDS) / SOOT.length) {
                terrain.scorch(x[i], z[i], SOOT_RADIUS, SOOT[step]);
                blackened[i]++;
            }
        }
    }
    private place(i: number): void {
        const { ctx: { ground, light }, batch, sprites: { burnt, shoot }, row } = this;
        const x = this.x[i];
        const z = this.z[i];
        const y = ground.groundY(x, z);
        const tint = light.tintAt(x, z);
        const image = this.image[i];
        const nearer = 1 + ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
        batch.set(i * 2, burnt, image % burnt.variants, row, x, y, z, 1, 0, 0, tint, nearer + burnt.h[0] / 4, SpriteFlag.Ground | SpriteFlag.Snowed);
        batch.set(i * 2 + 1, shoot, image % shoot.variants, row, x + ((image % 7) - 3) * 9, y, z + ((image % 5) - 2) * 11, 1, 0, 0, tint, nearer + burnt.h[0] / 4);
        this.shown[i * 2] = this.shown[i * 2 + 1] = 0;
        this.refresh(i);
        batch.upload(i * 2, 2);
    }
    private refresh(i: number): void {
        const { ground, terrain } = this.ctx;
        const x = this.x[i];
        const z = this.z[i];
        const age = this.time - this.born[i];
        const share = age / this.life[i];
        const isHidden = !(share < 1) || ground.hasRoof(x, z) || SPOTS.some(([right, down]) => terrain.reliefAt(x + right, z + down) < HOLE);
        // Fire melts the snow that lies there, but more can fall on it.
        const bare = Math.exp(Math.min(0, Math.max(this.since[i], this.melted) - this.fallen));
        const black = isHidden ? 0 : Math.min(1, 0.45 + age / DARKEN_SECONDS) * Math.min(1, (1 - share) / (1 - HEALING)) * bare;
        const green = isHidden || share < HEALING + 0.15 ? 0 : bare;
        this.cover(i * 2, black);
        this.cover(i * 2 + 1, green);
    }
    private cover(slot: number, coverage: number): void {
        const steps = Math.ceil(coverage * COVERAGE_STEPS);
        if (this.shown[slot] !== steps) {
            this.shown[slot] = steps;
            this.batch.setCoverage(slot, steps / COVERAGE_STEPS);
            this.batch.upload(slot, 1);
        }
    }
}
