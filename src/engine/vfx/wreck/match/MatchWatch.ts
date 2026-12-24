import { EventType } from "@/game/event/EventType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { getWorldPlace } from "../../core/drawnPlace";
import type { VfxWorld } from "../../core/VfxContext";
import type { WreckModule } from "../WreckModule";
import type { WreckTools } from "../WreckTools";
import { DamageWatch } from "./DamageWatch";
import { classifyDeath, DeathKind } from "./deathKind";
import {
    describeBlow, describeBridge, describeBuilding, describeSmallThing, describeTree, describeVehicle, getHeading, getPush, getVehicleLook, getVehicleSize,
} from "./describe";
import { describeCraft } from "./describeCraft";
import { type FelledTree, FelledTrees } from "./FelledTrees";
import { MatchDebris } from "./MatchDebris";
import type { Attacker, MatchBridge, MatchObject } from "./matchTypes";
import { see } from "./see";
import { ShipReader } from "./ShipReader";
import { TreeShaker } from "./TreeShaker";
/** Higher than this above the water an aircraft has not reached it yet. */
const AIR_HEIGHT = 150;
const USUAL_LENGTH = 34;
/** Turns the events of a match into calls of the module. */
export class MatchWatch {
    private damage: DamageWatch;
    private woods: TreeShaker;
    private ships: ShipReader;
    private isRevealed: VfxWorld["isRevealed"];
    private felled: FelledTrees;
    private debris: MatchDebris;
    constructor(private world: VfxWorld, private tools: WreckTools, private module: WreckModule) {
        this.isRevealed = world.isRevealed;
        this.ships = new ShipReader(world, tools.ctx.ground);
        this.woods = new TreeShaker(world, tools, module);
        this.damage = new DamageWatch(world, tools, module.damage);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: MatchObject; attackerInfo?: Attacker }) => this.destroy(target, attackerInfo));
        world.on(EventType.ObjectCrashing, ({ gameObject }: { gameObject: MatchObject }) => this.crash(gameObject));
        world.on(EventType.InflictDamage, ({ target, currentHealth, prevHealth }: { target: MatchObject; currentHealth: number; prevHealth: number }) =>
            this.damage.strike(target, currentHealth, prevHealth));
        this.felled = new FelledTrees(world, tools.ctx, (felled) => this.fell(felled));
        this.debris = new MatchDebris(world, tools);
    }
    update(dt: number, realDt: number): void {
        this.ships.showTo(this.module.ships);
        this.woods.update(dt);
        this.damage.update(dt, realDt);
        this.felled.update();
        this.debris.update(dt);
    }
    private destroy(target: MatchObject, attacker: Attacker | undefined): void {
        const { module, tools: { ctx } } = this;
        const kind = classifyDeath(target);
        const fall = module.crashes.land(target);
        if (module.aircraft.land(target)) {
            return;
        }
        const { x, y, z } = target.position.worldPosition;
        if (kind === DeathKind.None || !this.isRevealed(x, z)) {
            return;
        }
        const turn = ctx.random.next() * Math.PI * 2;
        switch (kind) {
            case DeathKind.Vehicle: {
                const death = { ...see(ctx, target, describeVehicle(target, fall)), blow: describeBlow(target, attacker, turn), isCrashed: !!target.isCrashing };
                if (ctx.ground.isWater(x, z, y) && y - ctx.ground.groundY(x, z) < AIR_HEIGHT) {
                    module.wreckShip(this.ships.describe(death, target, attacker));
                }
                else {
                    module.wreckVehicle({ ...death, ...getWorldPlace(this.world, ctx.ground, target) });
                }
                break;
            }
            case DeathKind.Sinking:
                module.wreckShip({ ...this.ships.describe(see(ctx, target, describeVehicle(target)), target, attacker), isQuiet: true });
                break;
            case DeathKind.Missile:
                module.scatter(x, y, z, 3);
                break;
            case DeathKind.Building: {
                const building = see(ctx, target, describeBuilding(target));
                module.collapseBuilding({ ...building, blow: describeBlow(target, attacker, turn) });
                module.ships.docks.leave(building, this.ships.readCrew(target));
                break;
            }
            case DeathKind.SmallThing: {
                const isRunOver = target.deathType === DeathType.Crush && attacker?.obj;
                const { dirX, dirZ } = isRunOver ? getHeading(attacker.obj!) : getPush(target, attacker, turn);
                module.crumble({ ...see(ctx, target, describeSmallThing(target)), cause: isRunOver ? "crush" : describeBlow(target, attacker, turn).cause }, dirX, dirZ);
                break;
            }
            case DeathKind.Bridge:
                module.dropDeck(see(ctx, target, describeBridge(target as MatchBridge)));
        }
    }
    private fell({ tree, isHot, push, figure, wounds }: FelledTree): void {
        const { x, z } = tree.position.worldPosition;
        if (!isHot && this.isRevealed(x, z)) {
            const death = describeTree(tree, push), { look } = death;
            // Its model has left the view by now.
            this.module.fellTree(look && figure ? { ...death, look: { ...look, figure, wounds } } : death);
        }
    }
    private crash(object: MatchObject): void {
        const isHidden = () => !this.isRevealed(object.position.worldPosition.x, object.position.worldPosition.z);
        const look = getVehicleLook(object);
        if (isHidden() || classifyDeath(object) !== DeathKind.Vehicle) {
            return;
        }
        const { art, solids, ctx, ctx: { random } } = this.tools;
        const attacker = object.crashableTrait?.attackerInfo;
        const death = { ...see(ctx, object, describeVehicle(object)), blow: describeBlow(object, attacker, random.next() * Math.PI * 2), isCrashed: true };
        // It can fall into the water, and then it goes down like a ship.
        if (this.module.aircraft.start(object, describeCraft(object, this.world, random, isHidden), this.ships.describe(death, object, attacker))) {
            return;
        }
        if (look) {
            // The pictures are needed when it hits the ground.
            art.prepareVehicle(look, solids.canShowMachines);
        }
        this.module.crashes.follow(object, {
            get place() {
                return object.position.worldPosition;
            },
            get direction() {
                return object.direction ?? 0;
            },
            get isFalling() {
                return !!object.isSpawned;
            },
            get isHidden() {
                return isHidden();
            },
            length: (look && art.findVehicle(look)?.length) ?? USUAL_LENGTH, size: getVehicleSize(object), color: object.owner?.color,
        });
    }
}
