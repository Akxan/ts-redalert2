import * as THREE from 'three';
import { AnimationState } from '@/engine/Animation';
import { SequenceType } from '@/game/art/SequenceType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { isDead } from '@/game/horde/kinds';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { infectionOf } from '@/engine/vfx/horde/infection';
import { BARE, unarmoured } from '@/engine/vfx/horde/armour';
import type { Movement } from '@/engine/vfx/hits/body/movement';
import { chargeOf } from '@/engine/vfx/radiation/Desolators';
import { taintOf } from '@/engine/vfx/radiation/Sufferers';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import { WATER_DROP } from '../ground/waterShader';
import type { Figure } from '../model/Figure';
import { wadeAt } from './Bedding';
import type { Body } from './Body';
import { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import { Grime } from './Grime';
import { Wear } from './look';
import { findPersonScale } from './proportions';
import { char, type Remains } from './Remains';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { lightTanks } from './tanks';
/** How fast somebody turns round: share of the way per second. */
const TURNING = 13;
const FULL_TURN = Math.PI * 2;
const DEATHS: Partial<Record<InfDeathType, readonly string[]>> = {
    [InfDeathType.Gunfire]: ['Die1', 'Die1_2', 'Die1_3'],
    [InfDeathType.Explode]: ['Die2', 'Die2_2'],
    [InfDeathType.ExplodeAlt]: ['Die2', 'Die2_2'],
    [InfDeathType.Fire]: ['Die3'],
    [InfDeathType.Electro]: ['Die4'],
    [InfDeathType.HeadExplode]: ['Die5'],
    [InfDeathType.Nuke]: ['Die3'],
};
const DROWNING = ['WetDie1', 'WetDie2'];
/** Radius of the grass a body presses down, in world units. */
const FEET = 26;
/** Share of somebody that a pool covers at most, and world units of him when he lies in it. */
const WADING = 0.58;
const LYING = 12;
/** World units per second below which nobody makes steps. */
const STANDING = 6;
/** Share per second at which one notices that somebody has changed his pace. */
const STEADY = 12;
/** Share of the movement to the ground at which somebody kneels, and by which share of his height he is lower then. */
const KNEELING = 0.4;
const KNEEL_DEPTH = 0.2;
/** Half the thickness of somebody who lies on his belly, in world units. */
const HALF_THICKNESS = 7.5;
/** Percent of health that a hit has to cost for the brightest flash. */
const HARDEST_HIT = 60;
/** Snow that stays on helmets and shoulders before it is shaken off, and how much more walking shakes than driving. */
const MOST_SNOW = 0.6;
const SHAKING = 2.4;
/** Warmth of a body below its clothes, and how black the fight makes them compared with armour. */
const WARMTH = 0.1;
const SMOKE = 0.5;
/** Soldiers and animals: their steps are as long as their way, and one movement flows into the next. */
export class PersonSkin extends FigureSkin {
    private readonly number: number;
    private readonly player: ClipPlayer;
    private readonly cover: Cover;
    private readonly wear = new Wear();
    private readonly grime = new Grime();
    private isBurnt = false;
    /** Soot of the fire that he dies in. */
    private char = 0;
    private readonly last = new THREE.Vector3();
    private angle?: number;
    /** World units that he is shown ahead of his place in the match. */
    private ahead = 0;
    private sequence?: SequenceType;
    private frame = 0;
    private death?: string;
    private flash = 0;
    private health = 100;
    private rest = 0;
    private isReleased = false;
    /** Somebody else is about to show how he dies. */
    private isTaken = false;
    /** What hits do to him on top of his movements. */
    private layer?: Movement['layer'];
    /** World units per second. */
    private readonly pace: [x: number, z: number] = [0, 0];
    /** @param unit Infantry of the match, @param drawn its renderable */
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any, private readonly remains: Remains) {
        super(wardrobe);
        this.number = Math.abs(Number(unit.id) || 0);
        this.player = new ClipPlayer(this.number * 0.618 % 1);
        this.cover = wardrobe.expose(unit, false, MOST_SNOW);
        wardrobe.covers.resume(unit, this.wear);
    }
    /** Somebody else shows how he dies, with the figure that he has. Undefined if nobody sees him or a picture shows him. */
    release(): Body | undefined {
        this.isTaken = true;
        this.wake();
        this.isTaken = false;
        const { figure, cover, wardrobe, unit, angle = 0 } = this;
        if (!figure?.isVisible) {
            return undefined;
        }
        this.isReleased = true;
        this.figure = undefined;
        wardrobe.forget(unit, cover);
        return { figure, cover, angle, press: wardrobe.press, way: this.pace };
    }
    override dispose(): void {
        const { figure, unit } = this;
        this.wardrobe.forget(unit, this.cover);
        // A parasite that is lost with its host has no death of its own.
        if (figure?.isVisible && unit.isDestroyed && unit.deathType !== DeathType.Temporal && unit.deathType !== DeathType.None) {
            this.fall(figure);
            this.figure = undefined;
            this.remains.add(figure, this.player, undefined, this.cover, this.isBurnt);
        }
        super.dispose();
    }
    protected get color(): number {
        return (this.drawn.disguise?.owner ?? this.unit.owner).color.asHex();
    }
    protected findName(): string | undefined {
        const { drawn: { objectArt }, unit, wardrobe } = this;
        // The dead who walk again have models of their own. Their pictures are borrowed from the living.
        const name = isDead(unit.name) && wardrobe.has(unit.name) ? unit.name : objectArt.imageName.toUpperCase();
        return !this.isReleased && wardrobe.has(name) ? name : undefined;
    }
    protected showPicture(isShown: boolean): void {
        const { poseObj, blobShadow } = this.drawn;
        poseObj.visible = isShown;
        this.drawn.modelStride = undefined;
        const shadow = blobShadow?.get3DObject();
        if (shadow) {
            shadow.scale.setScalar(isShown ? 1 : 0);
            shadow.updateMatrix();
        }
    }
    /** Whoever an effect moves is looked after at once. */
    protected override canWait(figure: Figure): boolean {
        const { unit, drawn } = this;
        return !drawn.movement && !unit.isDestroyed && (this.isFar(figure, drawn) || this.isOneOfMany(figure));
    }
    /** So small and with so many others that he may wait until it is his turn. A hit is seen at once. */
    private isOneOfMany({ isInView, slot }: Figure): boolean {
        const { unit, wardrobe: { crowd }, number, health } = this;
        return isInView && slot >= 0 && !crowd.isTurnOf(number) && !this.flash && unit.zone === ZoneType.Ground && (unit.healthTrait?.health ?? 100) === health;
    }
    protected override pass({ isInView, place }: Figure, dt: number): void {
        if (isInView) {
            this.wardrobe.crowd.count();
            place.x += this.pace[0] * dt;
            place.z += this.pace[1] * dt;
        }
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { dt } = moment, movement: Movement | undefined = drawn.movement;
        drawn.movement = undefined;
        figure.isVisible = drawn.get3DObject().visible;
        if (!figure.isVisible) {
            this.cover.update(dt, { warmth: WARMTH });
            return;
        }
        if (figure.isInView) {
            this.wardrobe.crowd.count();
        }
        figure.opacity = unit.warpedOutTrait.isActive() || unit.cloakableTrait?.isCloaked() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        figure.isAfloat = unit.zone === ZoneType.Air;
        figure.state = unit.stance === StanceType.Deployed ? 'deployed' : unarmoured.has(unit) ? BARE : '';
        const health = unit.healthTrait?.health ?? 100;
        this.flash = Math.max(0, this.flash - dt / 0.12, Math.min(1, (this.health - health) / HARDEST_HIT));
        this.health = health;
        this.wear.update(figure, health, moment);
        // He looks after his weapon, but not after his clothes.
        figure.rust = 0;
        this.char = this.isBurnt ? char(this.char, dt) : 0;
        figure.soot = Math.max(figure.soot * SMOKE, this.char);
        figure.flash = this.flash * 0.45;
        figure.scale = findPersonScale(figure.model);
        drawn.posWrap.updateWorldMatrix(true, false);
        const { place, scale } = figure, { position: beside, quaternion: lean } = drawn.poseObj, { last, pace } = this;
        place.setFromMatrixPosition(drawn.posWrap.matrixWorld);
        const way = Math.hypot(place.x - last.x, place.z - last.z), share = dt > 0 && way < 200 ? 1 - Math.exp(-dt * STEADY) : 0;
        pace[0] += ((place.x - last.x) / (dt || 1) - pace[0]) * share;
        pace[1] += ((place.z - last.z) / (dt || 1) - pace[1]) * share;
        last.copy(place);
        // Between two ticks nobody jumps that far.
        const walked = way < 200 ? way : 0;
        place.x += beside.x;
        place.z += beside.z;
        this.settle(figure);
        place.y += drawn.rise;
        const swims = unit.zone === ZoneType.Water;
        this.cover.update(dt, { speed: unit.zone === ZoneType.Air ? Infinity : dt > 0 ? walked / dt * SHAKING : 0, warmth: WARMTH, isInWater: swims, isAwash: swims });
        this.cover.apply(figure);
        figure.mud = dirtOf(unit);
        figure.taint = taintOf(unit);
        figure.infection = infectionOf(unit);
        this.rest = dt > 0 && walked < STANDING * dt ? this.rest + dt : 0;
        this.grime.soften(figure, dt);
        this.face(figure, dt, movement?.heading);
        figure.turn.premultiply(lean);
        if (movement?.roll) {
            roll(figure, movement.roll);
        }
        if (unit.isDestroyed && !this.isTaken) {
            this.fall(figure);
        }
        else if (movement?.clip) {
            this.player.drive(figure, movement.clip, movement.share);
        }
        else {
            this.act(figure);
        }
        this.player.step(dt, this.tread(walked, beside, dt) / scale);
        drawn.modelStride = this.player.stride;
        if (figure.isInView || figure.slot < 0 || this.isWanted) {
            const { pose, model: { def } } = figure;
            pose.reset();
            this.player.apply(figure);
            this.kneel(figure);
            const layer = this.layer = movement?.layer;
            layer?.bend(figure);
            if (def.anims) {
                pose.animate({ time: moment.time, way: 0 });
            }
            pose.compute();
            drawn.airBody?.drape?.(figure);
            layer?.finish(figure);
        }
        const charge = figure.isInView ? chargeOf(unit) : 0;
        if (charge) {
            lightTanks(figure, this.wardrobe.lamps, charge, unit.stance === StanceType.Deployed);
        }
    }
    /**
     * World units that his feet go: as far as he is seen to move, further where they slip and not at all where he slides down on them.
     * @param walked What the match has moved him
     */
    private tread(walked: number, { x, z }: THREE.Vector3, dt: number): number {
        const { angle = 0, wardrobe: { traction }, unit } = this;
        const ahead = x * Math.cos(angle) - z * Math.sin(angle), way = Math.max(0, walked + ahead - this.ahead);
        this.ahead = ahead;
        return walked > 0 ? traction?.get(unit.id)?.unroll(way, dt) ?? way : 0;
    }
    /** Craters, ruts and water. */
    private settle({ place, scale, model }: Figure): void {
        const { unit, wardrobe: { terrain, press } } = this;
        if (unit.zone === ZoneType.Water) {
            place.y -= WATER_DROP;
        }
        else if (unit.zone !== ZoneType.Air && !unit.onBridge && unit.stance !== StanceType.Paradrop) {
            place.y += wadeAt(terrain, place.x, place.z, unit.stance === StanceType.Prone ? LYING : model.def.bounds[4] * scale * WADING);
            press.press(place.x, place.z, FEET);
        }
    }
    /** @param heading Degrees that he faces instead of what the match says */
    private face(figure: Figure, dt: number, heading: number = this.drawn.computedDirection ?? this.unit.direction): void {
        const goal = (heading + 90) * Math.PI / 180;
        if (this.angle === undefined) {
            this.angle = goal;
        }
        else if (!this.unit.isDestroyed) {
            const way = goal - this.angle;
            this.angle += (way - Math.round(way / FULL_TURN) * FULL_TURN) * (1 - Math.exp(-dt * TURNING));
        }
        figure.face(this.angle);
    }
    /** His knees give way where he slips, and moving air bends all of him. */
    private kneel(figure: Figure): void {
        const { duck, airBody } = this.drawn, { pose, model } = figure, down = duck > 0 ? model.clip('Down') : undefined;
        if (down) {
            pose.mix(down.frames[Math.floor(down.frames.length * KNEELING)], Math.min(1, duck / KNEEL_DEPTH));
        }
        airBody?.bend(figure);
    }
    private act(figure: Figure): void {
        const { currentSequenceParams, animRunner } = this.drawn;
        const type: SequenceType = currentSequenceParams?.type ?? SequenceType.Ready, animation = animRunner?.animation;
        const frame = animation?.getCurrentFrame() ?? 0;
        // The match plays a shot once more while the last one is still shown.
        const isAgain = type === this.sequence && frame < this.frame && animation?.props.loopCount === 1;
        this.sequence = type;
        this.frame = frame;
        const isStepping = type === SequenceType.Walk || type === SequenceType.Crawl || type === SequenceType.Panic || type === SequenceType.Swim;
        const name = isStepping && this.rest > 0.15 ? RESTING[type] ?? 'Ready' : SequenceType[type];
        this.player.play(figure, name, isAgain && animation?.getState() === AnimationState.RUNNING);
    }
    private fall(figure: Figure): void {
        if (this.death === undefined) {
            // He falls from where the last blow has brought him.
            this.layer?.recall(figure);
            const { infDeathType, zone } = this.unit;
            const ways = zone === ZoneType.Water ? DROWNING : DEATHS[infDeathType as InfDeathType] ?? DEATHS[InfDeathType.Gunfire]!;
            this.death = ways[this.number % ways.length];
            this.isBurnt = infDeathType === InfDeathType.Fire || infDeathType === InfDeathType.Nuke;
            this.player.play(figure, this.death);
        }
    }
}
const offset = new THREE.Vector3(), turn = new THREE.Quaternion(), LENGTHWISE = new THREE.Vector3(1, 0, 0);
/** Rolls somebody who lies on the ground around his long axis, as far aside as his girth goes. */
function roll(figure: Figure, angle: number): void {
    const { place } = figure;
    place.add(offset.set(0, HALF_THICKNESS, HALF_THICKNESS * angle).applyQuaternion(figure.turn));
    figure.turn.multiply(turn.setFromAxisAngle(LENGTHWISE, angle));
    place.sub(offset.set(0, HALF_THICKNESS, 0).applyQuaternion(figure.turn));
}
const RESTING: Partial<Record<SequenceType, string>> = {
    [SequenceType.Walk]: 'Ready', [SequenceType.Panic]: 'Ready', [SequenceType.Crawl]: 'Prone', [SequenceType.Swim]: 'Tread',
};
