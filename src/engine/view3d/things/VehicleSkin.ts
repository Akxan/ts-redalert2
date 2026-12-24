import * as THREE from 'three';
import { ObjectType } from '@/engine/type/ObjectType';
import { SpeedType } from '@/game/type/SpeedType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Movement } from '@/engine/vfx/hits/body/movement';
import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { LocomotorType } from '@/game/type/LocomotorType';
import { taintOf } from '@/engine/vfx/radiation/Sufferers';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import { WATER_DROP } from '../ground/waterShader';
import type { Figure } from '../model/Figure';
import { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import { Grime } from './Grime';
import { hash } from './hash';
import { Scorch, Wear } from './look';
import { findVehicleScale } from './proportions';
import { PosedTree } from './PosedTree';
import { findRotors, type RotorDrive } from './Rotors';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
const DEGREE = Math.PI / 180;
/** The models look along +x, the pictures of the classic view along -z. */
const MODEL_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const PICTURE_TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
const UP = new THREE.Vector3(0, 1, 0);
const TURRET = /^turret\d?$/;
/** Runs while a miner digs, and while it unloads. */
const DIGGING = /^(cutter|conveyor|harvest)/;
const POURING = /^(pour|unload|conveyor)/;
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
    /** Of its engine, 0..1. */
    private heat = 0;
    private readonly up = new THREE.Vector3(0, 1, 0);
    private readonly last = new THREE.Vector3();
    private readonly image: string;
    private readonly unloadingImage?: string;
    private angle?: number;
    private wayLeft = 0;
    private wayRight = 0;
    /** What it has moved since the last frame, its feet too. */
    private gone = 0;
    private speed = 0;
    /** For what has legs. */
    private player?: ClipPlayer;
    private rest = 0;
    private striking = 0;
    /** How far the undercarriage is drawn in, 0..1. */
    private lift = 0;
    private rotors?: RotorDrive;
    /** For tanks that pose as a tree. */
    private readonly tree?: PosedTree;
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
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        this.tree?.remove();
        super.dispose();
    }
    /** The unit is gone, but its model stays for somebody who takes it over and removes it in the end. */
    release(): Figure | undefined {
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
        if (isUnloading && this.unloadingImage && this.wardrobe.has(this.unloadingImage)) {
            return this.unloadingImage;
        }
        const isEmpty = rules.spawns && rules.noSpawnAlt && airSpawnTrait && !airSpawnTrait.availableSpawns;
        const empty = `${this.image}WO`;
        return isEmpty && this.wardrobe.has(empty) ? empty : this.wardrobe.has(this.image) ? this.image : undefined;
    }
    protected showPicture(isShown: boolean): void {
        this.drawn.tiltObj.visible = isShown;
        this.drawn.modelStride = undefined;
        this.drawn.hasModelTree = undefined;
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { mainObj, poseObj, rockingTiltObj } = drawn;
        const target = drawn.get3DObject();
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
        figure.mud = dirtOf(unit);
        figure.taint = taintOf(unit);
        figure.state = unit.healthTrait?.health <= 50 ? 'damaged' : '';
        this.grime.soften(figure, moment.dt);
        const degrees = this.direction.at(unit.direction, moment), angle = (degrees + 90) * DEGREE;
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
        if (unit.zone === ZoneType.Water) {
            figure.place.y -= WATER_DROP;
        }
        else if (unit.zone === ZoneType.Ground && !unit.onBridge) {
            this.wardrobe.press.roll(figure, angle);
            figure.place.y += this.wardrobe.sinkAt?.(figure.place.x, figure.place.z, unit.rules.locomotor === LocomotorType.Hover) ?? 0;
        }
        this.drive(figure, angle, moment.dt);
        this.weather(moment.dt);
        this.cover.apply(figure);
        this.move(figure, degrees, moment);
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
        this.gone = 0;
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
    private move(figure: Figure, degrees: number, moment: Moment): void {
        const { unit } = this, { model: { def }, pose } = figure;
        if (!figure.isInView && moment.dt > 0 && figure.slot >= 0) {
            return;
        }
        const status = unit.harvesterTrait?.status;
        const isDigging = status === HarvesterStatus.Harvesting, isPouring = status === HarvesterStatus.Unloading;
        const isFlying = unit.zone === ZoneType.Air;
        this.lift += Math.sign((isFlying ? 1 : 0) - this.lift) * Math.min(Math.abs((isFlying ? 1 : 0) - this.lift), moment.dt / 1.2);
        const rotors = this.rotors = findRotors(def, this.rotors);
        pose.reset();
        if (def.clips) {
            this.walk(figure, moment.dt);
        }
        pose.animate({ time: moment.time, way: (this.wayLeft + this.wayRight) / 2, wayLeft: this.wayLeft, wayRight: this.wayRight }, (name) =>
            DIGGING.test(name) && isDigging || POURING.test(name) && isPouring ||
            !DIGGING.test(name) && !POURING.test(name) && !rotors.drives(name) && (!name.startsWith('screw') || unit.isMoving));
        rotors.turn(pose, isFlying ? 1 : 0, moment.dt);
        for (const [name, { kind }] of Object.entries(def.anims ?? {})) {
            if (kind === 'slide') {
                pose.slide(name, name === 'gear' ? this.lift : name === 'load' ? 1 - this.findLoad() : 0);
            }
            else if (name === 'turretNo') {
                pose.choose(name, this.drawn.currentTurretIdx);
            }
        }
        if (unit.turretTrait) {
            const turned = (this.aim.at(unit.turretTrait.facing, moment) - degrees) * DEGREE;
            def.parts.forEach(({ name }, part) => {
                if (TURRET.test(name)) {
                    pose.turn(part, 0, 1, 0, turned);
                }
            });
        }
        // Dolphins and squids answer blows with their whole body.
        const movement: Movement | undefined = this.drawn.movement;
        this.drawn.movement = undefined;
        if (movement?.beside) {
            figure.place.add(movement.beside as THREE.Vector3);
        }
        movement?.layer?.bend(figure);
        pose.compute();
        movement?.layer?.finish(figure);
        if (this.wardrobe.rotors) {
            rotors.show(figure, this.wardrobe.rotors, this.groundAt);
        }
    }
    private findLoad(): number {
        const { harvesterTrait: harvester, rules } = this.unit;
        return harvester ? Math.min(1, (harvester.ore + harvester.gems) / Math.max(1, rules.storage)) : 1;
    }
}
