import * as THREE from 'three';
import { ObjectType } from '@/engine/type/ObjectType';
import { SpeedType } from '@/game/type/SpeedType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Movement } from '@/engine/vfx/hits/body/movement';
import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { Coords } from '@/game/Coords';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { LocomotorType } from '@/game/type/LocomotorType';
import { taintOf } from '@/engine/vfx/radiation/Sufferers';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import { WATER_DROP } from '../ground/waterShader';
import type { Figure } from '../model/Figure';
import { BodySprings } from './BodySprings';
import { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import { FigureTarget } from './FigureTarget';
import { Fittings } from './Fittings';
import { Grime } from './Grime';
import { hash } from './hash';
import { Scorch, Wear } from './look';
import { findVehicleScale } from './proportions';
import { PosedTree } from './PosedTree';
import { findRotors, type RotorDrive } from './Rotors';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
import { findWings, type Wings } from './Wings';
const DEGREE = Math.PI / 180;
/** The models look along +x, the pictures of the classic view along -z. */
const MODEL_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const PICTURE_TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
const UP = new THREE.Vector3(0, 1, 0);
/** Vehicles that borrow the picture of another one, but have a model of their own. */
const OWN_MODELS = new Set(['DTRUCK']);
/** Snow a parked vehicle carries: its engine is still warm. */
const MOST_SNOW = 0.88;
/** What moves like this does not stand on the ground. */
const AFLOAT: readonly SpeedType[] = [SpeedType.Hover, SpeedType.Float, SpeedType.FloatBeach, SpeedType.Winged];
/** Seconds of a ride until its engine is hot, and seconds until it is cold again. */
const WARMING = 14;
const COOLING = 70;
/** Seconds that cars of the map have stood there before the match began. */
const PARKED = 2200;
/** What moves by less than this many world units and radians stands. Then it presses the grass only in every so many-th frame. */
const STILL = 0.5;
const STILL_ANGLE = 0.004;
const PRESS_FRAMES = 12;
/** World units per second below which nothing makes steps, and seconds until legs that stopped come to rest. */
const STANDING = 8;
const RESTING_SECONDS = 0.12;
/** Way of the feet when something with legs turns by one radian. */
const TURNING_WAY = 46;
/** Seconds in which blades strike after an attack. */
const STRIKING_SECONDS = 0.5;
const matrix = new THREE.Matrix4();
const sinking = new THREE.Matrix4();
const basis = new THREE.Matrix4();
const ahead = new THREE.Vector3();
const side = new THREE.Vector3();
const steep = new THREE.Vector3();
const size = new THREE.Vector3();
/** Vehicles and ships: they turn, tilt with the ground, drive on tracks and wheels and aim their turrets. */
export class VehicleSkin extends FigureSkin {
    private readonly direction = new TickValue(360);
    private readonly aim = new TickValue(360);
    private readonly wear = new Wear();
    private readonly scorch: Scorch;
    private readonly cover: Cover;
    private readonly grime = new Grime();
    /** Where it has pressed the grass, and the frames since then. */
    private readonly pressed = { x: NaN, z: NaN, angle: 0, moves: 0, frames: 0 };
    /** Of its engine, 0..1. */
    private heat = 0;
    private readonly up = new THREE.Vector3(0, 1, 0);
    private readonly last = new THREE.Vector3();
    private readonly target = new FigureTarget(() => this.figure);
    private readonly image: string;
    private readonly unloadingImage?: string;
    private angle?: number;
    private wayLeft = 0;
    private wayRight = 0;
    /** What it has moved since the last frame, its feet too. */
    private gone = 0;
    /** Of that the way ahead in units of the model, and the radians that it has turned to the left. */
    private ahead = 0;
    private turned = 0;
    private speed = 0;
    /** For what has legs. */
    private player?: ClipPlayer;
    private rest = 0;
    private striking = 0;
    private rotors?: RotorDrive;
    /** For tanks that pose as a tree. */
    private readonly tree?: PosedTree;
    private wings?: Wings;
    private readonly fittings: Fittings;
    /** Seconds of the match at which its parts have been set for the last time. */
    private posedAt?: number;
    /** World units above the ground where it stands: on a bridge that is not nothing. Undefined as soon as its rotor carries it. */
    private stood?: number;
    /** Degrees, its heading while it stands. */
    private faced = 0;
    /** For what has wheels or tracks. `VehicleMotion` moves it. */
    private springs?: BodySprings;
    private readonly groundAt = (x: number, z: number): number => this.wardrobe.terrain.reliefAt(x, z);
    /** @param unit Vehicle of the match, @param drawn its renderable */
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) {
        super(wardrobe);
        this.scorch = new Scorch(unit);
        const { rules } = unit;
        this.image = OWN_MODELS.has(unit.name) && wardrobe.has(unit.name) ? unit.name : unit.art.imageName.toUpperCase();
        if (rules.unloadingClass && drawn.rules.hasObject(rules.unloadingClass, ObjectType.Vehicle)) {
            this.unloadingImage = drawn.rules.getObject(rules.unloadingClass, ObjectType.Vehicle).imageName.toUpperCase();
        }
        this.tree = unit.disguiseTrait && new PosedTree(wardrobe);
        const { isNeutral } = unit.owner;
        this.cover = wardrobe.expose(unit, !!isNeutral, MOST_SNOW);
        this.wear.age = isNeutral ? PARKED * (0.4 + hash(Number(unit.id) || 0, 3)) : 0;
        wardrobe.covers.resume(unit, this.wear);
        this.fittings = new Fittings(unit, drawn);
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        this.tree?.remove();
        super.dispose();
    }
    /** The unit is gone, but its model stays for somebody who takes it over and removes it in the end. */
    release(): Figure | undefined {
        this.wake();
        const { figure } = this;
        if (!figure?.isVisible) {
            return undefined;
        }
        this.figure = undefined;
        return figure;
    }
    protected get color(): number {
        return this.unit.owner.color.asHex();
    }
    protected findName(): string | undefined {
        const { harvesterTrait, airSpawnTrait, rules } = this.unit;
        const isUnloading = harvesterTrait && harvesterTrait.status >= HarvesterStatus.PreparingToUnload;
        // A model that can raise its bin needs no other one with the bin up.
        if (isUnloading && this.unloadingImage && !this.figure?.model.def.anims?.unload && this.wardrobe.has(this.unloadingImage)) {
            return this.unloadingImage;
        }
        // A rocket belongs to its launcher until it flies.
        const isEmpty = rules.spawns && rules.noSpawnAlt && airSpawnTrait && !airSpawnTrait.availableSpawns && !airSpawnTrait.missileLaunches.length;
        const empty = `${this.image}WO`;
        return isEmpty && this.wardrobe.has(empty) ? empty : this.wardrobe.has(this.image) ? this.image : undefined;
    }
    protected showPicture(isShown: boolean): void {
        this.drawn.tiltObj.visible = isShown;
        this.drawn.modelStride = this.drawn.springs = undefined;
        this.target.hangOn(this.drawn, !isShown);
        this.drawn.hasModelTree = undefined;
    }
    /** The shadow of blades can lie in the picture while they are far outside. */
    protected override canWait(figure: Figure): boolean {
        const { unit, drawn } = this;
        return unit.zone !== ZoneType.Air && !drawn.movement && !drawn.treePose && this.isFar(figure, drawn);
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { mainObj, poseObj, rockingTiltObj } = drawn;
        const target = drawn.get3DObject(), isFlying = unit.zone === ZoneType.Air, height = Coords.tileHeightToWorld(unit.tileElevation);
        const rotors = this.rotors = findRotors(figure.model.def, this.rotors);
        rotors.run(isFlying && !unit.isCrashing ? 1 : 0, moment.dt);
        this.poseAsTree(target.visible, moment);
        figure.isVisible = target.visible && drawn.posObj.visible && mainObj.visible && poseObj.visible;
        if (!figure.isVisible) {
            // Snow falls on it, and its mud dries, whether one sees it or not.
            this.weather(moment.dt);
            return;
        }
        const isOut = unit.warpedOutTrait.isActive();
        figure.opacity = isOut || unit.cloakableTrait?.isCloaked() || unit.submergibleTrait?.isSubmerged() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        figure.isAfloat = AFLOAT.includes(unit.rules.speedType);
        this.wear.update(figure, unit.healthTrait?.health ?? 100, moment, this.cover);
        if (unit.rules.organic) {
            // Squid and dolphins do not rust, and the sea leaves no soot on them.
            figure.rust = figure.soot = 0;
        }
        figure.mud = dirtOf(unit);
        figure.taint = taintOf(unit);
        figure.state = unit.healthTrait?.health <= 50 ? 'damaged' : '';
        this.grime.soften(figure, moment.dt);
        const heading = this.direction.at(unit.direction, moment);
        if (!isFlying) {
            this.stood = height;
            this.faced = heading;
        }
        // The match lifts it and turns it at once, but no rotor does that before it is fast.
        const isHeld = isFlying && this.stood !== undefined, turned = heading - this.faced;
        const degrees = isHeld ? this.faced + (turned - Math.round(turned / 360) * 360) * rotors.lift : heading;
        const angle = (degrees + 90) * DEGREE;
        this.scorch.update(figure, moment.dt, unit.healthTrait?.health, angle);
        this.tilt(moment.dt);
        ahead.set(Math.cos(angle), 0, -Math.sin(angle));
        side.crossVectors(ahead, this.up).normalize();
        ahead.crossVectors(this.up, side);
        basis.makeBasis(ahead, this.up, side);
        poseObj.updateWorldMatrix(true, false);
        // Pictures are shifted until their middle meets the place of the unit. A model stands there already, for it only sinking counts.
        const inner = unit.art.isVoxel ? mainObj.matrix : sinking.makeTranslation(0, mainObj.position.y, 0);
        matrix.copy(poseObj.matrixWorld).multiply(basis).multiply(PICTURE_TURN).multiply(rockingTiltObj.matrix)
            .multiply(inner).multiply(MODEL_TURN);
        matrix.decompose(figure.place, figure.turn, size);
        figure.scale = findVehicleScale(figure.model);
        if (isHeld) {
            figure.place.y -= Math.max(0, height - this.stood!) * (1 - rotors.lift);
            this.stood = rotors.lift < 1 ? this.stood : undefined;
        }
        if (unit.zone === ZoneType.Water) {
            figure.place.y -= WATER_DROP;
        }
        else if (unit.zone === ZoneType.Ground && !unit.onBridge) {
            this.press(figure, angle);
            figure.place.y += this.wardrobe.sinkAt?.(figure.place.x, figure.place.z, unit.rules.locomotor === LocomotorType.Hover) ?? 0;
        }
        this.drive(figure, angle, moment.dt);
        this.weather(moment.dt);
        this.cover.apply(figure);
        this.move(figure, degrees, moment, rotors);
    }
    /** The grass below it. It rises so slowly that whoever stands need not press it in every frame. */
    private press(figure: Figure, angle: number): void {
        const { pressed, wardrobe: { press } } = this, { moves } = press, { place: { x, z } } = figure;
        const isThere = pressed.moves === moves && Math.abs(x - pressed.x) + Math.abs(z - pressed.z) < STILL && Math.abs(angle - pressed.angle) < STILL_ANGLE;
        if (isThere && ++pressed.frames < PRESS_FRAMES) {
            return;
        }
        pressed.x = x;
        pressed.z = z;
        pressed.angle = angle;
        pressed.moves = moves;
        pressed.frames = 0;
        press.roll(figure, angle);
    }
    /** The picture of the tree gives way to a model as soon as there is one. */
    private poseAsTree(isShown: boolean, moment: Moment): void {
        const { tree, unit: { tile, position }, drawn } = this, { treePose } = drawn;
        if (tree) {
            drawn.hasModelTree = !!treePose && isShown && tree.show(treePose, position.worldPosition, tile.rx, tile.ry, moment);
            if (!drawn.hasModelTree) {
                tree.hide();
            }
        }
    }
    private weather(dt: number): void {
        const { unit } = this, isInWater = unit.zone === ZoneType.Water, goal = unit.isMoving ? 1 : 0;
        this.heat += (goal - this.heat) * (1 - Math.exp(-dt / (goal ? WARMING : COOLING)));
        this.cover.update(dt, {
            speed: unit.zone === ZoneType.Air ? Infinity : this.speed, warmth: 0.05 + 0.3 * this.heat, isInWater,
            // Squid and dolphins swim in the water, they do not float on it.
            isAwash: isInWater && (!!unit.rules.organic || !!unit.submergibleTrait?.isSubmerged()),
        });
    }
    /** The normal of the ground below it, smoothed: the match only knows whole tiles. */
    private tilt(dt: number): void {
        const { yaw, pitch } = this.unit.tilterTrait?.tilt ?? { yaw: 0, pitch: 0 };
        steep.copy(UP).applyAxisAngle(ahead.set(1, 0, 0), pitch * DEGREE).applyAxisAngle(UP, yaw * DEGREE);
        this.up.lerp(steep, 1 - Math.exp(-dt * 11)).normalize();
    }
    /** Counts the way both sides have gone. Tracks and wheels without grip turn further than that, those of a vehicle that slides stand still. */
    private drive(figure: Figure, angle: number, dt: number): void {
        const { place, scale, model: { def: { bounds } } } = figure;
        this.gone = this.ahead = this.turned = 0;
        if (this.angle !== undefined) {
            const turned = angle - this.angle - Math.round((angle - this.angle) / (Math.PI * 2)) * Math.PI * 2;
            const gone = (place.x - this.last.x) * Math.cos(angle) - (place.z - this.last.z) * Math.sin(angle);
            const half = turned * Math.max(20, (bounds[5] - bounds[2]) / 2 - 22);
            // Whoever is somewhere else at once has not driven there.
            if (Math.abs(gone) < 256) {
                const traction = this.wardrobe.traction?.get(this.unit.id);
                this.wayLeft += (traction?.unroll(gone, dt, -1) ?? gone) / scale - half;
                this.wayRight += (traction?.unroll(gone, dt, 1) ?? gone) / scale + half;
                this.gone = Math.abs(traction?.unroll(gone, dt) ?? gone) / scale + Math.abs(turned) * TURNING_WAY;
                this.ahead = gone / scale;
                this.turned = turned;
            }
        }
        this.speed = dt > 0 ? this.gone * scale / dt : this.speed;
        this.angle = angle;
        this.last.copy(place);
    }
    /** What has legs walks, strikes or waits. */
    private walk(figure: Figure, dt: number): void {
        const player = this.player ??= new ClipPlayer(hash(Number(this.unit.id) || 0, 7));
        this.rest = this.speed < STANDING ? this.rest + dt : 0;
        this.striking = this.unit.attackTrait?.attackState >= AttackState.FireUp ? STRIKING_SECONDS : this.striking - dt;
        player.play(figure, this.striking > 0 ? 'FireUp' : this.rest > RESTING_SECONDS ? 'Ready' : 'Walk');
        player.step(dt, this.gone);
        this.drawn.modelStride = player.stride;
        player.apply(figure);
    }
    private move(figure: Figure, degrees: number, moment: Moment, rotors: RotorDrive): void {
        const { unit, wayLeft, wayRight } = this, { model, pose, scale } = figure, { def } = model, { time } = moment;
        if (!figure.isInView && moment.dt > 0 && figure.slot >= 0 && !this.isWanted) {
            return;
        }
        const dt = time - (this.posedAt ?? time), { fittings } = this, wings = this.wings = findWings(def, this.wings);
        this.posedAt = time;
        fittings.run(def, time, dt, this.ahead, this.turned, this.angle!);
        wings.watch(figure, unit, dt);
        pose.reset();
        // Dolphins and squids share the movements of their skeletons.
        if (model.clip('Ready')) {
            this.walk(figure, dt);
        }
        pose.animate({ time, way: (wayLeft + wayRight) / 2, wayLeft, wayRight, timeOf: fittings.timeOf }, fittings.runs);
        rotors.turn(pose);
        fittings.apply(pose, scale, unit.turretTrait && (this.aim.at(unit.turretTrait.facing, moment) - degrees) * DEGREE);
        const { harvesterTrait: miner } = unit, bails = miner ? miner.ore + miner.gems : 0;
        if (bails > 0) {
            figure.gems = miner.gems / bails;
        }
        wings.apply(pose);
        pose.choose('turretNo', this.drawn.currentTurretIdx);
        // Dolphins and squids answer blows with their whole body.
        const movement: Movement | undefined = this.drawn.movement;
        this.drawn.movement = undefined;
        if (movement?.beside) {
            figure.place.add(movement.beside as THREE.Vector3);
        }
        movement?.layer?.bend(figure);
        this.springs = this.drawn.springs = BodySprings.find(def, this.springs);
        this.springs?.bend(figure, (degrees + 90) * DEGREE);
        pose.compute();
        movement?.layer?.finish(figure);
        fittings.moor(figure);
        if (this.wardrobe.rotors) {
            rotors.show(figure, this.wardrobe.rotors, this.groundAt);
        }
    }
}
