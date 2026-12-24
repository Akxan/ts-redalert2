import { BuildStatus } from "@/game/gameobject/Building";
import { AttackState } from "@/game/gameobject/trait/AttackTrait";
import { chargeCoil, chargeCrystal, crownBall, Drain } from "../beams/charges";
import { getSparkColor } from "../beams/HotSpot";
import { strokeTimeRay } from "../beams/timeRay";
import { Welders } from "../beams/welding";
import { getDrawnPlace, toDrawnMuzzle, toWorldPlace } from "../core/drawnPlace";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { IronContext } from "../iron/IronContext";
import { MindLinks } from "../waves/MindLinks";
import { Senders } from "../waves/Senders";
import { ELECTRIC, getBeamColors, type BeamColors } from "./beamColors";
import { CoilAfterglow, drawCoilCharge, drawPrismCharge } from "./charging";
import { strokeCrackle } from "./electricity";
import { energyHum } from "./energyHum";
import { strokeGuard } from "./ironCurtain";
import type { Point } from "./ScreenLine";
import type { Stage } from "./Stage";
import { RingWave, strokeSlices } from "./timeEffects";
import {
    EnergyKind, findBoltPalette, getBoltColor, getEnergyKind, getHitRise, getLaserColor, getObjectShape, getTowerTip, type BoltPalette,
} from "./weaponEnergy";
const MAX_STATES = 48;
const MAX_CHARGES = 32;
/** Ticks between two rings of a gap generator or psychic sensor. */
const PULSE_TICKS = 50;
const GAP: BeamColors = { core: 0x46545f, light: 0x2e3a44, bright: 0x1f2830, dark: 0x050608 };
const PSYCHIC = getBeamColors(0xc040ff);
interface Charge {
    start: number;
    isLaser: boolean;
    /** 0xRRGGBB */
    color: number;
}
/** The ray of somebody who takes his target out of time. */
interface TimeRay {
    target: any;
    age: number;
    /** Goes down when he has let go. */
    seen: number;
}
/** Shows what is going on with the units and buildings on the screen: towers gather energy, the iron curtain protects, time dissolves. */
export class UnitStates {
    private charges = new Map<any, Charge>();
    private rays = new Map<any, TimeRay>();
    private pulses = 0;
    private boltPalette?: BoltPalette;
    /** What the 3D view has in place of flat rings. */
    private senders: Senders;
    private minds: MindLinks;
    private welders: Welders;
    constructor(private stage: Stage, private world: VfxWorld) {
        this.boltPalette = findBoltPalette(world.palettes);
        this.senders = new Senders(stage.ctx, world);
        this.minds = new MindLinks(stage.ctx, world, stage.beams);
        this.welders = new Welders(stage, world);
    }
    update(dt: number): void {
        const { scan } = this.world;
        const { stage } = this;
        for (const building of scan.buildings) {
            if (building.isSpawned) {
                this.watchTower(building);
            }
        }
        this.drawCharges(dt);
        if (stage.beams.isOn) {
            this.drawTimeRays(dt);
            this.senders.update(stage.beams, dt);
            this.minds.update(stage.ticks / 15);
            this.welders.update(dt);
        }
        const pulses = Math.floor(stage.ticks / PULSE_TICKS);
        if (pulses !== this.pulses && !stage.beams.isOn) {
            this.pulses = pulses;
            scan.buildings.forEach((building) => this.pulse(building));
        }
        let room = Math.ceil(MAX_STATES * stage.detail);
        for (const list of [scan.vehicles, scan.buildings, scan.infantry, scan.aircraft]) {
            for (const object of list) {
                if (object.isSpawned && this.drawState(object) && --room <= 0) {
                    return;
                }
            }
        }
    }
    private watchTower(tower: any): void {
        const isOverpowered = tower.overpoweredTrait?.isOverpowered();
        const weapon = (isOverpowered && tower.secondaryWeapon) || tower.primaryWeapon;
        const kind = getEnergyKind(weapon?.rules);
        if (kind !== EnergyKind.Electric && kind !== EnergyKind.Laser) {
            return;
        }
        const isLaser = kind === EnergyKind.Laser;
        const color = isLaser ? getLaserColor(weapon.rules, tower.owner) : getBoltColor(weapon.rules, this.boltPalette);
        if (tower.attackTrait?.attackState === AttackState.FireUp) {
            if (!this.charges.has(tower) && this.charges.size < MAX_CHARGES) {
                this.charges.set(tower, { start: this.stage.ticks, isLaser, color });
            }
        }
        else if (isOverpowered) {
            this.drawOverpowered(tower, color);
        }
    }
    private drawCharges(dt: number): void {
        const { stage } = this;
        for (const [tower, { start, isLaser, color }] of this.charges) {
            const tip = this.findTip(tower, isLaser);
            const foot = { x: tip.x, y: tower.position.worldPosition.y, z: tip.z };
            const height = (tip.y - foot.y) / PIXEL_RISE;
            if (!tower.isSpawned || tower.attackTrait?.attackState !== AttackState.FireUp) {
                this.charges.delete(tower);
                if (tower.isSpawned && !isLaser) {
                    if (stage.beams.isOn) {
                        stage.beams.add(new Drain(foot, tip, color, 0.75, false));
                    }
                    else {
                        stage.add(new CoilAfterglow(foot, height, color));
                    }
                }
                continue;
            }
            const progress = Math.min(1, (stage.ticks - start) / Math.max(1, tower.art.fireUp));
            if (stage.beams.isOn) {
                if (isLaser) {
                    chargeCrystal(stage.beams, tip, progress, color, tower.id);
                }
                else {
                    chargeCoil(stage.beams, foot, tip, progress, color, tower.id);
                }
            }
            else if (isLaser) {
                drawPrismCharge(stage, tip, progress, color);
            }
            else {
                drawCoilCharge(stage, foot, height, progress, color, dt);
            }
        }
    }
    private findTip(tower: any, isLaser: boolean): Point {
        const tip = getTowerTip(tower, isLaser);
        toDrawnMuzzle(this.world, tower, tip);
        return tip;
    }
    /** Soldiers with electricity feed this coil: now and then an arc leaps off its ball. */
    private drawOverpowered(tower: any, color: number): void {
        const { stage } = this;
        if (stage.beams.isOn) {
            const tip = this.findTip(tower, false), power = 0.35 + 0.25 * Math.sin(stage.ticks * 0.21 + tower.id) * Math.sin(stage.ticks * 0.083);
            crownBall(stage.beams, tip, power, getSparkColor(color), tower.id);
            stage.beams.lamp(tip.x, tip.y, tip.z, 420, getSparkColor(color), power);
            return;
        }
        if ((stage.beat + tower.id) % 11 < 5) {
            const tip = this.findTip(tower, false);
            strokeCrackle(stage, { ...tip, y: tip.y - 9 * PIXEL_RISE }, { width: 26, height: 20 }, 2, getBeamColors(color), tower.id);
        }
    }
    /** As long as a legionnaire holds his target, his ray holds on to it, and it gets stronger. */
    private drawTimeRays(dt: number): void {
        const { rays, stage, world } = this;
        for (const soldier of world.scan.infantry) {
            const target = soldier.isSpawned && soldier.temporalTrait?.getTarget();
            if (target?.isSpawned && target.position) {
                let ray = rays.get(soldier);
                if (!ray || ray.target !== target) {
                    rays.set(soldier, ray = { target, age: 0, seen: 1 });
                }
                ray.seen = 1;
            }
        }
        for (const [soldier, ray] of rays) {
            const { target } = ray;
            ray.age += dt;
            if (!ray.seen || !soldier.isSpawned || !target.isSpawned || !target.position) {
                rays.delete(soldier);
                continue;
            }
            ray.seen = 0;
            const { x, y, z } = soldier.position.worldPosition, source = { x, y: y + 80, z }, place = target.position.worldPosition, hit = { x: place.x, y: place.y + getHitRise(target), z: place.z };
            toDrawnMuzzle(world, soldier, source);
            if (target.isUnit?.()) {
                toWorldPlace(world, stage.ctx.ground, target, hit);
            }
            const left = target.temporalTrait?.eraseTicks, total = 10 * (target.healthTrait?.maxHitPoints ?? 0);
            const erased = left !== undefined && total ? 1 - left / total : 0;
            strokeTimeRay(stage.beams, source, hit, ray.age, erased);
            energyHum.add("timeRay", (source.x + hit.x) / 2, (source.y + hit.y) / 2, (source.z + hit.z) / 2, 0.55 + 0.4 * erased, 0.92 + 0.3 * erased);
        }
    }
    private pulse(building: any): void {
        if (!building.isSpawned || building.buildStatus !== BuildStatus.Ready || building.warpedOutTrait?.isActive() ||
            building.poweredTrait?.isPoweredOn() === false) {
            return;
        }
        const { gapGeneratorTrait, psychicDetectorTrait, owner } = building;
        const isSensing = !!psychicDetectorTrait?.detectionLines?.length && owner === this.world.localPlayer;
        if (gapGeneratorTrait || isSensing) {
            const { x, y, z } = building.position.worldPosition;
            this.stage.add(new RingWave({ x, y, z }, 150, isSensing ? 900 : 640, 1.8, isSensing ? PSYCHIC : GAP, 1, 0.25));
        }
    }
    /** Returns whether there was something to show. */
    private drawState(object: any): boolean {
        const { stage } = this;
        // The model itself falls into cubes in the 3D view.
        const isErased = object.warpedOutTrait?.isActive() && !viewFrame.isSolid;
        if (!isErased && !object.invulnerableTrait?.isActive()) {
            return false;
        }
        if (!isErased && viewFrame.isSolid && (stage.ctx as IronContext).models.find(object)) {
            // Its model wears a shell of iron.
            return false;
        }
        const base = getDrawnPlace(this.world, object);
        const shape = getObjectShape(object);
        if (isErased) {
            const total = 10 * (object.healthTrait?.maxHitPoints ?? 0);
            const left = object.temporalTrait?.eraseTicks;
            strokeSlices(stage, base, shape, left && total ? 1 - left / total : 0.08, ELECTRIC, object.id);
        }
        else {
            strokeGuard(stage, base, shape, stage.ticks / 15, object.id);
        }
        return true;
    }
}
