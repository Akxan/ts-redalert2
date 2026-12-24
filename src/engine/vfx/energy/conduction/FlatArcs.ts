import type { VfxContext } from "../../core/VfxContext";
import { ELECTRIC } from "../beamColors";
import { hash } from "../beams";
import { PixelStrokes } from "../PixelStrokes";
import { STROKE_ORDER } from "../StrokeFx";
import { getCraterNearer } from "../surface";
import { CurrentTree, SPREAD } from "./CurrentTree";
import type { StrikeLook } from "./ArcField";
import type { Current } from "./Current";
import type { Wetland } from "./Wetland";
const FLOOR_ROOM = 6000;
const FRONT_ROOM = 800;
/** Pixels that an arc on the ground lies nearer to the viewer, and one that climbs up on somebody. */
const NEARER = 5;
const FRONT_NEARER = 26;
/** Sparks on a cell that the current gets to, how often in a second they jump, and world units that one is long. */
const GLITTER = 2;
const JUMPS = 16;
const DOT = 7;
const TILE = 256;
/** The arcs of the classic view: hard lines of whole pixels on the grid of the map. */
export class FlatArcs {
    private readonly floor = new PixelStrokes(FLOOR_ROOM, -0.38, true);
    private readonly front = new PixelStrokes(FRONT_ROOM, STROKE_ORDER);
    private readonly trees: (CurrentTree | undefined)[] = [];
    constructor(private readonly ctx: VfxContext) {
        ctx.root.add(this.floor.mesh, this.front.mesh);
    }
    /** The ways of a strike. They stay here as long as it is seen. */
    getTree(number: number): CurrentTree {
        return (this.trees[number] ??= new CurrentTree());
    }
    begin(): void {
        this.floor.begin();
        this.front.begin();
    }
    /** @param isAloft It is in the air, in front of everything */
    draw(number: number, { age, light, broken, pace, seed, width }: Readonly<StrikeLook>, isAloft = false): void {
        const { ctx, floor, front } = this, { count, x, y, z, parent, time, weight, wet, branch } = this.getTree(number), now = age * pace, flicker = Math.floor(age * 30);
        for (let node = 1; node < count; node++) {
            const from = parent[node], own = weight[node], grown = Math.min(1, (now - time[from]) / Math.max(0.0001, time[node] - time[from]));
            if (grown <= 0 || hash(node, seed * 91) < broken * 1.5 - 0.5 * own || hash(branch[node], flicker) > 0.35 + light) {
                continue;
            }
            const toX = x[from] + (x[node] - x[from]) * grown, toY = y[from] + (y[node] - y[from]) * grown, toZ = z[from] + (z[node] - z[from]) * grown;
            // What climbs or leaps has nothing wet below it.
            const isOnGround = !isAloft && wet[node] > 0, strokes = isOnGround ? floor : front;
            const nearer = isOnGround ? NEARER + getCraterNearer(ctx, x[node], y[node], z[node]) : FRONT_NEARER, power = own * light;
            if (own > 0.16) {
                strokes.add(x[from], y[from], z[from], toX, toY, toZ, 3 + Math.round(own * width * 0.7), ELECTRIC.dark, 0.4 + 0.4 * power, nearer);
            }
            strokes.add(x[from], y[from], z[from], toX, toY, toZ, own > 0.85 && light > 0.6 ? 3 : own > 0.42 ? 2 : 1, power > 0.3 ? ELECTRIC.core : power > 0.16 ? ELECTRIC.light : ELECTRIC.bright,
                own > 0.2 ? 1 : 0.7, nearer + 1);
        }
    }
    /** Sparks all over the water that it runs through show how far it gets. @param share Of the usual number of them */
    glitter({ path, x, z, y, age, start, seed, light, broken }: Current, land: Wetland, share: number): void {
        const reached = (age - start) * SPREAD, tick = Math.floor(age * JUMPS);
        land.enclose(path, y);
        for (let cell = 0; cell < path.length; cell++) {
            const { tile: { rx, ry }, share: power } = path[cell], chance = share * (0.3 + 0.5 * Math.sqrt(power)) * (1 - broken);
            for (let spark = 0; spark < GLITTER; spark++) {
                const own = cell * GLITTER + spark;
                if (hash(own, tick * 1.7 + seed) > chance) {
                    continue;
                }
                const atX = (rx + hash(own, tick + seed * 71)) * TILE, atZ = (ry + hash(own + 0.5, tick + seed * 37)) * TILE;
                if (Math.hypot(atX - x, atZ - z) > reached || land.carry(atX, atZ) < 0.2) {
                    continue;
                }
                const atY = land.height(atX, atZ);
                this.floor.add(atX - DOT, atY, atZ + DOT, atX + DOT, atY, atZ - DOT, 1, light > 0.5 ? ELECTRIC.core : ELECTRIC.light, 0.9, NEARER);
            }
        }
    }
    end(): void {
        this.floor.end();
        this.front.end();
    }
    dispose(): void {
        for (const batch of [this.floor, this.front]) {
            batch.mesh.removeFromParent();
            batch.dispose();
        }
    }
}
