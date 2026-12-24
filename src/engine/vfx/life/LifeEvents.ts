import { EventType } from "@/game/event/EventType";
import { BuildStatus } from "@/game/gameobject/Building";
import { OilDerrickTrait } from "@/game/gameobject/trait/OilDerrickTrait";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import type { PowerupType } from "@/game/type/PowerupType";
import type { VfxWorld } from "../core/VfxContext";
import type { LifeModule } from "./LifeModule";
import type { LifeBuilding, LifeObject, LifePlayer } from "./matchTypes";
import { Purse } from "./Purse";
const TICKS_PER_MINUTE = 900;
const USUAL_BUILD_MINUTES = 0.06;
const TILE = 256;
const CHECK_SECONDS = 0.25;
interface Payer extends LifeBuilding {
    rules: LifeBuilding["rules"] & { produceCashAmount?: number; produceCashStartup?: number };
    traits: { find(type: unknown): unknown };
}
interface Pump {
    isActive: boolean;
    produceCashCooldown: number;
}
interface CrateRule {
    type: PowerupType;
}
/** Translates what happens in a match into calls of the effects, as far as the player may know about it. */
export class LifeEvents {
    private purse = new Purse();
    private pumps = new WeakMap<LifeBuilding, Pump>();
    /** Vehicles that stand on a repair pad. */
    private patients = new WeakSet<LifeObject>();
    private clock = 0;
    constructor(private world: VfxWorld, private life: LifeModule, private isInView: (object: LifeObject) => boolean) {
        this.watchBuildings();
        this.watchUnits();
        this.watchMoney();
    }
    update(dt: number): void {
        this.clock -= dt;
        if (this.clock <= 0) {
            this.clock = CHECK_SECONDS;
            const buildings = this.world.scan.buildings.filter(isInUse);
            this.life.running.watch(buildings);
            for (const building of buildings) {
                this.checkPump(building);
            }
        }
    }
    private watchBuildings(): void {
        const { world, life } = this;
        const { works, notices, shutters } = life;
        world.on(EventType.BuildingPlace, ({ target }) => this.build(target, false));
        world.on(EventType.ObjectMorph, ({ from, to }) => {
            works.finish(from);
            if (to.isBuilding()) {
                this.build(to, false);
            }
        });
        world.on(EventType.BuildStatusChange, ({ target, status }) => {
            if (status === BuildStatus.BuildDown) {
                life.running.forget(target);
                this.build(target, true);
            }
            else if (status === BuildStatus.Ready) {
                works.finish(target);
            }
        });
        world.on(EventType.BuildingCapture, ({ target }) => {
            if (this.isVisible(target)) {
                notices.capture(target, getColor(target.owner));
            }
        });
        world.on(EventType.BuildingInfiltration, ({ target, source }) => {
            // The victim is not told, so nothing on the screen may tell it either.
            if (this.isVisible(target) && life.viewer.isFriend(source.owner)) {
                notices.infiltrate(target, getColor(source.owner));
            }
        });
        world.on(EventType.BuildingGarrison, ({ target }) => {
            if (this.isVisible(target)) {
                shutters.slam(target);
            }
        });
        world.on(EventType.BuildingRepairFull, ({ target }) => {
            if (this.isVisible(target)) {
                notices.overhaul(target);
            }
        });
        world.on(EventType.PrimaryFactoryChange, ({ target }) => {
            if (this.isVisible(target) && life.viewer.isFriend(target.owner)) {
                notices.markPrimary(target);
            }
        });
        world.on(EventType.RallyPointChange, ({ target }) => {
            const tile = target.rallyTrait?.getRallyPoint();
            if (tile && life.viewer.isFriend(target.owner)) {
                const x = (tile.rx + 0.5) * TILE;
                const z = (tile.ry + 0.5) * TILE;
                if (world.isRevealed(x, z)) {
                    notices.plantFlag(x, z, getColor(target.owner));
                }
            }
        });
    }
    private watchUnits(): void {
        const { world, life: { notices } } = this;
        world.on(EventType.HealthChange, ({ target, currentHealth, prevHealth }) => {
            if (currentHealth > prevHealth && target.isTechno() && this.isVisible(target)) {
                if (target.isBuilding()) {
                    if (isInUse(target)) {
                        notices.hammer(target);
                    }
                }
                else if (target.isInfantry()) {
                    notices.heal(target);
                }
                else {
                    notices.repair(target, this.patients.has(target));
                }
            }
        });
        world.on(EventType.UnitRepairStart, ({ target }) => this.patients.add(target));
        world.on(EventType.UnitRepairFinish, ({ target }) => this.patients.delete(target));
        world.on(EventType.UnitPromote, ({ target }) => {
            if (this.isVisible(target)) {
                notices.promote(target, target.veteranLevel === VeteranLevel.Elite);
            }
        });
    }
    private watchMoney(): void {
        const { world, life: { notices, viewer }, purse } = this;
        world.on(EventType.ObjectUnspawn, ({ gameObject }) => {
            if (gameObject.isBuilding()) {
                purse.note([gameObject.owner]);
            }
            else if (gameObject.isOverlay() && gameObject.rules.crate) {
                purse.note(world.game.getAllPlayers());
            }
        });
        world.on(EventType.ObjectSell, ({ target }) => {
            const refund = purse.take(target.owner);
            if (target.isBuilding()) {
                this.life.works.finish(target);
                if (viewer.seesMoney(target.owner) && this.isInView(target)) {
                    const { x, z } = target.position.worldPosition;
                    notices.showMoneyAt(refund, x, z);
                }
            }
        });
        world.on(EventType.CratePickup, ({ target, player, tile }: { target: CrateRule; player: LifePlayer; tile: { rx: number; ry: number } }) => {
            const x = (tile.rx + 0.5) * TILE;
            const z = (tile.ry + 0.5) * TILE;
            const gain = purse.take(player);
            if (world.isRevealed(x, z)) {
                notices.openCrate(target.type, x, z);
                if (viewer.seesMoney(player)) {
                    notices.showMoneyAt(gain, x, z);
                }
            }
        });
    }
    /** Follows the pictures of the build-up as the game shows them. */
    private build(building: LifeBuilding, isSelling: boolean): void {
        const { game } = this.world;
        const start = game.currentTick;
        const ticks = (game.rules.general?.buildupTime || USUAL_BUILD_MINUTES) * TICKS_PER_MINUTE;
        if (this.isVisible(building)) {
            this.life.works.start(building, isSelling, () => (game.currentTick - start) / ticks);
        }
    }
    /** An oil derrick pays when its countdown starts again, and once when it is taken over. */
    private checkPump(building: Payer): void {
        const { notices, viewer } = this.life;
        const { produceCashAmount = 0, produceCashStartup = 0 } = building.rules;
        const pump = produceCashAmount ? building.traits.find(OilDerrickTrait) as Pump | undefined : undefined;
        if (!pump) {
            return;
        }
        const before = this.pumps.get(building);
        const { isActive, produceCashCooldown } = pump;
        this.pumps.set(building, { isActive, produceCashCooldown });
        if (before && isActive && viewer.seesMoney(building.owner)) {
            if (!before.isActive) {
                notices.showMoneyAbove(produceCashStartup, building);
            }
            else if (produceCashCooldown > before.produceCashCooldown) {
                notices.showMoneyAbove(produceCashAmount, building);
            }
        }
    }
    private isVisible(object: LifeObject): boolean {
        const { x, z } = object.position.worldPosition;
        return this.isInView(object) && this.world.isRevealed(x, z) && this.life.viewer.sees(object);
    }
}
function isInUse({ buildStatus, isSpawned }: LifeBuilding): boolean {
    return isSpawned && buildStatus === BuildStatus.Ready;
}
function getColor(owner: LifePlayer): number {
    return owner.color?.asHex() ?? 0xffffff;
}
