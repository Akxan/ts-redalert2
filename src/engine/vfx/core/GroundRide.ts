import type { TerrainBreachEvent } from "@/game/event/TerrainBreachEvent";
import type { GroundModel } from "./GroundModel";
interface Tile {
    readonly rx: number;
    readonly ry: number;
}
/** Something of the match, only read. */
interface MapObject {
    readonly tile?: Tile;
    readonly onBridge?: boolean;
    readonly position: { readonly worldPosition: { readonly x: number; readonly y: number; readonly z: number } };
    isUnit(): boolean;
}
interface GameMap {
    readonly tiles: { getByMapCoords(rx: number, ry: number): Tile | undefined };
    getObjectsOnTile(tile: Tile): MapObject[];
}
/** Who draws the match. */
interface Drawings {
    /** Shows something higher than the match has it. */
    lift(thing: MapObject, height: number): void;
    /** The match has moved the ground below something, which has not gone there by itself. */
    rebase(thing: MapObject, levelAt: (x: number, z: number) => number): void;
    getRenderableByGameObject(thing: MapObject): { getPosition?(): { readonly y: number } } | undefined;
}
/** World units above the ground from which on something flies. */
const FLYING = 40;
/**
 * The match puts whatever stands on breaking ground down at once. Its pictures and models go down together with the ground:
 * units, trees, fences, ore, and with them all that hangs on them, from the health bar to the smoke.
 */
export class GroundRide {
    private riders = new Set<MapObject>();
    private last = new Set<MapObject>();
    /** Things in the air that the match has let down although they stand on nothing. */
    private readonly fallers = new Set<MapObject>();
    private readonly levelAt = (x: number, z: number): number => this.ground.levelY(x, z);
    constructor(private readonly ground: GroundModel, private readonly map: GameMap, private readonly drawings: Drawings) { }
    /** Call this after the ground knows its new shape, and before anything is drawn. */
    begin({ cells }: Pick<TerrainBreachEvent, "cells">): void {
        const { ground, map, drawings, fallers } = this;
        for (const { tile } of cells) {
            for (const thing of map.getObjectsOnTile(tile)) {
                if (thing.tile !== tile || !thing.isUnit() || thing.onBridge) {
                    continue;
                }
                const { x, y, z } = thing.position.worldPosition, shown = drawings.getRenderableByGameObject(thing)?.getPosition?.().y ?? y;
                if (y - ground.levelY(x, z) < FLYING) {
                    drawings.rebase(thing, this.levelAt);
                }
                else if (Math.abs(shown - y) > Math.abs(ground.motion.lagAt(x, z)) / 2) {
                    drawings.rebase(thing, this.levelAt);
                    fallers.add(thing);
                }
            }
        }
    }
    /** Once per frame, after the units have been moved on and before anything looks where they are. */
    update(): void {
        const { ground, map, drawings } = this, { motion, width } = ground;
        if (!motion.isMoving && !this.riders.size) {
            return;
        }
        const now = this.last, before = this.last = this.riders;
        now.clear();
        this.riders = now;
        for (const index of motion.moving) {
            const tile = map.tiles.getByMapCoords(index % width, Math.floor(index / width));
            for (const thing of tile ? map.getObjectsOnTile(tile) : []) {
                if (thing.tile === tile && this.goesAlong(thing)) {
                    const { x, z } = thing.position.worldPosition;
                    // Trees and ore stand in the middle of their cell, the match has them at one of its corners.
                    drawings.lift(thing, thing.isUnit() ? motion.lagAt(x, z) : motion.lagOf(index, 0.5, 0.5));
                    now.add(thing);
                }
            }
        }
        for (const thing of before) {
            if (!now.has(thing)) {
                drawings.lift(thing, 0);
                this.fallers.delete(thing);
            }
        }
    }
    private goesAlong(thing: MapObject): boolean {
        if (!thing.isUnit()) {
            return true;
        }
        const { x, y, z } = thing.position.worldPosition;
        return !thing.onBridge && (y - this.ground.levelY(x, z) < FLYING || this.fallers.has(thing));
    }
}
