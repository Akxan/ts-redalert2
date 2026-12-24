import type { Point } from "../energy/ScreenLine";
import { hash, strokeArc, strokeArcs } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
import { getGlowColor, getSparkColor } from "./HotSpot";
const PALE = 0xe6f1ff;
const SPECTRUM = [0xff7a66, 0xffc24a, 0xf4f08a, 0x78f09a, 0x6cc0ff, 0xb98cff];
/** Radius of a coil at its foot, below its ball, and of that ball, in world units. */
const FOOT = 62;
const NECK = 34;
const BALL = 44;
/**
 * A coil gathers its charge: arcs climb up its rings, more and more of them, and the air around its ball begins to glow.
 * @param foot, tip Middle of its foot and of its ball @param progress 0..1
 */
export function chargeCoil(beams: Beams, foot: Point, tip: Point, progress: number, color: number, salt: number): void {
    const { strokes, beat, detail } = beams;
    if (!strokes) {
        return;
    }
    const glow = getSparkColor(color), height = Math.max(60, tip.y - foot.y), reach = Math.min(1, progress * 1.3), tremble = 0.75 + 0.25 * hash(beat, salt);
    strokeArcs(strokes, foot.x, foot.y, foot.z, height, FOOT, NECK, Math.max(0, reach - 0.55), reach, 1 + Math.floor((2 + 5 * progress) * detail), beat, salt, glow, 0.55 + 0.5 * progress, 1.8, 40);
    strokes.add(tip.x, tip.y, tip.z, tip.x, tip.y, tip.z, progress > 0.35 ? 10 * progress : 0, 90 + 190 * progress, glow, (0.35 + 1.05 * progress * progress) * tremble);
    if (progress > 0.4) {
        crownBall(beams, tip, (progress - 0.4) / 0.6, glow, salt);
    }
    beams.lamp(tip.x, tip.y - 30, tip.z, 420 + 420 * progress, glow, (0.2 + 0.75 * progress) * tremble);
}
/** Arcs that leap off the ball of a coil into the air. @param power 0..1 */
export function crownBall({ strokes, beat, detail }: Beams, { x, y, z }: Point, power: number, glow: number, salt: number): void {
    if (!strokes) {
        return;
    }
    strokeArcs(strokes, x, y - BALL, z, BALL * 2, BALL * 0.8, BALL * 0.8, 0, 1, Math.max(1, Math.round((1 + 3 * power) * detail)), beat, salt + 5, glow, 0.5 + 0.5 * power, 1.6, 34);
    for (let i = 0; i < Math.ceil(2.4 * power * detail); i++) {
        const seed = beat * 7 + i * 13 + salt, angle = hash(seed) * Math.PI * 2, up = hash(seed, 1) * 1.5 - 0.5, far = BALL + (50 + 90 * power) * hash(seed, 2);
        strokeArc(strokes, x + Math.cos(angle) * BALL * 0.7, y + up * BALL * 0.7, z + Math.sin(angle) * BALL * 0.7, x + Math.cos(angle) * far, y + up * far, z + Math.sin(angle) * far, 18, seed, glow, 0.35 + 0.5 * power, 1.3, 30);
    }
}
/** What is left of a charge runs down a coil, or up when somebody feeds it. */
export class Drain implements BeamAct {
    private age = 0;
    constructor(private readonly foot: Point, private readonly tip: Point, private readonly color: number, private readonly seconds: number, private readonly climbs: boolean) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { foot, tip, color, seconds, climbs, age } = this;
        if (age < seconds) {
            drainCoil(beams, foot, tip, age / seconds, climbs, color, Math.round(foot.x));
        }
        return age < seconds;
    }
}
function drainCoil(beams: Beams, foot: Point, tip: Point, progress: number, climbs: boolean, color: number, salt: number): void {
    const { strokes, beat, detail } = beams, glow = getSparkColor(color), height = Math.max(60, tip.y - foot.y), at = climbs ? progress : 1 - progress;
    if (strokes) {
        strokeArcs(strokes, foot.x, foot.y, foot.z, height, FOOT, NECK, Math.max(0, at - 0.3), Math.min(1, at + 0.12), Math.max(1, Math.round((1 - progress) * 4 * detail)), beat, salt, glow, 0.9 * (1 - progress), 1.6, 38);
        beams.lamp(foot.x, foot.y + height * at, foot.z, 330, glow, 0.5 * (1 - progress));
    }
}
/** A crystal draws in light of all colours from the sky and gets white with it. @param progress 0..1 */
export function chargeCrystal(beams: Beams, { x, y, z }: Point, progress: number, color: number, salt: number): void {
    const { strokes, beat, detail } = beams;
    if (!strokes) {
        return;
    }
    const glow = getGlowColor(color), rays = Math.ceil(13 * detail);
    for (let i = 0; i < rays; i++) {
        // Each ray falls in again and again, faster at the end.
        const fall = (progress * 3.6 + hash(i, salt)) % 1, angle = (i + hash(i, 1) * 0.7) / rays * Math.PI * 2 + progress * 1.2, up = 0.1 + 0.85 * hash(i, 2), flat = Math.sqrt(1 - up * up);
        const outer = (330 - 90 * progress) * (1 - fall * fall), inner = Math.max(14, outer - 40 - 90 * fall), dx = Math.cos(angle) * flat, dz = Math.sin(angle) * flat, power = (0.25 + 0.75 * fall) * Math.min(1, (1 - fall) * 6) * (0.5 + 0.5 * progress);
        strokes.add(x + dx * outer, y + up * outer, z + dz * outer, x + dx * inner, y + up * inner, z + dz * inner, 0, 22, i % 3 ? PALE : SPECTRUM[i % SPECTRUM.length], power * 0.25, power);
    }
    const tremble = 0.86 + 0.14 * hash(beat, salt);
    strokes.add(x, y, z, x, y, z, 5 + 11 * progress, 80 + 220 * progress, glow, (0.3 + 0.9 * progress * progress) * tremble);
    beams.lamp(x, y - 40, z, 380 + 420 * progress, glow, (0.15 + 0.7 * progress) * tremble);
}
