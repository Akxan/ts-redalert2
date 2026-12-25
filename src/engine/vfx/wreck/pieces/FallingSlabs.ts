import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../core/BodyPool";
import { PIXEL_RISE, type SpriteBatch } from "../../core/SpriteBatch";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import type { Material, Thing } from "../../core/VfxSignals";
import type { DebrisTypes } from "./DebrisTypes";
import type { PieceGroup } from "./LargePieces";
import { floorBelow, liftOverMap, snapTurn } from "./motion";
const MAX_SLABS = 72;
const FLAT = 1.25;
/** What a part of a wall is, for those who hear it land. */
const PANELS: Partial<Record<Material, Thing>> = { stone: "slab", metal: "sheet", wood: "plank", glass: "window" };
export interface SlabOptions {
    sprite: SpriteRef;
    image: number;
    row: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** Seconds it still holds in its place. */
    delay: number;
    /** Part of something that lies on the ground, not of a wall. */
    isFlat?: boolean;
    material: Material;
    /** What it bursts into. */
    fragments?: BodyType;
}
interface Slab extends SlabOptions {
    /** 0 stands upright, `FLAT` lies almost flat. */
    lean: number;
    leanSpeed: number;
    turn: number;
    spin: number;
}
/** Large parts of a building that lose their hold, fall, tip over and burst on the ground. */
export class FallingSlabs implements PieceGroup {
    private slabs: Slab[] = [];
    constructor(private ctx: VfxContext, private debris: DebrisTypes) { }
    get count(): number {
        return this.slabs.length;
    }
    add(options: SlabOptions): void {
        const { random } = this.ctx;
        if (this.slabs.length < MAX_SLABS) {
            this.slabs.push({ ...options, lean: 0, leanSpeed: PACE * random.range(0.4, 2.6), turn: 0, spin: PACE * random.spread(1.1) });
        }
    }
    update(dt: number): void {
        for (let i = this.slabs.length - 1; i >= 0; i--) {
            const slab = this.slabs[i];
            slab.delay -= dt;
            if (slab.delay > 0) {
                continue;
            }
            slab.vy -= GRAVITY * dt;
            slab.x += slab.vx * dt;
            slab.y += slab.vy * dt;
            slab.z += slab.vz * dt;
            slab.lean = Math.min(FLAT, slab.lean + slab.leanSpeed * dt);
            slab.turn += slab.spin * dt;
            const half = slab.isFlat ? 0 : slab.sprite.h[slab.image] * 0.5 * Math.cos(slab.lean) * PIXEL_RISE;
            const floor = floorBelow(this.ctx.ground, slab.x, slab.y, slab.z);
            if (slab.vy < 0 && slab.y - half < floor) {
                this.slabs.splice(i, 1);
                this.burst(slab, floor);
            }
        }
    }
    draw(batch: SpriteBatch): void {
        for (const slab of this.slabs) {
            const { sprite, image, x, y, z } = slab;
            batch.add(sprite, image, slab.row, x, y, z, 1, snapTurn(slab.turn), 1,
                this.ctx.light.tintAt(x, z), sprite.h[image] * 0.5 + 2 + liftOverMap(this.ctx.ground, x, y, z), 0, 1, Math.cos(slab.lean));
        }
    }
    private burst(slab: Slab, floor: number): void {
        const { ground, signals, random, bodies } = this.ctx;
        const { x, z, vy, sprite, image, fragments } = slab;
        const width = sprite.w[image];
        if (ground.isAwash(x, z, floor)) {
            this.debris.plunge(x, floor, z, width / 18);
            return;
        }
        this.debris.puff(x, floor, z, width);
        signals.clatter.emit({ x, y: floor, z, speed: -vy / PACE, material: slab.material, surface: ground.surfaceAt(x, z, floor), thing: PANELS[slab.material] });
        for (let i = fragments ? this.ctx.amount(width / 13) : 0; i > 0; i--) {
            const reach = width * 3;
            bodies.spawn(fragments!, x + random.spread(reach), floor + random.range(10, 60), z + random.spread(reach),
                slab.vx + random.spread(190), random.range(120, 380), slab.vz + random.spread(190), -1, slab.row);
        }
    }
}
