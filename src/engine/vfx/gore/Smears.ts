import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { toDrawn, type DrawnWorld } from "../core/drawnPlace";
import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteRef } from "../core/SpriteBank";
import { BatchMode, SpriteBatch, SpriteFlag } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { VfxRandom } from "../core/VfxRandom";
import type { Vehicle } from "./CrushTrail";
/** Something whose side can get dirty. */
export interface Hull extends Vehicle {
    /** Degrees. */
    readonly direction?: number;
    isBuilding(): boolean;
}
/** The visible vehicles and what is drawn for them. */
interface HullWorld extends DrawnWorld {
    readonly scan: { readonly vehicles: readonly Hull[] };
}
interface Smear {
    x: number;
    y: number;
    z: number;
    image: number;
    flags: number;
    age: number;
    /** What carries it along, and where that pointed to at the beginning. */
    hull?: Hull;
    direction: number;
}
const CAPACITY = 24;
/** Share of the marks on the ground. */
const SHARE = 0.03;
const SECONDS = 22;
const FADE_SECONDS = 1.5;
/** How far behind somebody a spray still reaches something. */
const REACH = 220;
const STEP = 12;
/** Houses are a little smaller than the ground they take. */
const INSET = 30;
const FAR_END = 200;
const CELL = 256;
/** Frames in which it runs down. */
const FRAMES = 4;
const RUN_SECONDS = 1.6;
/** Variants for walls along x, mirrored for those along z, and for vehicles. */
const ON_WALLS = 4;
const ON_HULLS = 3;
const HULL_RADIUS = 100;
const HULL_HEIGHT = 34;
/** Seen from the middle of a vehicle. */
const HULL_SIDE = 45;
/** A vehicle that turned further than this shows another side. */
const MOST_TURNED = 25;
/** Pixels towards the viewer, so that it lies on the wall. */
const NEARER = 14;
/** Blood on walls and vehicles that stand right behind somebody who is hit. */
export class Smears {
    private sprite: SpriteRef;
    private batch: SpriteBatch;
    private smears: Smear[] = [];
    private limit = 0;
    private world?: HullWorld;
    constructor(private ctx: VfxContext) {
        this.sprite = ctx.sprites.define("gore-smear", { width: 15, height: 17, frames: FRAMES, variants: ON_WALLS + ON_HULLS },
            (canvas, frame, variant, random) => drawSmear(canvas, frame, variant < ON_WALLS, random));
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, 1);
        ctx.root.add(this.batch.mesh);
        this.applyQuality(ctx.quality);
    }
    get count(): number {
        return this.smears.length;
    }
    applyQuality({ maxDecals }: QualityProfile): void {
        this.limit = Math.min(CAPACITY, Math.round(maxDecals * SHARE));
        this.smears.splice(0, this.smears.length - this.limit);
    }
    /** A spray flies on from a wound at this place. The direction is a unit vector. */
    spray(x: number, y: number, z: number, dirX: number, dirZ: number): void {
        const smear = this.hitHull(x, y, z, dirX, dirZ) ?? this.hitWall(x, y, z, dirX, dirZ);
        if (smear) {
            this.smears.splice(0, this.smears.length - this.limit + 1);
            this.smears.push(smear);
        }
    }
    /** @param world Left out as long as there is no match */
    update(dt: number, world?: HullWorld): void {
        this.world = world;
        if (!this.smears.length && !this.batch.count) {
            return;
        }
        const speed = 1 + this.ctx.weather.rain * 4;
        this.smears = this.smears.filter((smear) => {
            const { hull } = smear;
            smear.age += dt * speed;
            if (hull && Math.abs(((hull.direction ?? 0) - smear.direction + 540) % 360 - 180) > MOST_TURNED) {
                smear.age = Math.max(smear.age, SECONDS - FADE_SECONDS);
            }
            return smear.age < SECONDS && hull?.isSpawned !== false;
        });
        this.draw();
    }
    clear(): void {
        this.smears.length = 0;
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    private draw(): void {
        const { batch, sprite, world, ctx: { light, palette } } = this;
        batch.begin();
        for (const { x, y, z, image, flags, age, hull } of this.smears) {
            const place = { x, y, z };
            if (hull && world) {
                const { worldPosition: from } = hull.position;
                place.x += from.x;
                place.y += from.y;
                place.z += from.z;
                toDrawn(world, hull, place);
            }
            const frame = Math.min(FRAMES - 1, Math.floor((age / RUN_SECONDS) * FRAMES));
            batch.add(sprite, image + frame, palette.row("blood"), place.x, place.y, place.z, 1, 0,
                Math.min(1, (SECONDS - age) / FADE_SECONDS), light.tintAt(place.x, place.z), NEARER, flags);
        }
        batch.end();
    }
    private hitHull(x: number, y: number, z: number, dirX: number, dirZ: number): Smear | undefined {
        // The far side of a vehicle cannot be seen.
        if (dirX + dirZ > 0.4) {
            return undefined;
        }
        const hull = this.world?.scan.vehicles.find(({ isSpawned, position: { worldPosition: place } }) => {
            const dx = place.x - x;
            const dz = place.z - z;
            const along = dx * dirX + dz * dirZ;
            return isSpawned && along > HULL_RADIUS && along < HULL_RADIUS + REACH && Math.abs(dx * dirZ - dz * dirX) < HULL_RADIUS &&
                Math.abs(place.y - y) < CELL / 2;
        });
        return hull && {
            ...this.createSmear(ON_WALLS, ON_HULLS), x: -dirX * HULL_SIDE, y: HULL_HEIGHT, z: -dirZ * HULL_SIDE,
            flags: this.ctx.random.chance(0.5) ? SpriteFlag.FlipX : SpriteFlag.None, hull, direction: hull.direction ?? 0,
        };
    }
    private hitWall(x: number, y: number, z: number, dirX: number, dirZ: number): Smear | undefined {
        const { ground, random } = this.ctx;
        for (let way = 0; way < REACH && !ground.hasRoof(x, z); way += STEP) {
            const nextX = x + dirX * STEP;
            const nextZ = z + dirZ * STEP;
            if (ground.roofY(nextX, nextZ) > y) {
                const isAlongX = Math.floor(nextX / CELL) === Math.floor(x / CELL);
                // Only two sides look towards the viewer, and beside the far end of a side the ground behind it can be seen.
                const isInView = isAlongX ? dirZ < 0 && ground.hasRoof(nextX - FAR_END, nextZ) : dirX < 0 && ground.hasRoof(nextX, nextZ - FAR_END);
                return isInView ? {
                    ...this.createSmear(0, ON_WALLS), x: nextX + dirX * INSET, y: y + random.spread(12), z: nextZ + dirZ * INSET,
                    flags: isAlongX ? SpriteFlag.None : SpriteFlag.FlipX,
                } : undefined;
            }
            x = nextX;
            z = nextZ;
        }
        return undefined;
    }
    private createSmear(from: number, variants: number): Smear {
        const image = (from + this.ctx.random.int(0, variants - 1)) * FRAMES;
        return { x: 0, y: 0, z: 0, image, flags: SpriteFlag.None, age: 0, direction: 0 };
    }
}
/** A splash with drops around it, two of them run down. `isOnWall` = seen from the side, on a wall that goes away to the right. */
function drawSmear(canvas: IndexedCanvas, frame: number, isOnWall: boolean, random: VfxRandom): void {
    const slope = isOnWall ? 0.5 : 0;
    const spots = Array.from({ length: 12 }, (_, i) => {
        const far = i < 4 ? 1.8 : random.range(2.5, 6.5);
        const angle = random.next() * Math.PI * 2;
        return {
            x: Math.cos(angle) * far, y: Math.sin(angle) * far * 0.6, size: i < 4 ? random.range(1.2, 1.9) : random.range(0.5, 1),
            run: i === 0 || i === 4 ? random.range(0.4, 1.4) * frame : 0,
        };
    });
    canvas.map((px, py) => {
        const x = px + 0.5 - canvas.width / 2;
        const y = py + 0.5 - canvas.height * 0.4 - x * slope;
        const depth = Math.max(...spots.map((spot) => 1 - ((x - spot.x) ** 2 + (y - spot.y) ** 2) / spot.size ** 2));
        if (depth > 0) {
            return depth > 0.75 ? 6 : 4;
        }
        return spots.some((spot) => Math.abs(x - spot.x) < 0.5 && y > spot.y && y < spot.y + spot.size + spot.run) ? 3 : 0;
    });
}
