import { TheaterType } from "@/engine/TheaterType";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import { GroundLook } from "../terrain/GroundLook";
import { createGroundTones, type GroundTones } from "./groundTones";
import { isThawing } from "./splash/underfoot";
import { createWaterTones, type WaterTones } from "./splash/waterTones";
/** Below this depth of standing water nothing splashes. */
const PUDDLE = 2;
/** Rain leaves no deeper puddles than this on flat ground, only craters and lakes hold more. */
const SHALLOW = 9;
/** Less snow than this and the ground shows. Tracks press it down to a quarter, craters remove all of it. */
const SNOWY = 0.24;
/** World units above the map. Every bridge is higher than this, no rim of a crater is. */
const DECK = 60;
/** Ground that lies this deep is a crater, not a track. */
const DUG = -8;
/** Ground that is this much lower or higher than on the map has lost its grass or lies under thrown earth. */
const TORN = 1;
/** World units to the places around that tell whether a puddle belongs to a crater. */
const NEAR = 70;
/** Blood of this strength colours water and binds dust. */
const BLOODY = 0.1;
/** How easily dry ground turns into dust. */
const DUST: Record<Surface, number> = {
    [Surface.Soil]: 0.8,
    [Surface.Grass]: 0.35,
    [Surface.Hard]: 0.16,
    [Surface.Rock]: 0.35,
    [Surface.Sand]: 1,
    [Surface.Snow]: 0.8,
    [Surface.Water]: 0,
};
/** Softness of soaked sand. It only sticks a little, however long it rains. */
const WET_SAND = 0.5;
/** From here on mud is what one sees: it colours water, prints and lumps. */
const MUDDY = 0.2;
/** Mud in which snow is only brown slush. */
const SLUSH = 0.45;
/** Glaze from which on it is ice that breaks off the ground, and the share of a weight that it keeps from it. */
const GLAZED = 0.4;
const CARRYING = 0.6;
/** What is below a unit at one place: map, weather and the marks of the fight together. */
export class Footing {
    /** Height of the ground, or of the puddle on it. */
    y = 0;
    surface = Surface.Soil;
    /** Colour table of the ground, of foot prints in it, and of the duller dust that flies up from it. */
    row = 0;
    printRow = 0;
    dustRow = 0;
    /** Colour table of splashes: brown out of mud, red where somebody bled into the water. */
    waterRow = 0;
    /** On a bridge. What the fight did to the ground is below it. */
    onDeck = false;
    /** Depth of a puddle, 0 if it is too shallow to splash. */
    puddle = 0;
    /** Half-melted snow, wet and heavy. */
    slush = false;
    blood = 0;
    /** 0 to 1 each. Mud is what `Terrain.mudAt` says, and none on roads and rock. */
    dust = 0;
    mud = 0;
    wet = 0;
    /** Glaze of freezing rain, or a pool that has frozen. */
    ice = 0;
    /** On the ice of a pool, 0 to 1. */
    frozen = 0;
    readonly look: GroundLook;
    readonly tones: GroundTones & WaterTones;
    constructor(private ctx: VfxContext) {
        this.look = new GroundLook(ctx.ground, ctx.source.map.tiles, ctx.source.theater === TheaterType.Snow);
        this.tones = { ...createGroundTones(ctx), ...createWaterTones(ctx) };
    }
    get water(): boolean {
        return this.surface === Surface.Water;
    }
    get flooded(): boolean {
        return this.water || this.puddle > 0;
    }
    /** Enough water for waves. */
    get deep(): boolean {
        return this.water || this.puddle > SHALLOW;
    }
    get snow(): boolean {
        return this.surface === Surface.Snow;
    }
    get icy(): boolean {
        return this.ice > GLAZED;
    }
    get muddy(): boolean {
        return this.mud > MUDDY;
    }
    /** Open water or a puddle that is deep enough to splash. */
    isWater(x: number, z: number, y: number): boolean {
        return this.look.surfaceAt(x, z, y) === Surface.Water || this.ctx.terrain.waterAt(x, z) > PUDDLE;
    }
    /**
     * How strongly a weight marks the ground: 1 in mud and sand, up to 2 in fallen snow and on dry earth, which breaks
     * instead of giving way, 0 on water and bridges. Roads and frozen earth need snow for a mark.
     */
    pressureAt(x: number, z: number, y: number): number {
        const { ground, terrain, weather: { snow, wetness, ice } } = this.ctx;
        const surface = this.look.surfaceAt(x, z, y);
        const isHard = surface === Surface.Hard || (surface === Surface.Rock && !terrain.mudAt(x, z));
        if (surface === Surface.Water || (isHard && snow < SNOWY) || y - ground.mapY(x, z) >= DECK) {
            return 0;
        }
        const isEarth = surface === Surface.Soil || surface === Surface.Grass;
        // The snow of a winter map is deep without this.
        const depth = 1 + Math.max(surface === Surface.Snow ? 0 : snow, isEarth ? 1 - Math.max(wetness * 1.5, terrain.mudAt(x, z)) : 0);
        return depth * (1 - CARRYING * ice);
    }
    /** Height above the ground of the map or a bridge: units pass over craters as over flat ground. */
    heightOf(x: number, y: number, z: number): number {
        const { ground } = this.ctx;
        const map = ground.mapY(x, z);
        const floor = ground.floorY(x, z, y);
        return y - (floor - map > DECK ? floor : map);
    }
    read(x: number, y: number, z: number): this {
        const { ctx: { ground, terrain, weather, source }, tones } = this;
        const floor = ground.floorY(x, z, y);
        const inside = ground.hasRoof(x, z);
        const cover = inside ? Surface.Hard : this.look.surfaceAt(x, z, y);
        const relief = terrain.reliefAt(x, z);
        const inCrater = relief < DUG;
        const surface = cover === Surface.Grass && Math.abs(relief) > TORN ? Surface.Soil : cover;
        this.onDeck = floor - ground.mapY(x, z) > DECK;
        const open = !this.onDeck && !inside && surface !== Surface.Water;
        const water = open ? terrain.waterAt(x, z) : 0;
        this.puddle = water > PUDDLE ? water : 0;
        this.frozen = open ? terrain.iceAt(x, z) : 0;
        this.y = floor + this.puddle;
        this.blood = open && source.settings.gore.value ? terrain.bloodAt(x, z) : 0;
        const stained = this.blood > BLOODY;
        // The terrain takes the edge of a road in winter for snow, as the map does: only fallen snow counts there.
        const isRoadside = surface === Surface.Hard && ground.surfaceAt(x, z, y) === Surface.Snow;
        const snow = !open || this.puddle ? 0 : isRoadside ? weather.snow : terrain.snowAt(x, z);
        const mud = open && surface !== Surface.Hard && surface !== Surface.Sand ? terrain.mudAt(x, z) : 0;
        // Bare earth in winter is as hard as rock, but only until it thaws.
        const isEarth = surface === Surface.Snow || (surface === Surface.Rock && mud > 0);
        this.ice = inside || surface === Surface.Water ? 0 : Math.max(weather.ice, this.frozen);
        this.surface = snow > SNOWY && mud < SLUSH ? Surface.Snow : this.frozen > GLAZED ? Surface.Rock : isEarth ? Surface.Soil : surface;
        this.slush = this.snow && isThawing(this.ctx);
        const isDamp = this.surface === Surface.Sand && open && this.look.isShore(x, z);
        this.wet = inside ? 0 : isDamp ? 1 : Math.min(1, Math.max(weather.wetness, weather.rain * 0.8));
        this.mud = this.snow ? 0 : this.surface === Surface.Sand && !this.puddle ? WET_SAND * Math.max(0, (this.wet - 0.3) / 0.7) : mud;
        const { muddy } = this;
        const dry = this.puddle || stained || this.slush || muddy ? 0 : this.snow ? 1 - weather.rain : Math.max(0, 1 - this.wet * 1.8);
        this.dust = DUST[this.surface] * dry * (1 - this.ice);
        const isBrown = muddy && this.surface !== Surface.Sand;
        this.row = isBrown ? tones.mud : tones.solid[this.surface];
        this.printRow = this.snow ? tones.trodden : this.row;
        this.dustRow = inCrater && this.surface === Surface.Soil ? tones.dug : tones.dust[this.surface];
        if (this.icy) {
            this.row = tones.solid[Surface.Snow];
            this.dustRow = tones.dust[Surface.Snow];
        }
        const isMurky = this.puddle ? isBrown || inCrater || this.isAtCrater(x, z) : inCrater;
        this.waterRow = this.puddle && stained ? tones.bloody : isBrown && !this.puddle ? tones.mud
            : isMurky && surface !== Surface.Hard ? tones.murky : tones.water;
        return this;
    }
    /** The earth of a crater is in all of its water, up to the edge. */
    private isAtCrater(x: number, z: number): boolean {
        const { terrain } = this.ctx;
        return terrain.reliefAt(x - NEAR, z) < DUG || terrain.reliefAt(x + NEAR, z) < DUG ||
            terrain.reliefAt(x, z - NEAR) < DUG || terrain.reliefAt(x, z + NEAR) < DUG;
    }
}
