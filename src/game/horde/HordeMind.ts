import { AttackMoveTask } from '@/game/gameobject/task/move/AttackMoveTask';
import { MoveTask } from '@/game/gameobject/task/move/MoveTask';
import type { Abilities } from './Abilities';
import type { FlowField } from './FlowField';
import { BURSTER } from './kinds';
import { distance } from './SpawnPlaces';
import { attack, listAround } from './surroundings';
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
    constructor(private readonly game: any, private readonly flow: FlowField, private readonly abilities: Abilities) { }
    update(dead: readonly any[], tick: number): void {
        for (const unit of dead) {
            if ((unit.id + tick) % LOOK === 0 && unit.isSpawned && !(this.sleepers.has(unit.id) && !this.wakes(unit)) && !this.abilities.act(unit, tick)) {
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
        if (unit.isDestroyed || unit.unitOrderTrait.hasTasks()) {
            return;
        }
        const { game, flow } = this, way = flow.measure(unit.tile, !!unit.onBridge);
        if (way === undefined) {
            return;
        }
        const goal = flow.findGoal(unit.tile, !!unit.onBridge);
        if (way <= REACH && goal && !goal.isDestroyed && goal.isSpawned && attack(game, unit, goal)) {
            return;
        }
        const stop = flow.follow(unit.tile, !!unit.onBridge, STRIDE);
        if (stop?.wall && distance(stop.wall.tile, unit.tile) <= REACH + 1 && attack(game, unit, stop.wall)) {
            return;
        }
        if (stop && stop.tile !== unit.tile) {
            // Who wants to burst does not stop for anybody on the way.
            unit.unitOrderTrait.addTask(new (unit.name === BURSTER ? MoveTask : AttackMoveTask)(game, stop.tile, stop.onBridge, { closeEnoughTiles: 2 }));
        }
    }
    private wakes(unit: any): boolean {
        const { alliances } = this.game, isAwake = listAround(this.game, unit.tile, HEARING).some((other: any) => {
            const way = distance(other.tile, unit.tile);
            return other.owner !== unit.owner && other.owner.isCombatant() && !alliances.areAllied(other.owner, unit.owner) && !other.isBuilding() && (way < NOTICE || way < HEARING && other.attackTrait && !other.attackTrait.isIdle());
        });
        isAwake && this.sleepers.delete(unit.id);
        return isAwake;
    }
}
