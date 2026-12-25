import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { getWorldPlace } from "../core/drawnPlace";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { Aftermath } from "./Aftermath";
import { Bleeding } from "./Bleeding";
import { bodyOf } from "./doll/bodyOf";
import { Budget } from "./Budget";
import { RecentBlasts, type Casualty } from "./Casualty";
import { Corpses } from "./Corpses";
import type { ShownSoldier } from "./DeathAnimation";
import { CrashTrail } from "./CrashTrail";
import { CrushTrail } from "./CrushTrail";
import { CREW_MODELS } from "./crew/CrewPieces";
import { VehicleCrews } from "./crew/VehicleCrews";
import { CHEST, Place } from "./deathPlan";
import { EmptyChutes } from "./EmptyChutes";
import type { Doll } from "./doll/Doll";
import { DeathFx } from "./dying/DeathFx";
import { Dying } from "./dying/Dying";
import { FigureArt } from "./dying/FigureArt";
import { petrified } from "../iron/petrified";
import { findFooting } from "./footing";
import { Fragments } from "./Fragments";
import { defineGoreSprites } from "./goreSprites";
import { LimbPieces } from "./LimbPieces";
import { Passers } from "./Passers";
import { Preparation } from "./Preparation";
import { CasualtyReader, isMachine, type Attacker, type Soldier } from "./readCasualty";
import { RockDeaths } from "./RockDeaths";
import { SoldierArt } from "./SoldierArt";
import { Smears } from "./Smears";
import { Stains } from "./Stains";
import { Wounded } from "./Wounded";
import { WoundSpray } from "./WoundSpray";
const MAX_WAITING = 64;
const MAX_PER_FRAME = 8;
/** Wounds that bleed at the same time at most, and per second, for those whom models show. */
const WOUNDS: Record<EffectsQuality, readonly [number, number]> = {
    [EffectsQuality.Auto]: [14, 24], [EffectsQuality.Minimal]: [0, 0], [EffectsQuality.Low]: [8, 14], [EffectsQuality.Medium]: [14, 24],
    [EffectsQuality.High]: [22, 36], [EffectsQuality.Ultra]: [34, 54],
};
/** Seconds between two sprays from the same soldier. */
const HIT_PAUSE = 0.18;
/** World units between the middle of a vehicle and its passengers. */
const SEAT = 45;
/** What was in the air when the option was switched off is on the ground by then. */
const SWEEP_SECONDS = 4;
/** Pixels around the screen in which a death matters. */
const VIEW_MARGIN = 60;
/** World units between somebody and his place in the match: from there on it matters, more cannot be, and up or down it would show. */
const ASTRAY = 24;
const FARTHEST = 600;
const LEVEL = 10;
const seen = { x: 0, z: 0 };
const BLOODLESS = [InfDeathType.Fire, InfDeathType.Electro, InfDeathType.Nuke];
/** What happens to soldiers who are hit or die: blood, limbs, bodies and what they carried. */
export class GoreModule implements VfxModule {
    readonly name = "gore";
    private ctx!: VfxContext;
    private stains!: Stains;
    private bleeding!: Bleeding;
    private smears!: Smears;
    private fragments!: Fragments;
    private crushTrail!: CrushTrail;
    private crashTrail!: CrashTrail;
    private wounded!: Wounded;
    private corpses!: Corpses;
    private aftermath!: Aftermath;
    private chutes!: EmptyChutes;
    private dying!: Dying;
    private blasts!: RecentBlasts;
    private art!: SoldierArt;
    private crews!: VehicleCrews;
    private passers!: Passers;
    private preparation?: Preparation;
    private world?: VfxWorld;
    private waiting: Casualty[] = [];
    /** Those the match does not draw any more. */
    private taken: Casualty[] = [];
    private rocks?: RockDeaths;
    private hits = new Budget(8, 14);
    /** The same for those whom models show. */
    private wounds = new Budget(0, 0);
    /** A full transport blows up: a few of its passengers are enough to see. */
    private passengers = new Budget(5, 1.5);
    /** Direction in which the last one was thrown, in radians. */
    private exit = 0;
    private lastHits = new WeakMap<Soldier, number>();
    private time = 0;
    /** Deaths of the last moments. */
    private crowd = 0;
    private sweepIn = 0;
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        // The quality is only announced when it changes.
        this.wounds.resize(...WOUNDS[ctx.quality.tier]);
        const sprites = defineGoreSprites(ctx.sprites);
        const art = this.art = new SoldierArt(ctx.sprites, ctx.palette);
        this.stains = new Stains(ctx, sprites);
        this.bleeding = new Bleeding(ctx, this.stains);
        this.smears = new Smears(ctx);
        this.fragments = new Fragments(ctx, sprites, this.stains, this.bleeding, this.smears);
        this.crushTrail = new CrushTrail(ctx, this.stains);
        this.crashTrail = new CrashTrail(ctx);
        this.wounded = new Wounded(ctx, this.stains);
        this.corpses = new Corpses(ctx, sprites, art, this.fragments, this.bleeding, this.crushTrail);
        const chutes = this.chutes = new EmptyChutes(ctx, art);
        this.aftermath = new Aftermath(ctx, sprites, art, this.fragments, this.bleeding, this.corpses, this.crushTrail, chutes);
        const { aftermath, bleeding, corpses, crushTrail: trail, fragments, stains } = this;
        const fx = new DeathFx(ctx, { aftermath, art, bleeding, chutes, corpses, fragments, sprites, stains, trail });
        this.dying = new Dying(ctx, fx, new FigureArt(ctx.sprites, art));
        this.blasts = new RecentBlasts(ctx);
        this.crews = new VehicleCrews(ctx, { art, bleeding, corpses, dying: this.dying, fragments, stains });
        this.passers = new Passers(ctx);
        const spray = new WoundSpray(ctx, this.fragments, this.stains, this.smears);
        ctx.signals.wound.on((wound) => {
            if (ctx.source.settings.gore.value && (wound.kind === "drip" || this.wounds.take(wound.kind === "stitch" || wound.kind === "pulse" ? 0.5 : 1))) {
                spray.spray(wound);
            }
        });
        ctx.signals.blast.on((blast) => {
            this.corpses.blast(blast);
            this.dying.blast(blast);
        });
        ctx.signals.wake.on((call) => {
            call.body = this.corpses.wake(call.x, call.z, call.isRisen) ?? this.dying.wake(call.x, call.z, call.isRisen);
        });
        ctx.zeros.onClear.on(({ x, z, radius, isHidden }) => this.corpses.sweep(x, z, radius, isHidden));
        ctx.source.settings.gore.onChange.subscribe(this.handleSwitch);
    }
    connect(world: VfxWorld): void {
        this.world = world;
        this.dying.prepare();
        const reader = new CasualtyReader(world, this.ctx.ground);
        this.preparation = new Preparation(this.art, new LimbPieces(this.ctx), CREW_MODELS, (soldier) => reader.readLook(soldier));
        this.crews.connect(world, reader);
        const rocks = this.rocks = new RockDeaths(world);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: Soldier; attackerInfo?: Attacker }) => {
            if (petrified.has(target)) {
                return;
            }
            const casualty = target.isInfantry() && this.waiting.length < MAX_WAITING ? reader.read(target, attackerInfo) : undefined;
            if (casualty && !rocks.take(casualty, () => this.takeOver(target, casualty))) {
                (this.takeOver(target, casualty) ? this.taken : this.waiting).push(casualty);
            }
        });
        world.on(EventType.InflictDamage, ({ target, attacker, damageHitPoints, currentHealth }:
            { target: Soldier; attacker?: Attacker; damageHitPoints: number; currentHealth: number }) => {
            const isHurt = damageHitPoints > 0 && currentHealth > 0 && target.isInfantry() && target.isSpawned;
            if (isHurt && !target.cloakableTrait?.isCloaked() && !isMachine(target)) {
                this.handleHit(reader, target, attacker, damageHitPoints);
            }
        });
        world.on(EventType.ObjectCrashing, ({ gameObject }: { gameObject: Soldier }) => {
            if (gameObject.isInfantry()) {
                this.crashTrail.start(gameObject);
            }
        });
    }
    /**
     * Somebody is wounded. The direction points away from the attacker, 0/0 if unknown.
     * @param strength 0 to 1
     * @param height of the wound above the ground
     */
    hit(x: number, y: number, z: number, dirX: number, dirZ: number, strength: number, height: number = CHEST): void {
        if (this.ctx.source.settings.gore.value) {
            this.fragments.spray({ x, y, z, dirX, dirZ }, height, 2 + strength * 5, 170 + strength * 120);
        }
    }
    /** Somebody dies. */
    die(casualty: Casualty): void {
        const { cause, place } = casualty.circumstances;
        if (place === Place.Inside) {
            if (!this.passengers.take()) {
                return;
            }
            this.throwOut(casualty);
            if (this.dying.room > 0 && this.isInView(casualty)) {
                this.dieInOwnWay(casualty);
                return;
            }
        }
        else if (cause === InfDeathType.Explode || cause === InfDeathType.ExplodeAlt) {
            this.blasts.redirect(casualty);
        }
        this.checkFooting(casualty);
        this.aftermath.begin(casualty, this.ctx.source.settings.gore.value, this.countDeath());
    }
    update({ dt }: VfxFrame): void {
        if (dt <= 0) {
            return;
        }
        this.time += dt;
        this.crowd *= Math.exp(-dt);
        this.hits.refill(dt);
        this.wounds.refill(dt);
        this.passengers.refill(dt);
        this.blasts.update(dt);
        this.rocks?.update(dt, (casualty, isOwnWay) => (isOwnWay ? this.taken : this.waiting).push(casualty));
        this.taken.splice(0).forEach((casualty) => this.dieInOwnWay(casualty));
        for (let i = Math.min(this.waiting.length, MAX_PER_FRAME); i > 0; i--) {
            this.die(this.waiting.shift()!);
        }
        this.waiting.forEach(({ doll }) => doll?.hold());
        this.dying.update(dt);
        this.aftermath.update(dt);
        this.chutes.update(dt);
        this.crews.update(dt);
        this.bleeding.update(dt);
        this.stains.update(dt);
        this.smears.update(dt, this.world);
        this.crushTrail.update(dt);
        this.crashTrail.update(dt);
        if (this.world && this.ctx.source.settings.gore.value) {
            this.preparation?.update(dt, this.world.scan.infantry);
            this.wounded.update(dt, this.world.scan.infantry);
            this.corpses.runOver(this.world.scan.vehicles);
        }
        if (this.world) {
            this.passers.update(dt, this.world.scan, this.corpses.all);
        }
        this.corpses.update(dt);
        if (this.sweepIn > 0) {
            this.sweepIn -= dt;
            if (this.sweepIn <= 0) {
                this.fragments.clean();
            }
        }
    }
    onQualityChange(profile: QualityProfile): void {
        this.wounds.resize(...WOUNDS[profile.tier]);
        this.crews.applyQuality();
        this.stains.applyQuality(profile);
        this.smears.applyQuality(profile);
        this.corpses.applyQuality();
        this.dying.applyQuality(profile);
    }
    dispose(): void {
        this.ctx.source.settings.gore.onChange.unsubscribe(this.handleSwitch);
        this.crews.dispose();
        this.chutes.clear();
        this.stains.dispose();
        this.smears.dispose();
        this.corpses.dispose();
        this.dying.dispose();
    }
    /**
     * Whoever dies in his own way must not be drawn by the match as well, from this very moment. In the 3D view that goes for
     * everybody: the figure that he had when he was alive is the only thing that shows him.
     */
    private takeOver(soldier: Soldier, casualty: Casualty): boolean {
        const { circumstances: { way, place }, look, facing } = casualty;
        if (way === DeathType.Temporal || way === DeathType.None || place === Place.Inside) {
            return false;
        }
        const { dolls } = this.corpses;
        const doll = casualty.doll = dolls.take(soldier) ?? dolls.make(look, casualty, facing);
        const isOwnWay = this.dying.room > this.taken.length && this.isInView(casualty);
        const shown = doll || isOwnWay ? this.world!.renderableManager?.getRenderableByGameObject(soldier) as ShownSoldier | undefined : undefined;
        if (shown) {
            shown.isDeathTaken = true;
        }
        if (doll) {
            bodyOf.set(soldier, doll);
            casualty.animation = undefined;
            this.leaveThere(casualty, doll);
        }
        return isOwnWay;
    }
    /** A blow may have thrown somebody aside in the picture, or he was getting out of the way: he dies where he was seen last. */
    private leaveThere(casualty: Casualty, doll: Doll): void {
        const { x, y, z, circumstances } = casualty, { ground } = this.ctx;
        doll.findMiddle(seen);
        const astray = Math.hypot(seen.x - x, seen.z - z);
        if (circumstances.place === Place.Ground && astray > ASTRAY && astray < FARTHEST && !ground.isWater(seen.x, seen.z, y) && Math.abs(ground.floorY(seen.x, seen.z, y) - ground.floorY(x, z, y)) < LEVEL) {
            doll.belongAt(seen.x, seen.z);
            casualty.x = seen.x;
            casualty.z = seen.z;
        }
    }
    private dieInOwnWay(casualty: Casualty): void {
        this.checkFooting(casualty);
        this.dying.begin(casualty, casualty.isRockFall ? undefined : this.blasts.find(casualty), this.countDeath());
    }
    /** The match destroys whoever is on a bridge just before the bridge itself. */
    private checkFooting(casualty: Casualty): void {
        const { circumstances } = casualty;
        if (circumstances.place === Place.Ground && circumstances.cause === InfDeathType.None) {
            circumstances.place = findFooting(this.ctx.ground, casualty);
        }
    }
    private isInView({ x, y, z }: Casualty): boolean {
        return this.ctx.view.contains(x, y, z, VIEW_MARGIN);
    }
    /** How much there is to see of a death, less when many die at once. */
    private countDeath(): number {
        this.crowd++;
        return this.crowd < 6 ? 1 : this.crowd < 15 ? 0.5 : 0.25;
    }
    /** What was around the passengers burst, so everyone goes to another side. */
    private throwOut(casualty: Casualty): void {
        this.exit += this.ctx.random.range(1.9, 2.6);
        casualty.dirX = Math.cos(this.exit);
        casualty.dirZ = Math.sin(this.exit);
        casualty.x += casualty.dirX * SEAT;
        casualty.z += casualty.dirZ * SEAT;
        casualty.doll = this.corpses.dolls.make(casualty.look, casualty, casualty.facing);
    }
    private handleHit(reader: CasualtyReader, soldier: Soldier, attacker: Attacker | undefined, damage: number): void {
        if (this.ctx.quality.tier > EffectsQuality.Minimal && this.ctx.models.find(soldier)) {
            // The blow itself tells where on his model the wound is, and when the shot arrives there.
            return;
        }
        const cause = attacker?.weapon?.warhead?.rules?.infDeath;
        const last = this.lastHits.get(soldier) ?? -1;
        if (this.time - last < HIT_PAUSE || (cause !== undefined && BLOODLESS.includes(cause)) || !this.hits.take()) {
            return;
        }
        const push = reader.readPush(soldier, attacker);
        if (push && this.ctx.view.contains(push.x, push.y, push.z, 0)) {
            const height = reader.readWound(soldier);
            const { x, y, z } = getWorldPlace(this.world!, this.ctx.ground, soldier, height);
            this.lastHits.set(soldier, this.time);
            this.hit(x, y - height, z, push.dirX, push.dirZ, Math.min(1, damage / 60), height);
        }
    }
    private handleSwitch = (enabled: boolean): void => {
        if (!enabled) {
            this.aftermath.clear();
            this.dying.clear();
            this.bleeding.clear();
            this.crushTrail.clear();
            this.crews.clear();
            this.corpses.clear();
            this.stains.clear();
            this.smears.clear();
            this.fragments.clean();
            this.ctx.terrain.wipeBlood();
            this.sweepIn = SWEEP_SECONDS;
        }
    };
}
