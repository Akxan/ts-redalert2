import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { isDead } from "@/game/horde/kinds";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { BodyType } from "../../core/BodyPool";
import type { SceneScan } from "../../core/SceneScan";
import type { VfxFrame, VfxWorld } from "../../core/VfxContext";
import { defineGoreSprites, Helmet, HELMET_MODELS } from "../../gore/goreSprites";
import { isMachine, type Soldier } from "../../gore/readCasualty";
import { Condition, MarkKind, Reaction, type TargetState } from "../HitState";
import { HitSource } from "../HitSource";
import { Force, getForceLevel, HIT_TABLE } from "../hitTable";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
import type { Arrival, Blow } from "../MatchBlows";
import { BodyFx } from "../people/BodyFx";
import { Bystanders } from "../people/Bystanders";
import { Helmets } from "../people/Helmets";
import { Cause, feelBullet, getCause } from "../people/choose";
import { Spot } from "../people/Jolt";
import { PeopleHits } from "../people/PeopleHits";
import { getLimp, getPosture, getSeconds, Pose, type Bearing, type Posture } from "./posture";
import { getFigure, showPosture, type DrawnSoldier } from "./SpriteBody";
import { Spatter } from "./Spatter";
import { createModelWound, createWound, drawWounds, MOST_WOUNDS } from "./Wounds";
/** World units around a shot in which somebody takes cover, for a bullet and for each root of a hit point. */
const BULLET_SCARE = 120;
const BLAST_SCARE = 34;
const MOST_SCARE = 520;
/** Chance that he does, for a bullet and for a blast, at the edge of it and how much more in its middle. */
const SCARED: readonly [bullet: readonly [number, number], blast: readonly [number, number]] = [[0.25, 0.7], [0.35, 1]];
/** World units above the ground: the chest and the head. */
const CHEST = 75;
const HEAD = 125;
/** Poses in which the body is where its wounds are drawn. */
const UPRIGHT = new Set([Pose.Own, Pose.Down, Pose.Walk]);
/** Force that is added to a hit for every step of the condition: healthy, worn, damaged, dying. */
const WEARINESS = 0.08;
/** Percent of health at which somebody has everything back that he has lost. */
const HEALED = 99;
/** Force and blood of a hit from which on it shows on the uniform. */
const SCRATCH = 0.4;
/** The same for the blood that flies on behind him. */
const SPATTER = 0.55;
/** Percent of health behind one wound of somebody whom only light hits have hurt. */
const HEALTH_PER_WOUND = 20;
/** Chance that a blow on the head takes the helmet of a model along, a light one and the hardest, and the same for a hard blow anywhere else. */
const BARED = [0.4, 0.95] as const;
const SHAKEN_OFF = 0.3;
/** So many who are alive may fly through the air by themselves at the same time. The dead have a budget of their own. */
const MOST_HURLED: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0, [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0, [EffectsQuality.Medium]: 3, [EffectsQuality.High]: 6, [EffectsQuality.Ultra]: 10,
};
/** Where splinters hit somebody. */
const SPLINTERED = [Spot.Shoulder, Spot.Arm, Spot.Belly, Spot.Leg, Spot.Leg] as const;
/** What burns holes into a uniform. */
const SCORCHING: ReadonlySet<Cause> = new Set([Cause.Flame, Cause.Beam, Cause.Current]);
/** Soldiers with a helmet that can be struck off. */
const HELMETS: Record<string, Helmet> = {
    E1: Helmet.Green, E2: Helmet.Fur, SHK: Helmet.Steel, FLAKT: Helmet.Steel, GHOST: Helmet.Steel, CLEG: Helmet.Steel,
    CCOMAND: Helmet.Steel, DESO: Helmet.Green, ENGINEER: Helmet.Hard, SENGINEER: Helmet.Hard, IVAN: Helmet.Fur,
};
const spot = new THREE.Vector3();
/** Hits on soldiers, civilians and animals, and shots that nearly hit them: what they do and what flies off. */
export class BodyHits {
    private helmet: BodyType;
    private spatter: Spatter;
    /** Everybody whom a model shows. */
    private people: PeopleHits;
    private helmets: Helmets;
    private fx: BodyFx;
    private others: Bystanders;
    /** Where the soldier of the moment is drawn. */
    private figure = new THREE.Matrix4();
    private feet = new THREE.Vector3();
    private chest = new THREE.Vector3();
    private head = new THREE.Vector3();
    constructor(private tools: HitTools) {
        const { sprites, palette, signals } = tools.ctx;
        this.spatter = new Spatter(tools);
        this.people = new PeopleHits(tools);
        this.helmets = new Helmets(tools.ctx);
        this.fx = new BodyFx(tools, this.helmets, (target) => this.people.find(target));
        this.others = new Bystanders(tools, this.people);
        signals.unhelm.on(({ unit, dx, dz }) => this.bare(unit as HitTarget, dx, dz));
        this.helmet = new BodyType({
            sprite: defineGoreSprites(sprites).helmet, palette: palette.row("master"), radius: 8, weight: 0.7, bounce: 0.5, friction: 0.3, models: HELMET_MODELS,
            onImpact: ({ x, y, z, speed, surface, contact }) => {
                if (contact < 5) {
                    signals.clatter.emit({ x, y, z, speed, surface, material: "metal" });
                }
            },
        });
    }
    strike(blow: Blow, state: TargetState): void {
        const { target, source, force, dx, dz, isBlocked } = blow;
        const row = HIT_TABLE[source];
        if (isBlocked) {
            return;
        }
        if (this.tools.surfaces.getFigure(target)) {
            // His body answers when the bullet is seen to arrive.
            this.tools.timeline.after(blow.delay, () => this.land(blow, state));
            return;
        }
        const level = getForceLevel(force);
        // Who can hardly stand is knocked over by a hit that a fresh soldier takes on his feet.
        let kind = row.soldier[state.condition === Condition.Dying && level !== Force.Graze ? Force.Heavy : level];
        if (isCivilian(target) && level === Force.Graze && kind < Reaction.Cower) {
            kind = Reaction.Cower;
        }
        this.infect(blow, state, kind === Reaction.Burn);
        this.react(target, kind, Math.min(1, force + WEARINESS * state.condition), dx, dz);
        const { ctx: { random, signals }, hits } = this.tools;
        if (row.blood > 0) {
            const { x, y, z } = this.getSpot(target, "wound");
            signals.strike.emit({ x, y, z, force, isBlocked, material: "flesh" });
        }
        if (state.marks.length < MOST_WOUNDS && leavesWound(row.blood * force, state) && this.canBleed(target)) {
            hits.mark(target, createWound(dx, dz, target.direction ?? 0, force, random));
        }
        if (level !== Force.Graze && !state.lostParts && HELMETS[target.name ?? ""] !== undefined && random.chance(0.25 + 0.4 * force)) {
            state.lostParts++;
            this.dropHelmet(target, HELMETS[target.name!], dx, dz, force);
        }
    }
    /** The helmet of somebody is broken for good. */
    private bare(target: HitTarget, dx: number, dz: number): void {
        const figure = this.tools.surfaces.getFigure(target) as Figure | undefined;
        if (figure) {
            const { x, y, z } = this.getSpot(target, "head");
            this.helmets.strikeOff(target, figure, x, y + 8, z, dx, dz, 1);
        }
    }
    /** A blow arrives at somebody whom a model shows. */
    private land(blow: Blow, state: TargetState): void {
        const { ctx: { random }, hits, surfaces } = this.tools;
        if (getCause(blow.source, blow.isSplash) === Cause.Bullet) {
            blow = { ...blow, force: feelBullet(blow.force, random) };
        }
        const { target, source, force, dx, dz } = blow, row = HIT_TABLE[source], level = getForceLevel(force);
        if (!target.isSpawned || state.health <= 0) {
            return;
        }
        this.infect(blow, state, row.soldier[level] === Reaction.Burn);
        const landing = this.people.strike(blow, state);
        const figure = surfaces.getFigure(target) as Figure | undefined, body = this.people.find(target);
        if (!landing || !figure || !body) {
            return;
        }
        const isBleeding = row.blood > 0 && this.canBleed(target);
        this.fx.strike(blow, landing, figure, body, isBleeding);
        const isOnHead = landing.spot === Spot.Head, { chest, hips } = body.limbs, { part, spot: place } = landing;
        const isBurn = SCORCHING.has(landing.cause) && level !== Force.Graze;
        const mark = (hit: number, at: Spot, strength: number) => {
            if (state.marks.length < MOST_WOUNDS) {
                hits.mark(target, createModelWound(dx, dz, target.direction ?? 0, strength, hit === chest || hit === hips ? undefined : hit, at === Spot.Belly || at === Spot.Hip, isBurn, random));
            }
        };
        if (isBurn || (isBleeding && leavesWound(row.blood * force, state))) {
            mark(part, place, force);
            // Splinters tear his uniform at more than one place.
            for (let i = isBleeding && landing.cause === Cause.Blast && level === Force.Heavy ? random.int(1, 2) : 0; i > 0; i--) {
                const at = random.pick(SPLINTERED);
                mark(body.findPart(at, random.sign()), at, random.range(0.3, 0.7));
            }
        }
        if ((isOnHead || level === Force.Heavy) && random.chance(isOnHead ? BARED[0] + (BARED[1] - BARED[0]) * force : SHAKEN_OFF)) {
            const { x, y, z } = this.getSpot(target, "head");
            this.helmets.strikeOff(target, figure, x, y + 8, z, dx, dz, force);
        }
    }
    /** What a hit leaves in somebody for a while: fire, current, sickness. */
    private infect({ target, source }: Blow, state: TargetState, isBurning: boolean): void {
        const { burning = 0, shocked = 0 } = HIT_TABLE[source];
        if (source === HitSource.Radiation) {
            state.sickness = Math.min(1, state.sickness + 0.35);
        }
        // Water puts it out.
        state.burning = Math.max(state.burning, isBurning && target.zone !== ZoneType.Water ? burning : 0);
        state.shocked = Math.max(state.shocked, shocked);
    }
    /** Blood reaches whoever and whatever stands behind him, also if the hit has killed him, and those around him notice it. */
    bleed(blow: Blow, scan: SceneScan): void {
        if (!blow.isBlocked && blow.source !== HitSource.Radiation) {
            this.others.watch(blow, scan.infantry);
        }
        if (!blow.isBlocked && HIT_TABLE[blow.source].blood * blow.force > SPATTER && this.canBleed(blow.target)) {
            this.spatter.fly(blow, scan);
        }
    }
    smear(vehicle: HitTarget): void {
        if (this.tools.ctx.source.settings.gore.value) {
            this.spatter.smear(vehicle);
        }
    }
    /** A shot came down close to somebody. */
    arrive({ x, y, z, source, damage, dx, dz, hurt }: Arrival, soldiers: readonly HitTarget[]): void {
        const { hits, ctx: { random } } = this.tools;
        const isBullet = source === HitSource.Rifle || source === HitSource.MachineGun || source === HitSource.Sniper;
        let nearest: HitTarget | undefined, closeness = 0;
        const reach = isBullet ? BULLET_SCARE : Math.min(MOST_SCARE, 90 + BLAST_SCARE * Math.sqrt(damage)), [least, more] = SCARED[isBullet ? 0 : 1];
        for (const soldier of soldiers) {
            const place = soldier.position.worldPosition;
            const wayX = place.x - x;
            const wayZ = place.z - z;
            const distance = Math.hypot(wayX, wayZ);
            if (distance >= reach || Math.abs(place.y - y) > 150 || hurt.has(soldier) || !soldier.isSpawned) {
                continue;
            }
            const share = 1 - distance / reach;
            if (share > closeness) {
                nearest = soldier;
                closeness = share;
            }
            if (random.chance(isBullet && !this.tools.surfaces.getFigure(soldier) ? 0.35 : least + more * share)) {
                const away = distance > 1 ? { dx: wayX / distance, dz: wayZ / distance } : { dx, dz };
                this.people.frighten(soldier, hits.open(soldier), away.dx, away.dz, share, !isBullet);
                if (!isDead(soldier.name ?? "")) {
                    this.react(soldier, isCivilian(soldier) ? Reaction.Cower : Reaction.Duck, share * 0.6, away.dx, away.dz);
                }
                if (!isBullet) {
                    this.throwEarth(soldier, away.dx, away.dz, share);
                }
            }
        }
        if (nearest && isBullet && this.tools.surfaces.getFigure(nearest)) {
            this.fx.miss(nearest, x, z, dx, dz, closeness, hurt.size > 0);
        }
    }
    update(target: HitTarget, state: TargetState, { dt, time }: VfxFrame): void {
        const { feet, chest, head, tools: { surfaces, hits, motion } } = this;
        const drawn = surfaces.getDrawn(target) as DrawnSoldier | undefined;
        if (!drawn?.poseObj || target.warpedOutTrait?.isActive()) {
            return;
        }
        const figure = surfaces.getFigure(target);
        if (figure) {
            this.helmets.follow(target, figure);
            drawn.movement = this.people.update(target, state, figure, dt);
            feet.copy(figure.place);
            this.dress(figure, state);
            const body = dt > 0 && this.people.find(target);
            if (body) {
                this.fx.linger(target, state, figure, body, dt, this.canBleed(target));
            }
        }
        else {
            const { reaction } = state;
            const phase = ((target.id ?? 0) * 0.37) % 5;
            const bearing = getBearing(target);
            const posture = canMoveFreely(target) && state.health > 0
                ? reaction ? getPosture(reaction, hits.now, bearing) : getLimp(state.health, time, phase, !!target.isMoving, bearing.isBusy)
                : undefined;
            const { way = 0, rise = 0 } = posture ?? {};
            motion.stand(target, (reaction?.dirX ?? 0) * way, (reaction?.dirZ ?? 0) * way, rise);
            if (posture) {
                showPosture(drawn, posture, bearing.direction);
            }
            feet.setFromMatrixPosition(getFigure(drawn.poseObj, drawn, this.figure));
            this.draw(target, state, posture, bearing.direction);
        }
        if (dt > 0 && isSuffering(state)) {
            // Wherever his model has them: he may lie on the ground or fly through the air.
            if (!figure?.locate("wound", chest)) {
                chest.copy(feet).setY(feet.y + CHEST);
            }
            if (!figure?.locate("head", head)) {
                head.copy(feet).setY(feet.y + HEAD);
            }
            this.suffer(target, state, dt, !!figure);
        }
    }
    /** Whether he only stands there with his old wounds. A reaction, fire and the like keep him busy anyway. */
    rests(): boolean {
        return !this.tools.wounds.isLate;
    }
    /** Wounds on a model. */
    private dress(figure: Figure, { marks }: TargetState): void {
        const { wounds, hits, ctx: { source: { settings } } } = this.tools;
        if (settings.gore.value) {
            wounds.show(figure, marks, hits.now);
        }
        else {
            wounds.hide(figure);
        }
    }
    /** Wounds on a picture. */
    private draw(target: HitTarget, { marks }: TargetState, posture: Posture | undefined, direction: number): void {
        const { layer, hits, ctx: { light, source: { settings } } } = this.tools;
        const pose = posture?.pose ?? Pose.Own;
        if (marks.length && UPRIGHT.has(pose) && target.stance !== StanceType.Prone && settings.gore.value) {
            drawWounds(layer, marks, hits.now, this.figure, posture?.heading ?? direction, pose === Pose.Down, light.tintAt(this.feet.x, this.feet.z));
        }
    }
    /** Somebody is healed: what hurts him gets less with his wounds. */
    mend(target: HitTarget): void {
        const health = target.healthTrait?.health ?? 100;
        this.people.mend(target, health);
        if (health >= HEALED) {
            this.helmets.putOn(target, this.tools.surfaces.getFigure(target) as Figure | undefined);
        }
    }
    forget(target: object): void {
        this.people.forget(target);
        this.fx.forget(target);
    }
    connect({ game }: VfxWorld): void {
        this.others.areFriendly = (one, other) => one.owner === other.owner || !!game?.areFriendly(one, other);
    }
    /** Looks at the models of those on the screen, long before the first of them is hit, and at the tanks that come close to them. */
    prepare({ infantry, vehicles }: SceneScan, dt: number): void {
        this.helmets.prepare(infantry);
        this.people.tick(dt, MOST_HURLED[this.tools.ctx.quality.tier]);
        this.fx.update(dt);
        this.others.update(dt, vehicles, infantry);
    }
    /** Wounds from hits that nobody has seen, for soldiers who arrive hurt. */
    wear(target: HitTarget, count: number): void {
        const { ctx: { random }, hits } = this.tools;
        this.people.wear(target, count);
        for (let i = this.canBleed(target) ? Math.min(MOST_WOUNDS, count >> 1) : 0; i > 0; i--) {
            const angle = random.next() * Math.PI * 2;
            hits.mark(target, createWound(Math.cos(angle), Math.sin(angle), target.direction ?? 0, 0.5, random));
        }
    }
    private canBleed(target: HitTarget): boolean {
        return this.tools.ctx.source.settings.gore.value && !isMachine(target as unknown as Soldier);
    }
    private react(target: HitTarget, kind: Reaction, force: number, dirX: number, dirZ: number): void {
        const { hits, ctx: { random } } = this.tools;
        if (kind !== Reaction.None) {
            hits.react(target, { kind, force, dirX, dirZ, seconds: getSeconds(kind, force, getBearing(target)), seed: random.int(1, 1e6) });
        }
    }
    /** The chest or the head of somebody in the world, wherever his model has it, otherwise above his feet. */
    private getSpot(target: HitTarget, name: "wound" | "head"): Readonly<{ x: number; y: number; z: number }> {
        const { surfaces, ctx: { ground } } = this.tools;
        return surfaces.getFigure(target)?.locate(name, new THREE.Vector3()) ?? surfaces.getSpot(target, name === "head" ? HEAD : CHEST, ground);
    }
    /** Fire on the uniform, current that is not gone yet, sickness. @param isOnModel The first two are shown on the parts of his model already */
    private suffer(target: HitTarget, state: TargetState, dt: number, isOnModel: boolean): void {
        const { chest, head, tools: { ctx, types } } = this;
        const { random, particles, kit, palette } = ctx;
        const share = ctx.amount(100) / 100;
        if (state.burning > 0 && !isOnModel && random.chance(share * dt * 15)) {
            const { x, y, z } = this.findSpot(chest, 0.9);
            particles.spawn(types.lick, x + random.spread(16), y, z + random.spread(16), 0, 45, 0);
        }
        if (state.burning > 0 && !isOnModel && random.chance(share * dt * 5)) {
            particles.spawn(types.plume, head.x, head.y, head.z, 0, 80, 0);
        }
        if (state.shocked > 0 && !isOnModel && random.chance(share * dt * 18)) {
            const { x, y, z } = this.findSpot(head, 1);
            kit.burst(types.crackle, 1, x, y, z, 130, 200);
        }
        if (state.sickness > 0.05 && random.chance(share * dt * 5 * state.sickness)) {
            particles.spawn(types.plume, chest.x + random.spread(16), chest.y, chest.z + random.spread(16), 0, 50, 0, 1, types.sickRow);
        }
        if (state.reaction?.kind === Reaction.Retch && random.chance(share * dt * 9)) {
            const heading = ((target.direction ?? 0) * Math.PI) / 180;
            particles.spawn(kit.droplet, chest.x, chest.y, chest.z, -Math.sin(heading) * 90, 40, -Math.cos(heading) * 90, 1, palette.row("acid-slime"));
        }
    }
    /** Somewhere between his feet and another place on him. */
    private findSpot(end: THREE.Vector3, most: number): Readonly<{ x: number; y: number; z: number }> {
        return spot.lerpVectors(this.feet, end, this.tools.ctx.random.range(0.1, most));
    }
    private dropHelmet(target: HitTarget, helmet: Helmet, dx: number, dz: number, force: number): void {
        const { bodies, random } = this.tools.ctx;
        const { x, y, z } = this.getSpot(target, "head");
        const speed = 50 + 130 * force;
        bodies.spawn(this.helmet, x, y, z, dx * speed + random.spread(45), 150 + 115 * force, dz * speed + random.spread(45), helmet);
    }
    /** Soil from the crater comes down on him. */
    private throwEarth({ position }: HitTarget, dx: number, dz: number, share: number): void {
        const { ctx } = this.tools;
        const { random, particles, kit, ground } = ctx;
        const { x, y, z } = position.worldPosition;
        const row = kit.surfaceRow(ground.surfaceAt(x, z, y));
        for (let n = ctx.amount(3 + 6 * share); n > 0; n--) {
            const fromX = x - dx * 90 + random.spread(50);
            const fromZ = z - dz * 90 + random.spread(50);
            particles.spawn(kit.chip, fromX, ground.floorY(fromX, fromZ, y) + 20, fromZ, dx * random.range(60, 200), random.range(330, 620),
                dz * random.range(60, 200), 1, row);
        }
    }
}
function isSuffering({ burning, shocked, sickness, reaction }: TargetState): boolean {
    return burning > 0 || shocked > 0 || sickness > 0 || reaction?.kind === Reaction.Retch;
}
/** A hard hit always does, light ones do together. */
function leavesWound(blood: number, { health, marks }: TargetState): boolean {
    const wounds = marks.filter(({ kind }) => kind !== MarkKind.Blood).length;
    return blood > SCRATCH || (blood > 0 && wounds < Math.floor((100 - health) / HEALTH_PER_WOUND));
}
function isCivilian({ rules }: HitTarget): boolean {
    return !!(rules as { civilian?: boolean } | undefined)?.civilian;
}
function getBearing({ isMoving, isFiring, direction = 0, rules }: HitTarget): Bearing {
    return { isBusy: !!isMoving || !!isFiring, isAnimal: (rules as { isHuman?: boolean } | undefined)?.isHuman === false, direction };
}
/** Whoever flies, swims, hangs on a parachute or sits behind sandbags keeps the posture that the match shows. */
function canMoveFreely({ zone, stance }: HitTarget): boolean {
    return (zone ?? ZoneType.Ground) === ZoneType.Ground && stance !== StanceType.Paradrop && stance !== StanceType.Deployed;
}
