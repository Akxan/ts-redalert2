import type { Frame } from "./Frame";
import type { Ground } from "./Ground";
import type { Random } from "./Random";
import { SceneEvents, type SceneEventKind } from "./SceneEvents";
import { DISTANCES, LaneId, type Stage } from "./Stage";
/** What every moving part of the scene shares. */
export class World {
    /** Screen shift of every lane for the current camera position. */
    readonly shift = new Int32Array(5);
    camera = 0;
    /** Seconds since the scene began. */
    time = 0;
    /** Pixels per second in the front lane, positive blows to the right. */
    wind = 6;
    /** 0 dry .. 1 soaked */
    wet = 0;
    /** 0 bare .. 1 covered */
    snow = 0;
    darkness = 0;
    gore = true;
    /** Share of the full number of particles this device gets, 0..1. */
    detail = 1;
    /** Set by big explosions, fades by itself. */
    shake = 0;
    /** What happened since the last frame. */
    readonly events = new SceneEvents();
    constructor(readonly stage: Stage, readonly random: Random, readonly frame: Frame, readonly ground: Ground) {
    }
    setCamera(camera: number): void {
        const { lanes } = this.stage;
        this.camera = camera;
        for (let i = 0; i < lanes.length; i++) {
            this.shift[i] = Math.round(camera * lanes[i].factor);
        }
    }
    /** World column to screen column. */
    toScreen(x: number, lane: LaneId): number {
        return Math.round(x) - this.shift[lane];
    }
    /** World column to a side of the picture, -1 left edge .. 1 right edge. */
    toSide(x: number, lane: LaneId): number {
        return ((x - this.shift[lane]) / this.stage.width) * 2 - 1;
    }
    /** Lets others know that something happened. Never draws a random number, or the battle would go another way. */
    tell(kind: SceneEventKind, lane: LaneId, x: number, strength: number = 1, distance: number = DISTANCES[lane]): void {
        this.events.add(kind, this.toSide(x, lane), distance, strength);
    }
    /** Scales a number of particles to what the device can take; at least one stays. */
    count(full: number): number {
        return Math.max(1, Math.round(full * this.detail));
    }
}
