import * as THREE from 'three';
import { ObjectType } from '@/engine/type/ObjectType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import { WATER_DROP } from '../ground/waterShader';
import type { Figure } from '../model/Figure';
import { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import { hash } from './hash';
import { Wear } from './look';
import { Drive, findVehicleMachine, runs } from './machine';
import { findVehicleScale } from './proportions';
import { findRotors, type RotorDrive } from './Rotors';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
const DEGREE = Math.PI / 180;
/** The models look along +x, the pictures of the classic view along -z. */
const MODEL_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const PICTURE_TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
const UP = new THREE.Vector3(0, 1, 0);
/** Vehicles that borrow the picture of another one, but have a model of their own. */
const OWN_MODELS = new Set(['DTRUCK']);
/** Snow a parked vehicle carries: its engine is still warm. */
const MOST_SNOW = 0.88;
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
const size = new THREE.Vector3();
/** Vehicles and ships: they turn, tilt with the ground, drive on tracks and wheels and aim their turrets. */
export class VehicleSkin extends FigureSkin {
    private readonly direction = new TickValue(360);
    private readonly aim = new TickValue(360);
    private readonly wear = new Wear();
    private readonly cover: Cover;
    private readonly up = new THREE.Vector3(0, 1, 0);
    /** The normal of the ground as the match has it, and the angles that it was found for. */
    private readonly steep = new THREE.Vector3(0, 1, 0);
    private yaw = 0;
    private pitch = 0;
    private readonly last = new THREE.Vector3();
    private readonly image: string;
    private readonly emptyImage: string;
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
    /** All that the pose of its figure was made of. */
    private readonly posed = { figure: undefined as Figure | undefined, running: 0, wayLeft: 0, wayRight: 0, lift: 0, load: 0, turret: 0, turned: 0 };
    /** Where it has pressed the grass down, and when. */
    private readonly pressed = { x: NaN, z: NaN, angle: 0, scale: 0, moment: 0 };
    private readonly groundAt = (x: number, z: number): number => this.wardrobe.terrain.reliefAt(x, z);
    /** @param unit Vehicle of the match, @param drawn its renderable */
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) {
        super(wardrobe);
        const { rules } = unit;
        this.image = OWN_MODELS.has(unit.name) && wardrobe.has(unit.name) ? unit.name : unit.art.imageName.toUpperCase();
        this.emptyImage = `${this.image}WO`;
        if (rules.unloadingClass && drawn.rules.hasObject(rules.unloadingClass, ObjectType.Vehicle)) {
            this.unloadingImage = drawn.rules.getObject(rules.unloadingClass, ObjectType.Vehicle).imageName.toUpperCase();
        }
        this.cover = wardrobe.expose(unit, !!unit.owner.isNeutral, MOST_SNOW);
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        super.dispose();
    }
    protected get color(): number {
        return this.unit.owner.color.asHex();
    }
    protected override get whereabouts(): Readonly<THREE.Vector3Like> {
        return this.drawn.getPosition();
    }
    protected findName(): string | undefined {
        const { harvesterTrait, airSpawnTrait, rules } = this.unit;
        const isUnloading = harvesterTrait && harvesterTrait.status >= HarvesterStatus.PreparingToUnload;
        if (isUnloading && this.unloadingImage && this.wardrobe.has(this.unloadingImage)) {
            return this.unloadingImage;
        }
        const isEmpty = rules.spawns && rules.noSpawnAlt && airSpawnTrait && !airSpawnTrait.availableSpawns;
        return isEmpty && this.wardrobe.has(this.emptyImage) ? this.emptyImage : this.wardrobe.has(this.image) ? this.image : undefined;
    }
    protected showPicture(isShown: boolean): void {
        this.drawn.tiltObj.visible = isShown;
        this.drawn.modelStride = undefined;
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { mainObj, poseObj, rockingTiltObj } = drawn;
        const target = drawn.get3DObject();
        figure.isVisible = target.visible && drawn.posObj.visible && mainObj.visible && poseObj.visible;
        if (!figure.isVisible) {
            return;
        }
        const isOut = unit.warpedOutTrait.isActive();
        figure.opacity = isOut || unit.cloakableTrait?.isCloaked() || unit.submergibleTrait?.isSubmerged() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        this.wear.update(figure, unit.healthTrait?.health ?? 100, moment, this.cover);
        figure.mud = dirtOf(unit);
        figure.state = unit.healthTrait?.health <= 50 ? 'damaged' : '';
        const degrees = this.direction.at(unit.direction, moment), angle = (degrees + 90) * DEGREE;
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
            this.roll(figure, angle);
        }
        this.drive(figure, angle, moment.dt);
        this.cover.update(moment.dt, {
            speed: unit.zone === ZoneType.Air ? Infinity : this.speed, warmth: unit.isMoving ? 0.15 : 0.05, isInWater: unit.zone === ZoneType.Water,
        });
        this.cover.apply(figure);
        this.move(figure, degrees, moment);
    }
    /** Belts and wheels on the grass. Who stands still keeps it down by pressing it again where it has begun to rise. */
    private roll(figure: Figure, angle: number): void {
        const { pressed, wardrobe: { press } } = this, { place: { x, z }, scale, model: { def: { bounds } } } = figure;
        const reach = Math.max(bounds[3] - bounds[0], bounds[5] - bounds[2]) * scale;
        if (x === pressed.x && z === pressed.z && angle === pressed.angle && scale === pressed.scale && press.hasRisen && !press.hasRisen(z, reach, pressed.moment)) {
            return;
        }
        press.roll(figure, angle);
        pressed.x = x;
        pressed.z = z;
        pressed.angle = angle;
        pressed.scale = scale;
        pressed.moment = press.moment ?? 0;
    }
    /** The normal of the ground below it, smoothed: the match only knows whole tiles. */
    private tilt(dt: number): void {
        const { steep, unit: { tilterTrait } } = this, yaw = tilterTrait?.tilt.yaw ?? 0, pitch = tilterTrait?.tilt.pitch ?? 0;
        if (yaw !== this.yaw || pitch !== this.pitch) {
            this.yaw = yaw;
            this.pitch = pitch;
            steep.copy(UP).applyAxisAngle(ahead.set(1, 0, 0), pitch * DEGREE).applyAxisAngle(UP, yaw * DEGREE);
        }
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
        if (!this.isSeen(figure)) {
            return;
        }
        const { unit, wardrobe } = this, { model: { def }, pose } = figure, { time, dt } = moment;
        const machine = findVehicleMachine(def), status = unit.harvesterTrait?.status, flying = unit.zone === ZoneType.Air ? 1 : 0;
        this.lift += Math.sign(flying - this.lift) * Math.min(Math.abs(flying - this.lift), dt / 1.2);
        const running = Drive.Always | (status === HarvesterStatus.Harvesting ? Drive.Digging : 0) | (status === HarvesterStatus.Unloading ? Drive.Pouring : 0) |
            (unit.isMoving ? Drive.Moving : 0);
        const rotors = this.rotors = findRotors(def, this.rotors);
        const turned = unit.turretTrait ? (this.aim.at(unit.turretTrait.facing, moment) - degrees) * DEGREE : 0;
        if (!this.isPosedAnew(figure, running, turned) && !def.clips && !(machine.timed & running) && rotors.isAtRest(flying)) {
            return;
        }
        const { wayLeft, wayRight, posed } = this;
        pose.reset();
        if (def.clips) {
            this.walk(figure, dt);
        }
        pose.animate({ time, way: (wayLeft + wayRight) / 2, wayLeft, wayRight }, runs(machine, running));
        rotors.turn(pose, flying, dt);
        for (const name of machine.slides) {
            pose.slide(name, name === 'gear' ? posed.lift : name === 'load' ? posed.load : 0);
        }
        if (machine.hasTurretNumber) {
            pose.choose('turretNo', posed.turret);
        }
        if (unit.turretTrait) {
            for (const part of machine.turrets) {
                pose.turn(part, 0, 1, 0, turned);
            }
        }
        pose.compute();
        if (wardrobe.rotors) {
            rotors.show(figure, wardrobe.rotors, this.groundAt);
        }
    }
    /** Is anything else than in the last pose, apart from what moves with the time? Remembers how it is now. */
    private isPosedAnew(figure: Figure, running: number, turned: number): boolean {
        const { posed, wayLeft, wayRight } = this, { isDriven, hasGear, hasLoad, hasTurretNumber } = findVehicleMachine(figure.model.def);
        const lift = hasGear ? this.lift : 0, load = hasLoad ? 1 - this.findLoad() : 0, turret = hasTurretNumber ? this.drawn.currentTurretIdx : 0;
        if (figure === posed.figure && running === posed.running && (!isDriven || wayLeft === posed.wayLeft && wayRight === posed.wayRight) &&
            lift === posed.lift && load === posed.load && turret === posed.turret && turned === posed.turned) {
            return false;
        }
        posed.figure = figure;
        posed.running = running;
        posed.wayLeft = wayLeft;
        posed.wayRight = wayRight;
        posed.lift = lift;
        posed.load = load;
        posed.turret = turret;
        posed.turned = turned;
        return true;
    }
    private findLoad(): number {
        const { harvesterTrait: harvester, rules } = this.unit;
        return harvester ? Math.min(1, (harvester.ore + harvester.gems) / Math.max(1, rules.storage)) : 1;
    }
}
