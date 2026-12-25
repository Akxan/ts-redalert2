import { Detail } from "../Elements";
import type { ExposureKit } from "../ExposureKit";
import { ICICLES } from "../exposureSprites";
import type { Craft } from "./Craft";
import type { HullModel, HullPart, Point } from "./HullModel";
/** Thickness of the ice at which it is seen. */
const FAINT = 0.12;
const GROW_SECONDS = 50;
const THAW_SECONDS = 90;
/** Seconds without icicles after they broke off. */
const REPAIR_SECONDS = [7, 16] as const;
const ICICLES_ON_HULL = 9;
/** Places along a barrel, as a share of its length. */
const BARREL_PLACES = [0.38, 0.62, 0.9];
const GLINTS = 7;
/** Swing of a glint has to be above this to be seen, so that few shine at a time. */
const SPARKLE = 0.8;
const FACING = 0.15;
const spot: Point = { x: 0, y: 0, z: 0 };
const out: Point = { x: 0, y: 0, z: 0 };
/** Ice on a hull: icicles at edges and barrel that break off with the first jolt, and light that jumps over the glaze. */
export class Glaze {
    private grown = 0;
    private wait = 0;
    private readonly offset: number;
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.offset = craft.random.int(0, 47);
    }
    update(craft: Craft, model: HullModel): void {
        const { elements } = this.kit, { dt, detail } = elements, ice = craft.cover?.ice ?? elements.ice;
        this.wait -= dt;
        const target = this.wait > 0 ? 0 : ice;
        this.grown += Math.min(dt / GROW_SECONDS, Math.max(-dt / THAW_SECONDS, target - this.grown));
        if (this.grown > FAINT && craft.isJolted && craft.random.chance(0.35)) {
            this.shatter(model);
        }
        if (this.kit.isSolid) {
            // A model wears its ice itself.
            return;
        }
        if (this.grown > FAINT) {
            this.hang(model, Math.round(ICICLES_ON_HULL * this.grown * (detail === Detail.Rich ? 1 : 0.6)));
        }
        if (ice > FAINT) {
            this.sparkle(model, ice);
        }
    }
    /** Everything that hangs down breaks off. */
    shatter(model: HullModel): void {
        const { ctx: { particles, random }, shard, clink, isSolid } = this.kit;
        if (this.grown < FAINT) {
            return;
        }
        const count = Math.round(ICICLES_ON_HULL * this.grown);
        this.forEachPlace(model, count, (x, y, z) => {
            particles.spawn(shard, x, y - 6, z, random.spread(110), random.range(10, 120), random.spread(110));
            if (random.chance(0.4) && !isSolid) {
                particles.spawn(clink, x, y, z);
            }
        });
        this.grown = 0;
        this.wait = random.range(...REPAIR_SECONDS);
    }
    private hang(model: HullModel, count: number): void {
        const { kit, grown } = this;
        this.forEachPlace(model, count, (x, y, z, index) => {
            const length = Math.min(ICICLES - 1, Math.floor(grown * (2.4 + ((index * 7 + this.offset) % 5) * 0.8)));
            // The picture is centred and hangs down from its place.
            const drop = (length + 2) / 2;
            const { up } = kit.elements;
            kit.stick(kit.sprites.icicle, length, kit.rows.master, x - up.x * drop, y - up.y * drop, z - up.z * drop, 0, false, 1, 3);
        });
    }
    /** Upper edges that the viewer sees, and the lower side of the barrel. */
    private forEachPlace({ body, barrel }: HullModel, count: number, visit: (x: number, y: number, z: number, index: number) => void): void {
        const { viewer } = this.kit.elements;
        const { rims } = body.shape;
        for (let i = 0; i < rims.length && count > 0; i++) {
            const rim = rims[(i + this.offset) % rims.length];
            body.outwards(rim, out);
            if (out.x * viewer.x + out.y * viewer.y + out.z * viewer.z > FACING) {
                body.toWorld(rim.x + rim.outX * 0.5, rim.y + rim.outY * 0.5, rim.top, spot);
                visit(spot.x, spot.y, spot.z, i);
                count--;
            }
        }
        if (barrel) {
            this.forEachBarrelPlace(barrel, visit);
        }
    }
    private forEachBarrelPlace(barrel: HullPart, visit: (x: number, y: number, z: number, index: number) => void): void {
        const { rear, front, tip } = barrel.shape;
        BARREL_PLACES.forEach((share, index) => {
            const { x, y, z } = barrel.toWorld(-rear + (rear + front) * share, tip[1], tip[2] - 1, spot);
            visit(x, y, z, index + 3);
        });
    }
    private sparkle(model: HullModel, ice: number): void {
        const { kit } = this;
        const { time } = kit.elements;
        for (let i = 0; i < GLINTS; i++) {
            const part = model.parts[i % model.parts.length];
            const { x, y, z } = part.toDeck(this.offset * 31 + i * 17, spot);
            // It depends on the place too, so that a moving hull flashes.
            const swing = Math.sin(time * 0.9 + i * 2.1 + (x - z) * 0.03);
            if (swing > 1 - (1 - SPARKLE) * ice * 1.6) {
                kit.stick(kit.sprites.glint, swing > 0.97 ? 2 : swing > 0.9 ? 1 : 0, kit.rows.master, x, y + 2, z, 0, false, 1, 4);
            }
        }
    }
}
