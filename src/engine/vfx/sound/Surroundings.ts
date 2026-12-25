import { TerrainType } from "@/engine/type/TerrainType";
import { Coords } from "@/game/Coords";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Surface, type GroundObject } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { pickPlace } from "../weather/places";
import type { Listener } from "./Listener";
const TILE = Coords.LEPTONS_PER_TILE;
/** Places that are looked up per second, on good and on weak devices, at most in one frame and for the first impression. */
const LOOKUPS = [480, 120] as const;
const MOST_LOOKUPS = 16;
const FIRST_LOOKUPS = 100;
/** Seconds the shares take to follow the view. */
const FOLLOW = 1.5;
/** Depth of a puddle in which drops ring. */
const PUDDLE = 2;
const DEEP_SNOW = 0.3;
const SHARES = ["water", "beach", "puddles", "hard", "roofs", "trees", "snow", "grass", "sand", "cliffs", "light"] as const;
const CLIFFS: ReadonlySet<TerrainType> = new Set([TerrainType.Rock1, TerrainType.Rock2, TerrainType.Cliff]);
type Shares = Record<(typeof SHARES)[number], number>;
/** Knows what lies in the view, as shares of it from 0 to 1. A few random places per frame tell enough. */
export class Surroundings implements Shares {
    water = 0;
    beach = 0;
    /** Standing water of the rain. */
    puddles = 0;
    /** Roads, yards and rock. */
    hard = 0;
    roofs = 0;
    trees = 0;
    snow = 0;
    /** Meadows and sand without snow on them. */
    grass = 0;
    sand = 0;
    /** Walls of rock that throw a bang back. */
    cliffs = 0;
    /** Average light of the map, 1 = a bright day. */
    light = 1;
    private found: Shares = { water: 0, beach: 0, puddles: 0, hard: 0, roofs: 0, trees: 0, snow: 0, grass: 0, sand: 0, cliffs: 0, light: 0 };
    private pending = 0;
    private isNew = true;
    constructor(private ctx: VfxContext, private listener: Listener) { }
    update(seconds: number): void {
        const { found } = this;
        const rate = LOOKUPS[this.ctx.quality.tier > EffectsQuality.Low ? 0 : 1];
        this.pending = this.isNew ? FIRST_LOOKUPS : Math.min(MOST_LOOKUPS, this.pending + seconds * rate);
        const count = Math.floor(this.pending);
        if (!count) {
            return;
        }
        let seen = 0;
        for (let i = 0; i < count; i++) {
            seen += Number(this.look());
        }
        const follow = this.isNew ? 1 : 1 - Math.exp(-count / rate / FOLLOW);
        for (const share of SHARES) {
            this[share] += seen && (found[share] / seen - this[share]) * follow;
            found[share] = 0;
        }
        this.pending -= count;
        this.isNew = false;
    }
    /** Returns false for a place outside of the map. */
    private look(): boolean {
        const { ctx: { ground, terrain, light, view, random, source: { map } }, found, listener } = this;
        const { x, z } = pickPlace(view, random, 1);
        const tile = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        if (!tile) {
            return false;
        }
        const tint = light.tintAt(x, z);
        found.light += Math.pow(((tint & 255) + ((tint >> 8) & 255) + ((tint >> 16) & 255)) / 384, 2.2);
        if (!listener.isRevealed(x, z)) {
            return true;
        }
        if (tile.terrainType === TerrainType.Water) {
            found.water++;
            return true;
        }
        found.beach += Number(tile.terrainType === TerrainType.Shore);
        found.puddles += Number(terrain.waterAt(x, z) > PUDDLE);
        const surface = ground.surfaceAt(x, z);
        found.hard += Number(surface === Surface.Hard || surface === Surface.Rock);
        const isRoof = ground.hasRoof(x, z), isSnow = ground.isSnowy || terrain.snowAt(x, z) > DEEP_SNOW, isOpen = !isRoof && !isSnow;
        found.roofs += Number(isRoof);
        found.snow += Number(isSnow);
        found.grass += Number(isOpen && surface === Surface.Grass);
        found.sand += Number(isOpen && surface === Surface.Sand);
        found.cliffs += Number(CLIFFS.has(tile.terrainType));
        found.trees += Number(map.tileOccupation.getObjectsOnTile(tile).some(isTree));
        return true;
    }
}
/** Trees of the map. Other things of nature do not rustle. */
export function isTree(object: GroundObject & { isTerrain?(): boolean; name?: string }): boolean {
    return !!object.isTerrain?.() && /^tree/i.test(object.name ?? "");
}
