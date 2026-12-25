import { Coords } from "@/game/Coords";
import { rampHeights } from "@/game/theater/rampHeights";
import { LandType } from "@/game/type/LandType";
import { TerrainType } from "@/engine/type/TerrainType";
import { TheaterType } from "@/engine/TheaterType";
import { Loose } from "@/game/breach/GroundPlan";
import type { BreachCause } from "@/game/breach/groundTypes";
import { EventDispatcher } from "@/util/event";
import { sweptRuins } from "./sweptRuins";
import { findRise, GroundMotion } from "./GroundMotion";
import { viewFrame } from "./ViewFrame";
export enum Surface {
    Soil = 0,
    Grass = 1,
    Hard = 2,
    Rock = 3,
    Sand = 4,
    Snow = 5,
    Water = 6
}
/** A flat picture on the ground that hides what the map tile shows. */
export enum Paving {
    None = 0,
    /** Yards of refineries, factories and the like, which leave some of the ground free. */
    Yard = 1,
    LowBridge = 2
}
export interface GroundTile {
    rx: number;
    ry: number;
    z: number;
    rampType: number;
    terrainType: number;
    landType: LandType;
    onBridgeLandType?: LandType;
}
/** The parts of a game object that matter for the ground. */
export interface GroundObject {
    isBuilding(): boolean;
    isOverlay(): boolean;
    /** Rubble of a building stays on the map. */
    isDestroyed?: boolean;
    rules: { wall?: boolean };
    art: { height?: number; bibShape?: string };
    tile?: { z: number };
    tileElevation?: number;
    isBridge?(): boolean;
    isHighBridge?(): boolean;
}
/** An object appears on some tiles or leaves them. */
export interface OccupationChange {
    type: "added" | "removed";
    tiles: GroundTile[];
    object: GroundObject;
}
export interface GroundMap {
    tiles: {
        getAll(): GroundTile[];
        getByMapCoords(rx: number, ry: number): GroundTile | undefined;
    };
    tileOccupation: {
        getObjectsOnTile(tile: GroundTile): GroundObject[];
        calculateTilesForGameObject(tile: { z: number }, object: GroundObject): GroundTile[];
        onChange: {
            subscribe(listener: (change: OccupationChange) => void): void;
            unsubscribe(listener: (change: OccupationChange) => void): void;
        };
    };
}
const TILE = Coords.LEPTONS_PER_TILE;
const LEVEL = Coords.tileHeightToWorld(1);
const WALL_HEIGHT = 0.8 * LEVEL;
const SLOPE_REACH = 16;
/** Craters less deep than this hide nothing. */
const SHALLOW_CRATER = -36;
/** Way along both axes in which a line of sight comes down by 1. */
export const SIGHT_WAY = Math.sqrt(1.5);
/** Tracks press grooves about this deep, which hide nothing. */
const GROOVE = 14;
/** What is higher above the flat map than this flies, hangs on a parachute or is on a bridge. */
const IN_THE_AIR = 80;
/** World units above the ground from which on something lies on a bridge or on a roof. */
const ON_GROUND = 24;
/** Ground that no map has in the beginning. */
const LOOSE = new Map<number, Loose>([[TerrainType.Rubble, Loose.Rubble], [TerrainType.Gravel, Loose.Gravel]]);
const NONE = -1e6;
/**
 * Moves a place along the line of sight: on the screen it stays where it is.
 * @param rise World units up and towards the viewer
 */
export function moveInSight(place: { x: number; y: number; z: number }, rise: number): void {
    place.x += rise * SIGHT_WAY;
    place.y += rise;
    place.z += rise * SIGHT_WAY;
}
/** Fast read-only copy of the terrain: height, surface, buildings and bridge decks. */
export class GroundModel {
    readonly width: number;
    readonly height: number;
    /** Goes up whenever a building or bridge appears or disappears, and when ground has moved. */
    version = 0;
    /** How often ground has moved. */
    private moves = 0;
    /** Ground that the match has moved already and that one still sees on its way. */
    readonly motion: GroundMotion;
    /** Craters and rims on top of the map. */
    relief?: (x: number, z: number) => number;
    /** Depth of the water in craters and puddles. */
    pool?: (x: number, z: number) => number;
    /** Where the open water reaches into a beach. The map counts these tiles as land. */
    shallows?: (x: number, z: number) => boolean;
    private base: Float32Array;
    private ramps: Uint8Array;
    private surfaces: Uint8Array;
    /** `Loose` of every cell. */
    private broken: Uint8Array;
    private tops: Float32Array;
    private decks: Float32Array;
    private pavings: Uint8Array;
    private exists: Uint8Array;
    private readonly _onReshape = new EventDispatcher<GroundModel, readonly number[]>();
    /** Cells whose height or surface is another one now. Whoever keeps a copy of the ground has to look again. */
    get onReshape() {
        return this._onReshape.asEvent();
    }
    constructor(private map: GroundMap, private theater: TheaterType) {
        const tiles = map.tiles.getAll();
        let width = 0;
        let height = 0;
        for (const tile of tiles) {
            width = Math.max(width, tile.rx + 1);
            height = Math.max(height, tile.ry + 1);
        }
        this.width = width;
        this.height = height;
        this.motion = new GroundMotion(width, height);
        const count = width * height;
        this.base = new Float32Array(count);
        this.ramps = new Uint8Array(count);
        this.surfaces = new Uint8Array(count);
        this.broken = new Uint8Array(count);
        this.tops = new Float32Array(count).fill(NONE);
        this.decks = new Float32Array(count).fill(NONE);
        this.pavings = new Uint8Array(count);
        this.exists = new Uint8Array(count);
        for (const tile of tiles) {
            this.exists[tile.rx + tile.ry * width] = 1;
            this.readShape(tile);
            this.broken[tile.rx + tile.ry * width] = LOOSE.get(tile.terrainType) ?? Loose.None;
            this.updateTile(tile);
        }
        map.tileOccupation.onChange.subscribe(this.handleOccupationChange);
    }
    /** Like `version`, for those who look at `motion.turned` when ground has moved. */
    get builds(): number {
        return this.version - this.moves;
    }
    /** A map of the snow theater, where it never thaws. */
    get isSnowy(): boolean {
        return this.theater === TheaterType.Snow;
    }
    /** Tile number for a world position, -1 outside the map. */
    indexAt(x: number, z: number): number {
        const rx = Math.floor(x / TILE);
        const ry = Math.floor(z / TILE);
        if (rx < 0 || ry < 0 || rx >= this.width || ry >= this.height) {
            return -1;
        }
        const index = rx + ry * this.width;
        return this.exists[index] ? index : -1;
    }
    /** Height of the terrain with its craters, without bridges and buildings. */
    groundY(x: number, z: number): number {
        return this.mapY(x, z) + (this.relief?.(x, z) ?? 0);
    }
    /** Height of the terrain as the map has it, without its craters. Ground that has just broken is shown on its way down. */
    mapY(x: number, z: number): number {
        return this.levelY(x, z) + this.motion.lagAt(x, z);
    }
    /** The same where the match has it already. Whoever keeps a copy of the ground has to take this. */
    levelY(x: number, z: number): number {
        const index = this.indexAt(x, z);
        if (index < 0) {
            return 0;
        }
        const ramp = this.ramps[index];
        if (!ramp) {
            return this.base[index];
        }
        const [near, back, right, front] = rampHeights[ramp];
        return this.base[index] + findRise(near, back, right, front, x / TILE - Math.floor(x / TILE), z / TILE - Math.floor(z / TILE)) * LEVEL;
    }
    /**
     * Height up to which the near bank of a deep crater hides what is at a place, far below everything if there is none.
     * The ground of the 3D view is really as deep as it looks and hides by itself.
     */
    bankY(x: number, z: number): number {
        if (!this.relief || viewFrame.isSolid || this.relief(x, z) > SHALLOW_CRATER) {
            return NONE;
        }
        let hidden = NONE;
        for (let way = 32; way <= 256; way += 32) {
            hidden = Math.max(hidden, this.relief(x + way, z + way) - way / SIGHT_WAY);
        }
        return this.mapY(x, z) + hidden;
    }
    /**
     * Whether the near bank of a crater hides something this far below the flat map. One look, where `bankY` needs nine.
     * @param height Of its picture in world units. It shows as soon as a quarter of it looks over the edge
     */
    isBehindBank(x: number, z: number, below: number, height: number): boolean {
        const way = (below - height / 4 - GROOVE) * SIGHT_WAY;
        return way > 0 && !!this.relief && !viewFrame.isSolid && this.relief(x + way, z + way) > -GROOVE / 2;
    }
    /** How far something is below the picture of the flat map, in a crater. The 3D view has no such picture. */
    depthBelow(x: number, y: number, z: number): number {
        return this.relief && !viewFrame.isSolid ? Math.max(0, this.mapY(x, z) - y) : 0;
    }
    /**
     * Where something is seen that the match has at this height. The match knows no craters and leaves on the flat map
     * what is in one. What is in the air or on a bridge stays where it is.
     */
    shownY(x: number, z: number, y: number): number {
        return y < this.levelY(x, z) + IN_THE_AIR ? y + this.motion.lagAt(x, z) + (this.relief?.(x, z) ?? 0) : y;
    }
    /** Depth of standing water at a place on the ground, 0 on a bridge. Rivers and lakes do not count. */
    poolDepth(x: number, z: number, y: number): number {
        if (!this.pool) {
            return 0;
        }
        const index = this.indexAt(x, z);
        return index < 0 || (this.decks[index] !== NONE && y > this.decks[index] - LEVEL) ? 0 : this.pool(x, z);
    }
    /** Like `groundY`, but on top of a bridge for things that are not below its deck. */
    floorY(x: number, z: number, y: number): number {
        const index = this.indexAt(x, z);
        if (index >= 0 && this.decks[index] !== NONE && y > this.decks[index] - LEVEL) {
            return this.decks[index];
        }
        return this.groundY(x, z);
    }
    /** Rise per world unit along x and z. */
    slope(x: number, z: number, target: { x: number; y: number }): void {
        const index = this.indexAt(x, z);
        target.x = target.y = 0;
        const ramp = index < 0 ? 0 : this.ramps[index];
        if (ramp) {
            const [near, back, right, front] = rampHeights[ramp];
            const upper = z / TILE - Math.floor(z / TILE) >= x / TILE - Math.floor(x / TILE);
            target.x = ((upper ? front - near : right - back) * LEVEL) / TILE;
            target.y = ((upper ? near - back : front - right) * LEVEL) / TILE;
        }
        if (this.motion.isMovingAt(index)) {
            this.motion.lean(index, x / TILE - Math.floor(x / TILE), z / TILE - Math.floor(z / TILE), target);
        }
        if (this.relief) {
            target.x += (this.relief(x + SLOPE_REACH, z) - this.relief(x - SLOPE_REACH, z)) / (2 * SLOPE_REACH);
            target.y += (this.relief(x, z + SLOPE_REACH) - this.relief(x, z - SLOPE_REACH)) / (2 * SLOPE_REACH);
        }
    }
    surfaceAt(x: number, z: number, y: number = NONE): Surface {
        const index = this.indexAt(x, z);
        if (index < 0) {
            return Surface.Soil;
        }
        return this.decks[index] !== NONE && y > this.decks[index] - LEVEL ? Surface.Hard : this.surfaces[index];
    }
    isWater(x: number, z: number, y: number = NONE): boolean {
        return this.surfaceAt(x, z, y) === Surface.Water;
    }
    /** Like `isWater`, and also true on the part of a beach that is under water. */
    isAwash(x: number, z: number, y: number = NONE): boolean {
        const surface = this.surfaceAt(x, z, y);
        return surface === Surface.Water || (surface === Surface.Sand && !!this.shallows?.(x, z));
    }
    /** World height of the roof of the building at this place, far below everything if there is none. */
    roofY(x: number, z: number): number {
        const index = this.indexAt(x, z);
        return index < 0 ? NONE : this.tops[index];
    }
    hasRoof(x: number, z: number): boolean {
        return this.roofY(x, z) !== NONE;
    }
    /** Highest thing at a tile that rain or snow can fall on. */
    coverY(index: number): number {
        return Math.max(this.base[index], this.tops[index], this.decks[index]);
    }
    surfaceOf(index: number): Surface {
        return this.surfaces[index];
    }
    isRamp(index: number): boolean {
        return this.ramps[index] > 0;
    }
    /** What lies there if the ground has broken in this match. */
    looseOf(index: number): Loose {
        return this.broken[index];
    }
    /** All cells that have been broken up until now. */
    findLoose(): number[] {
        return [...this.broken.keys()].filter((index) => this.broken[index] !== Loose.None);
    }
    pavingOf(index: number): Paving {
        return this.pavings[index];
    }
    /** Heights of the corners at (x, z+1), (x, z), (x+1, z), (x+1, z+1) of a tile. */
    corners(index: number, target: number[]): void {
        const rise = rampHeights[this.ramps[index]];
        for (let corner = 0; corner < 4; corner++) {
            target[corner] = this.base[index] + rise[corner] * LEVEL;
        }
    }
    /** The same where one sees them right now. */
    shownCorners(index: number, target: number[]): void {
        this.corners(index, target);
        for (let corner = 0; corner < 4; corner++) {
            target[corner] += this.motion.lagOfCorner(index, corner);
        }
    }
    contains(index: number): boolean {
        return this.exists[index] === 1;
    }
    /**
     * For whatever lies on the ground and keeps its own height: breaking ground takes it along, frame by frame.
     * @param reach World units above the ground up to which it lies on it, and on nothing else
     * @returns Whether it has moved
     */
    carry(place: { x: number; y: number; z: number }, reach: number = ON_GROUND): boolean {
        const { x, y, z } = place, step = this.motion.stepAt(x, z), isMoved = step !== 0 && y + step < this.groundY(x, z) + reach;
        if (isMoved) {
            place.y += step;
        }
        return isMoved;
    }
    /** Whether the ground at a place breaks up in this very frame: whatever lies there loses its hold. */
    breaksAt(x: number, z: number): boolean {
        const { motion: { turned } } = this, index = turned.length ? this.indexAt(x, z) : -1;
        return index >= 0 && this.broken[index] !== Loose.None && turned.includes(index);
    }
    /** Call this when a building has collapsed: its rubble stays on the map, but not its height. */
    flatten(building: GroundObject): void {
        if (building.tile) {
            this.readTiles(this.map.tileOccupation.calculateTilesForGameObject(building.tile, building));
        }
    }
    /**
     * Call this when the ground of some tiles has moved in the match.
     * @param cause Why. Without it nobody sees them move, they are where they are at once
     */
    reshape(tiles: GroundTile[], cause?: BreachCause): void {
        const before = [0, 0, 0, 0], after = [0, 0, 0, 0];
        for (const tile of tiles) {
            const index = tile.rx + tile.ry * this.width;
            this.corners(index, before);
            this.readShape(tile);
            this.corners(index, after);
            // A dirt road whose corner has sunk is still a road, a way that was cleared is always level.
            this.broken[index] = LOOSE.get(tile.terrainType) ?? (tile.terrainType === TerrainType.Dirt && !tile.rampType ? Loose.Cleared : Loose.None);
            if (cause === undefined) {
                this.motion.jump(index);
            }
            else {
                this.motion.start(index, cause, before, after);
            }
        }
        this.readTiles(tiles);
        this.moves++;
        this._onReshape.dispatch(this, tiles.map(({ rx, ry }) => rx + ry * this.width));
    }
    dispose(): void {
        this.motion.dispose();
        this.map.tileOccupation.onChange.unsubscribe(this.handleOccupationChange);
    }
    private handleOccupationChange = ({ tiles, object }: OccupationChange): void => {
        if (object.isBuilding() || object.isOverlay()) {
            this.readTiles(tiles);
        }
    };
    private readTiles(tiles: GroundTile[]): void {
        for (const tile of tiles) {
            this.updateTile(tile);
        }
        this.version++;
    }
    private readShape({ rx, ry, z, rampType }: GroundTile): void {
        const index = rx + ry * this.width;
        this.base[index] = z * LEVEL;
        this.ramps[index] = rampType < rampHeights.length ? rampType : 0;
    }
    private updateTile(tile: GroundTile): void {
        const index = tile.rx + tile.ry * this.width;
        const ground = tile.z * LEVEL;
        let top = NONE;
        let deck = NONE;
        let paving = Paving.None;
        for (const object of this.map.tileOccupation.getObjectsOnTile(tile)) {
            if (object.isBuilding()) {
                if (sweptRuins.has(object)) {
                    continue;
                }
                const height = object.rules.wall ? WALL_HEIGHT : (object.art.height ?? 0) * LEVEL;
                if (height > 0) {
                    top = Math.max(top, object.isDestroyed ? ground : ground + height);
                }
                paving = object.art.bibShape ? Paving.Yard : paving;
            }
            else if (object.isOverlay()) {
                if (object.isBridge?.()) {
                    if (object.isHighBridge?.()) {
                        deck = ((object.tile?.z ?? tile.z) + (object.tileElevation ?? 0)) * LEVEL;
                    }
                    else {
                        paving = Paving.LowBridge;
                    }
                }
                else if (object.rules.wall) {
                    top = Math.max(top, ground + WALL_HEIGHT);
                }
            }
        }
        this.tops[index] = top;
        this.decks[index] = deck;
        this.pavings[index] = paving;
        this.surfaces[index] = paving === Paving.LowBridge ? Surface.Hard : this.computeSurface(tile);
    }
    private computeSurface(tile: GroundTile): Surface {
        switch (tile.terrainType) {
            case TerrainType.Water:
                return Surface.Water;
            case TerrainType.Shore:
                return Surface.Sand;
            case TerrainType.Pavement:
                return Surface.Hard;
            case TerrainType.Dirt:
            case TerrainType.Railroad:
            case TerrainType.Gravel:
                return Surface.Soil;
            case TerrainType.Rubble:
            case TerrainType.Rock1:
            case TerrainType.Rock2:
            case TerrainType.Cliff:
            case TerrainType.Tunnel:
                return Surface.Rock;
        }
        if (tile.landType === LandType.Tiberium) {
            return Surface.Soil;
        }
        switch (this.theater) {
            case TheaterType.Snow:
                return Surface.Snow;
            case TheaterType.Desert:
                return Surface.Sand;
            case TheaterType.Lunar:
                return Surface.Rock;
            default:
                return Surface.Grass;
        }
    }
}
