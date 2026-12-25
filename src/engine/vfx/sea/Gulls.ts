import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { BirdKind, defineLifeSprites } from "../life/lifeSprites";
import { BirdAir } from "../life/nature/BirdAir";
import { BirdModel } from "../life/nature/BirdModel";
import type { SeaFlow, Way } from "./SeaFlow";
interface Gull {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** Its circle: place on it and radians per second, radius and height in world units. */
    angle: number;
    pace: number;
    radius: number;
    height: number;
    /** Seconds until it looks for food on the water. */
    hunger: number;
    /** Position of the wings, and seconds until it starts or stops to glide. */
    beat: number;
    clock: number;
    isGliding: boolean;
    /** Direction it looks in, see `Figure.face`, and how much it leans into a turn. */
    heading: number;
    lean: number;
    readonly air: BirdAir;
    /** In the 3D view. */
    model?: BirdModel;
}
/** Gulls that found the same thing. */
interface Company extends Way {
    /** Seconds until they come, and until they have had enough. */
    wait: number;
    left: number;
    size: number;
    gulls: Gull[];
}
const COMPANIES = 2;
const MOST = 5;
/** Companies stay so many world units apart. */
const APART = 1100;
const DELAY: readonly [number, number] = [7, 15];
const STAY: readonly [number, number] = [26, 48];
/** Longer than this nobody looks after gulls that fly off. */
const LOST_SECONDS = 30;
/** After a noise they wait so many seconds before they come. */
const FRIGHT_SECONDS = 12;
/** An explosion is heard so far, more for a large one. */
const EARSHOT = 1000;
const SPEED = 440;
/** On the way to a place that is farther away than this they hurry. */
const FAR = 1500;
const HURRY = 1000;
/** World units per second at which one can fly at most against the air, and above the water that it keeps when it is pressed down. */
const STRENGTH = 900;
const CLEARANCE = 9;
const FLIGHT_HEIGHT = 620;
/** World units above the water at which it has caught something. */
const CATCH_HEIGHT = 16;
/** They stay in their nests in more rain than this. */
const MOST_RAIN = 0.35;
const WING_BEATS = 3.4;
const WINGS = [0, 1, 2, 1];
/** World units along the x axis for a pixel across the screen, the z axis goes the other way. */
const PIXEL = 128 / 30;
const MARGIN = 70;
const RENDER_ORDER = 3;
const TAU = Math.PI * 2;
const wish = { x: 0, y: 0, z: 0 };
/** Gulls that carcasses attract. They circle above them, swoop down on the water, and fly off when it gets loud or nothing is left. */
export class Gulls {
    private companies: Company[] = [];
    private batch: SpriteBatch;
    private sprite: SpriteRef;
    private way: Way = { x: 0, z: 0 };
    /** Seconds since the last picture. */
    private dt = 0;
    constructor(private ctx: VfxContext, private flow: SeaFlow) {
        this.sprite = defineLifeSprites(ctx.sprites).bird;
        this.batch = new SpriteBatch(COMPANIES * MOST * 2, ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER);
        ctx.root.add(this.batch.mesh);
    }
    get count(): number {
        return this.companies.reduce((sum, { gulls }) => sum + gulls.length, 0);
    }
    /** Something dead swims here. */
    lure(x: number, z: number): void {
        const { companies, ctx: { random, quality, weather } } = this;
        const size = Math.min(MOST, quality.tier);
        if (size <= EffectsQuality.Minimal || companies.length >= COMPANIES || weather.rain > MOST_RAIN ||
            companies.some((company) => Math.hypot(company.x - x, company.z - z) < APART)) {
            return;
        }
        companies.push({ x, z, wait: random.range(...DELAY), left: random.range(...STAY), size: random.int(2, size), gulls: [] });
    }
    frighten(x: number, z: number, power: number): void {
        const reach = EARSHOT * (1 + 0.4 * power);
        for (const company of this.companies) {
            if (Math.hypot(company.x - x, company.z - z) >= reach) {
                continue;
            }
            if (company.gulls.length) {
                company.left = 0;
            }
            else {
                company.wait = Math.max(company.wait, FRIGHT_SECONDS);
            }
        }
    }
    update(dt: number): void {
        this.dt = dt;
        this.companies = this.companies.filter((company) => {
            const { gulls } = company;
            this.flow.carry(company.x, company.z, 0, this.way);
            company.x += this.way.x * dt;
            company.z += this.way.z * dt;
            if (company.wait > 0) {
                company.wait -= dt;
                if (company.wait <= 0) {
                    this.arrive(company);
                }
                return company.wait > 0 || gulls.length > 0;
            }
            company.left -= dt;
            gulls.forEach((gull) => this.fly(gull, company, dt));
            company.gulls = gulls.filter(({ x, y, z, model }) => {
                const stays = company.left > 0 || this.ctx.view.contains(x, y, z, MARGIN);
                if (!stays) {
                    model?.dispose();
                }
                return stays;
            });
            return company.gulls.length > 0 && company.left > -LOST_SECONDS;
        });
    }
    draw(): void {
        const { batch, sprite, ctx: { palette, kit, light, ground, models } } = this;
        if (!this.companies.length && !batch.mesh.visible) {
            return;
        }
        const master = palette.row("master");
        batch.begin();
        for (const { gulls } of this.companies) {
            for (const gull of gulls) {
                const { x, y, z, vx, vz, beat, isGliding } = gull;
                if (models.isShown) {
                    this.show(gull);
                    continue;
                }
                const wings = isGliding ? 1 : WINGS[Math.floor(beat * WINGS.length) % WINGS.length];
                const tint = light.tintAt(x, z);
                batch.add(sprite, BirdKind.Gull * sprite.frames + wings, master, x, y, z, 1, 0, 1, tint, 6, vx < vz ? SpriteFlag.FlipX : SpriteFlag.None);
                batch.add(kit.shadow, y - ground.groundY(x, z) > 200 ? 1 : 2, master, x, ground.groundY(x, z), z, 1, 0, 0.4, tint, 3);
            }
        }
        batch.end();
    }
    clear(): void {
        this.companies.forEach(({ gulls }) => gulls.forEach(({ model }) => model?.dispose()));
        this.companies.length = 0;
    }
    dispose(): void {
        this.clear();
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    private show(gull: Gull): void {
        const { ctx: { models, random }, dt } = this, { heading, lean, vy, isGliding, air: { effort, tumble, roll } } = gull;
        const model = gull.model ??= new BirdModel(models, "GULL", random.next()), spin = tumble * tumble * TAU * (gull.pace < 0 ? -1 : 1);
        model.show(gull, heading, Math.atan2(vy, SPEED) * 0.7 + tumble * 0.5, lean + roll + spin, dt * (1 + 0.5 * effort),
            tumble > 0.3 || effort > 0.8 ? "Panic" : isGliding ? "Hover" : "Fly");
    }
    /** They come one after another from the same side of the screen. */
    private arrive({ x, z, size, gulls }: Company): void {
        const { random, view, ground } = this.ctx;
        const y = ground.mapY(x, z);
        if (!view.contains(x, y, z, 0)) {
            return;
        }
        const side = random.sign();
        for (let i = 0; i < size; i++) {
            const way = (view.centerX + side * (view.halfWidth + MARGIN + i * 45) - view.toScreenX(x, z)) * PIXEL;
            const isLeft = random.sign();
            gulls.push({
                x: x + way + random.spread(300), y: y + FLIGHT_HEIGHT, z: z - way + random.spread(300), vx: -side * SPEED, vy: 0, vz: side * SPEED,
                angle: random.next() * TAU, pace: isLeft * random.range(0.8, 1.25), radius: random.range(130, 300), height: random.range(180, 380),
                hunger: random.range(6, 14), beat: random.next(), clock: random.range(0.3, 1.5), isGliding: false,
                heading: Math.atan2(-side, -side), lean: 0, air: new BirdAir(),
            });
        }
    }
    private fly(gull: Gull, { x, z, left }: Company, dt: number): void {
        const { random, ground, kit } = this.ctx;
        const water = ground.mapY(gull.x, gull.z);
        let toX = x + Math.cos(gull.angle) * gull.radius - gull.x;
        let toZ = z + Math.sin(gull.angle) * gull.radius - gull.z;
        let toY = water + gull.height - gull.y;
        gull.angle += gull.pace * dt;
        gull.hunger -= dt;
        if (left <= 0) {
            // Straight on, and up again.
            toX = gull.vx * 2;
            toZ = gull.vz * 2;
            toY = water + FLIGHT_HEIGHT - gull.y;
        }
        else if (gull.hunger < 0) {
            toX = x - gull.x;
            toZ = z - gull.z;
            const distance = Math.hypot(toX, toZ);
            toY = water + Math.min(gull.height, distance * 0.6) - gull.y;
            if (gull.y < water + CATCH_HEIGHT || gull.hunger < -5) {
                gull.hunger = random.range(5, 12);
                kit.splash(gull.x, water, gull.z, 0.35);
            }
        }
        const distance = Math.hypot(toX, toZ) || 1;
        const speed = Math.min(distance > FAR ? HURRY : SPEED, distance * 1.6);
        const turn = Math.min(1, dt * 2.6), before = gull.heading, { air } = gull, { isSolid } = viewFrame;
        wish.x = (toX / distance) * speed;
        wish.y = toY * 1.5;
        wish.z = (toZ / distance) * speed;
        if (isSolid) {
            // The air carries it, and it flies against that as well as it can.
            air.feel(this.ctx, gull, dt);
            air.fly(wish, STRENGTH, before);
        }
        gull.vx += (wish.x - gull.vx) * turn;
        gull.vy += (wish.y - gull.vy) * turn;
        gull.vz += (wish.z - gull.vz) * turn;
        gull.x += (gull.vx + (isSolid ? air.x : 0)) * dt;
        gull.y = Math.max(isSolid ? water + CLEARANCE : -Infinity, gull.y + (gull.vy + (isSolid ? air.y : 0)) * dt);
        gull.z += (gull.vz + (isSolid ? air.z : 0)) * dt;
        if (Math.hypot(gull.vx, gull.vz) > 30) {
            gull.heading = Math.atan2(-gull.vz, gull.vx);
        }
        const bend = Math.atan2(Math.sin(gull.heading - before), Math.cos(gull.heading - before)) / Math.max(dt, 0.001);
        gull.lean += (Math.max(-0.8, Math.min(0.8, bend * 0.5)) - gull.lean) * turn;
        gull.clock -= dt;
        if (gull.clock <= 0) {
            gull.isGliding = !gull.isGliding;
            gull.clock = gull.isGliding ? random.range(0.8, 2.4) : random.range(0.5, 1.2);
        }
        // Up is work, down is not.
        gull.beat = (gull.beat + dt * WING_BEATS * (gull.vy > 60 ? 1.6 : 1)) % 1;
    }
}
