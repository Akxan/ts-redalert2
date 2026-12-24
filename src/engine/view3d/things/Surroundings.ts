import { Surface, type GroundModel } from '@/engine/vfx/core/GroundModel';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { VfxSignals } from '@/engine/vfx/core/VfxSignals';
import { Coords } from '@/game/Coords';
import type { Climate } from './Cover';
/** Tiles that something stands on. */
export interface Spot {
    readonly rx: number;
    readonly ry: number;
    readonly width: number;
    readonly height: number;
}
interface Place {
    readonly ground: Pick<GroundModel, 'width' | 'height' | 'surfaceAt'>;
    readonly terrain: Pick<TerrainSurface, 'mudAt'>;
    readonly signals: VfxSignals;
}
const TILE = Coords.LEPTONS_PER_TILE;
/** Soot that settles right next to the explosion of a tank, and next to a fire of that size. */
const BLAST_SOOT = 0.3;
const FIRE_SOOT = 0.2;
/** Earth that such an explosion throws against everything around it, if there is earth. */
const EARTH = 0.16;
/** A building with many tiles is not black because of what comes down on one of them, but it shows. */
const SPREAD = 0.75;
/** Share of the snow that melts in a second when the most water runs down. */
const STRONG_THAW = 1 / 250;
/** Seconds until the eaves and the ground splash as much as it rains, and until they have stopped. */
const SPLASH_SECONDS = 6;
/** World units between a wall and the ground that is splashed against it. */
const ASIDE = 30;
const FAINT = 0.03;
/**
 * What happens around everything that stays where it is: how long it has been wet, where soot and earth came down, and how the rain
 * splashes. It is gathered once for all of them. They come by from time to time and see what is new since then.
 */
export class Surroundings {
    /** Seconds in the wet so far, and seconds of a cloudburst. */
    soaked = 0;
    rinsed = 0;
    /** How hard the rain or the thaw throws up the ground right now, 0..1. */
    splashing = 0;
    private readonly width: number;
    private readonly height: number;
    /** Per tile, all that has ever come down there. */
    private readonly soot: Float32Array;
    private readonly earth: Float32Array;
    private lastSnow?: number;
    /** The effects stay when the player changes to another view. */
    private readonly stops: (() => void)[];
    constructor(private readonly place: Place) {
        const { ground: { width, height }, signals } = place;
        this.width = width;
        this.height = height;
        this.soot = new Float32Array(width * height);
        this.earth = new Float32Array(width * height);
        const stopBlasts = signals.blast.on(({ x, z, power, kind }) => {
            if (kind === 'toxic') {
                return;
            }
            const strength = Math.min(1, power);
            this.settle(this.soot, x, z, 120 + 150 * power, BLAST_SOOT * strength);
            if (kind !== 'electric' && kind !== 'fire' && isEarth(place.ground.surfaceAt(x, z))) {
                this.settle(this.earth, x, z, 90 + 110 * power, EARTH * strength);
            }
        });
        this.stops = [stopBlasts, signals.fire.on(({ x, z, size }) => this.settle(this.soot, x, z, 120 + 100 * size, FIRE_SOOT))];
    }
    update(dt: number, { rain, snowfall, wetness, snow }: Climate): void {
        const melted = Math.max(0, (this.lastSnow ?? snow) - snow);
        this.lastSnow = snow;
        if (dt <= 0) {
            return;
        }
        this.soaked += dt * wetness;
        this.rinsed += dt * rain;
        const thaw = snowfall > FAINT ? 0 : Math.min(1, melted / dt / STRONG_THAW);
        this.splashing += (Math.min(1, Math.max(rain * 1.3, thaw * 0.6)) - this.splashing) * (1 - Math.exp(-dt / SPLASH_SECONDS));
    }
    dispose(): void {
        this.stops.forEach((stop) => stop());
    }
    sootOn(spot: Spot): number {
        return this.gather(this.soot, spot);
    }
    earthOn(spot: Spot): number {
        return this.gather(this.earth, spot);
    }
    /** How soft the ground is around it, 0 = paved or dry .. 1 = liquid mud. */
    softnessAround({ rx, ry, width, height }: Spot): number {
        const { terrain } = this.place, x = (rx + width / 2) * TILE, z = (ry + height / 2) * TILE;
        const reachX = width * TILE / 2 + ASIDE, reachZ = height * TILE / 2 + ASIDE;
        return (terrain.mudAt(x - reachX, z) + terrain.mudAt(x + reachX, z) + terrain.mudAt(x, z - reachZ) + terrain.mudAt(x, z + reachZ)) / 4;
    }
    private settle(field: Float32Array, x: number, z: number, reach: number, amount: number): void {
        const { width, height } = this;
        for (let ry = Math.max(0, Math.floor((z - reach) / TILE)); ry < height && ry * TILE < z + reach; ry++) {
            for (let rx = Math.max(0, Math.floor((x - reach) / TILE)); rx < width && rx * TILE < x + reach; rx++) {
                // As far as the nearest edge of the tile.
                const away = Math.hypot(Math.max(0, Math.abs((rx + 0.5) * TILE - x) - TILE / 2), Math.max(0, Math.abs((ry + 0.5) * TILE - z) - TILE / 2));
                field[rx + ry * width] += amount * Math.max(0, 1 - away / reach);
            }
        }
    }
    private gather(field: Float32Array, { rx, ry, width, height }: Spot): number {
        let sum = 0;
        for (let y = Math.max(0, ry); y < ry + height && y < this.height; y++) {
            for (let x = Math.max(0, rx); x < rx + width && x < this.width; x++) {
                sum += field[x + y * this.width];
            }
        }
        return sum / Math.pow(width * height, SPREAD);
    }
}
function isEarth(surface: Surface): boolean {
    return surface === Surface.Soil || surface === Surface.Grass || surface === Surface.Sand;
}
