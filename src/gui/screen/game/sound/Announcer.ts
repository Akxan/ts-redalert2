import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundKey } from '@/engine/sound/SoundKey';
import { AllianceEventType } from '@/game/event/AllianceChangeEvent';
import { EventType } from '@/game/event/EventType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { RadarEventType } from '@/game/rules/general/RadarRules';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
/** Milliseconds until the same trouble is worth another message. */
const ATTACK_INTERVAL = 25000;
const LOW_POWER_INTERVAL = 20000;
const REINFORCEMENTS_INTERVAL = 20000;
/** Units that are built again and again would be announced every few seconds. */
const REPEATED_UNIT_INTERVAL = 60000;
/** What is said about own objects without a closer look. */
const evaByOwnEvent = new Map([
    [EventType.FactoryProduceUnit, 'EVA_UnitReady'],
    [EventType.BuildingGarrison, 'EVA_StructureGarrisoned'],
    [EventType.BuildingRepairStart, 'EVA_Repairing'],
    [EventType.UnitRepairStart, 'EVA_Repairing'],
    [EventType.PrimaryFactoryChange, 'EVA_PrimaryBuildingSelected'],
    [EventType.RallyPointChange, 'EVA_NewRallyPointEstablished'],
    [EventType.DeployNotAllowed, 'EVA_CannotDeployHere'],
]);
const evaByDetectedSuperWeapon = new Map([
    [SuperWeaponType.MultiMissile, 'EVA_NuclearSiloDetected'],
    [SuperWeaponType.IronCurtain, 'EVA_IronCurtainDetected'],
    [SuperWeaponType.ChronoSphere, 'EVA_ChronosphereDetected'],
    [SuperWeaponType.LightningStorm, 'EVA_WeatherDeviceReady'],
]);
/** Tells the local player what happens to his empire and his allies. */
export class Announcer {
    /** Which units are built again and again. */
    repeats?: { isOn(rules: any): boolean };
    private lastWarnings = new Map<string, number>();
    private unitsInRepair = new WeakSet<any>();
    private lastOwnerChange?: {
        target: any;
        prevOwner: any;
    };
    constructor(private game: any, private eva: any, private sound: any, private player: any) { }
    handle(event: any): void {
        if (event.target === this.player) {
            this.handleOwnState(event);
        }
        else if ((event.target ?? event.gameObject)?.owner === this.player) {
            this.handleOwnObject(event);
        }
        switch (event.type) {
            case EventType.RadarEvent:
                this.handleRadarEvent(event);
                break;
            case EventType.AllianceChange:
                this.handleAllianceChange(event);
                break;
            case EventType.PlayerResigned:
                if (event.target !== this.player) {
                    this.eva.play('EVA_PlayerResigned');
                }
                break;
            case EventType.PingLocation:
                if (event.player === this.player) {
                    this.eva.play('EVA_BeaconPlaced');
                }
                else if (this.game.alliances.areAllied(event.player, this.player)) {
                    this.eva.play('EVA_BeaconDetected');
                }
                break;
            case EventType.BridgeRepair:
                if (event.source === this.player) {
                    this.eva.play('EVA_BridgeRepaired');
                }
                break;
            case EventType.BuildingEvacuate:
                if (event.player === this.player && !event.target.isDestroyed && !event.target.garrisonTrait.units.length) {
                    this.eva.play('EVA_StructureAbandoned');
                }
                break;
            case EventType.BuildingInfiltration:
                this.handleInfiltration(event);
                break;
            case EventType.ObjectOwnerChange:
                this.lastOwnerChange = event;
                break;
            case EventType.BuildingCapture:
                this.handleCapture(event.target);
                break;
            default:
                break;
        }
    }
    private handleOwnState({ type, radarEnabled }: any): void {
        switch (type) {
            case EventType.PowerLow:
                this.warn('EVA_LowPower', LOW_POWER_INTERVAL);
                break;
            case EventType.InsufficientFunds:
                this.warn('EVA_InsufficientFunds', this.game.rules.audioVisual.speakDelay * 60000);
                break;
            case EventType.RadarOnOff:
                this.sound.play(radarEnabled ? SoundKey.RadarOn : SoundKey.RadarOff, ChannelType.Ui);
                break;
            default:
                break;
        }
    }
    private handleOwnObject({ type, target, gameObject }: any): void {
        const eva = evaByOwnEvent.get(type);
        if (type === EventType.FactoryProduceUnit && this.repeats?.isOn(target.rules)) {
            this.warn('EVA_UnitReady', REPEATED_UNIT_INTERVAL);
        }
        else if (eva) {
            this.eva.play(eva);
        }
        switch (type) {
            case EventType.ObjectSpawn:
                if (gameObject.isInfantry() && gameObject.stance === StanceType.Paradrop) {
                    this.warn('EVA_ReinforcementsHaveArrived', REINFORCEMENTS_INTERVAL);
                }
                break;
            case EventType.ObjectDestroy:
                this.handleLoss(target);
                break;
            case EventType.ObjectSell:
                this.eva.play(target.isBuilding() ? 'EVA_StructureSold' : 'EVA_UnitSold');
                break;
            case EventType.UnitRepairStart:
                this.unitsInRepair.add(target);
                break;
            case EventType.UnitRepairFinish:
                // It also comes for units that were not damaged.
                if (this.unitsInRepair.delete(target)) {
                    this.eva.play('EVA_UnitRepaired');
                }
                break;
            default:
                break;
        }
    }
    /** Says it unless it was said a short time ago. */
    private warn(name: string, interval: number): boolean {
        const now = Date.now();
        if (now - (this.lastWarnings.get(name) ?? -Infinity) < interval) {
            return false;
        }
        this.lastWarnings.set(name, now);
        this.eva.play(name);
        return true;
    }
    private handleLoss(target: any): void {
        // The end of a player destroys all he has left.
        if (this.player.defeated) {
            return;
        }
        if (target.isUnit() && !target.rules.spawned && !target.rules.insignificant) {
            this.eva.play('EVA_UnitLost');
        }
        else if (target.isBuilding() && target.rules.needsEngineer) {
            this.eva.play('EVA_TechBuildingLost');
        }
    }
    private handleRadarEvent({ target, radarEventType, tile }: any): void {
        const isOwn = target === this.player;
        if (radarEventType === RadarEventType.BaseUnderAttack) {
            if ((isOwn || this.game.alliances.areAllied(target, this.player)) &&
                this.warn(isOwn ? 'EVA_OurBaseIsUnderAttack' : 'EVA_OurAllyIsUnderAttack', ATTACK_INTERVAL)) {
                this.sound.play(SoundKey.BaseUnderAttackSound, ChannelType.Effect);
            }
        }
        else if (isOwn && radarEventType === RadarEventType.HarvesterUnderAttack) {
            this.warn('EVA_OreMinerUnderAttack', ATTACK_INTERVAL);
        }
        else if (isOwn && radarEventType === RadarEventType.EnemyObjectSensed) {
            const building = this.game.map.getGroundObjectsOnTile(tile).find((object: any) => object.isBuilding() && object.superWeaponTrait);
            const eva = evaByDetectedSuperWeapon.get(building?.superWeaponTrait.getSuperWeapon(building)?.rules.type);
            if (eva) {
                this.eva.play(eva);
            }
        }
    }
    private handleAllianceChange({ alliance, changeType, from }: any): void {
        const isInvolved = [alliance.players.first, alliance.players.second].includes(this.player);
        if (changeType === AllianceEventType.Formed) {
            this.eva.play(isInvolved ? 'EVA_AllianceFormed' : 'EVA_EnemyAllianceFormed');
        }
        else if (isInvolved) {
            const request = from === this.player ? 'EVA_RequestingAlliance' : 'EVA_AllianceRequested';
            this.eva.play(changeType === AllianceEventType.Requested ? request : 'EVA_AllianceBroken');
        }
    }
    private handleCapture(building: any): void {
        const isTech = building.rules.needsEngineer;
        if (building.owner === this.player) {
            this.eva.play(isTech ? 'EVA_TechBuildingCaptured' : 'EVA_BuildingCaptured');
        }
        else if (this.lastOwnerChange?.target === building && this.lastOwnerChange?.prevOwner === this.player) {
            this.eva.play(isTech ? 'EVA_TechBuildingLost' : 'EVA_BuildingCaptured');
        }
    }
    /** What a spy of the player has done, or what one has done to the player. */
    private handleInfiltration({ target, source }: any): void {
        const isOwnSpy = source.owner === this.player;
        if (!isOwnSpy && target.owner !== this.player) {
            return;
        }
        const { rules } = target;
        if (this.game.rules.ai.buildTech.includes(target.name)) {
            this.eva.play(isOwnSpy ? 'EVA_BuildingInfTechStolen' : 'EVA_TechnologyStolen');
        }
        else if (rules.radar) {
            this.eva.play(isOwnSpy ? 'EVA_BuildingInfRadarSabotaged' : 'EVA_RadarSabotaged');
        }
        else if (rules.power > 0) {
            this.eva.play(isOwnSpy ? 'EVA_BuildingInfiltratedPowerSabotaged' : 'EVA_PowerSabotaged');
        }
        else if (rules.storage > 0) {
            this.eva.play(isOwnSpy ? 'EVA_BuildingInfCashStolen' : 'EVA_CashStolen');
        }
        else {
            this.eva.play('EVA_BuildingInfiltrated');
        }
    }
}
