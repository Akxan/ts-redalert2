import * as THREE from "three";
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** What is drawn for a unit. */
interface DrawnUnit {
    getPosition(): Point;
    setPosition(position: Point): void;
}
interface Move {
    readonly from: THREE.Vector3;
    readonly to: THREE.Vector3;
    tick: number;
}
/** A unit that gets further than this in one tick has not walked there. */
const JUMP = 256;
/**
 * The match moves its units once per tick, on the screen they need the whole tick to get there.
 * It belongs into the container of the units as the first child, so that they are in place when they are updated.
 */
export class UnitGlide {
    private moves = new Map<DrawnUnit, Move>();
    private place = new THREE.Vector3();
    /** Share of the current tick that has passed. */
    progress = 1;
    /** @param match Its `currentTick` goes up when a tick is over */
    constructor(private match: { readonly currentTick: number }) { }
    create3DObject(): void { }
    get3DObject(): undefined {
        return undefined;
    }
    /** The match has moved a unit. It can do so several times per tick. */
    follow(unit: DrawnUnit, to: Point): void {
        const { currentTick } = this.match;
        let move = this.moves.get(unit);
        if (!move) {
            move = { from: new THREE.Vector3().copy(unit.getPosition()), to: new THREE.Vector3(), tick: currentTick };
            this.moves.set(unit, move);
        }
        else if (move.tick !== currentTick) {
            move.tick = currentTick;
            move.from.copy(move.to);
        }
        move.to.copy(to);
    }
    /** Where a unit is right now on its way through the tick. Undefined if it stands where the match has it. */
    placeOf(unit: DrawnUnit): Point | undefined {
        const move = this.moves.get(unit);
        return move && this.place.lerpVectors(move.from, move.to, this.progress);
    }
    /** The ground has moved below a unit: it has the same height above it as before, and has not climbed or fallen in this tick. */
    rebase(unit: DrawnUnit, levelAt: (x: number, z: number) => number): void {
        const move = this.moves.get(unit);
        if (move) {
            const { from, to } = move;
            from.y = to.y + levelAt(from.x, from.z) - levelAt(to.x, to.z);
        }
    }
    forget(unit: DrawnUnit): void {
        this.moves.delete(unit);
    }
    /** @param progress Share of the current tick that has passed */
    update(_time: number, progress: number = 1): void {
        this.progress = progress;
        for (const [unit, { from, to, tick }] of this.moves) {
            if (tick < this.match.currentTick - 1 || from.distanceTo(to) > JUMP) {
                unit.setPosition(to);
                this.moves.delete(unit);
            }
            else {
                unit.setPosition(this.place.lerpVectors(from, to, progress));
            }
        }
    }
}
