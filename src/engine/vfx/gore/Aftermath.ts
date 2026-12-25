import { Animation, ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { getPoisonParticles } from "../radiation/poisonParticles";
import type { Bleeding } from "./Bleeding";
import { getSmokes } from "./bodySmoke";
import type { Casualty } from "./Casualty";
import { Pose, type Corpse } from "./Corpse";
import type { Corpses, Placing } from "./Corpses";
import type { CrushTrail } from "./CrushTrail";
import { NOTHING, Place, planDeath, Remains, type DeathPlan } from "./deathPlan";
import type { Doll } from "./doll/Doll";
import type { EmptyChutes } from "./EmptyChutes";
import { Limb, LIMBS } from "./figureCutter";
import type { Fragments } from "./Fragments";
import { MASTER_INKS, type GoreSprites } from "./goreSprites";
import type { Look, Picture, SoldierArt } from "./SoldierArt";
import { isSnowy, thud } from "./thud";
interface Scene {
    casualty: Casualty;
    plan: DeathPlan;
    time: number;
    hasLanded: boolean;
    /** Our own body, hidden as long as the match shows one. */
    corpse?: Corpse;
    /** Seconds since our own body took over from the match, negative before that. */
    since: number;
}
const MAX_SCENES = 150;
/** Corpses of the match lie around for half a minute at the usual speed, slow matches need more. */
const PATIENCE = 90;
/** The match has long flames of its own. Ours go on from there and only burn out. */
const BURNT_SHARE = 0.75;
/** Compared to a burning tank. */
const FIRE_SIZE = 0.25;
const MARGIN = 120;
/** Weaker than this and a body only drops. */
const LIFTING_FORCE = 300;
const spot = { x: 0, y: 0, z: 0 };
/** Runs what follows a death: the fall, what remains, and what still burns, sparks or steams on it. */
export class Aftermath {
    private scenes: Scene[] = [];
    private flame: ParticleType;
    private smoke: ParticleType;
    private breath: ParticleType;
    constructor(private ctx: VfxContext, private sprites: GoreSprites, private art: SoldierArt, private fragments: Fragments,
        private bleeding: Bleeding, private corpses: Corpses, private trail: CrushTrail, private chutes: EmptyChutes) {
        const { palette } = ctx;
        this.smoke = getSmokes(ctx).strand;
        this.breath = getPoisonParticles(ctx).breath;
        this.flame = new ParticleType({
            sprite: sprites.flame, palettes: [palette.row("fire")], life: [0.35, 0.75], lit: false, animation: Animation.Loop,
            fps: 12, nearer: 5,
        });
    }
    get count(): number {
        return this.scenes.length;
    }
    /** @param detail 0 to 1, less when many die at once */
    begin(casualty: Casualty, gore: boolean, detail: number): void {
        const plan = planDeath(casualty.circumstances, gore);
        if (!plan) {
            return;
        }
        if (this.ctx.view.contains(casualty.x, casualty.y, casualty.z, MARGIN)) {
            this.burst(casualty, plan, detail);
        }
        const { x, y, z, dirX, dirZ, look, animation, doll } = casualty;
        const isShown = !!animation?.isRunning();
        const { remains, force, blood } = plan;
        const bleeding = detail < 0.5 ? 0 : plan.bleeding;
        const scene: Scene = { casualty, plan, time: 0, hasLanded: plan.fall === 0, since: remains === Remains.None ? 0 : -1 };
        if (doll) {
            // Nothing has to wait for the match, which shows nothing of him.
            scene.corpse = this.drop(casualty, doll, plan);
            scene.since = 0;
            this.bleeding.open(x, y, z, scene.corpse?.pose === Pose.Flying ? 0 : blood, bleeding, plan.fall, !!casualty.look.risen);
        }
        else if (remains === Remains.Thrown) {
            const { random } = this.ctx;
            const rise = force > LIFTING_FORCE ? force * random.range(1.1, 1.7) : 0;
            scene.corpse = this.corpses.throw(look, casualty, dirX * force * 0.5 + random.spread(force * 0.3), rise,
                dirZ * force * 0.5 + random.spread(force * 0.3), blood);
            scene.since = 0;
        }
        else {
            this.bleeding.open(x, y, z, blood, bleeding, plan.fall, !!casualty.look.risen);
            if (remains === Remains.Toppled || (remains === Remains.Kept && !isShown)) {
                this.corpses.topple(look, casualty);
                scene.since = 0;
            }
            else if (remains === Remains.Crushed) {
                this.takeOver(scene);
            }
        }
        if (casualty.vehicle && blood) {
            this.trail.start(casualty.vehicle, casualty);
        }
        if (plan.flames && detail >= 0.5) {
            this.ctx.signals.fire.emit({ x, y, z, seconds: plan.fall + plan.flames, size: FIRE_SIZE });
        }
        this.add(scene);
    }
    /** Lets a body burn out, spark or steam that did not need the help of the match to fall. */
    smoulderOn(casualty: Casualty, corpse: Corpse, embers: Partial<Pick<DeathPlan, "flames" | "sparks" | "fumes">>): void {
        const plan = { ...NOTHING, ...embers };
        if (plan.flames || plan.sparks || plan.fumes) {
            this.add({ casualty, plan, time: 0, hasLanded: true, corpse, since: 0 });
        }
    }
    update(dt: number): void {
        const { kit, palette } = this.ctx;
        let kept = 0;
        for (const scene of this.scenes) {
            const { casualty: { x, y, z }, plan } = scene;
            scene.time += dt;
            if (!scene.hasLanded && scene.time >= plan.fall) {
                scene.hasLanded = true;
                thud(this.ctx, x, y, z, 0.8);
                if (plan.blood && isSnowy(this.ctx, x, z)) {
                    // Warm blood in the cold.
                    kit.burst(this.smoke, 4, x, y + 10, z, 30, 60, 1, palette.row("steam"));
                }
            }
            if (scene.since >= 0) {
                this.smoulder(scene, dt);
            }
            else {
                this.watch(scene);
            }
            if (!scene.hasLanded || scene.since < Math.max(plan.flames * 1.6, plan.sparks, plan.fumes)) {
                this.scenes[kept++] = scene;
            }
        }
        this.scenes.length = kept;
    }
    clear(): void {
        this.scenes.length = 0;
    }
    /** His own figure falls over, flies or lies there. Undefined if nothing is left of him. */
    private drop(casualty: Casualty, doll: Doll, { remains, limbs, force, blood }: DeathPlan): Corpse | undefined {
        const { corpses, ctx: { random, source } } = this;
        const { x, y, z, dirX, dirZ, look, circumstances: { place } } = casualty;
        if (limbs.length >= LIMBS) {
            corpses.dolls.remove(doll);
            return undefined;
        }
        doll.lose(limbs);
        if (remains === Remains.Thrown || place === Place.Air || place === Place.Water) {
            const rise = force > LIFTING_FORCE ? force * random.range(1.1, 1.7) : 0;
            return corpses.throw(look, { x, y: y + doll.half, z }, dirX * force * 0.5 + random.spread(force * 0.3), rise,
                dirZ * force * 0.5 + random.spread(force * 0.3), blood, doll);
        }
        if (remains === Remains.Crushed) {
            return corpses.lay(look, casualty, this.art.crushed(look), { doll, flat: true });
        }
        const corpse = corpses.topple(look, casualty, doll);
        if (remains === Remains.Headless) {
            doll.lose([Limb.Head]);
        }
        corpse.burnt = remains === Remains.Burnt && source.settings.gore.value;
        corpse.isMelting = remains === Remains.Melted;
        return corpse;
    }
    private add(scene: Scene): void {
        if (this.scenes.length >= MAX_SCENES) {
            this.scenes.shift();
        }
        this.scenes.push(scene);
    }
    private burst(casualty: Casualty, plan: DeathPlan, detail: number): void {
        const { ctx, fragments } = this;
        const { look, helmet, weapon, doll } = casualty;
        const { force, height, hot } = plan;
        if (plan.remains === Remains.Headless) {
            fragments.fountain(casualty, height, plan.drops * detail);
        }
        else if (plan.drops) {
            fragments.spray(casualty, height, plan.drops * detail, force);
        }
        fragments.scatter(casualty, height, plan.gibs * detail, force);
        if (plan.limbs.length) {
            const share = detail * Math.min(1, ctx.quality.maxBodies / 100);
            const limbs = plan.limbs.slice(0, Math.max(1, Math.round(plan.limbs.length * share)));
            fragments.tearOff(casualty, this.art.limbs(look), limbs, { force, heat: hot ? 0.55 : 0, worn: doll?.model });
        }
        // The helmet of a figure is a part of its head.
        if (helmet !== undefined && (!doll || plan.limbs.includes(Limb.Head)) && ctx.random.chance(plan.gear * detail)) {
            fragments.dropHelmet(casualty, helmet, force, doll?.model);
        }
        if (weapon !== undefined && ctx.random.chance(plan.gear * detail)) {
            doll?.hide("weapon");
            fragments.dropWeapon(casualty, weapon, look.owner, force, doll?.model);
        }
        if (casualty.chute) {
            this.chutes.release(casualty.x, casualty.y, casualty.z, casualty.canopy);
        }
    }
    /** Waits until the match is done, or until a copy of its last image can lie below without being seen. */
    private watch(scene: Scene): void {
        const { casualty, plan, time, corpse } = scene;
        const { look, animation } = casualty;
        if (!scene.hasLanded) {
            return;
        }
        const isOver = !animation?.isRunning() || time > PATIENCE;
        if (plan.remains !== Remains.Kept || !animation) {
            if (isOver) {
                this.takeOver(scene);
            }
            return;
        }
        if (!corpse) {
            scene.corpse = this.corpses.lay(look, casualty, this.art.last(look), { isCovered: animation.isRunning, isHidden: true });
            return;
        }
        const picture = animation.findLastPicture();
        if (picture || isOver) {
            this.corpses.show(corpse, picture && this.art.capture(picture));
            scene.since = 0;
        }
    }
    private takeOver(scene: Scene): void {
        const { casualty, plan, time } = scene;
        const { x, y, z, look } = casualty;
        const { kit, terrain } = this.ctx;
        scene.since = Math.min(plan.flames * BURNT_SHARE, time - plan.fall);
        const body = this.getRemains(look, plan.remains);
        if (body) {
            scene.corpse = this.corpses.lay(look, casualty, ...body);
        }
        if (plan.remains === Remains.Burnt) {
            terrain.scorch(x, z, 125, 0.75);
            kit.burst(this.smoke, 5, x, y + 20, z, 60, 40);
        }
    }
    private getRemains(look: Look, remains: Remains): [Picture, Placing] | undefined {
        const { art, corpses } = this;
        switch (remains) {
            case Remains.Burnt: {
                const picture = art.last(look);
                return [picture, { palette: art.charred(picture), burnt: true }];
            }
            case Remains.Headless: {
                const picture = art.headless(look);
                return [picture, corpses.pickView(picture)];
            }
            case Remains.Crushed: {
                const picture = art.crushed(look);
                return [picture, { ...corpses.pickView(picture), flat: true }];
            }
            case Remains.Melted: {
                const picture = { sprite: this.sprites.melted, palette: this.ctx.palette.row("master"), inks: MASTER_INKS };
                return [picture, { ...corpses.pickView(picture), flat: true }];
            }
            default:
                return undefined;
        }
    }
    /** Small flames, sparks and fumes on the body. Rain and puddles put it out. */
    private smoulder(scene: Scene, dt: number): void {
        const { ground, kit, palette, particles, random, view, weather } = this.ctx;
        const { casualty, corpse, plan: { flames, sparks, fumes } } = scene;
        const { x, y, z } = corpse ?? casualty;
        const isWet = ground.poolDepth(x, z, y) > 2 || (corpse !== undefined && corpse.pose >= Pose.Floating);
        scene.since += dt * (1 + weather.rain * 3 + (isWet ? 20 : 0));
        if (!view.contains(x, y, z, 0)) {
            return;
        }
        const { since } = scene;
        const at = (type: ParticleType, rate: number, row: number, rise: number) => {
            if (!random.chance(dt * rate)) {
                return;
            }
            if (corpse?.doll) {
                corpse.doll.findSpot(random, spot);
                particles.spawn(type, spot.x, spot.y, spot.z, 0, rise, 0, 1, row);
            }
            else {
                particles.spawn(type, x + random.spread(55), y + 4, z + random.spread(55), 0, rise, 0, 1, row);
            }
        };
        if (flames) {
            at(this.flame, 11 * (1 - since / flames), -1, 0);
            at(this.smoke, 6 * (1 - since / flames / 1.6), palette.row(weather.rain > 0.1 || isWet ? "steam" : "smoke"), 60);
            at(kit.ember, 2.5 * (1 - since / flames), -1, 90);
        }
        if (since < sparks && random.chance(dt * 9)) {
            kit.burst(kit.spark, 3, x + random.spread(50), y + 10, z + random.spread(50), 160, 260, 1, palette.row("electric"));
        }
        if (since < fumes) {
            at(this.breath, 3, -1, 25);
        }
    }
}
