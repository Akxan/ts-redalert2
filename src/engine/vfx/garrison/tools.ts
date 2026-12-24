import type { ModelPlaces } from "../core/ModelPlaces";
import type { VfxContext } from "../core/VfxContext";
import type { TrafficUnit } from "../traffic/TrafficUnit";
export interface Point {
    x: number;
    y: number;
    z: number;
}
/** The effects, the models they stand on, and what the weather has left on whoever is outside. */
export type GarrisonContext = VfxContext & { readonly models: ModelPlaces; readonly covers?: ReadonlyMap<object, { dust: number }> };
/** Somebody whom the match does not show any more. */
export type Body = NonNullable<ReturnType<ModelPlaces["takeBody"]>>;
/** Leaves foot prints, splashes and the sound of steps behind people whom the match does not move. */
export interface Tracer {
    follow(unit: TrafficUnit): void;
    leave(id: number): void;
}
/** Somebody of the match, as far as it matters here. Only read. */
export interface MatchPerson {
    readonly id: number;
    readonly name: string;
    readonly isSpawned: boolean;
    readonly isDestroyed: boolean;
    readonly direction?: number;
    readonly position: { readonly worldPosition: Readonly<Point> };
    readonly art: { readonly imageName: string };
    readonly owner: MatchPlayer;
    readonly unitOrderTrait?: { getCurrentTask(): unknown };
    isInfantry(): boolean;
    isBuilding(): boolean;
}
export interface MatchPlayer {
    readonly color: { asHex(): number };
    readonly country?: { readonly side?: number };
    readonly buildings?: Iterable<MatchBuilding>;
}
export interface MatchBuilding {
    readonly id: number;
    readonly name: string;
    readonly isSpawned: boolean;
    readonly isDestroyed: boolean;
    readonly owner: MatchPlayer;
    readonly position: { readonly worldPosition: Readonly<Point> };
    readonly healthTrait: { readonly health: number };
    readonly rules: object;
    readonly garrisonTrait?: { readonly units: readonly MatchPerson[]; isOccupied(): boolean };
    readonly attackTrait?: { readonly currentTarget?: { getWorldCoords(): Readonly<Point> } };
    readonly factoryTrait?: { readonly type: number; readonly deliveringUnit?: unknown };
    readonly hospitalTrait?: object;
    isBuilding(): boolean;
}
/** What the game draws for somebody. */
export interface DrawnPerson {
    getPosition(): Readonly<Point>;
    get3DObject(): { visible: boolean } | undefined;
    readonly poseObj?: { readonly position: { set(x: number, y: number, z: number): void }; updateMatrix(): void };
    rise: number;
    movement?: { clip?: string; share?: number; heading?: number; roll?: number };
    readonly modelStride?: number;
}
export function smooth(share: number): number {
    return share * share * (3 - 2 * share);
}
/** Goes towards a goal by at most that much. */
export function approach(from: number, to: number, step: number): number {
    return from + Math.max(-step, Math.min(step, to - from));
}
