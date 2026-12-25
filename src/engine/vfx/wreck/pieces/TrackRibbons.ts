import { GRAVITY, PACE } from "@/engine/view3d/things/proportions";
import { SpriteFlag, type SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Place } from "../solid/Solid";
import type { MachineSprites } from "../sprites/machineSprites";
import { VOXEL } from "../units";
import type { DebrisTypes } from "./DebrisTypes";
import type { PieceGroup } from "./LargePieces";
import { floorBelow, liftOverMap } from "./motion";
/** Tracks that can lie around for each quality tier. */
const LIMITS = [0, 0, 1, 4, 8, 12];
const LINKS = 13;
/** Distance from one pair of links to the next, in world units. */
const LINK_LENGTH = 6.6 * VOXEL;
const CONSTRAINT_ROUNDS = 5;
const MAX_STEP = 1 / 50;
const REST_SECONDS = 6;
const KEEP_SECONDS = 26;
const FADE_SECONDS = 4;
/** Height of the links above the ground. */
const THICKNESS = 9;
/** Slower contacts make no noise. */
const LOUD_SPEED = 200 * PACE;
interface Ribbon {
    /** x, y, z of each joint now and one step ago. */
    now: Float32Array;
    before: Float32Array;
    /** Drives the first joint along the ground until it lets go. */
    image: number;
    age: number;
    hasLanded: boolean;
}
export interface RibbonOptions {
    /** Places of the track around its wheels, from its upper front end backwards and down to its lower front end. */
    path: readonly Place[];
    /** Speed it leaves with. */
    vx: number;
    vy: number;
    vz: number;
}
/** Tracks of tanks that jump off their wheels, unroll and stay on the ground like a ribbon. */
export class TrackRibbons implements PieceGroup {
    private ribbons: Ribbon[] = [];
    private row: number;
    constructor(private ctx: VfxContext, private debris: DebrisTypes, private sprites: MachineSprites) {
        this.row = ctx.palette.row("master");
    }
    get count(): number {
        return this.ribbons.length;
    }
    throwOff({ path, vx, vy, vz }: RibbonOptions): void {
        const { random, quality } = this.ctx;
        const limit = LIMITS[quality.tier];
        if (!limit) {
            return;
        }
        if (this.ribbons.length >= limit) {
            this.ribbons.shift();
        }
        const now = new Float32Array((LINKS + 1) * 3);
        const before = new Float32Array(now.length);
        for (let i = 0; i <= LINKS; i++) {
            const { x, y, z } = pickAlong(path, i / LINKS);
            // The front end is torn, so it whips farther than the rest.
            const whip = 1.5 - i / LINKS;
            now.set([x, y, z], i * 3);
            before.set([x - (vx * whip + random.spread(40 * PACE)) * MAX_STEP, y - vy * whip * MAX_STEP, z - (vz * whip + random.spread(40 * PACE)) * MAX_STEP], i * 3);
        }
        this.ribbons.push({ now, before, image: random.int(0, this.sprites.link.variants - 1), age: 0, hasLanded: false });
    }
    update(dt: number): void {
        for (const ribbon of this.ribbons) {
            ribbon.age += dt;
            if (ribbon.age < REST_SECONDS) {
                const steps = Math.min(5, Math.max(1, Math.round(dt / MAX_STEP)));
                for (let i = 0; i < steps; i++) {
                    this.step(ribbon);
                }
            }
        }
        this.ribbons = this.ribbons.filter(({ age }) => age < KEEP_SECONDS);
    }
    draw(batch: SpriteBatch): void {
        const { ctx, sprites: { link } } = this;
        for (const { now, image, age } of this.ribbons) {
            const coverage = Math.min(1, (KEEP_SECONDS - age) / FADE_SECONDS);
            for (let i = 0; i < LINKS; i++) {
                const a = i * 3;
                const x = (now[a] + now[a + 3]) / 2;
                const y = (now[a + 1] + now[a + 4]) / 2;
                const z = (now[a + 2] + now[a + 5]) / 2;
                const dx = now[a + 3] - now[a];
                const dy = now[a + 4] - now[a + 1];
                const dz = now[a + 5] - now[a + 2];
                const right = (dx - dz) * Math.SQRT1_2;
                const isFlat = Math.abs(dy) < 0.5 * Math.hypot(dx, dz);
                // On the ground the shader shortens everything that points up the screen.
                const down = (dx + dz) * Math.SQRT1_2 * (isFlat ? 1 : 0.5) - (isFlat ? 0 : dy * 0.87);
                batch.add(link, image, this.row, x, y, z, 1, Math.atan2(down, right), coverage, ctx.light.tintAt(x, z),
                    5 + liftOverMap(ctx.ground, x, y, z), isFlat ? SpriteFlag.Ground : SpriteFlag.None);
            }
        }
    }
    private step(ribbon: Ribbon): void {
        const { now, before } = ribbon;
        const fall = GRAVITY * MAX_STEP * MAX_STEP;
        for (let i = 0; i < now.length; i += 3) {
            const x = now[i];
            const y = now[i + 1];
            const z = now[i + 2];
            now[i] += (x - before[i]) * 0.99;
            now[i + 1] += (y - before[i + 1]) * 0.99 - fall;
            now[i + 2] += (z - before[i + 2]) * 0.99;
            before[i] = x;
            before[i + 1] = y;
            before[i + 2] = z;
        }
        for (let round = 0; round < CONSTRAINT_ROUNDS; round++) {
            for (let i = 0; i < now.length - 3; i += 3) {
                hold(now, i, i + 3);
            }
        }
        for (let i = 0; i < now.length; i += 3) {
            this.meetGround(ribbon, i);
        }
    }
    private meetGround(ribbon: Ribbon, i: number): void {
        const { now, before } = ribbon;
        const floor = floorBelow(this.ctx.ground, now[i], now[i + 1], now[i + 2]) + THICKNESS;
        if (now[i + 1] >= floor) {
            return;
        }
        const speed = (before[i + 1] - now[i + 1]) / MAX_STEP;
        if (!ribbon.hasLanded && speed > LOUD_SPEED) {
            ribbon.hasLanded = true;
            this.debris.hitHard(now[i], floor - THICKNESS, now[i + 2], speed / PACE, "metal", 3, "links");
        }
        now[i + 1] = before[i + 1] = floor;
        before[i] += (now[i] - before[i]) * 0.35;
        before[i + 2] += (now[i + 2] - before[i + 2]) * 0.35;
    }
}
/** Keeps the length of a link. */
function hold(points: Float32Array, a: number, b: number): void {
    const dx = points[b] - points[a];
    const dy = points[b + 1] - points[a + 1];
    const dz = points[b + 2] - points[a + 2];
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const share = ((length - LINK_LENGTH) / length) * 0.5;
    points[a] += dx * share;
    points[a + 1] += dy * share;
    points[a + 2] += dz * share;
    points[b] -= dx * share;
    points[b + 1] -= dy * share;
    points[b + 2] -= dz * share;
}
/** Point after some share of a line through several places. */
function pickAlong(path: readonly Place[], share: number): Place {
    const at = Math.min(path.length - 1.001, share * (path.length - 1));
    const from = path[Math.floor(at)];
    const to = path[Math.floor(at) + 1];
    const rest = at - Math.floor(at);
    return { x: from.x + (to.x - from.x) * rest, y: from.y + (to.y - from.y) * rest, z: from.z + (to.z - from.z) * rest };
}
