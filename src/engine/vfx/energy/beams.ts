import type { BeamColors } from "./beamColors";
import { MAX_BOLT_POINTS, MAX_CHANNEL_STEPS, type BoltShape } from "./BoltShape";
import type { PixelStrokes } from "./PixelStrokes";
import { ScreenLine, type Point } from "./ScreenLine";
/** Beams start and end inside things, so they are drawn this many pixels in front of them. */
export const BEAM_NEARER = 26;
/** Repeatable noise, 0 to 1. */
export function hash(index: number, salt: number = 0): number {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
}
const line = new ScreenLine();
/** One stroke along `line` between two of its places. */
function strokeAlong(strokes: PixelStrokes, from: number, to: number, width: number, color: number, coverage: number,
    side0: number = 0, side1: number = side0, endWidth: number = width): void {
    const { x, y, z } = line.at(from, side0);
    line.at(to, side1);
    strokes.add(x, y, z, line.x, line.y, line.z, width, color, coverage, BEAM_NEARER, endWidth);
}
function strokeDot(strokes: PixelStrokes, t: number, side: number, width: number, color: number, coverage: number = 1): void {
    const { x, y, z } = line.at(t, side);
    strokes.add(x, y, z, x, y, z, width, color, coverage, BEAM_NEARER + 2);
}
/** Highest number of strokes that `strokeBolt()` adds. */
export const MAX_BOLT_STROKES = 2 * MAX_BOLT_POINTS + MAX_CHANNEL_STEPS;
/**
 * @param width Pixels of the white core
 * @param coverage Below 1 it breaks into pixels
 */
export function strokeBolt(strokes: PixelStrokes, shape: BoltShape, colors: BeamColors, width: number,
    coverage: number = 1, nearer: number = BEAM_NEARER): void {
    strokeChannels(strokes, shape, width + 4, 3, colors.dark, coverage * 0.5, nearer);
    strokeChannels(strokes, shape, width + 2, 0, colors.bright, coverage, nearer);
    strokeChannels(strokes, shape, 0, 1, width > 1 ? colors.light : colors.bright, coverage, nearer);
    strokeChannels(strokes, shape, width, 0, colors.core, coverage, nearer);
}
/** Strokes the main channel and everything else in two widths, 0 leaves them out. */
function strokeChannels(strokes: PixelStrokes, { points, branches, branchCount }: BoltShape, mainWidth: number, sideWidth: number,
    color: number, coverage: number, nearer: number): void {
    for (let b = 0; b < branchCount; b++) {
        const { start, count, level } = branches[b];
        const width = b === 0 ? mainWidth : sideWidth;
        const steps = width ? count - 1 : 0;
        // Forks die away towards their tip.
        const loss = level === 0 ? 0 : 0.6;
        for (let step = 0; step < steps; step++) {
            const i = (start + step) * 3;
            strokes.add(points[i], points[i + 1], points[i + 2], points[i + 3], points[i + 4], points[i + 5], width, color,
                coverage * (1 - loss * (step / steps)), nearer, width, coverage * (1 - loss * ((step + 1) / steps)));
        }
    }
}
const LASER_PIECES = 10;
/**
 * Straight and thin. It goes out in steps, first where it comes from.
 * @param power 1 = a single tower or tank, up to 4 when others feed it
 */
export function strokeLaser(strokes: PixelStrokes, from: Point, to: Point, colors: BeamColors, power: number, progress: number): void {
    line.set(from, to);
    const width = Math.round(power);
    // How far each piece has cooled down: 0 = white hot, 4 = gone.
    const front = progress * 1.75;
    for (let layer = 0; layer < 3; layer++) {
        for (let piece = 0; piece < LASER_PIECES; piece++) {
            const middle = (piece + 0.5) / LASER_PIECES;
            const age = Math.floor(Math.max(0, front - middle * 0.75) * 4);
            const start = piece / LASER_PIECES;
            const end = (piece + 1) / LASER_PIECES;
            if (layer === 0 && age < 3) {
                strokeAlong(strokes, start, end, width + (age === 0 ? 4 : 2), colors.dark, age === 2 ? 0.35 : 0.55);
            }
            else if (layer === 1 && age < 3) {
                strokeAlong(strokes, start, end, age === 0 ? width + 2 : Math.max(1, width), age === 2 ? colors.dark : colors.bright, 1);
            }
            else if (layer === 2 && age < 4) {
                strokeAlong(strokes, start, end, age < 2 ? Math.max(1, width - age) : 1,
                    age === 0 ? colors.core : age === 1 ? colors.light : colors.bright, age === 3 ? 0.4 : 1);
            }
        }
    }
    strokeGlints(strokes, colors, progress, width);
}
/** Dust that lights up while it drifts through the beam. */
function strokeGlints(strokes: PixelStrokes, colors: BeamColors, progress: number, width: number): void {
    const count = Math.min(18, Math.ceil(line.length / 22));
    const seed = Math.round(line.length * 7);
    for (let i = 0; i < count; i++) {
        const born = hash(i, seed) * 0.8;
        const age = (progress - born) / 0.3;
        if (age >= 0 && age < 1) {
            const side = (hash(i, seed + 1) - 0.5) * (width + 7) + age * 3;
            strokeDot(strokes, hash(i, seed + 2), side, 1, age < 0.5 ? colors.core : colors.light);
        }
    }
}
/** Pixels between two lumps of the ray, and how often per second it jumps to another shape. */
const LUMP = 29;
const SPUTTER = 22;
const MAX_RAY_PIECES = 42;
const MAX_SPITS = 24;
/** Pixels before its end within which the ray runs out into a point, so that whoever is hit is seen. */
const POINT = 26;
/** Forks that grasp around him, each of three strokes. */
const FORKS = 4;
/** Highest number of strokes that `strokeRadiation()` adds: edge, thorns, stream, core, two threads, what it spits out, and the forks. */
export const MAX_RAY_STROKES = 6 * MAX_RAY_PIECES + MAX_SPITS + 3 * FORKS;
/** Share of its time after which the ray tears. */
const TEARING = 0.55;
/**
 * A ray of radiation is no clean line, it spits: a black edge with thorns, in it a stream full of lumps that tears and
 * closes again, a core that is nearly white, two threads that whip around it, and splashes to all sides.
 */
export function strokeRadiation(strokes: PixelStrokes, from: Point, to: Point, colors: BeamColors, seconds: number, progress: number): void {
    line.set(from, to);
    const { length } = line, pieces = Math.min(MAX_RAY_PIECES, Math.max(3, Math.round(length / 6)));
    const beat = Math.floor(seconds * SPUTTER), time = beat / SPUTTER;
    // Now and then it nearly fails.
    const force = hash(beat, 31) < 0.17 ? 0.35 : 1, torn = Math.max(0, progress - TEARING) / (1 - TEARING);
    const hold = (t: number) => Math.min(1, t * 9, (1 - t) * 9);
    const jump = (i: number) => hold(i / pieces) * ((hash(i, beat) - 0.5) * 4.4 + Math.sin(i * 0.8 + time * 15) * 1.3);
    // It tears where it comes from first, and then everywhere.
    const isGone = (i: number) => torn > 0.18 + 0.5 * (i / pieces) + 0.32 * hash(i, 77);
    // Its shreds are thin and run out into points, as the whole ray does where it hits.
    const slim = (i: number) => Math.min(1, 0.12 + (1 - i / pieces) * length / POINT);
    const thick = (i: number, joint: number, width: number) => isGone(i + joint) ? 1 : Math.max(1, width * (1 - 0.7 * torn) * slim(joint > 0 ? i + 1 : i));
    const swell = (i: number) => 0.5 + 0.5 * Math.sin((i / pieces) * (length / LUMP) * Math.PI * 2 - time * 34 + hash(i, 5) * 1.4);
    for (let i = 0; i < pieces; i++) {
        if (isGone(i)) {
            continue;
        }
        const t0 = i / pieces, t1 = (i + 1) / pieces, side0 = jump(i), side1 = jump(i + 1), thorn = hash(i, beat + 50);
        const width = 4 + Math.round((swell(i) * 4 + thorn * 2) * (0.6 + 0.4 * force));
        strokeAlong(strokes, t0, t1, thick(i, -1, width), colors.dark, 1, side0, side1, thick(i, 1, width));
        if (thorn > 0.84) {
            const side = hash(i, beat + 51) < 0.5 ? -1 : 1;
            strokeAlong(strokes, t0, Math.min(1, t1 + 5 / length), 3, colors.dark, 1, side0, side0 + side * (6 + 5 * hash(i, beat + 52)), 1);
        }
    }
    for (let i = 0; i < pieces; i++) {
        if (!isGone(i) && hash(i, beat + 9) > 0.08 + 0.3 * torn) {
            const lump = swell(i) * force, width = 2 + Math.round(lump * 3);
            strokeAlong(strokes, i / pieces, (i + 1) / pieces, thick(i, -1, width), lump > 0.55 ? colors.light : colors.bright, 1, jump(i), jump(i + 1), thick(i, 1, width));
        }
    }
    for (let i = 0; i < pieces && torn < 0.5; i++) {
        if (!isGone(i) && hash(i, beat + 70) > 0.22) {
            strokeAlong(strokes, i / pieces, (i + 1) / pieces, swell(i) * force * slim(i) > 0.5 ? 2 : 1, colors.core, 1, jump(i), jump(i + 1));
        }
    }
    for (let i = 0; i < FORKS && torn < 0.6 && length > POINT; i++) {
        // Each of them jumps at another time.
        const turn = (beat + (i & 1)) >> 1, sign = i & 1 ? -1 : 1, wild = (n: number) => hash(i * 7 + n, turn + 90);
        if (wild(0) > 0.7) {
            continue;
        }
        let at = 1 - (7 + 10 * wild(1)) / length, side = sign * 0.8;
        for (let k = 0; k < 3; k++) {
            const next = at + (2 + 4 * wild(2 + k)) / length, aside = sign * (k === 0 ? 1.5 + 3 * wild(5) : k === 1 ? 2.5 + 5.5 * wild(6) : 0.4 + 3.2 * wild(7));
            strokeAlong(strokes, at, next, 1, k === 0 ? colors.core : k === 1 ? colors.light : colors.bright, k === 2 ? 0.7 : 1, side, aside);
            at = next;
            side = aside;
        }
    }
    for (const sign of [-1, 1]) {
        const whip = (i: number) => sign * hold(i / pieces) * Math.sin(i * 0.62 + time * 27 + sign) * (4 + 5 * hash(i >> 2, beat + 20 + sign));
        for (let i = 0; i < pieces && torn < 0.7; i++) {
            strokeAlong(strokes, i / pieces, (i + 1) / pieces, 1, sign < 0 ? colors.dark : colors.light, sign < 0 ? 1 : 0.8, whip(i), whip(i + 1));
        }
    }
    const spits = Math.min(MAX_SPITS, Math.ceil(length / 13));
    for (let i = 0; i < spits; i++) {
        const age = (seconds * (2.2 + 1.6 * hash(i, 3)) + hash(i, 4)) % 1, way = (hash(i, 5) < 0.5 ? -1 : 1) * (3 + 17 * hash(i, 6) * age), at = hash(i, 7);
        if (!isGone(Math.floor(at * pieces))) {
            strokeAlong(strokes, at, Math.min(1, at + 3 / length), age < 0.4 ? 2 : 1, age < 0.35 ? colors.core : age < 0.7 ? colors.light : colors.bright, 1, way, way * 1.25, 1);
        }
    }
}
/** Two waves that cross each other: bright where they meet, dark in between. */
export function strokeChrono(strokes: PixelStrokes, from: Point, to: Point, colors: BeamColors, seconds: number, progress: number): void {
    line.set(from, to);
    const pieces = Math.min(56, Math.max(2, Math.round(line.length / 4)));
    const time = Math.floor(seconds * 20) / 20;
    const fade = progress < 0.7 ? 1 : progress < 0.85 ? 0.6 : 0.3;
    const amplitude = Math.min(5, 2 + progress * 6);
    const wave = (t: number, sign: number) => sign * amplitude * Math.min(1, t * 6, (1 - t) * 6) *
        Math.sin((t * line.length) / 9 - sign * time * 14);
    strokeAlong(strokes, 0, 1, 11, colors.dark, 0.3 * fade);
    for (const sign of [-1, 1]) {
        for (let piece = 0; piece < pieces; piece++) {
            const t0 = piece / pieces;
            const t1 = (piece + 1) / pieces;
            strokeAlong(strokes, t0, t1, 1, sign < 0 ? colors.bright : colors.light, fade, wave(t0, sign), wave(t1, sign));
        }
    }
    for (let piece = 0; piece <= pieces; piece++) {
        const t = piece / pieces;
        if (Math.abs(wave(t, 1) - wave(t, -1)) < 1.6) {
            strokeDot(strokes, t, wave(t, 1), 3, colors.core, fade);
        }
    }
}
