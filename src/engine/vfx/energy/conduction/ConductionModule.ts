import { EventType } from "@/game/event/EventType";
import type { ConductionEvent } from "@/game/event/ConductionEvent";
import type { QualityProfile } from "@/performance/quality/VisualQuality";
import type { LampSink } from "../../core/LampLight";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../../core/VfxContext";
import { ArcField, type StrikeLook } from "./ArcField";
import { createBuild, measure } from "./bodies";
import { Current } from "./Current";
import { CurrentTree } from "./CurrentTree";
import { LEVELS, type VoltLevel } from "./levels";
import { SkinArcs } from "./SkinArcs";
import type { VoltContext } from "./tools";
import { WaterGlow } from "./WaterGlow";
import { Wetland } from "./Wetland";
const MOST_CURRENTS = 12;
/** World units beyond the edge of the screen at which a current is still worth it. */
const MARGIN = 1100;
/** Half the width of the main channel and how far it glows, in world units, for the strongest shot of a weapon. */
const WIDTH = 5.4;
const GLOW = 38;
/** How much more a bolt from the sky is. */
const BOLT = 1.55;
/** Later strikes find their way already: they are there at once. */
const PACE = 5;
/** Seconds that the strike before is still seen, and in which it goes out. */
const AFTERGLOW = 0.07;
const TAU = Math.PI * 2;
/** Lamps of the 3D view. */
const LAMP_COLOR = 0x8fbcff;
const build = createBuild();
/** Lamps that belong to one current: x, y, z and how much of the light they have. */
const LAMP_ROOM = 6;
/** Electricity that runs through water and over wet ground, as far as the match says it gets. */
export class ConductionModule implements VfxModule {
    readonly name = "conduction";
    private ctx!: VoltContext;
    private world?: VfxWorld;
    private land!: Wetland;
    private arcs!: ArcField;
    private glow!: WaterGlow;
    private skins!: SkinArcs;
    private level: VoltLevel = LEVELS[0];
    private readonly tree = new CurrentTree();
    private readonly currents = Array.from({ length: MOST_CURRENTS }, () => new Current());
    private readonly lamps = Array.from({ length: MOST_CURRENTS }, () => new Float32Array(LAMP_ROOM * 4));
    private readonly look: StrikeLook = { age: 0, light: 0, broken: 0, seed: 0, pace: 1, width: WIDTH, glow: GLOW, time: 0 };
    private readonly height = (x: number, z: number) => this.land.height(x, z);
    private running = 0;
    private isSolid = false;
    init(ctx: VfxContext): void {
        const tools = (this.ctx = ctx as VoltContext);
        this.land = new Wetland(tools);
        this.arcs = new ArcField(ctx.root);
        this.glow = new WaterGlow(tools, ctx.random);
        this.skins = new SkinArcs(ctx.root);
        this.applyLevel();
        tools.lamps?.add(this);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        world.on(EventType.Conduction, (event: ConductionEvent) => this.start(event));
    }
    onQualityChange(_profile: QualityProfile): void {
        this.applyLevel();
    }
    /** Current goes into water or wet ground. */
    start(event: ConductionEvent): void {
        const { position: { x, y, z }, path } = event, { ctx, level, currents } = this;
        if (!path.length || !level.currents || !this.world?.isRevealed(x, z) || !ctx.view.contains(x, y, z, MARGIN)) {
            return;
        }
        // The one that is nearly over makes room.
        let number = -1, most = -1;
        for (let i = 0; i < level.currents; i++) {
            const { isOver, age, seconds } = currents[i], done = isOver ? Infinity : age / seconds;
            if (done > most) {
                most = done;
                number = i;
            }
        }
        const current = currents[number];
        current.begin(event, ctx.random, level.strikes);
        this.land.enclose(path, y);
        current.y = this.land.height(x, z);
        this.arcs.hide(number * 2);
        this.arcs.hide(number * 2 + 1);
        if (this.isSolid && level.hasGlow) {
            this.glow.begin(number, current);
        }
        this.enter(current);
        this.running = Math.max(this.running, 1);
    }
    update({ dt, time }: VfxFrame): void {
        this.isSolid = this.arcs.prepare();
        if (this.isSolid) {
            this.glow.prepare();
            this.skins.prepare();
        }
        if (!this.running) {
            return;
        }
        this.running = 0;
        this.look.time = time % 2048;
        this.skins.begin(time);
        for (let number = 0; number < MOST_CURRENTS; number++) {
            const current = this.currents[number];
            if (current.isOver) {
                continue;
            }
            if (current.advance(dt)) {
                this.strike(number, current);
            }
            if (current.isOver) {
                this.arcs.hide(number * 2);
                this.arcs.hide(number * 2 + 1);
                this.glow.hide(number);
                this.lamps[number].fill(0);
                continue;
            }
            this.running++;
            this.show(number, current);
            this.touch(current);
            this.scatter(current, dt);
        }
        this.skins.end();
    }
    /** Lights up the shore, hulls and faces, see `LampBatches`. */
    light(sink: LampSink): void {
        if (!this.running) {
            return;
        }
        for (let number = 0; number < MOST_CURRENTS; number++) {
            const { isOver, light, isBolt, power } = this.currents[number], lamps = this.lamps[number];
            for (let at = 0; !isOver && at < lamps.length; at += 4) {
                const share = lamps[at + 3];
                if (share > 0) {
                    sink.add(lamps[at], lamps[at + 1], lamps[at + 2], (300 + 260 * share) * (isBolt ? 1.7 : 0.8 + 0.4 * power), LAMP_COLOR, light * share * (isBolt ? 1.5 : 1));
                }
            }
        }
    }
    dispose(): void {
        this.ctx.lamps?.delete(this);
        this.arcs.dispose();
        this.glow.dispose();
        this.skins.dispose();
    }
    private applyLevel(): void {
        const level = (this.level = LEVELS[this.ctx.quality.tier] ?? LEVELS[0]);
        this.skins.limit = level.skins;
    }
    /** Another way through the water: no two strikes are the same. */
    private strike(number: number, current: Current): void {
        const { ctx: { random }, land, level, tree } = this, { x, z, goals, victims, strike } = current;
        land.enclose(current.path, current.y);
        current.aim(random, land, level.goals);
        tree.grow(random, x, z, goals, land, {
            leaders: Math.round(level.leaders * (current.isBolt ? 1.5 : 1)), most: level.kinks, twigs: level.twigs,
        });
        tree.settle(this.height);
        for (const victim of victims) {
            const node = victim.goal < 0 ? -1 : goals.node[victim.goal];
            if (!strike && node >= 0) {
                victim.time = tree.time[node];
            }
        }
        this.climb(current);
        this.placeLamps(number, current);
        if (this.isSolid) {
            this.arcs.write(number * 2 + (strike & 1), tree);
            if (level.hasGlow) {
                this.glow.paint(number, current, tree);
            }
        }
        this.spray(current);
    }
    /** Arcs leave the water and climb up on whoever is in it: around legs, along a hull, up to its aerials. */
    private climb({ goals, victims }: Current): void {
        const { ctx, ctx: { random }, tree, world } = this;
        let left = this.level.climbs;
        for (const { obj, goal, force } of victims) {
            const node = goal < 0 ? -1 : goals.node[goal];
            if (node < 0 || left <= 0 || !measure(ctx, world!, obj, build)) {
                continue;
            }
            const isSmall = build.halfLength < 60, steps = isSmall ? 4 : 6, cos = Math.cos(build.angle), sin = Math.sin(build.angle);
            for (let arc = isSmall ? 2 : 4; arc > 0 && left > 0; arc--, left--) {
                let angle = random.next() * TAU, up = 0, from = node;
                const turn = random.sign() * random.range(0.15, 0.7), most = build.height * random.range(0.55, 1);
                for (let step = 0; step < steps && from >= 0; step++) {
                    const along = Math.cos(angle) * build.halfLength * 0.8, aside = Math.sin(angle) * build.halfWidth * 0.8;
                    from = tree.climb(from, build.x + cos * along + sin * aside + random.spread(4), build.y + 3 + up, build.z - sin * along + cos * aside + random.spread(4),
                        (0.62 - 0.07 * step) * force);
                    angle += turn * random.range(0.3, 1.5);
                    up = Math.min(most, up + (most / (steps - 1)) * random.range(0.5, 1.5));
                }
            }
        }
    }
    /** The first one stands where the current goes in, the others along its main ways. */
    private placeLamps(number: number, { x, y, z }: Current): void {
        const lamps = this.lamps[number], { tree, ctx: { random }, level } = this;
        lamps.fill(0);
        lamps.set([x, y + 70, z, 1]);
        for (let lamp = 1; lamp < Math.min(level.lamps, LAMP_ROOM); lamp++) {
            for (let look = 0; look < 6; look++) {
                const node = random.int(1, tree.count - 1), weight = tree.weight[node];
                if (weight > 0.22 && Math.hypot(tree.x[node] - x, tree.z[node] - z) > 260) {
                    lamps.set([tree.x[node], tree.y[node] + 34, tree.z[node], 0.35 + 0.5 * weight], lamp * 4);
                    break;
                }
            }
        }
    }
    private show(number: number, current: Current): void {
        const { arcs, look, isSolid } = this, { strike, since, light, broken, seed, isBolt, power } = current;
        if (strike < 0 || !isSolid) {
            return;
        }
        const size = isBolt ? BOLT : 0.72 + 0.32 * power;
        look.width = WIDTH * size;
        look.glow = GLOW * size;
        look.age = since;
        look.light = light * (isBolt ? 1.25 : 1);
        look.broken = broken;
        look.seed = (seed + strike * 0.37) % 1;
        look.pace = strike ? PACE : 1;
        arcs.show(number * 2 + (strike & 1), look);
        if (strike && since < AFTERGLOW) {
            // The channel of the strike before cools down: it turns violet and falls to pieces.
            look.age = 0.35 + since;
            look.light = 0.45 * (1 - since / AFTERGLOW);
            look.broken = 0.35 + (0.65 * since) / AFTERGLOW;
            look.seed = (seed + (strike - 1) * 0.37) % 1;
            look.pace = PACE;
            arcs.show(number * 2 + 1 - (strike & 1), look);
        }
        else {
            arcs.hide(number * 2 + 1 - (strike & 1));
        }
        if (this.level.hasGlow) {
            this.glow.show(number, current, this.level.sparks);
        }
    }
    /** Arcs all over whoever it has got to. */
    private touch({ victims, age, light, broken }: Current): void {
        const { ctx, world, skins, isSolid } = this;
        for (const { obj, time, force, seed } of victims) {
            const since = age - time;
            if (since >= 0 && isSolid && measure(ctx, world!, obj, build) && build.isSolid) {
                skins.add(build.x, build.y, build.z, Math.max(build.halfLength, build.halfWidth), build.height, (0.35 + 0.65 * light) * force * (1 - broken), Math.min(1, since / 0.1), seed);
            }
        }
    }
    /** The bolt goes in: a flash, a crown of water and a burst of steam. */
    private enter({ x, y, z, isBolt, power }: Current): void {
        const { ctx, land } = this, { kit, random, particles, signals } = ctx, size = isBolt ? 1.6 : 0.6 + 0.5 * power;
        const isOpen = land.isOpen(x, z);
        kit.flash(x, y + 20, z, 330 * size, "electric", 0.3, 1);
        kit.burst(kit.droplet, ctx.amount(16 * size), x, y + 4, z, 170 * size, 520 * size);
        for (let i = ctx.amount(9 * size); i > 0; i--) {
            const angle = random.next() * TAU, way = random.range(4, 46) * size;
            particles.spawn(kit.steam, x + Math.cos(angle) * way, y + random.range(4, 30), z + Math.sin(angle) * way, Math.cos(angle) * random.range(20, 110), random.range(90, 260) * size,
                Math.sin(angle) * random.range(20, 110), random.range(0.8, 1.5) * size);
        }
        if (isOpen) {
            particles.spawn(isBolt || power > 0.6 ? kit.wideCrown : kit.splashCrown, x, y, z);
            particles.spawn(kit.wideRipple, x, y, z);
            signals.ripple.emit({ x, z, radius: 90 * size, height: 16 * size });
        }
    }
    /** With every strike water jumps up along the arcs, and rings run out from there. */
    private spray(current: Current): void {
        const { ctx, tree } = this, { kit, random, particles, signals } = ctx, size = current.isBolt ? 1.5 : 1;
        for (let i = ctx.amount(9 * size); i > 0; i--) {
            const node = random.int(0, tree.count - 1), force = 0.4 + tree.weight[node];
            if (tree.lift[node] > 0 || tree.wet[node] <= 0) {
                continue;
            }
            const x = tree.x[node], y = tree.y[node], z = tree.z[node];
            for (let drop = random.int(1, 3); drop > 0; drop--) {
                particles.spawn(kit.droplet, x, y + 3, z, random.spread(60), random.range(120, 330) * force, random.spread(60));
            }
            if (tree.wet[node] >= 0.9 && random.chance(0.5)) {
                particles.spawn(kit.ripple, x, y, z);
            }
            if (random.chance(0.45)) {
                particles.spawn(kit.steam, x, y + 6, z, random.spread(24), random.range(20, 70), random.spread(24), random.range(0.5, 0.9));
            }
            if (i === 1 && tree.wet[node] >= 0.9) {
                signals.ripple.emit({ x, z, radius: 40, height: 5 * size });
            }
        }
        // Where it cannot go on it spits sparks: at the bank, on stones and reeds.
        for (let i = 0, count = ctx.amount(Math.min(6, tree.endCount)); i < count; i++) {
            const node = tree.ends[i];
            kit.burst(kit.spark, random.int(2, 4), tree.x[node], tree.y[node] + 4, tree.z[node], 130, 260, 0.7, ctx.palette.row("electric"));
        }
    }
    /** Steam as long as it burns, at the place where it goes in. */
    private scatter({ x, y, z, light, isBolt }: Current, dt: number): void {
        const { ctx, ctx: { random, particles, kit } } = this;
        if (dt > 0 && random.chance(dt * (isBolt ? 42 : 20) * light) && ctx.amount(1)) {
            particles.spawn(kit.steam, x + random.spread(40), y + 8, z + random.spread(40), random.spread(40), random.range(60, 150), random.spread(40), random.range(0.7, 1.3));
        }
    }
}
