import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { configHasTarget } from '@/game/gameobject/task/system/TargetLinesConfig';
import { OrderType } from '@/game/order/OrderType';
import { LineMark, type PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { PixelRamps } from '@/engine/gfx/pixel/PixelRamps';
export enum StepKind {
    Move = 0,
    AttackMove = 1,
    Attack = 2,
    /** Into a house or a transport, to a workshop, to the ore ... */
    Work = 3
}
/** Something to do at a place. */
export interface RouteStep {
    kind: StepKind;
    position: THREE.Vector3;
    /** 1 is what is being done now. */
    number: number;
    next?: RouteStep;
}
interface SharedStep extends RouteStep {
    unitCount: number;
}
const stepKinds = new Map<OrderType, StepKind>([
    [OrderType.Move, StepKind.Move],
    [OrderType.ForceMove, StepKind.Move],
    [OrderType.Scatter, StepKind.Move],
    [OrderType.AttackMove, StepKind.AttackMove],
    [OrderType.Attack, StepKind.Attack],
    [OrderType.ForceAttack, StepKind.Attack],
    [OrderType.PlaceBomb, StepKind.Attack],
]);
const looks = [
    { ramp: PixelRamps.green, mark: LineMark.Diamond },
    { ramp: PixelRamps.amber, mark: LineMark.Diamond },
    { ramp: PixelRamps.red, mark: LineMark.Brackets },
    { ramp: PixelRamps.blue, mark: LineMark.Node },
].map(({ ramp, mark }) => ({ mark, lineColor: new THREE.Color(ramp[3]), markColor: new THREE.Color(ramp[4]) }));
/** Signs closer together than this stand side by side. */
const SIGN_DISTANCE = 1.2 * Coords.LEPTONS_PER_TILE;
export function getStepKind(orderType: OrderType): StepKind {
    return stepKinds.get(orderType) ?? StepKind.Work;
}
export function getStepColor(kind: StepKind): THREE.Color {
    return looks[kind].lineColor;
}
/** Marks the places and numbers them. Has to come after the lines, which run below the signs. */
export function drawSteps(lines: PixelLines, steps: readonly RouteStep[], markRadius: number): void {
    for (const { kind, position } of steps) {
        lines.addMark(position, looks[kind].mark, markRadius, looks[kind].markColor);
    }
    steps.forEach(({ kind, position, number }, index) => {
        const neighbours = steps.slice(0, index).filter((other) => other.position.distanceTo(position) < SIGN_DISTANCE);
        lines.addSign(neighbours[0]?.position ?? position, number, neighbours.length, looks[kind].markColor);
    });
}
function getPlace(tile: any, bridge: any): THREE.Vector3 {
    return Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z + (bridge?.tileElevation ?? 0));
}
function getPresentStep({ unitOrderTrait }: any): Omit<RouteStep, 'number'> | undefined {
    const { currentWaypoint, targetLinesConfig } = unitOrderTrait;
    if (currentWaypoint) {
        return { kind: getStepKind(currentWaypoint.orderType), position: currentWaypoint.target.getWorldCoords().clone() };
    }
    const task = unitOrderTrait.getCurrentTask();
    if (task?.isAttackMove && task.targetTile) {
        // On its way it may be shooting at something else.
        return { kind: StepKind.AttackMove, position: getPlace(task.targetTile, undefined) };
    }
    if (!configHasTarget(targetLinesConfig)) {
        return undefined;
    }
    const { isAttack, pathNodes: [goal], target } = targetLinesConfig;
    return { kind: isAttack ? StepKind.Attack : StepKind.Move, position: goal ? getPlace(goal.tile, goal.onBridge) : target.position.worldPosition.clone() };
}
/** What the unit does now and everything that waits after it, empty if nothing waits. */
function getSteps(unit: any): Omit<RouteStep, 'number'>[] {
    const waiting = unit.unitOrderTrait.orders
        .filter(({ target }: any) => target)
        .map(({ orderType, target }: any) => ({ kind: getStepKind(orderType), position: target.getWorldCoords().clone() }));
    const present = waiting.length ? getPresentStep(unit) : undefined;
    return present ? [present, ...waiting] : waiting;
}
/**
 * The ways of the units that have more than one thing to do.
 * Units whose way goes on in the same manner share the rest of it, although each has a place of its own there and some are a step ahead.
 */
export function getOrderRoutes(units: readonly any[]): RouteStep[] {
    const shared: SharedStep[] = [], reach = Coords.LEPTONS_PER_TILE * (2 + Math.sqrt(units.length));
    for (const unit of units) {
        const steps = getSteps(unit);
        let next: SharedStep | undefined;
        for (let index = steps.length - 1; index >= 0; index--) {
            const { kind, position } = steps[index];
            let step = shared.find((other) => other.next === next && other.kind === kind && other.position.distanceTo(position) < reach);
            if (step) {
                step.unitCount++;
                step.position.lerp(position, 1 / step.unitCount);
                step.number = Math.max(step.number, index + 1);
            }
            else {
                step = { kind, position, number: index + 1, next, unitCount: 1 };
                shared.push(step);
            }
            next = step;
        }
    }
    return shared.sort((a, b) => a.number - b.number);
}
