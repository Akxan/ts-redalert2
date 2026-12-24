import type { Struck } from "../hits/HitSurfaces";
import { HitSource } from "../hits/HitSource";
import type { HitRow } from "../hits/hitTable";
import type { HitTools } from "../hits/HitTools";
import type { Blow } from "../hits/MatchBlows";
import { flyOn, LOUD, rebound } from "../hits/sparks";
import { ironclad } from "./ironclad";
import type { Shells } from "./Shells";
/** Seconds after which a small hit may start another wave: the bullets of a burst are one of them. */
const PAUSE = 0.32;
/** What bursts when it meets something that does not give way. */
const FRAGILE = new Set([HitSource.Rocket, HitSource.Artillery, HitSource.Bomb, HitSource.Torpedo, HitSource.Blast]);
/** Shots at the iron of the curtain: they glance off in a fan of sparks, the shell rings, and a wave of light runs through it. */
export class Ricochets {
    constructor(private readonly shells: Shells) {
        ironclad.onShot = (tools, struck, blow, row) => this.show(tools, struck, blow, row);
    }
    private show(tools: HitTools, struck: Struck, blow: Blow, { push }: HitRow): void {
        const { ctx, types, motion } = tools, { random, particles, kit, palette, signals } = ctx;
        const { target, source, force } = blow, { x, y, z, outX, outY, outZ } = struck;
        if (push <= 0) {
            return;
        }
        const strength = Math.min(1, 0.22 + 0.78 * push) * (0.7 + 0.3 * force), isLoud = push >= LOUD, isElectric = source === HitSource.Tesla;
        this.ring(target, x, y, z, strength, isLoud);
        const way = rebound(struck, blow);
        particles.spawn(types.star[isLoud ? 1 : 0], x + outX * 6, y + outY * 6, z + outZ * 6, 0, 0, 0, 1, isElectric ? palette.row("electric") : -1, 1.4);
        // Most of them go on along the way of the shot, some spray to all sides close above the iron.
        for (let n = ctx.amount(isElectric ? 9 : 3 + 25 * strength * strength); n > 0; n--) {
            const speed = random.range(220, 460 + 1250 * strength), wide = 0.12 + 0.95 * random.next() ** 2.2;
            particles.spawn(isElectric ? types.crackle : kit.spark, x + outX * 4, y + outY * 4, z + outZ * 4, (way.x + random.spread(wide) + outX * 0.15) * speed,
                (way.y * 0.55 + random.range(-0.1, 0.5)) * speed * 0.8, (way.z + random.spread(wide) + outZ * 0.15) * speed, 1, -1, random.range(1, 2.1));
        }
        if (FRAGILE.has(source)) {
            // It breaks apart, nothing of it burns.
            kit.burst(kit.chip, ctx.amount(7), x + outX * 8, y, z + outZ * 8, 330, 520, 1, palette.row("oil"));
            for (let n = ctx.amount(3); n > 0; n--) {
                particles.spawn(kit.smoke, x + outX * 14, y + 8, z + outZ * 14, outX * 90 + random.spread(70), random.range(40, 120), outZ * 90 + random.spread(70), 1, palette.row("smoke"));
            }
        }
        else {
            flyOn(tools, struck, way, source, 1);
        }
        if (isLoud) {
            kit.flash(x + outX * 30, y + 20, z + outZ * 30, 250, isElectric ? "electric" : "gold", 0.13, 0.85);
            // Dust that lay between the plates.
            for (let n = ctx.amount(4); n > 0; n--) {
                particles.spawn(kit.wisp, x + random.spread(26), y + random.spread(16), z + random.spread(26), way.x * 130 + random.spread(60), random.range(20, 90), way.z * 130 + random.spread(60), 1, palette.row("oil"));
            }
            motion.shake(target, random.sign() * 0.22 * push, 0.12);
        }
        signals.iron.emit({ x, y, z, kind: "ricochet", strength });
    }
    /** The shell lights up, and a wave runs from the place of the hit over all of it. */
    private ring(target: object, x: number, y: number, z: number, strength: number, isLoud: boolean): void {
        const guard = this.shells.guards.get(target);
        if (!guard?.figure || !guard.shell) {
            return;
        }
        guard.flare = Math.max(guard.flare, 0.75 * strength);
        if (isLoud || guard.ripple > PAUSE) {
            const { place } = guard.figure;
            guard.shell.hit.set(x - place.x, y - place.y, z - place.z);
            guard.ripple = 0;
        }
    }
}
