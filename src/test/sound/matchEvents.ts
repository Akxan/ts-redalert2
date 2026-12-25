import { ObjectType } from '@/engine/type/ObjectType';
import { AllianceChangeEvent, AllianceEventType } from '@/game/event/AllianceChangeEvent';
import { BridgeRepairEvent } from '@/game/event/BridgeRepairEvent';
import { BuildingCaptureEvent } from '@/game/event/BuildingCaptureEvent';
import { BuildingEvacuateEvent } from '@/game/event/BuildingEvacuateEvent';
import { BuildingGarrisonEvent } from '@/game/event/BuildingGarrisonEvent';
import { BuildingInfiltrationEvent } from '@/game/event/BuildingInfiltrationEvent';
import { BuildingRepairFullEvent } from '@/game/event/BuildingRepairFullEvent';
import { BuildingRepairStartEvent } from '@/game/event/BuildingRepairStartEvent';
import { BuildStatusChangeEvent } from '@/game/event/BuildStatusChangeEvent';
import { CheerEvent } from '@/game/event/CheerEvent';
import { CratePickupEvent } from '@/game/event/CratePickupEvent';
import { DeployNotAllowedEvent } from '@/game/event/DeployNotAllowedEvent';
import { EnterObjectEvent } from '@/game/event/EnterObjectEvent';
import { EnterTransportEvent } from '@/game/event/EnterTransportEvent';
import { FactoryProduceUnitEvent } from '@/game/event/FactoryProduceUnitEvent';
import { InflictDamageEvent } from '@/game/event/InflictDamageEvent';
import { InsufficientFundsEvent } from '@/game/event/InsufficientFundsEvent';
import { LeaveTransportEvent } from '@/game/event/LeaveTransportEvent';
import { LightningStormManifestEvent } from '@/game/event/LightningStormManifestEvent';
import { ObjectCloakChangeEvent } from '@/game/event/ObjectCloakChangeEvent';
import { ObjectCrashingEvent } from '@/game/event/ObjectCrashingEvent';
import { ObjectDestroyEvent } from '@/game/event/ObjectDestroyEvent';
import { ObjectLandEvent } from '@/game/event/ObjectLandEvent';
import { ObjectLiftOffEvent } from '@/game/event/ObjectLiftOffEvent';
import { ObjectOwnerChangeEvent } from '@/game/event/ObjectOwnerChangeEvent';
import { ObjectSellEvent } from '@/game/event/ObjectSellEvent';
import { ObjectSpawnEvent } from '@/game/event/ObjectSpawnEvent';
import { ObjectTeleportEvent } from '@/game/event/ObjectTeleportEvent';
import { ObjectUnspawnEvent } from '@/game/event/ObjectUnspawnEvent';
import { PingLocationEvent } from '@/game/event/PingLocationEvent';
import { PlayerDefeatedEvent } from '@/game/event/PlayerDefeatedEvent';
import { PlayerResignedEvent } from '@/game/event/PlayerResignedEvent';
import { PowerLowEvent } from '@/game/event/PowerLowEvent';
import { PrimaryFactoryChangeEvent } from '@/game/event/PrimaryFactoryChangeEvent';
import { RadarEvent } from '@/game/event/RadarEvent';
import { RadarOnOffEvent } from '@/game/event/RadarOnOffEvent';
import { RallyPointChangeEvent } from '@/game/event/RallyPointChangeEvent';
import { ShipSubmergeChangeEvent } from '@/game/event/ShipSubmergeChangeEvent';
import { SuperWeaponActivateEvent } from '@/game/event/SuperWeaponActivateEvent';
import { SuperWeaponReadyEvent } from '@/game/event/SuperWeaponReadyEvent';
import { TriggerEvaEvent } from '@/game/event/TriggerEvaEvent';
import { TriggerSoundFxEvent } from '@/game/event/TriggerSoundFxEvent';
import { UnitDeployUndeployEvent } from '@/game/event/UnitDeployUndeployEvent';
import { UnitPromoteEvent } from '@/game/event/UnitPromoteEvent';
import { UnitRepairFinishEvent } from '@/game/event/UnitRepairFinishEvent';
import { UnitRepairStartEvent } from '@/game/event/UnitRepairStartEvent';
import { WarheadDetonateEvent } from '@/game/event/WarheadDetonateEvent';
import { WeaponFireEvent } from '@/game/event/WeaponFireEvent';
import { BuildStatus } from '@/game/gameobject/Building';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { InfDeathType } from '@/game/gameobject/infantry/InfDeathType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { UndeployIntoTask } from '@/game/gameobject/task/morph/UndeployIntoTask';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { RadarEventType } from '@/game/rules/general/RadarRules';
import { PowerupType } from '@/game/type/PowerupType';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { createMatch, createObject, getGameData } from './fixture';

type Match = ReturnType<typeof createMatch>;
const { Aircraft, Building, Infantry, Overlay, Vehicle } = ObjectType;
const TILE = { rx: 9, ry: 9, z: 0 };
const HALF_DESTROYED = { healthTrait: { health: 49, maxHitPoints: 1000 } };

function createFence(deathType: DeathType): any {
    return createObject('CAFNCW', Overlay, undefined, { deathType, isTechno: () => false, isUnit: () => false });
}
function createWeapon(name: string): any {
    return { rules: getGameData().rules.getWeapon(name), warhead: { rules: {} } };
}

/** What happens, how the match tells it, and what is to be heard of it with the lists of the original game. */
export const MATCH_EVENTS: [string, (match: Match) => any[], string[]][] = [
    // Deaths
    ['a soldier is shot', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy), undefined, false)], ['ConscriptDie']],
    ['a soldier of mine is shot', ({ player }) => [new ObjectDestroyEvent(createObject('E1', Infantry, player), undefined, false)], ['GIDie', 'EVA_UnitLost']],
    ['a soldier is torn apart', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { infDeathType: InfDeathType.ExplodeAlt }), undefined, false)], ['ConscriptDie', 'Explosion10']],
    ['a soldier burns', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { infDeathType: InfDeathType.Fire }), undefined, false)], ['ConscriptDie']],
    ['a soldier dies of electricity', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { infDeathType: InfDeathType.Electro }), undefined, false)], ['ConscriptDie', 'InfantryZap']],
    ['the same in the water', ({ enemy }) => [new ObjectDestroyEvent(createObject('TANY', Infantry, enemy, { infDeathType: InfDeathType.Electro, zone: ZoneType.Water }), undefined, false)], ['TanyaDie']],
    ['Yuri kills a soldier', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { infDeathType: InfDeathType.HeadExplode }), undefined, false)], ['ConscriptDie', 'InfantryPsyCrush']],
    ['a soldier melts in a nuclear explosion', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { infDeathType: InfDeathType.Nuke }), undefined, false)], ['ConscriptDie', 'InfantryMelt']],
    ['a dog dies of electricity', ({ enemy }) => [new ObjectDestroyEvent(createObject('DOG', Infantry, enemy, { infDeathType: InfDeathType.Electro }), undefined, false)], ['DogDie']],
    ['a soldier is run over', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { deathType: DeathType.Crush }), undefined, false)], ['InfantrySquish']],
    ['a soldier is erased from time', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { deathType: DeathType.Temporal }), undefined, false)], []],
    ['a soldier dies in a transport', ({ enemy }) => [new ObjectDestroyEvent(createObject('E2', Infantry, enemy, { isSpawned: false }), undefined, false)], []],
    ['a tank blows up', ({ enemy }) => [new ObjectDestroyEvent(createObject('HTNK', Vehicle, enemy), undefined, false)], ['GenVehicleDie']],
    ['a tank drives over a fence', ({ enemy }) => [new ObjectDestroyEvent(createFence(DeathType.Crush), { player: enemy }, false)], ['WallCrushWhite']],
    ['a fence is shot', ({ enemy }) => [new ObjectDestroyEvent(createFence(DeathType.Normal), { player: enemy }, false)], []],
    ['a warship sinks', ({ enemy }) => [new ObjectDestroyEvent(createObject('AEGIS', Vehicle, enemy, { zone: ZoneType.Water }), undefined, false)], ['GenLargeWaterDie']],
    ['a power plant falls', ({ enemy }) => [new ObjectDestroyEvent(createObject('NAPOWR', Building, enemy), undefined, false)], ['PowerPlantDie']],
    ['a building is erased from time', ({ enemy }) => [new ObjectDestroyEvent(createObject('NAPOWR', Building, enemy, { deathType: DeathType.Temporal }), undefined, false)], []],
    ['my oil derrick falls', ({ player }) => [new ObjectDestroyEvent(createObject('CAOILD', Building, player), undefined, false)], ['BuildingGenericDie', 'EVA_TechBuildingLost']],
    ['a demolition truck blows up', ({ enemy }) => {
        const truck = createObject('DTRUCK', Vehicle, enemy);
        return [new WeaponFireEvent(createWeapon('Demobomb'), truck), new ObjectDestroyEvent(truck, undefined, false)];
    }, ['DemoTruckDie']],
    // Aircraft
    ['a jet is hit', ({ enemy }) => [new ObjectCrashingEvent(createObject('ORCA', Aircraft, enemy))], ['IntruderVoiceDie', 'IntruderDie']],
    ['it hits the ground', ({ enemy }) => [new ObjectDestroyEvent(createObject('ORCA', Aircraft, enemy, { isCrashing: true }), undefined, false)], ['GenAircraftCrash']],
    ['it falls into water', ({ enemy }) => [new ObjectDestroyEvent(createObject('ORCA', Aircraft, enemy, { isCrashing: true, zone: ZoneType.Water }), undefined, false)], ['ExplosionWaterLarge']],
    ['a jet takes off', ({ enemy }) => [new ObjectLiftOffEvent(createObject('ORCA', Aircraft, enemy))], ['IntruderTakeOff']],
    ['a jet lands', ({ enemy }) => [new ObjectLandEvent(createObject('ORCA', Aircraft, enemy))], ['IntruderLanding']],
    ['a V3 is launched', ({ enemy }) => [new ObjectLiftOffEvent(createObject('V3ROCKET', Aircraft, enemy))], ['V3Attack']],
    ['a dreadnought fires', ({ enemy }) => [new ObjectLiftOffEvent(createObject('DMISL', Aircraft, enemy))], ['DreadnoughtAttack']],
    ['paratroopers of mine jump', ({ player }) => [1, 2].map(() => new ObjectSpawnEvent(createObject('E1', Infantry, player, { stance: StanceType.Paradrop }))), ['ParachuteDrop', 'EVA_ReinforcementsHaveArrived', 'ParachuteDrop']],
    // Units at work
    ['a soldier deploys', ({ enemy }) => [new UnitDeployUndeployEvent(createObject('E1', Infantry, enemy, { deployerTrait: { isDeployed: () => true } }), 'undeploy')], ['GIDeploy']],
    ['a soldier gets up again', ({ enemy }) => [new UnitDeployUndeployEvent(createObject('E1', Infantry, enemy, { deployerTrait: { isDeployed: () => false } }), 'deploy')], ['GIUndeploy']],
    ['Tanya is trained', ({ player }) => [new FactoryProduceUnitEvent(createObject('TANY', Infantry, player))], ['TanyaCreated', 'EVA_UnitReady']],
    ['Tanya leaves a transport', ({ player }) => [new ObjectSpawnEvent(createObject('TANY', Infantry, player))], []],
    ['a unit of an enemy is ready', ({ enemy }) => [new FactoryProduceUnitEvent(createObject('E2', Infantry, enemy))], []],
    ['cloning vats make a copy', ({ enemy, occupied }) => {
        const [unit, vat] = [createObject('E2', Infantry, enemy), createObject('NACLON', Building, enemy)];
        enemy.buildings.add(vat);
        occupied.set(vat, unit.tile);
        return [new FactoryProduceUnitEvent(unit)];
    }, ['CloningVatsCreate']],
    ['a chrono miner jumps', ({ enemy }) => [new ObjectTeleportEvent(createObject('CMIN', Vehicle, enemy), true, TILE)], ['ChronoMinerTeleport', 'ChronoMinerTeleport']],
    ['a legionnaire jumps', ({ enemy }) => [new ObjectTeleportEvent(createObject('CLEG', Infantry, enemy), true, TILE)], ['ChronoLegionTeleport', 'ChronoLegionTeleport']],
    ['the chronosphere moves a tank', ({ enemy }) => [new ObjectTeleportEvent(createObject('HTNK', Vehicle, enemy), true, TILE)], ['ChronoMinerTeleport', 'ChronoMinerTeleport']],
    ['a submarine dives', ({ enemy }) => {
        const submarine = createObject('SUB', Vehicle, enemy, { submergibleTrait: {} });
        return [new ShipSubmergeChangeEvent(submarine), new ObjectCloakChangeEvent(submarine)];
    }, ['NavalUnitEmerge']],
    ['a unit with a cloak vanishes', ({ enemy }) => [new ObjectCloakChangeEvent(createObject('HTNK', Vehicle, enemy))], ['NavalUnitEmerge']],
    ['a soldier enters a flak track', ({ enemy }) => [new EnterTransportEvent(createObject('HTK', Vehicle, enemy))], ['EnterTransport']],
    ['a soldier leaves it', ({ enemy }) => [new LeaveTransportEvent(createObject('HTK', Vehicle, enemy))], ['ExitTransport']],
    ['Yuri takes a unit', ({ enemy, player }) => [new ObjectOwnerChangeEvent(createObject('E1', Infantry, enemy, { mindControllableTrait: { isActive: () => true } }), player)], ['YuriMindControl']],
    ['a unit of mine is wounded', ({ enemy, player }) => [new InflictDamageEvent(createObject('E1', Infantry, player), { player: enemy }, 10, 60, 70)], ['GIFear']],
    ['a unit of an enemy is wounded', ({ enemy, player }) => [new InflictDamageEvent(createObject('E1', Infantry, enemy), { player }, 10, 60, 70)], []],
    ['a unit of mine becomes a veteran', ({ player }) => [new UnitPromoteEvent(createObject('E1', Infantry, player, { veteranLevel: VeteranLevel.Veteran }))], ['UpgradeVeteran', 'EVA_UnitPromoted']],
    ['a unit of mine becomes an elite', ({ player }) => [new UnitPromoteEvent(createObject('E1', Infantry, player, { veteranLevel: VeteranLevel.Elite }))], ['UpgradeElite', 'EVA_UnitPromoted']],
    ['a unit of mine cannot deploy', ({ player }) => [new DeployNotAllowedEvent(createObject('AMCV', Vehicle, player))], ['EVA_CannotDeployHere']],
    ['a tank of mine is repaired', ({ player }) => {
        const tank = createObject('HTNK', Vehicle, player);
        return [new UnitRepairStartEvent(tank), new UnitRepairFinishEvent(tank, undefined), new UnitRepairFinishEvent(tank, undefined)];
    }, ['EVA_Repairing', 'EVA_UnitRepaired']],
    // Buildings
    ['a SEAL places a charge', ({ enemy, player }) => {
        const seal = createObject('GHOST', Infantry, player, { c4: true, secondaryWeapon: createWeapon('Sapper') });
        return [false, true].map((hasCharge) => new EnterObjectEvent(createObject('NAPOWR', Building, enemy, { c4ChargeTrait: { hasCharge: () => hasCharge } }), seal));
    }, ['SealPlaceBomb']],
    ['a building is half destroyed', ({ enemy }) => [new InflictDamageEvent(createObject('NAPOWR', Building, enemy, HALF_DESTROYED), undefined, 100, 49, 59)], ['BuildingDamaged']],
    ['a flag pole is half destroyed', ({ enemy }) => [new InflictDamageEvent(createObject('CAUSFGL', Building, enemy, HALF_DESTROYED), undefined, 100, 49, 59)], ['BuildingMetalDamaged']],
    ['a building of mine is sold', ({ player }) => {
        const building = createObject('NAPOWR', Building, player);
        return [new BuildStatusChangeEvent(building, BuildStatus.BuildDown), new ObjectSellEvent(building)];
    }, ['SellBuilding', 'EVA_StructureSold']],
    ['a construction yard packs up', ({ player }) => [new BuildStatusChangeEvent(createObject('NACNST', Building, player, {
        unitOrderTrait: { getCurrentTask: () => new UndeployIntoTask(undefined) },
    }), BuildStatus.BuildDown)], []],
    ['a tank of mine is sold', ({ player }) => [new ObjectSellEvent(createObject('HTNK', Vehicle, player))], ['SellBuilding', 'EVA_UnitSold']],
    ['I repair a building', ({ player }) => [new BuildingRepairStartEvent(createObject('NAPOWR', Building, player))], ['EVA_Repairing']],
    ['an engineer repairs a building', ({ player }) => [new BuildingRepairFullEvent(createObject('NAPOWR', Building, player), player)], ['BuildingRepaired']],
    ['my engineer repairs a bridge', ({ player }) => [new BridgeRepairEvent(player, TILE)], ['BuildingRepaired', 'EVA_BridgeRepaired']],
    ['I occupy a house', ({ player }) => [new BuildingGarrisonEvent(createObject('CAARMY01', Building, player))], ['BuildingGarrisoned', 'EVA_StructureGarrisoned']],
    ['I leave the house', ({ player, enemy }) => [new BuildingEvacuateEvent(createObject('CAARMY01', Building, enemy, { garrisonTrait: { units: [] } }), player)], ['EVA_StructureAbandoned']],
    ['I capture a building', ({ player, enemy }) => {
        const building = createObject('NAPOWR', Building, player);
        return [new ObjectOwnerChangeEvent(building, enemy), new BuildingCaptureEvent(building)];
    }, ['EVA_BuildingCaptured']],
    ['I capture an oil derrick', ({ player, enemy }) => {
        const building = createObject('CAOILD', Building, player);
        return [new ObjectOwnerChangeEvent(building, enemy), new BuildingCaptureEvent(building)];
    }, ['EVA_TechBuildingCaptured']],
    ['an oil derrick is taken from me', ({ player, enemy }) => {
        const building = createObject('CAOILD', Building, enemy);
        return [new ObjectOwnerChangeEvent(building, player), new BuildingCaptureEvent(building)];
    }, ['EVA_TechBuildingLost']],
    ['an ally takes a building from an enemy', ({ ally, enemy }) => {
        const building = createObject('NAPOWR', Building, ally);
        return [new ObjectOwnerChangeEvent(building, enemy), new BuildingCaptureEvent(building)];
    }, []],
    ['a spy satellite goes up', ({ enemy }) => [new ObjectSpawnEvent(createObject('GASPYSAT', Building, enemy))], ['SpyUplinkOn']],
    ['a spy satellite is gone', ({ enemy }) => [new ObjectUnspawnEvent(createObject('GASPYSAT', Building, enemy))], ['SpyUplinkOff']],
    ['I choose a primary building', ({ player }) => [new PrimaryFactoryChangeEvent(createObject('NAWEAP', Building, player))], ['EVA_PrimaryBuildingSelected']],
    ['I set a rally point', ({ player }) => [new RallyPointChangeEvent(createObject('NAWEAP', Building, player))], ['EVA_NewRallyPointEstablished']],
    // Spies
    ['my spy enters a power plant', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NAPOWR', Building, enemy), createObject('SPY', Infantry, player))], ['EVA_BuildingInfiltratedPowerSabotaged']],
    ['my spy enters a refinery', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NAREFN', Building, enemy), createObject('SPY', Infantry, player))], ['EVA_BuildingInfCashStolen']],
    ['my spy enters a radar', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NARADR', Building, enemy), createObject('SPY', Infantry, player))], ['EVA_BuildingInfRadarSabotaged']],
    ['my spy enters a laboratory', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NATECH', Building, enemy), createObject('SPY', Infantry, player))], ['EVA_BuildingInfTechStolen']],
    ['my spy enters barracks', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NAHAND', Building, enemy), createObject('SPY', Infantry, player))], ['EVA_BuildingInfiltrated']],
    ['a spy enters my refinery', ({ player, enemy }) => [new BuildingInfiltrationEvent(createObject('NAREFN', Building, player), createObject('SPY', Infantry, enemy))], ['EVA_CashStolen']],
    ['a spy enters the refinery of an ally', ({ ally, enemy }) => [new BuildingInfiltrationEvent(createObject('NAREFN', Building, ally), createObject('SPY', Infantry, enemy))], []],
    // The empire and its neighbours
    ['my base is attacked in two places', ({ player }) => [1, 2].map(() => new RadarEvent(player, RadarEventType.BaseUnderAttack, TILE)), ['EVA_OurBaseIsUnderAttack', 'BaseUnderAttackSiren']],
    ['the base of an ally is attacked', ({ ally }) => [new RadarEvent(ally, RadarEventType.BaseUnderAttack, TILE)], ['EVA_OurAllyIsUnderAttack', 'BaseUnderAttackSiren']],
    ['my ore miner is attacked', ({ player }) => [new RadarEvent(player, RadarEventType.HarvesterUnderAttack, TILE)], ['EVA_OreMinerUnderAttack']],
    ['my power is too low', ({ player }) => [new PowerLowEvent(player)], ['EVA_LowPower']],
    ['the power of an enemy is too low', ({ enemy }) => [new PowerLowEvent(enemy)], []],
    ['I run out of money', ({ player }) => [1, 2].map(() => new InsufficientFundsEvent(player)), ['EVA_InsufficientFunds']],
    ['my radar comes up', ({ player }) => [new RadarOnOffEvent(player, true)], ['RadarOn']],
    ['my radar goes down', ({ player }) => [new RadarOnOffEvent(player, false)], ['RadarOff']],
    ['I ask for an alliance', ({ player, enemy }) => [new AllianceChangeEvent({ players: { first: player, second: enemy } }, AllianceEventType.Requested, player)], ['EVA_RequestingAlliance']],
    ['somebody asks me for an alliance', ({ player, enemy }) => [new AllianceChangeEvent({ players: { first: enemy, second: player } }, AllianceEventType.Requested, enemy)], ['EVA_AllianceRequested']],
    ['I have a new ally', ({ player, enemy }) => [new AllianceChangeEvent({ players: { first: enemy, second: player } }, AllianceEventType.Formed, enemy)], ['EVA_AllianceFormed']],
    ['others have an alliance', ({ ally, enemy }) => [new AllianceChangeEvent({ players: { first: enemy, second: ally } }, AllianceEventType.Formed, enemy)], ['EVA_EnemyAllianceFormed']],
    ['an ally leaves me', ({ player, ally }) => [new AllianceChangeEvent({ players: { first: ally, second: player } }, AllianceEventType.Broken, ally)], ['EVA_AllianceBroken']],
    ['a player gives up', ({ enemy }) => [new PlayerResignedEvent(enemy)], ['EVA_PlayerResigned']],
    ['I place a beacon', ({ player }) => [new PingLocationEvent(TILE, player)], ['EVA_BeaconPlaced']],
    ['an ally places a beacon', ({ ally }) => [new PingLocationEvent(TILE, ally)], ['EVA_BeaconDetected']],
    ['an enemy is defeated', ({ enemy }) => [new PlayerDefeatedEvent(enemy)], ['EVA_PlayerDefeated', 'MessageText']],
    // Weapons and crates
    ['a tank fires', ({ enemy }) => [new WeaponFireEvent(createWeapon('120mm'), createObject('HTNK', Vehicle, enemy))], ['RhinoTankAttack']],
    ['my nuclear missile is ready', ({ player }) => [new SuperWeaponReadyEvent({ owner: player, rules: { type: SuperWeaponType.MultiMissile } })], ['EVA_NuclearMissileReady']],
    ['an enemy launches his', ({ enemy }) => [new SuperWeaponActivateEvent(SuperWeaponType.MultiMissile, enemy, TILE, undefined, false)], ['EVA_NuclearMissileLaunched', 'NukeSiren']],
    ['a lightning storm is on its way', ({ enemy }) => [new SuperWeaponActivateEvent(SuperWeaponType.LightningStorm, enemy, TILE, undefined, false)], ['EVA_LightningStormCreated', 'MessageText']],
    ['the storm begins', () => [new LightningStormManifestEvent(TILE)], ['MessageText', 'WeatherIntro']],
    ['a bolt strikes', () => [new WarheadDetonateEvent(undefined, { x: 0, y: 0, z: 0 }, undefined, true)], ['WeatherStrike']],
    ['I find money in a crate', ({ player }) => [new CratePickupEvent({ type: PowerupType.Money }, player, undefined, TILE)], ['CrateMoney']],
    ['I find better armour', ({ player }) => [new CratePickupEvent({ type: PowerupType.Armor }, player, undefined, TILE)], ['CrateArmor', 'EVA_UnitArmorUpgraded']],
    ['an enemy finds money', ({ enemy }) => [new CratePickupEvent({ type: PowerupType.Money }, enemy, undefined, TILE)], []],
    ['my soldiers cheer', ({ player }) => [new CheerEvent(player)], ['Cheer']],
    // Scripts of maps
    ['a map brings birds along', () => [new TriggerSoundFxEvent('_Amb_BirdsMorning', TILE)], ['_Amb_BirdsMorning']],
    ['a map plays a sound', () => [new TriggerSoundFxEvent('AirRaidSiren')], ['AirRaidSiren']],
    ['a map lets the announcer speak', () => [new TriggerEvaEvent('EVA_ReinforcementsHaveArrived')], ['EVA_ReinforcementsHaveArrived']],
];
