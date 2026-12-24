import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { Mover } from "../traffic/Mover";
import { Puff, type TrafficKit } from "../traffic/TrafficKit";
import { getGauge } from "../traffic/Treads";
import { Drive } from "../traffic/UnitProfile";
import { getOreKit, TRACES, type OreKit } from "./OreKit";
/** World units between two looks at what lies in front of a track, and between two steps. */
const ROLL_STEP = 38;
const WALK_STEP = 58;
/** Stones per look that a heavy tank presses out to the side of its tracks in the richest place, and grains. */
const STONES = 0.5;
const GRAINS = 1.5;
/** How often something breaks below a track, and how often a boot sends a stone rolling. */
const CRUSHING = 0.16;
const KICKING = 0.16;
/** World units per second of a usual tank. */
const FAST = 700;
/** World units around a track or a boot in which it gets hold of a stone. */
const SEARCH = 26;
/** Hulls, tracks and boots in a field of ore: stones jump aside, grind against each other and leave dust. */
export class Treading {
    private readonly ore: OreKit;
    constructor(private readonly kit: TrafficKit) {
        this.ore = getOreKit(kit.ctx);
    }
    /** For something on tracks or wheels, once per frame. */
    drive(mover: Mover): void {
        const { way, unit: { profile }, dirX, dirZ, speed } = mover, { kit, ore, kit: { ctx: { random, signals } } } = this;
        if (!ore.isShown) {
            return;
        }
        for (let mark = way.first(ROLL_STEP); mark <= way.last(ROLL_STEP); mark++) {
            // Both sides by turns, at the front end of the track.
            const side = mark & 1 ? 1 : -1, share = way.share(mark, ROLL_STEP), gauge = getGauge(profile.side) * side, ahead = profile.front * 0.7;
            const x = mover.fromX + (mover.x - mover.fromX) * share + dirX * ahead - dirZ * gauge;
            const z = mover.fromZ + (mover.z - mover.fromZ) * share + dirZ * ahead + dirX * gauge;
            const rich = ore.field.richnessAt(x, z);
            if (rich < TRACES) {
                continue;
            }
            const footing = kit.footing.read(x, mover.y, z), pace = Math.min(1.3, speed / FAST);
            if (footing.onDeck || footing.water) {
                continue;
            }
            const kind = ore.kindAt(x, z), weight = profile.drive === Drive.Tracks ? 0.45 + 0.55 * profile.heft : 0.3 + 0.4 * profile.heft;
            const outX = -dirZ * side, outZ = dirX * side;
            if (kit.amount(STONES * rich * weight)) {
                const out = random.range(35, 130) * (0.5 + 0.5 * pace), along = random.range(-0.1, 0.35) * speed;
                ore.kick(kind, x + outX * profile.side * 0.2, z + outZ * profile.side * 0.2, SEARCH,
                    outX * out + dirX * along, random.range(30, 110) * (0.6 + 0.5 * pace), outZ * out + dirZ * along);
            }
            ore.spray(kind, GRAINS * rich * weight, x, footing.y, z, outX * 40 + dirX * speed * 0.15, outZ * 40 + dirZ * speed * 0.15, 90 + 70 * pace, 45);
            if (footing.dust && kit.amount(rich * weight * (0.35 + 0.5 * pace))) {
                kit.puff(footing, weight > 0.7 && random.chance(0.25) ? Puff.Big : Puff.Usual, x, z, outX * 30 - dirX * speed * 0.06, outZ * 30 - dirZ * speed * 0.06, 40,
                    footing.snow ? undefined : ore.dustRow(kind));
            }
            if (random.chance(CRUSHING * rich)) {
                signals.ore.emit({ what: "crush", x, y: footing.y, z, strength: Math.min(1, rich * weight * (0.5 + 0.6 * pace)) });
            }
        }
    }
    /** For whoever walks. What one hears of it comes with the steps. */
    walk(mover: Mover): void {
        const { way, unit: { profile, crawling }, speed } = mover, { kit, ore, kit: { ctx: { random, quality } } } = this;
        if (!ore.isShown || quality.tier < EffectsQuality.Medium) {
            return;
        }
        for (let mark = way.first(WALK_STEP); mark <= way.last(WALK_STEP); mark++) {
            const x = mover.x + random.spread(12), z = mover.z + random.spread(12), rich = ore.field.richnessAt(x, z);
            if (rich < TRACES || !kit.amount(rich * KICKING * (profile.drive === Drive.Legs ? 4 : crawling ? 0.4 : 1))) {
                continue;
            }
            const footing = kit.footing.read(x, mover.y, z), kind = ore.kindAt(x, z), length = speed || 1;
            if (footing.onDeck || footing.water) {
                continue;
            }
            const push = random.range(0.25, 0.6) * Math.min(260, speed);
            ore.kick(kind, x, z, SEARCH, (mover.vx / length) * push + random.spread(22), random.range(18, 60), (mover.vz / length) * push + random.spread(22));
            ore.spray(kind, 1, x, footing.y, z, mover.vx * 0.15, mover.vz * 0.15, 60, 30);
        }
    }
}
