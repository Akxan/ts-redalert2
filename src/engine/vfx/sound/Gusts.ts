import { Coords } from "@/game/Coords";
import { viewFrame } from "../core/ViewFrame";
import { PACE } from "../weather/GustFront";
import { toPlace, type Place } from "../weather/places";
import type { SoundTools } from "./SoundTools";
import type { Trees } from "./Trees";
/** Wind in units per second below which no gust is heard, from which it is a strong one, and one that tears things away. */
const BREEZE = 140;
const STRONG = 430;
const GALE = 850;
/** How much stronger than before the wind gets in a gust. */
const RISE = 1.15;
/** Seconds the ear takes to get used to a wind. */
const HABIT = 3;
const PAUSE = [4, 8] as const;
const WIDTH = 0.6;
/** Seconds from the beginning of each recording until the gust is there, measured. */
const SWELLING = { gustSoft: [1.6, 2.05, 1.95, 1.8], gustStrong: [1.85, 3.25, 1.55, 2.75], gustGale: [1.35, 1.6, 1.15, 2.15, 1.5] } as const;
/** So many seconds before a gust arrives it is looked for, there where it is at that time. */
const AHEAD = 3.3;
/** World units per second that a gust travels at least, as in `GustFront`. */
const SLOWEST = 1000;
/** A gust that the grass and the smoke show goes by with the wind. */
export class Gusts {
    private usual = 0;
    private pause = 0;
    /** Seconds until the gust that was looked for is in the middle of the view. */
    private time = 0;
    private readonly place: Place = { x: 0, z: 0 };
    constructor(private tools: SoundTools, private trees: Trees) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { ctx: { wind, random }, voices } = this.tools;
        const here = Math.hypot(wind.x, wind.z);
        const speed = viewFrame.isSolid && here > 1 ? this.lookUpwind(wind.x / here, wind.z / here) : here;
        this.pause -= seconds;
        if (this.pause <= 0 && speed > BREEZE && speed > this.usual * RISE) {
            this.pause = random.range(...PAUSE);
            const isStrong = speed > STRONG;
            const name = speed > GALE ? "gustGale" : isStrong ? "gustStrong" : "gustSoft";
            const loudness = Math.min(1.2, 0.5 + speed / (isStrong ? 1200 : 600));
            if (viewFrame.isSolid) {
                this.arrive(name, loudness, wind.x / here, wind.z / here, isStrong ? 0.9 : 0.5);
            }
            else {
                const side = wind.x - wind.z > 0 ? WIDTH : -WIDTH;
                voices.request(name, loudness, -side, { panTo: side });
                this.trees.blowAt(isStrong ? 0.9 : 0.5);
            }
        }
        this.usual += (speed - this.usual) * (1 - Math.exp(-seconds / HABIT));
    }
    /** One sees it run over the meadow: it is loudest when it is there, and comes from where the wind comes from. */
    private arrive(name: keyof typeof SWELLING, loudness: number, dirX: number, dirZ: number, strength: number): void {
        const { voices, ctx: { view, random } } = this.tools, { place, time } = this, pace = this.getPace(), { x, z } = place;
        const right = view.toScreenX(dirX, dirZ), down = view.toScreenY(dirX, 0, dirZ), side = (WIDTH * right) / (Math.hypot(right, down) || 1);
        const seconds = SWELLING[name], take = random.int(0, Math.min(voices.variety, seconds.length) - 1);
        voices.request(name, loudness, -side, { panTo: side, take, delay: Math.max(0, time - seconds[take]) });
        this.trees.blowAt(strength, (tree) => time + ((tree.x - x) * dirX + (tree.z - z) * dirZ) / pace);
    }
    /** Speed of the wind that will be in the middle of the view in `time` seconds. */
    private lookUpwind(dirX: number, dirZ: number): number {
        const { place, tools: { ctx: { view, ground, air } } } = this, pace = this.getPace();
        toPlace(view.centerX, view.centerY, place);
        // Nobody knows what comes from beyond the edge of the map.
        const way = Math.max(0, Math.min(AHEAD * pace, getWayToEdge(place.x, dirX, ground.width), getWayToEdge(place.z, dirZ, ground.height)));
        this.time = way / pace;
        return air.openAt(place.x - dirX * way, place.z - dirZ * way);
    }
    private getPace(): number {
        return Math.max(SLOWEST, PACE * this.usual);
    }
}
/** World units against the wind. @param tiles Size of the map in this direction */
function getWayToEdge(at: number, direction: number, tiles: number): number {
    return direction > 0 ? at / direction : direction < 0 ? (at - tiles * Coords.LEPTONS_PER_TILE) / direction : Infinity;
}
