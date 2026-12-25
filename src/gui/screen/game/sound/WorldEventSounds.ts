import { SoundKey } from '@/engine/sound/SoundKey';
import { Coords } from '@/game/Coords';
import { EventType } from '@/game/event/EventType';
import { BuildStatus } from '@/game/gameobject/Building';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { getDeathAnim, getDeathSequence } from '@/game/gameobject/infantry/sequenceMap';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { UndeployIntoTask } from '@/game/gameobject/task/morph/UndeployIntoTask';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { getHordeSound } from './hordeSounds';
import { getRandomInt } from '@/util/math';
/** Sounds of what happens on the map. They are heard where it happens, whoever it belongs to. */
export class WorldEventSounds {
    constructor(private game: any, private worldSound: any) { }
    handle(event: any): void {
        switch (event.type) {
            case EventType.WeaponFire:
                this.handleWeaponFire(event);
                break;
            case EventType.WarheadDetonate:
                if (event.isLightningStrike) {
                    this.worldSound.playEffect(SoundKey.LightningSounds, event.position);
                }
                break;
            case EventType.EnterObject:
                // For a charge it comes twice, before and after it is placed.
                if (event.source.c4 && event.target.c4ChargeTrait?.hasCharge()) {
                    this.handleWeaponFire({ weapon: event.source.secondaryWeapon, gameObject: event.source });
                }
                break;
            case EventType.UnitDeployUndeploy:
                this.playAt(event.unit, event.unit.deployerTrait?.isDeployed() ? event.unit.rules.deploySound : event.unit.rules.undeploySound);
                break;
            case EventType.HordeSignal:
                this.handleHorde(event);
                break;
            case EventType.InflictDamage:
                this.handleDamage(event);
                break;
            case EventType.ObjectDestroy:
                this.playAt(event.target, this.getDeathSound(event.target), true);
                this.playAt(event.target, this.getDeathAnimSound(event.target), true);
                break;
            case EventType.ObjectSpawn:
                this.handleSpawn(event.gameObject);
                break;
            case EventType.ObjectUnspawn:
                this.handleUnspawn(event.gameObject);
                break;
            case EventType.FactoryProduceUnit:
                this.handleProducedUnit(event.target);
                break;
            case EventType.ObjectOwnerChange:
                if (event.target.mindControllableTrait?.isActive()) {
                    this.playAt(event.target, SoundKey.YuriMindControlSound);
                }
                break;
            case EventType.ObjectCrashing:
                this.playAt(event.gameObject, event.gameObject.rules.voiceCrashing);
                this.playAt(event.gameObject, event.gameObject.rules.crashingSound);
                break;
            case EventType.ObjectLiftOff:
                this.playAt(event.gameObject, event.gameObject.rules.auxSound1, true);
                break;
            case EventType.ObjectLand:
                this.playAt(event.gameObject, event.gameObject.rules.auxSound2, true);
                break;
            case EventType.ObjectTeleport:
                this.handleTeleport(event);
                break;
            case EventType.ObjectCloakChange:
                // A submarine that dives becomes invisible in the same moment.
                if (!event.target.submergibleTrait) {
                    this.playAt(event.target, SoundKey.CloakSound);
                }
                break;
            case EventType.ShipSubmergeChange:
                this.playAt(event.target, SoundKey.CloakSound);
                break;
            case EventType.EnterTransport:
                this.playAt(event.target, event.target.rules.enterTransportSound);
                break;
            case EventType.LeaveTransport:
                this.playAt(event.target, event.target.rules.leaveTransportSound, true);
                break;
            case EventType.BuildingPlace:
                this.playAt(event.target, SoundKey.BuildingSlam);
                break;
            case EventType.ObjectMorph:
                // A construction vehicle that becomes a yard is put down like any other building.
                if (event.to.isBuilding()) {
                    this.playAt(event.to, SoundKey.BuildingDrop);
                }
                break;
            case EventType.BuildingGarrison:
                this.playAt(event.target, SoundKey.BuildingGarrisonedSound);
                break;
            case EventType.BuildingRepairFull:
                this.playAt(event.target, SoundKey.BuildingRepairedSound);
                break;
            case EventType.BridgeRepair:
                this.worldSound.playEffect(SoundKey.BuildingRepairedSound, this.getTilePosition(event.tile), event.source);
                break;
            case EventType.BuildStatusChange:
                this.handleBuildStatus(event);
                break;
            case EventType.ObjectSell:
                if (!event.target.isBuilding()) {
                    this.playAt(event.target, SoundKey.SellSound, true);
                }
                break;
            default:
                break;
        }
    }
    /** @param isLeaving A sound ends with its object, but the one of an object that is about to leave the map goes on without it. */
    private playAt(object: any, sound: SoundKey | string | undefined, isLeaving: boolean = false): void {
        if (sound !== undefined) {
            this.worldSound.playEffect(sound, isLeaving ? object.position.worldPosition : object, object.owner);
        }
    }
    /** It is heard where it happens, the one who did it may be gone already. */
    private handleHorde(event: any): void {
        const sound = getHordeSound(event, this.worldSound), { tile } = event;
        sound !== undefined && this.worldSound.playEffect(sound, this.getTilePosition({ rx: tile.rx + 0.5, ry: tile.ry + 0.5, z: tile.z }), this.game.hordeTrait?.owner);
    }
    private getTilePosition({ rx, ry, z }: any): any {
        return Coords.tile3dToWorld(rx, ry, z);
    }
    private handleWeaponFire({ weapon, gameObject }: any): void {
        const reports = weapon?.rules.report;
        // Who blows himself up has one sound for the shot and for his death, and the death is heard anyway.
        if (reports?.length && !reports.includes(gameObject.rules.dieSound)) {
            this.worldSound.playEffect(reports[getRandomInt(0, reports.length - 1)], gameObject.position.worldPosition, gameObject.owner);
        }
    }
    private handleDamage({ target, currentHealth, prevHealth }: any): void {
        if (target.isBuilding() && !target.wallTrait && currentHealth > 0) {
            const { conditionRed, conditionYellow } = this.game.rules.audioVisual;
            if ([conditionRed, conditionYellow].some((share) => currentHealth <= 100 * share && 100 * share < prevHealth)) {
                this.playAt(target, target.rules.damageSound || SoundKey.BuildingDamageSound);
            }
        }
    }
    private getDeathSound(target: any): SoundKey | string | undefined {
        // Passengers and garrisons die unheard inside.
        if (!target.isSpawned) {
            return undefined;
        }
        const { rules, deathType } = target;
        switch (deathType) {
            case DeathType.None:
            case DeathType.Temporal:
                return undefined;
            case DeathType.Crush:
                return rules.crushSound || rules.dieSound;
            case DeathType.Sink:
                return rules.sinkingSound || SoundKey.SinkingSound;
        }
        if (target.isCrashing) {
            return target.zone === ZoneType.Water ? SoundKey.ImpactWaterSound : rules.impactLandSound || SoundKey.ImpactLandSound;
        }
        return rules.dieSound || (target.isBuilding() ? SoundKey.BuildingDieSound : rules.sinkingSound);
    }
    /** Electricity, radiation and the like are heard while a soldier dies of them. The lists have it with the animation. */
    private getDeathAnimSound(target: any): string | undefined {
        const { deathType, infDeathType, isSpawned, rules, stance } = target;
        if (!isSpawned || !target.isInfantry() || !rules.isHuman || stance === StanceType.Paradrop ||
            deathType !== DeathType.Normal || getDeathSequence(target, infDeathType)) {
            return undefined;
        }
        const anim = getDeathAnim(this.game.rules, infDeathType);
        return anim && this.game.art.getAnimation(anim).report;
    }
    private handleSpawn(object: any): void {
        if (object.isInfantry() && object.stance === StanceType.Paradrop) {
            this.playAt(object, SoundKey.ChuteSound);
        }
        else if (object.isBuilding() && object.rules.spySat) {
            this.playAt(object, SoundKey.SpySatActivationSound);
        }
    }
    private handleUnspawn(object: any): void {
        if (object.isBuilding() && object.rules.spySat && ![...object.owner.buildings].some((building: any) => building.rules.spySat)) {
            this.playAt(object, SoundKey.SpySatDeactivationSound, true);
        }
    }
    private handleProducedUnit(unit: any): void {
        this.playAt(unit, unit.rules.createSound);
        const factory = [...unit.owner.buildings].find((building: any) => building.rules.createUnitSound &&
            this.game.map.tileOccupation.isTileOccupiedBy(unit.tile, building));
        this.playAt(factory, factory?.rules.createUnitSound);
    }
    private handleTeleport({ target, prevTile }: any): void {
        this.worldSound.playEffect(target.rules.chronoOutSound || SoundKey.ChronoOutSound, this.getTilePosition(prevTile), target.owner);
        this.playAt(target, target.rules.chronoInSound || SoundKey.ChronoInSound);
    }
    private handleBuildStatus({ target, status }: any): void {
        if (status === BuildStatus.BuildDown && !(target.unitOrderTrait.getCurrentTask() instanceof UndeployIntoTask)) {
            this.playAt(target, SoundKey.SellSound, true);
        }
    }
}
