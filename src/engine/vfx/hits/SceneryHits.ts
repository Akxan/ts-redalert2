import type { BodyType } from "../core/BodyPool";
import { getDustRow, getFabricTypes, getMaterial, type SmallFabric } from "../wreck/death/fabric";
import { describeBridge, describeSmallThing } from "../wreck/match/describe";
import type { MatchBridge } from "../wreck/match/matchTypes";
import { HitSource } from "./HitSource";
import { Force, getForceLevel, HIT_TABLE } from "./hitTable";
import type { HitTools } from "./HitTools";
import type { HitTarget } from "./matchTypes";
import type { Blow } from "./MatchBlows";
/** World units above the ground at which a wall and the deck of a bridge are hit. */
const WALL_HEIGHT = [35, 80] as const;
const DECK_HEIGHT = 12;
/** Hits on walls, fences and bridges of the classic view. They are part of the picture of the map: pieces fly off, the match changes their picture itself. */
export class SceneryHits {
    constructor(private tools: HitTools) { }
    strike({ target, source, force, dx, dz, isBlocked, isSplash }: Blow): void {
        const row = HIT_TABLE[source];
        if (row.push <= 0) {
            return;
        }
        const { ctx, types } = this.tools;
        const { random, particles, bodies, kit, palette, signals } = ctx;
        const bridge = asBridge(target);
        const { x: left, y: ground, z: top, width, depth, fabric } = bridge ? describeBridge(bridge) : describeSmallThing(target);
        const x = left + width * random.range(0.3, 0.7) - dx * 40;
        const z = top + depth * random.range(0.3, 0.7) - dz * 40;
        const y = ground + (bridge ? DECK_HEIGHT : random.range(...WALL_HEIGHT));
        signals.strike.emit({ x, y, z, force, isBlocked, material: getMaterial(fabric), source, isSplash, fabric });
        if (isBlocked) {
            particles.spawn(types.star[0], x, y, z, 0, 0, 0);
            return;
        }
        const dust = getDustRow(palette, fabric);
        const cloud = types.getCloudRow(fabric);
        const level = getForceLevel(force);
        for (let n = ctx.amount(2 + 7 * force); n > 0; n--) {
            const speed = random.range(80, 240 + 240 * force);
            particles.spawn(kit.chip, x, y, z, random.spread(130) - dx * speed, random.range(60, 260 + 200 * force), random.spread(130) - dz * speed, 1, dust);
        }
        for (let n = ctx.amount(1 + 3 * force); n > 0; n--) {
            particles.spawn(types.wallDust[bridge && level !== Force.Graze ? 1 : 0], x, y, z, random.spread(60) - dx * 60, random.range(0, 70),
                random.spread(60) - dz * 60, 1, cloud);
        }
        for (let n = level === Force.Graze ? 0 : ctx.amount((1 + 3 * force) / row.count); n > 0; n--) {
            // What breaks off falls to both sides.
            const speed = random.sign() * random.range(35, 150);
            bodies.spawn(random.pick(this.getPieces(fabric)), x, y, z, dx * speed + random.spread(50), random.range(50, 190), dz * speed + random.spread(50));
        }
        if (source === HitSource.Tesla) {
            kit.burst(types.crackle, ctx.amount(6), x, y, z, 220, 260);
        }
    }
    private getPieces(fabric: SmallFabric): BodyType[] {
        const { debris } = this.tools.types;
        return fabric === "sand" ? [debris.brick] : getFabricTypes(debris, fabric);
    }
}
function asBridge(target: HitTarget): MatchBridge | undefined {
    const overlay = target as HitTarget & MatchBridge;
    return overlay.isBridge?.() ? overlay : undefined;
}
