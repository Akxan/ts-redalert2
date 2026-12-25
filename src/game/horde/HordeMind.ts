import { AttackTask } from '@/game/gameobject/task/AttackTask';
import { AttackMoveTask } from '@/game/gameobject/task/move/AttackMoveTask';
import { Box2 } from '@/game/math/Box2';
import { Vector2 } from '@/game/math/Vector2';
import type { FlowField } from './FlowField';
import { distance } from './SpawnPlaces';
/** Everybody looks up once in so many ticks, not all of them at once. */
const LOOK = 15;
/** Cells that they go at a time before they look where to go next. */
const STRIDE = 9;
/** From here on they go for whatever stands at the end of their way. */
const REACH = 2.5;
/** Somebody who sleeps wakes up when an enemy is so near, or fires so near. */
const NOTICE = 7, HEARING = 16;
/** What each of the dead does: go where the living are, and lay hands on them. */
export class HordeMind {
    /** Those who stand about somewhere on the map until something wakes them. */
    readonly sleepers = new Set<number>();
    constructor(private readonly game: any, private readonly flow: FlowField) { }
    update(dead: readonly any[], tick: number): void {
        for (const unit of dead) {
            if ((unit.id + tick) % LOOK === 0 && unit.isSpawned && !(this.sleepers.has(unit.id) && !this.wakes(unit))) {
                this.lead(unit);
            }
        }
    }
    wakeAll(): void {
        this.sleepers.clear();
    }
    forget(id: number): void {
        this.sleepers.delete(id);
    }
    private lead(unit: any): void {
        // Whoever goes looks for people by himself on the way, and whoever bites is busy.
        if (unit.unitOrderTrait.hasTasks()) {
            return;
        }
        const { game, flow } = this, way = flow.measure(unit.tile, !!unit.onBridge);
        if (way === undefined) {
            return;
        }
        const goal = flow.findGoal(unit.tile, !!unit.onBridge);
        if (way <= REACH && goal && !goal.isDestroyed && goal.isSpawned && this.attack(unit, goal)) {
            return;
        }
        const stop = flow.follow(unit.tile, !!unit.onBridge, STRIDE);
        if (stop && stop.tile !== unit.tile) {
            unit.unitOrderTrait.addTask(new AttackMoveTask(game, stop.tile, stop.onBridge, { closeEnoughTiles: 2 }));
        }
    }
    private attack(unit: any, goal: any): boolean {
        const { game } = this, weapon = game.isValidTarget(goal) && unit.attackTrait?.selectWeaponVersus(unit, goal, game, false);
        weapon && unit.unitOrderTrait.addTask(new AttackTask(game, game.createTarget(goal, goal.tile), weapon, {}));
        return !!weapon;
    }
    private wakes(unit: any): boolean {
        const { rx, ry } = unit.tile, { map, alliances } = this.game, area = new Box2(new Vector2(rx - HEARING, ry - HEARING), new Vector2(rx + HEARING, ry + HEARING));
        const isAwake = map.technosByTile.queryRange(area).some((other: any) => {
            const way = distance(other.tile, unit.tile);
            return other.owner !== unit.owner && other.owner.isCombatant() && !alliances.areAllied(other.owner, unit.owner) && !other.isBuilding() && (way < NOTICE || way < HEARING && other.attackTrait && !other.attackTrait.isIdle());
        });
        isAwake && this.sleepers.delete(unit.id);
        return isAwake;
    }
}
