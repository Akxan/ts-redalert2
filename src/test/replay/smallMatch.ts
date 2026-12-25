import { IniFile } from '@/data/IniFile';
import { MapFile } from '@/data/MapFile';
import { Overlay, Terrain } from '@/data/MapObjects';
import { TerrainType } from '@/engine/type/TerrainType';
import type { Game } from '@/game/Game';
import { GameFactory } from '@/game/GameFactory';
import { AiDifficulty, type GameOpts } from '@/game/gameopts/GameOpts';
import { WeatherMode } from '@/game/weather/WeatherMode';
import { BoxedVar } from '@/util/BoxedVar';

/*
 * A match that needs no file of the original game: rules, numbers and land are made up here. It is small, but it has
 * what the rules of this engine are about: a base with power, ore, trees, a river with a bridge, a cliff that breaks,
 * electric weapons, rain, and a computer player. Whatever is changed here makes the recordings of this folder worthless.
 */
/** Cells along one side of the map as one sees it. */
const SIZE = 44;
export const HOME = { x: 36, y: 44 }, FOE = { x: 58, y: 48 }, CLIFF = { x: 34, y: 35 }, BRIDGE = { x: 46, y: 43 }, TREE = { x: 41, y: 36 }, WOOD = { x: 28, y: 39 }, BOULDER = { x: 41, y: 40 }, SHORE = { x: 43, y: 47 };
/** The river can be waded where it is shallow, so that the armies still meet when the bridge is gone. */
const RIVER = [44, 48], FORD = [51, 53], RIDGE = { left: 30, right: 38, top: 28, bottom: CLIFF.y - 1 }, RIDGE_LEVEL = 4;

const VEHICLE = '{4A582741-9839-11d1-B709-00A024DDAFD1}', WALKER = '{4A582744-9839-11d1-B709-00A024DDAFD1}';
const BRIDGE_IDS = { head: 225, road: 205, end: 223 }, ORE_ID = 102, BOULDER_ID = 40, OVERLAYS = 233;
const list = (name: string, ...entries: string[]) => [`[${name}]`, ...entries.map((entry, i) => `${i}=${entry}`)].join('\n');
const house = (name: string, power: number, cost: number, strength: number, more: string) =>
    `[${name}]\nOwner=Reds\nTechLevel=1\nPower=${power}\nCost=${cost}\nStrength=${strength}\nArmor=wood\nSight=6\nAdjacent=6\nPoints=20\nCapturable=yes\nRepairable=yes\nBaseNormal=yes\n${more}`;
const unit = (name: string, cost: number, strength: number, speed: number, more: string) =>
    `[${name}]\nOwner=Reds\nTechLevel=1\nCost=${cost}\nStrength=${strength}\nSpeed=${speed}\nSight=7\nPoints=10\nROT=8\n${more}`;
const RULES = [
    list('Countries', 'Reds', 'Nobody'),
    list('BuildingTypes', 'GACNST', 'GAPOWR', 'GAREFN', 'GAPILE', 'GAWEAP', 'GAPILL', 'TESLA'),
    list('InfantryTypes', 'E1', 'SHK', 'ENGINEER'),
    list('VehicleTypes', 'AMCV', 'HARV', 'MTNK', 'V3'),
    list('AircraftTypes'), list('SmudgeTypes'), list('Animations'), list('VoxelAnims'), list('SuperWeaponTypes'),
    list('TerrainTypes', 'TREE01', 'TREE02'),
    list('OverlayTypes', ...Array.from({ length: OVERLAYS }, (_, id) => `OVERLAY${id}`)),
    list('Warheads', 'Slug', 'Shell', 'Blast', 'Spark', 'Glow'),
    list('Tiberiums', 'Riparius', 'Cruentus', 'Vinifera', 'Aboreus'),
    '[Colors]\n' + ['Gold', 'DarkRed', 'DarkBlue', 'DarkGreen', 'Orange', 'DarkSky', 'Purple', 'Magenta'].map((name, i) => `${name}=${30 * i},200,200`).join('\n'),
    '[Reds]\nMultiplay=yes\nSide=GDI\n[Nobody]\nMultiplay=no\nSide=Civilian',
    `[General]
PrerequisitePower=GAPOWR
PrerequisiteFactory=GAWEAP
PrerequisiteBarracks=GAPILE
PrerequisiteRadar=
PrerequisiteTech=
PrerequisiteProc=GAREFN
BaseUnit=AMCV
HarvesterUnit=HARV
Engineer=ENGINEER
BuildSpeed=.3
BuildupTime=.04
MultipleFactory=.8
MaximumQueuedObjects=9
LowPowerPenaltyModifier=1
CloseEnough=2
FlightLevel=1500
GuardAreaTargetingDelay=20
NormalTargetingDelay=20
MaxWaypointPathLength=10
HarvesterTooFarDistance=5
RefundPercent=50%
RepairPercent=20%
RepairRate=.02
RepairStep=8
TreeStrength=180
SurvivorRate=.4
AlliedCrew=E1
AlliedSurvivorDivisor=500
WallBuildSpeedCoefficient=1
ParadropPlane=none
RadarEventSuppressionDistances=8,8,8,8,8,8
RadarEventVisibilityDurations=200,200,200,200,200,200
RadarEventDurations=400,400,400,400,400,400
TargetDistanceCoefficientDefault=-10
MyEffectivenessCoefficientDefault=200`,
    '[AudioVisual]\nMessageDuration=.5', '[Radiation]\nRadLevelMax=500\nRadDurationMultiple=1\nRadApplicationDelay=16\nRadLevelDelay=90\nRadLevelFactor=.2\nRadSiteWarhead=Glow',
    '[CombatDamage]\nBridgeStrength=600\nAtomDamage=1000\nC4Delay=.02\nC4Warhead=Blast\nIvanWarhead=Blast\nFlameDamage=Blast\nBallisticScatter=1', '[AI]\nBuildConst=GACNST\nBuildPower=GAPOWR\nBuildRefinery=GAREFN',
    '[CrateRules]\nCrateMaximum=0', '[Powerups]', '[ElevationModel]\nElevationIncrement=4\nElevationIncrementBonus=1.2\nElevationBonusCap=2',
    '[MultiplayerDialogSettings]\nMoney=20000\nMinMoney=1000\nMaxMoney=20000\nTechLevel=10\nMinUnitCount=0\nMaxUnitCount=10\nBridgeDestruction=yes',
    '[Clear]\nFoot=100%\nTrack=100%\nWheel=80%\nBuildable=yes', '[Rough]\nFoot=90%\nTrack=80%\nWheel=60%\nBuildable=yes', '[Road]\nFoot=100%\nTrack=120%\nWheel=120%\nBuildable=yes',
    '[Tiberium]\nFoot=90%\nTrack=80%\nWheel=60%', '[Water]\nFloat=100%\nHover=100%', '[Rock]', '[Beach]\nFoot=70%\nTrack=70%\nWheel=50%\nHover=100%',
    '[Riparius]\nValue=120', '[Cruentus]\nValue=200', '[Vinifera]\nValue=120', '[Aboreus]\nValue=120',
    '[TREE01]\nStrength=180\nArmor=wood', '[TREE02]\nStrength=180\nArmor=wood',
    ...Array.from({ length: OVERLAYS }, (_, id) => `[OVERLAY${id}]\n${id >= ORE_ID && id < ORE_ID + 20 ? 'Tiberium=yes' : id >= 205 && id <= 230 ? 'Land=Road' : id === BOULDER_ID ? 'IsARock=yes\nLand=Rock' : ''}`),
    house('GACNST', 0, 3000, 1000, 'ConstructionYard=yes\nFactory=BuildingType\nUndeploysInto=AMCV\nTechLevel=-1'),
    house('GAPOWR', 200, 700, 700, 'BuildCat=Power\nPrerequisite=GACNST'),
    house('GAREFN', -40, 1800, 900, 'BuildCat=Resource\nPrerequisite=GACNST,POWER\nRefinery=yes\nNumberImpassableRows=3\nFreeUnit=HARV\nStorage=0\nNumberOfDocks=1'),
    house('GAPILE', -10, 500, 500, 'BuildCat=Tech\nPrerequisite=GACNST,POWER\nFactory=InfantryType'),
    house('GAWEAP', -25, 1800, 1000, 'BuildCat=Tech\nPrerequisite=GACNST,GAREFN\nFactory=UnitType\nWeaponsFactory=yes'),
    house('GAPILL', 0, 500, 400, 'BuildCat=Combat\nPrerequisite=GACNST,GAPILE\nPrimary=Gun\nTurret=no\nIsBaseDefense=yes'),
    house('TESLA', -60, 1200, 500, 'BuildCat=Combat\nPrerequisite=GACNST,GAWEAP\nPrimary=Coil\nPowered=yes\nIsBaseDefense=yes'),
    unit('E1', 200, 125, 4, `Armor=none\nPrerequisite=GAPILE\nIsSelectableCombatant=yes\nPrimary=Rifle\nLocomotor=${WALKER}\nMovementZone=Infantry\nCrushable=yes`),
    unit('SHK', 500, 130, 4, `Armor=plate\nPrerequisite=GAPILE,GAWEAP\nIsSelectableCombatant=yes\nPrimary=Zap\nLocomotor=${WALKER}\nMovementZone=Infantry`),
    unit('ENGINEER', 500, 75, 4, `Armor=none\nPrerequisite=GAPILE\nEngineer=yes\nLocomotor=${WALKER}\nMovementZone=Infantry\nCrushable=yes`),
    unit('AMCV', 3000, 1000, 4, `Armor=heavy\nPrerequisite=GAWEAP\nDeploysInto=GACNST\nLocomotor=${VEHICLE}\nMovementZone=Normal\nSpeedType=Wheel\nAllowedToStartInMultiplayer=no`),
    unit('HARV', 1400, 1000, 4, `Armor=heavy\nPrerequisite=GAWEAP,GAREFN\nHarvester=yes\nAllowedToStartInMultiplayer=no\nStorage=20\nDock=GAREFN\nLocomotor=${VEHICLE}\nMovementZone=Crusher\nCrusher=yes\nSpeedType=Track`),
    unit('MTNK', 700, 320, 7, `Armor=heavy\nPrerequisite=GAWEAP\nIsSelectableCombatant=yes\nPrimary=Cannon\nTurret=yes\nCrusher=yes\nLocomotor=${VEHICLE}\nMovementZone=Crusher\nSpeedType=Track`),
    unit('V3', 800, 180, 5, `Armor=light\nPrerequisite=GAWEAP\nIsSelectableCombatant=yes\nPrimary=Mortar\nLocomotor=${VEHICLE}\nMovementZone=Normal\nSpeedType=Track`),
    '[Rifle]\nDamage=16\nROF=22\nRange=5\nSpeed=100\nProjectile=Straight\nWarhead=Slug', '[Gun]\nDamage=28\nROF=24\nRange=6\nSpeed=100\nProjectile=Straight\nWarhead=Slug',
    '[Cannon]\nDamage=70\nROF=55\nRange=6\nSpeed=45\nProjectile=Ball\nWarhead=Shell', '[Mortar]\nDamage=160\nROF=130\nRange=12\nMinimumRange=3\nSpeed=30\nProjectile=Bomb\nWarhead=Blast',
    '[Zap]\nDamage=55\nROF=60\nRange=4\nSpeed=100\nIsElectricBolt=yes\nProjectile=Straight\nWarhead=Spark', '[Coil]\nDamage=180\nROF=110\nRange=8\nSpeed=100\nIsElectricBolt=yes\nProjectile=Straight\nWarhead=Spark',
    '[Straight]\nInviso=yes\nImage=none', '[Ball]\nArcing=yes\nImage=Ball', '[Bomb]\nArcing=yes\nInaccurate=yes\nImage=Bomb',
    '[Slug]\nVerses=100%,80%,60%,50%,30%,25%,40%,25%,15%,100%,100%\nBullets=yes\nInfDeath=1',
    '[Shell]\nCellSpread=.4\nPercentAtMax=.5\nWall=yes\nWood=yes\nTiberium=yes\nVerses=40%,50%,60%,100%,100%,100%,80%,60%,50%,100%,100%\nInfDeath=2\nConventional=yes',
    '[Blast]\nCellSpread=1.5\nPercentAtMax=.4\nWall=yes\nWood=yes\nTiberium=yes\nRocker=yes\nFire=yes\nVerses=100%,90%,80%,80%,70%,60%,100%,80%,70%,100%,100%\nInfDeath=3\nConventional=yes',
    '[Spark]\nVerses=100%,100%,90%,90%,100%,100%,60%,50%,50%,100%,100%\nInfDeath=5', '[Glow]\nVerses=100%,100%,50%,20%,10%,10%,0%,0%,0%,100%,100%',
].join('\n');
const ART = [
    '[GACNST]\nFoundation=3x3\nBuildup=x', '[GAPOWR]\nFoundation=2x2\nBuildup=x', '[GAREFN]\nFoundation=4x3\nBuildup=x\nQueueingCell=4,1\nDockingOffset0=384,0,0', '[GAPILE]\nFoundation=2x2\nBuildup=x',
    '[GAWEAP]\nFoundation=4x3\nBuildup=x', '[GAPILL]\nFoundation=1x1\nBuildup=x\nPrimaryFireFLH=64,0,60', '[TESLA]\nFoundation=1x1\nBuildup=x\nPrimaryFireFLH=0,0,200',
    ...['E1', 'SHK', 'ENGINEER'].map((name) => `[${name}]\nPrimaryFireFLH=40,0,90`), ...['AMCV', 'HARV', 'MTNK', 'V3'].map((name) => `[${name}]\nVoxel=yes\nPrimaryFireFLH=120,0,100`),
    '[TREE01]\nFoundation=1x1', '[TREE02]\nFoundation=1x1', ...Array.from({ length: OVERLAYS }, (_, id) => `[OVERLAY${id}]\nFoundation=${id >= 205 && id <= 230 ? '1x3' : '1x1'}`),
].join('\n');

/** The pictures of the ground are only numbers. */
enum Ground { Meadow, Water, Shore, Rock }
const GROUND: Record<Ground, TerrainType> = { [Ground.Meadow]: TerrainType.Clear, [Ground.Water]: TerrainType.Water, [Ground.Shore]: TerrainType.Shore, [Ground.Rock]: TerrainType.Cliff };
const TILE_SETS = {
    getTileImage: (tileNum: Ground) => ({ terrainType: GROUND[tileNum], rampType: 0, height: 0 }), isCliffTile: () => false, isHighBridgeBoundaryTile: () => false, isHighBridgeMiddleTile: () => false,
    getSetNum: () => 0, getTileNumFromSet: () => 0, isCLAT: () => false, isLAT: () => false, getGeneralValue: () => -1,
};
const isRidge = (x: number, y: number) => x >= RIDGE.left && x <= RIDGE.right && y >= RIDGE.top && y <= RIDGE.bottom;
class SmallMap extends MapFile {
    readOverlays(): void {
        const put = (id: number, rx: number, ry: number, value = 0) => this.overlays.push(Object.assign(new Overlay(), { id, rx, ry, value }));
        this.overlays = [];
        for (let rx = RIVER[0] - 1; rx <= RIVER[1] + 1; rx++) {
            const id = rx < RIVER[0] ? BRIDGE_IDS.head : rx > RIVER[1] ? BRIDGE_IDS.end : BRIDGE_IDS.road;
            [0, 1, 2].forEach((row) => put(id, rx, BRIDGE.y - 1 + row, row));
        }
        [0, 1].forEach((row) => put(BOULDER_ID, BOULDER.x, BOULDER.y + row));
        for (const [x, y] of [[27, 44], [60, 53]]) {
            for (let i = 0; i < 36; i++) {
                put(ORE_ID + i % 8, x + i % 6, y + Math.floor(i / 6), 5 + i % 6);
            }
        }
    }
    readTerrains(): void {
        const wood = Array.from({ length: 30 }, (_, i) => [WOOD.x - 3 + i % 6, WOOD.y - 2 + Math.floor(i / 6)]);
        this.terrains = [[40, 36], [41, 36], [41, 37], [42, 37], [40, 47], [41, 47], [41, 48], [51, 49], [51, 50], [52, 50], [52, 41], ...wood].map(([rx, ry], i) => Object.assign(new Terrain(), { name: i % 3 ? 'TREE01' : 'TREE02', rx, ry }));
    }
    readTiles(): void {
        this.maxTileNum = Ground.Rock;
        this.tiles = [];
        for (let dy = 0; dy < 2 * SIZE; dy++) {
            for (let dx = dy % 2; dx < 2 * SIZE - 1; dx += 2) {
                const rx = (dx + dy) / 2 + 1, ry = dy - rx + SIZE + 1, isHigh = isRidge(rx, ry);
                const isFord = ry >= FORD[0] && ry <= FORD[1], isWet = rx >= RIVER[0] - 1 && rx <= RIVER[1] + 1, isDeep = isWet && !isFord && rx >= RIVER[0] && rx <= RIVER[1];
                const ground = isDeep ? Ground.Water : isWet ? Ground.Shore : isRidge(rx, ry - 1) && !isHigh ? Ground.Rock : Ground.Meadow;
                this.tiles.push({ dx, dy, rx, ry, z: isHigh ? RIDGE_LEVEL : 0, tileNum: ground, subTile: 0 });
            }
        }
    }
}
const MAP = ['[Map]', `Size=0,0,${SIZE},${SIZE}`, `LocalSize=2,4,${SIZE - 4},${SIZE - 9}`, 'Theater=TEMPERATE', '[Waypoints]', ...[HOME, FOE].map(({ x, y }, i) => `${i}=${1000 * y + x}`)].join('\n');

/** The options of a new recording: all rules that a match can have. */
export const OPTIONS: GameOpts = {
    gameMode: 1, gameSpeed: 4, credits: 20000, unitCount: 10, shortGame: true, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false, destroyableBridges: true,
    multiEngineer: false, noDogEngiKills: false, burningTrees: true, breakableTerrain: true, conduction: true, weather: WeatherMode.Storm, mapName: 'small', mapTitle: 'small', mapDigest: 'small', mapSizeBytes: 0,
    maxSlots: 2, mapOfficial: false, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: -2 }],
    aiPlayers: [undefined, { difficulty: AiDifficulty.Hard, countryId: 0, colorId: 1, startPos: 1, teamId: -2 }],
};
export function startSmallMatch(gameId: string, timestamp: number, options: GameOpts): Game {
    const game = GameFactory.create(new SmallMap(MAP) as any, TILE_SETS, new IniFile(RULES), new IniFile(ART), new IniFile(), new IniFile(), [], gameId, timestamp, options,
        { getById: () => ({ type: 'standard' }) } as any, true, undefined, undefined, new BoxedVar(false), new BoxedVar(undefined));
    game.init(undefined);
    game.start();
    return game;
}
