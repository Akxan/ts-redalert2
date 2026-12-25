import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { GroundZero } from "../core/GroundZeros";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { MatchArt, type ArtSource } from "./art/ArtSource";
import { WreckArt } from "./art/WreckArt";
import { CoreSweep } from "./CoreSweep";
import { CrashTrails } from "./damage/CrashTrails";
import { DamageFx } from "./damage/DamageFx";
import { AircraftCrash } from "./death/AircraftCrash";
import { BridgeBreak, type DeckDeath } from "./death/BridgeBreak";
import { BuildingCollapse, type BuildingDeath } from "./death/BuildingCollapse";
import { addDustColors } from "./death/fabric";
import { ShipWreck, type ShipDeath } from "./death/ShipWreck";
import { SmallBreak, type SmallDeath } from "./death/SmallBreak";
import { TreeBreak, type TreeDeath } from "./death/TreeBreak";
import type { Blow } from "./death/blow";
import { Turns } from "./death/Turns";
import { VehicleWreck, type VehicleDeath } from "./death/VehicleWreck";
import { GroundFires } from "./fire/GroundFires";
import { MatchWatch } from "./match/MatchWatch";
import { BurningCrew } from "./pieces/BurningCrew";
import { DebrisTypes } from "./pieces/DebrisTypes";
import { DustFronts } from "./pieces/DustFronts";
import { FallingSlabs } from "./pieces/FallingSlabs";
import { FallingTrees } from "./pieces/FallingTrees";
import { HouseholdGoods } from "./pieces/HouseholdGoods";
import { LargePieces } from "./pieces/LargePieces";
import { MachineEffects } from "./pieces/MachineEffects";
import { RollingWheels } from "./pieces/RollingWheels";
import { ThrownTurrets } from "./pieces/ThrownTurrets";
import { TrackRibbons } from "./pieces/TrackRibbons";
import { Schedule } from "./Schedule";
import { SolidPieces } from "./solid/SolidPieces";
import { defineHouseSprites } from "./sprites/houseSprites";
import { defineMachineSprites } from "./sprites/machineSprites";
import { defineNatureSprites } from "./sprites/natureSprites";
import { definePartSprites } from "./sprites/partSprites";
import { defineRubbleSprites } from "./sprites/rubbleSprites";
import { defineSeaSprites } from "./sprites/seaSprites";
import type { WreckTools } from "./WreckTools";
/** Share of what a frame can do that it takes to break something into pieces. */
const BUILDING_COST = 1;
const VEHICLE_COST = 1 / 3;
const SMALL_COST = 1 / 12;
/** Damaged and destroyed vehicles, ships, aircraft, buildings and trees. */
export class WreckModule implements VfxModule {
    readonly name = "wreck";
    readonly canWait = true;
    /** Smoke and sparks of what is damaged. */
    damage!: DamageFx;
    /** Smoke and fire behind aircraft on their way down. */
    crashes!: CrashTrails;
    ships!: ShipWreck;
    /** What happens to them. */
    aircraft!: AircraftCrash;
    private tools!: WreckTools;
    private pieces!: LargePieces;
    private vehicles!: VehicleWreck;
    private buildings!: BuildingCollapse;
    private bridges!: BridgeBreak;
    private smallThings!: SmallBreak;
    private trees!: TreeBreak;
    /** Of whatever dies in the same moment. */
    private turns!: Turns;
    private watch?: MatchWatch;
    /** @param source Pictures to cut pieces from, only for the test page. In a match they come from its files. */
    constructor(private source: ArtSource = NO_ART) { }
    init(ctx: VfxContext): void {
        const { sprites } = ctx;
        addDustColors(ctx.palette);
        const parts = definePartSprites(sprites);
        const rubble = defineRubbleSprites(sprites);
        const nature = defineNatureSprites(sprites);
        const sea = defineSeaSprites(sprites);
        const debris = new DebrisTypes(ctx, parts, rubble, nature, sea);
        const fires = new GroundFires(ctx);
        const slabs = new FallingSlabs(ctx, debris);
        const turrets = new ThrownTurrets(ctx, debris, fires);
        const wheels = new RollingWheels(ctx, debris, parts);
        const trees = new FallingTrees(ctx);
        const machine = defineMachineSprites(sprites);
        const solids = new SolidPieces(ctx, debris, fires);
        const ribbons = new TrackRibbons(ctx, debris, machine);
        const crew = new BurningCrew(ctx, machine);
        const effects = new MachineEffects(ctx, machine);
        const art = new WreckArt(ctx, this.source, debris, getTypesPerSecond(ctx.quality));
        this.pieces = new LargePieces(ctx, [slabs, turrets, wheels, trees, ribbons, crew, solids]);
        this.tools = {
            ctx, art, debris, slabs, turrets, wheels, trees, solids, ribbons, crew, effects, fires, schedule: new Schedule(), parts,
            machine, rubble, nature, sea, goods: new HouseholdGoods(ctx, debris, defineHouseSprites(sprites)), dust: new DustFronts(ctx, debris.rollingDust),
        };
        new CoreSweep(this.tools);
        this.damage = new DamageFx(this.tools);
        this.crashes = new CrashTrails(this.tools);
        this.vehicles = new VehicleWreck(this.tools);
        this.ships = new ShipWreck(this.tools);
        this.aircraft = new AircraftCrash(this.tools, this.crashes, (end) => this.wreckShip(end));
        this.buildings = new BuildingCollapse(this.tools);
        this.bridges = new BridgeBreak(this.tools);
        this.smallThings = new SmallBreak(this.tools);
        this.trees = new TreeBreak(this.tools);
        this.turns = new Turns(ctx.models);
    }
    connect(world: VfxWorld): void {
        const { ctx, debris } = this.tools;
        this.tools.art = new WreckArt(ctx, new MatchArt(world), debris, getTypesPerSecond(ctx.quality));
        this.watch = new MatchWatch(world, this.tools, this);
    }
    update({ dt, realDt }: VfxFrame): void {
        const { art, schedule, fires } = this.tools;
        art.update(realDt);
        this.turns.update(dt);
        this.watch?.update(dt, realDt);
        if (dt > 0) {
            schedule.update(dt);
            this.buildings.update();
            this.aircraft.update(dt);
            this.crashes.update(dt);
            this.vehicles.update(dt);
            this.ships.update(dt);
            fires.update(dt);
            this.tools.dust.update(dt);
        }
        this.pieces.update(dt);
    }
    rehearse(): void {
        // In the 3D view a ship that sinks is a model like any other, but only if it has one.
        if (this.tools.ctx.water.shore) {
            this.ships.rehearse();
        }
    }
    onQualityChange(profile: QualityProfile): void {
        this.tools.art.typesPerSecond = getTypesPerSecond(profile);
        this.tools.fires.setQuality(profile);
        this.tools.solids.setQuality(profile);
    }
    dispose(): void {
        this.tools?.schedule.clear();
        this.turns?.clear();
        this.crashes?.clear();
        this.ships?.dispose();
        this.aircraft?.clear();
        this.pieces?.dispose();
        this.tools?.dust.clear();
        this.tools?.solids.dispose();
        this.tools?.crew.dispose();
    }
    wreckVehicle(death: VehicleDeath): void {
        this.turns.take(death, VEHICLE_COST, (own) => this.vehicles.explode(own), getDelay(death));
    }
    wreckShip(death: ShipDeath): void {
        this.ships.sink(death);
    }
    collapseBuilding(death: BuildingDeath): void {
        this.turns.take(death, BUILDING_COST, (own) => this.buildings.collapse(own), getDelay(death));
    }
    /** For walls and other small things. `dirX, dirZ` is the way they were pushed over. */
    crumble(death: SmallDeath, dirX: number, dirZ: number): void {
        this.turns.take(death, SMALL_COST, (own) => this.smallThings.crumble(own, dirX, dirZ), getDelay(death));
    }
    /** A piece of a bridge is half broken: holes open in its road. */
    crackDeck(death: DeckDeath): void {
        this.bridges.crack(death);
    }
    /** A piece of a bridge falls. */
    dropDeck(death: DeckDeath): void {
        this.bridges.drop(death);
    }
    fellTree(death: TreeDeath): void {
        this.trees.fell(death);
    }
    /** Nothing stays of a tree but what flies out of the hole. */
    tearTree(tree: Pick<TreeDeath, "x" | "y" | "z">, zero: GroundZero): void {
        this.trees.tear(tree, zero);
    }
    /** Leaves fly off a tree beside an explosion. `strength` 1 = a tank blew up. */
    shakeTree(tree: Pick<TreeDeath, "x" | "y" | "z" | "look">, strength: number): void {
        this.trees.shake(tree, strength);
    }
    /** A few bits of metal, all that is left of a missile. */
    scatter(x: number, y: number, z: number, count: number): void {
        this.vehicles.scatter(x, y, z, count);
    }
}
const NO_ART: ArtSource = { getPalette: () => undefined, getModel: () => undefined, getImage: () => undefined, getLayers: () => [] };
/** Seconds that something still stands, because the front of a very strong explosion has a way to go. */
function getDelay({ blow, x, z, width = 0, depth = 0 }: { blow?: Pick<Blow, "zero">; x: number; z: number; width?: number; depth?: number }): number {
    return blow?.zero?.delayAt(x + width / 2, z + depth / 2) ?? 0;
}
/** Slow devices only show pictures that were ready in time. */
function getTypesPerSecond({ tier }: QualityProfile): number {
    return tier >= EffectsQuality.High ? 3 : tier === EffectsQuality.Medium ? 1 : 0;
}
