import type { BeamAct, Beams } from "../beams/Beams";
import type { Rift } from "../chrono/Rifts";
import type { Anchor } from "../energy/electricity";
import type { Point } from "../energy/ScreenLine";
import { WaveKind } from "./Waves";
const COLOR = 0xc4ecff;
/** Half the angle in which it runs. */
const SPREAD = 0.42;
/** Seconds that it runs on when it has met something, and how fast. */
const FADES = 0.42;
const SPEED = 620;
/** Distance behind the front in which one sees its ridges. */
const TAIL = 460;
const lens: Rift = { x: 0, y: 0, z: 0, radius: 0, bend: 0, light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0, seed: 0 };
/** A wall of sound runs from somebody who calls to his target: ridges of pressure over water, hulls and land, and air that bends the light. */
export class SoundWall implements BeamAct {
    private far = 0;
    private heading = 0;
    private ran = 0;
    private age = 0;
    private readonly front: Point;
    constructor(private readonly source: Point, private readonly wave: Anchor) {
        this.front = { ...source };
    }
    play(beams: Beams, dt: number): boolean {
        const { source, front } = this, place = this.wave();
        this.age += dt;
        if (place) {
            const dx = place.x - source.x, dz = place.z - source.z;
            this.far = Math.hypot(dx, dz);
            this.heading = this.far > 1 ? Math.atan2(dz, dx) : this.heading;
            Object.assign(front, place);
        }
        else {
            this.ran += dt;
        }
        const { far, heading, ran, age } = this, left = 1 - ran / FADES, reach = far + ran * SPEED;
        if (left <= 0) {
            return false;
        }
        beams.waves?.add(WaveKind.Sound, source.x, source.y, source.z, reach, Math.min(TAIL, reach * 0.9 + 20), COLOR, left ** 0.7, 0, heading, SPREAD);
        const wide = Math.min(170, 46 + reach * 0.16);
        Object.assign(lens, { x: front.x + Math.cos(heading) * ran * SPEED, y: front.y + wide * 0.35, z: front.z + Math.sin(heading) * ran * SPEED, radius: wide * (1 + 0.6 * (1 - left)), bend: 0.62 * left * (0.8 + 0.2 * Math.sin(age * 55)), light: 0, fog: 0, hull: 0, arcs: 0, whirl: 0 });
        beams.bend(lens);
        return true;
    }
}
