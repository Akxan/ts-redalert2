import { EventType } from "@/game/event/EventType";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { LampSink } from "../../core/LampLight";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../../core/VfxContext";
import { Creep } from "../electricity";
import type { Point } from "../ScreenLine";
import { ArcField, type StrikeLook } from "./ArcField";
import { createBuild, measure } from "./bodies";
import { Cramps } from "./Cramps";
import { Current, type Victim } from "./Current";
import { CurrentTree } from "./CurrentTree";
import { DeadFish } from "./DeadFish";
import { FlatArcs } from "./FlatArcs";
import { LEVELS, type VoltLevel } from "./levels";
import { SkinArcs } from "./SkinArcs";
import { BURNS, Spray } from "./Spray";
import { MOST_SPARKS, Sputter } from "./Sputter";
import { SEEN, type Step, type Surge, type VoltContext } from "./tools";
import { WaterGlow } from "./WaterGlow";
import { Wetland } from "./Wetland";
const TILE = 256;
const MOST_CURRENTS = 12;
/** Every current has two strikes that are seen at the same time, after them come the coils in the rain. */
const SLOTS = MOST_CURRENTS * 2;
/** World units beyond the edge of the screen at which a current is still worth it. */
const MARGIN = 1100;
/** Half the width of the main channel and how far it glows, in world units, for the strongest shot of a weapon. */
const WIDTH = 5.4;
const GLOW = 31;
/** How much more a bolt from the sky is, and how much less one that stays in a pool. */
const BOLT = 1.55;
const SMALL = 0.6;
/** Later strikes find their way already: they are there at once. */
const PACE = 5;
const HEAD_START = 0.045;
/** Seconds that the strike before is still seen, and in which it goes out. */
const AFTERGLOW = 0.07;
/** New ways that may grow in one picture. */
const MOST_GROWTHS = 2;
/** Share of the kinks that the hard lines of the classic view need. */
const FLAT_SHARE = 0.6;
/** Even in the lowest level one sees there how far a current gets. */
const LEAST_GLITTER = 0.4;
/** So near and so soon after it a shot belongs to a current that is running already. */
const SAME_PLACE = 1.5 * TILE;
const SAME_TIME = 0.25;
/** World units over which two currents share the light, and how much a newer and an older one take away: many bolts in one bay must not turn it all white. */
const NEIGHBOUR = 9 * TILE;
const NEWER = 0.75;
const OLDER = 0.14;
/** Seconds within which two shots are the same moment: none of them is the newer one, both step back. */
const TOGETHER = 0.02;
const TAU = Math.PI * 2;
/** Lamps of the 3D view. */
const LAMP_COLOR = 0x8fbcff;
/** Lamps that belong to one current: x, y, z and how much of the light they have. */
const LAMP_ROOM = 6;
const build = createBuild();
/** Two strikes take the same way, then a new one grows while the light of the old one is still seen. */
const getSlot = (number: number, strike: number) => number * 2 + ((strike >> 1) & 1);
/** Electricity that runs through water and over wet ground, as far as the match says it gets. */
export class ConductionModule implements VfxModule {
    readonly name = "conduction";
    readonly comesLate = true;
    private ctx!: VoltContext;
    private world?: VfxWorld;
    private land!: Wetland;
    private arcs!: ArcField;
    private flat!: FlatArcs;
    private glow!: WaterGlow;
    private skins!: SkinArcs;
    private spray!: Spray;
    private fish!: DeadFish;
    private cramps?: Cramps;
    private sputter?: Sputter;
    private level: VoltLevel = LEVELS[0];
    private readonly solidTree = new CurrentTree();
    /** The one that grows at the moment. */
    private tree = this.solidTree;
    private readonly currents = Array.from({ length: MOST_CURRENTS }, () => new Current());
    private readonly lamps = Array.from({ length: MOST_CURRENTS }, () => new Float32Array(LAMP_ROOM * 4));
    /** Which current holds somebody whom several have got to: always the newest. */
    private readonly holds = new WeakMap<object, Victim>();
    private readonly look: StrikeLook = { age: 0, light: 0, broken: 0, seed: 0, pace: 1, width: WIDTH, glow: GLOW, time: 0 };
    private readonly height = (x: number, z: number) => this.land.height(x, z);
    private readonly standIn = (center: Point, reach: number) => this.replace(center, reach);
    private running = 0;
    private isFlatEmpty = true;
    private isSolid = false;
    init(ctx: VfxContext): void {
        const tools = (this.ctx = ctx as VoltContext);
        this.land = new Wetland(tools);
        this.arcs = new ArcField(ctx.root);
        this.flat = new FlatArcs(ctx);
        this.glow = new WaterGlow(tools, ctx.random);
        this.skins = new SkinArcs(ctx.root);
        this.spray = new Spray(tools, this.land);
        this.fish = new DeadFish(tools);
        this.applyLevel();
        tools.lamps?.add(this);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.cramps = new Cramps(world);
        this.sputter = new Sputter(this.ctx, world);
        world.on(EventType.Conduction, (event: Surge) => this.start(event));
        Creep.standIn = this.standIn;
    }
    onQualityChange(_profile: QualityProfile): void {
        this.applyLevel();
    }
    /**
     * Current goes into water or wet ground.
     * @param isSmall The match knows nothing about it: it stays in the pool that was hit
     */
    start(event: Surge, isSmall = false): void {
        const { position: { x, y, z }, path } = event, { ctx, level, currents } = this;
        if (!path.length || !level.currents || !this.world?.isRevealed(x, z) || !ctx.view.contains(x, y, z, MARGIN)) {
            return;
        }
        if (!isSmall && currents.some((current) => current.join(event, ctx.random))) {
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
        current.begin(event, ctx.random, level.strikes, isSmall);
        this.land.enclose(path, y);
        current.y = this.land.height(x, z);
        this.arcs.hide(number * 2);
        this.arcs.hide(number * 2 + 1);
        this.glow.hide(number);
        current.hasGlow = this.isSolid && level.hasGlow;
        if (current.hasGlow) {
            this.glow.begin(number, current);
        }
        this.spray.enter(current);
        if (!isSmall) {
            this.fish.kill(current, this.land);
        }
        this.running = Math.max(this.running, 1);
    }
    rehearse(): void {
        for (const part of [this.arcs, this.glow, this.skins]) {
            part.rehearse();
        }
    }
    update({ dt, time }: VfxFrame): void {
        const wasSolid = this.isSolid;
        this.isSolid = this.arcs.prepare();
        if (this.isSolid !== wasSolid) {
            // The other view has not drawn what runs at the moment, and would show the arcs of an older one in its place.
            this.stop();
        }
        if (this.isSolid) {
            this.glow.prepare();
            this.skins.prepare();
        }
        this.sputter!.update(dt);
        this.fish.update(dt);
        const isBusy = this.running > 0 || this.sputter!.sparks.length > 0;
        if (!isBusy && this.isFlatEmpty) {
            return;
        }
        this.running = 0;
        this.look.time = time % 2048;
        this.flat.begin();
        this.skins.begin(time);
        let growths = MOST_GROWTHS;
        for (let number = 0; number < MOST_CURRENTS; number++) {
            const current = this.currents[number];
            if (current.isOver) {
                continue;
            }
            if (current.advance(dt, growths > 0) && !current.isAgain) {
                this.strike(number, current);
                growths--;
            }
            if (current.isOver) {
                this.hide(number);
                continue;
            }
            this.running++;
            current.room = this.findRoom(current);
            this.show(number, current);
            this.touch(current);
            this.spray.linger(current, dt);
        }
        this.crackle();
        this.skins.end();
        this.flat.end();
        this.isFlatEmpty = this.isSolid || !isBusy;
    }
    private hide(number: number): void {
        this.arcs.hide(number * 2);
        this.arcs.hide(number * 2 + 1);
        this.glow.hide(number);
        this.lamps[number].fill(0);
        this.currents[number].release();
    }
    private stop(): void {
        this.currents.forEach((current, number) => {
            if (!current.isOver) {
                current.isOver = true;
                this.hide(number);
            }
        });
    }
    /** Lights up the shore, hulls and faces, see `LampBatches`. */
    light(sink: LampSink): void {
        if (!this.running) {
            return;
        }
        for (let number = 0; number < MOST_CURRENTS; number++) {
            const { isOver, light, isBolt, power, room } = this.currents[number], lamps = this.lamps[number];
            for (let at = 0; !isOver && at < lamps.length; at += 4) {
                const share = lamps[at + 3];
                if (share > 0) {
                    sink.add(lamps[at], lamps[at + 1], lamps[at + 2], (300 + 260 * share) * (isBolt ? 1.7 : 0.8 + 0.4 * power), LAMP_COLOR, light * share * room * (isBolt ? 1.5 : 1));
                }
            }
        }
    }
    dispose(): void {
        if (Creep.standIn === this.standIn) {
            Creep.standIn = undefined;
        }
        this.ctx.lamps?.delete(this);
        this.arcs.dispose();
        this.flat.dispose();
        this.glow.dispose();
        this.skins.dispose();
    }
    private applyLevel(): void {
        const level = (this.level = LEVELS[this.ctx.quality.tier] ?? LEVELS[0]);
        this.skins.limit = level.skins;
    }
    /** A shot has hit something wet of which the match knows nothing: a pool in a crater, blood. It spreads there and hurts nobody. @returns Whether it is seen */
    private replace({ x, y, z }: Point, reach: number): boolean {
        if (this.currents.some((current) => !current.isOver && current.age < SAME_TIME && Math.hypot(current.x - x, current.z - z) < SAME_PLACE)) {
            return true;
        }
        const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE), path: Step[] = [];
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const steps = Math.max(Math.abs(dx), Math.abs(dy)), step = { tile: { rx: rx + dx, ry: ry + dy }, steps, share: steps ? 0.4 : 1, liquid: SEEN };
                steps ? path.push(step) : path.unshift(step);
            }
        }
        this.start({ position: { x, y, z }, power: reach * 0.5, path, hurt: [] }, true);
        return true;
    }
    /** Another way through the water: no two strikes are the same. */
    private strike(number: number, current: Current): void {
        const { ctx: { random }, land, level, isSolid } = this, { x, z, goals, victims, strike, isBolt, isSmall } = current, slot = getSlot(number, strike);
        const tree = (this.tree = isSolid ? this.solidTree : this.flat.getTree(slot)), share = isSolid ? 1 : FLAT_SHARE;
        land.enclose(current.path, current.y);
        current.aim(random, land, level.goals * share);
        tree.grow(random, x, z, goals, land, {
            leaders: Math.max(3, Math.round(level.leaders * (isBolt ? 1.5 : isSmall ? 0.6 : 1) * (0.5 + 0.5 * share))), most: level.kinks * share * (isSmall ? 0.4 : 1), twigs: level.twigs * share,
        });
        tree.settle(this.height);
        for (let i = 0; i < tree.endCount; i++) {
            if (random.chance(BURNS)) {
                tree.burn(tree.ends[i]);
            }
        }
        for (const victim of strike ? [] : victims) {
            const node = victim.goal < 0 ? -1 : goals.node[victim.goal];
            victim.time = current.start + (node < 0 ? victim.time : tree.time[node]);
        }
        this.climb(current);
        this.placeLamps(number, current);
        if (isSolid) {
            this.arcs.write(slot, tree);
            if (current.hasGlow) {
                this.glow.paint(number, current, tree);
            }
        }
        this.spray.strike(current, tree);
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
    /** The newest one is the brightest, those before it step back, and two of the same moment share it. */
    private findRoom(current: Current): number {
        let crowd = 0;
        for (const other of this.currents) {
            if (other !== current && !other.isOver && other.strike >= 0) {
                const near = 1 - Math.hypot(other.x - current.x, other.z - current.z) / NEIGHBOUR;
                crowd += Math.max(0, near) * (1 - other.broken) * (other.age < current.age + TOGETHER ? NEWER * Math.min(1, other.age / 0.06) : OLDER);
            }
        }
        return 1 / (1 + crowd);
    }
    private show(number: number, current: Current): void {
        const { look } = this, { strike, since, light, broken, seed, isBolt, isSmall, isAgain, power, room } = current, slot = getSlot(number, strike), before = slot ^ 1;
        if (strike < 0) {
            return;
        }
        const size = (isBolt ? BOLT : isSmall ? SMALL : 0.72 + 0.32 * power) * current.size;
        look.width = WIDTH * size;
        look.glow = GLOW * size * (0.5 + 0.5 * room);
        look.age = strike ? HEAD_START + since : since;
        look.light = light * (isBolt ? 1.25 : 1) * (0.3 + 0.7 * room);
        look.broken = broken;
        look.seed = (seed + strike * 0.37) % 1;
        look.pace = strike ? PACE : 1;
        this.draw(slot);
        if (strike && !isAgain && since < AFTERGLOW) {
            // The channel of the strike before cools down: it turns violet and falls to pieces.
            look.age = 0.35 + since;
            look.light = 0.45 * room * (1 - since / AFTERGLOW);
            look.broken = 0.35 + (0.65 * since) / AFTERGLOW;
            look.seed = (seed + (strike - 1) * 0.37) % 1;
            look.pace = PACE;
            this.draw(before);
        }
        else {
            this.arcs.hide(before);
        }
        if (!this.isSolid) {
            this.flat.glitter(current, this.land, Math.max(LEAST_GLITTER, this.level.sparks));
        }
        else if (current.hasGlow) {
            this.glow.show(number, current, this.level.sparks);
        }
    }
    private draw(slot: number, isAloft = false): void {
        if (this.isSolid) {
            this.arcs.show(slot, this.look);
        }
        else {
            this.flat.draw(slot, this.look, isAloft);
        }
    }
    /** What it does to whoever it has got to: cramps, arcs all over him, and the water flies off him. */
    private touch(current: Current): void {
        const { ctx, world, skins, spray, cramps, holds, isSolid } = this, { victims, age, light, broken } = current, canCramp = isSolid || ctx.quality.tier > EffectsQuality.Minimal;
        for (const victim of victims) {
            const { obj, time, force, seed } = victim, since = age - time, holder = holds.get(obj);
            if (since >= 0 && !victim.isHeld) {
                victim.isHeld = true;
                holds.set(obj, victim);
            }
            else if (holder !== victim && holder?.isHeld) {
                continue;
            }
            if (canCramp) {
                cramps!.hold(victim, since, force * (1 - broken), isSolid);
            }
            if (since < 0 || !measure(ctx, world!, obj, build)) {
                continue;
            }
            const radius = Math.max(build.halfLength, build.halfWidth);
            if (!victim.isReached) {
                victim.isReached = true;
                spray.shake(build.x, build.y, build.z, build.height, radius);
            }
            if (build.isSolid) {
                skins.add(build.x, build.y, build.z, radius, build.height, (0.35 + 0.65 * light) * force * (1 - broken), Math.min(1, since / 0.1), seed);
            }
        }
    }
    /** Coils at rest in the rain. */
    private crackle(): void {
        const { sputter, look, arcs, flat, isSolid } = this, { sparks } = sputter!;
        for (let i = 0; i < MOST_SPARKS; i++) {
            const spark = sparks[i], slot = SLOTS + i;
            if (!spark) {
                arcs.hide(slot);
                continue;
            }
            if (spark.isNew) {
                spark.isNew = false;
                const tree = isSolid ? this.solidTree : flat.getTree(slot);
                sputter!.draw(spark, tree);
                if (isSolid) {
                    arcs.write(slot, tree);
                }
            }
            const done = spark.age / spark.seconds;
            look.width = WIDTH * 0.62 * spark.size;
            look.glow = GLOW * 0.95 * spark.size;
            look.age = 0.05 + spark.age;
            look.light = 1.3 * (1 - 0.6 * done);
            look.broken = Math.max(0, done * 1.6 - 0.8);
            look.seed = (spark.seed + spark.flash * 0.37) % 1;
            look.pace = PACE;
            this.draw(slot, true);
        }
    }
}
