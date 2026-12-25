import { addLean } from "@/engine/view3d/model/cloth/addLean";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import type { Showers } from "../Showers";
import { getWireImage, WIRE_LENGTH, WireCover } from "../sprites/wireSprites";
import { placeOnFigure, type Landmark } from "./Landmarks";
const TILE = 256;
/** Tiles between two masts that belong together, and how far they may be off the axis of the map. */
const DISTANCE = [2, 9] as const;
const SKEW = 1;
/** Spans in the view by quality level from Minimal to Ultra. */
const MOST = [0, 0, 4, 10, 20, 30];
/** The middle hangs lower by this share of the length, with ice even lower. */
const SAG = 0.055;
const ICE_WEIGHT = 0.5;
const DAMPING = 0.09;
/** Wind across a wire that pushes it out by 45 degrees. */
const PUSHING = 900;
/** World units that a wire jumps up and down in a gale. */
const GALLOP = 34;
/** Narrower pictures have no arms, the wire is fixed to their top. */
const ARMS = 8;
/** Snow that lies on a wire after seconds of the heaviest snowfall, and the swings per second that shake it off. */
const SNOWING_SECONDS = 25;
const SHAKING = 0.75;
const COVERED = 0.35;
/** Ice on everything outside from which wires are glazed, and from which long icicles hang there. */
const GLAZED = 0.12;
const ICICLES = 0.5;
/** Drops and pieces of ice that fall per second. */
const DROPS = 1.4;
const ICE_CHIPS = 0.4;
/** What comes down at once from one wire that is full of it, when it is shaken. */
const HANGING = 34;
/** How thick a wire is in the 3D view compared to its picture, with what clings to it. */
const GIRTH: Record<WireCover, number> = { [WireCover.None]: 0.3, [WireCover.Snow]: 0.5, [WireCover.Glaze]: 0.45, [WireCover.Ice]: 0.6 };
/** Radians per second that the front of an explosion gives a wire per second at full pressure: it is past before the wire has moved. */
const FRONT = 220;
const FALLEN_SECONDS = 9;
const FADE_SECONDS = 2;
interface Wire {
    from: Point;
    to: Point;
}
/** All wires between two masts. */
interface Span {
    readonly masts: readonly [Landmark, Landmark];
    readonly wires: readonly Wire[];
    readonly chance: number;
    /** World units, and the horizontal direction across the wires. */
    readonly length: number;
    readonly acrossX: number;
    readonly acrossZ: number;
    /** Angle to the vertical, and how fast it changes. */
    swing: number;
    pace: number;
    /** World units that the wind has bent the masts at its ends, see `addLean`. */
    readonly bent: readonly [Point, Point];
    /** 0 to 1 */
    snow: number;
    /** What fell down with its mast, and the seconds until it is gone. */
    fallen: Point[];
    fall: number;
    left: number;
}
const node: Point = { x: 0, y: 0, z: 0 };
/** Wires between the masts along a road: they sag, swing in the wind, drip, carry snow and icicles, and come down with their mast. */
export class Wires {
    private spans: Span[] = [];
    private masts: readonly Landmark[] = [];
    private time = 0;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes,
        /** Share of the swinging that is left for players who want less of it. */
        private readonly motion: number, private readonly showers?: Showers) { }
    get count(): number {
        return this.spans.length;
    }
    update(dt: number, masts: readonly Landmark[]): void {
        const { ctx: { view, quality, ground: { motion } } } = this;
        this.time += dt;
        if (masts !== this.masts) {
            this.masts = masts;
            this.connect();
        }
        if (motion.touched.length) {
            this.spans.forEach(({ masts: [from, to], wires }) => {
                const start = motion.stepAt(from.x, from.z), end = motion.stepAt(to.x, to.z);
                wires.forEach((wire) => {
                    wire.from.y += start;
                    wire.to.y += end;
                });
            });
        }
        let room = MOST[quality.tier];
        this.spans = this.spans.filter((span) => {
            const [{ x, y, z }, other] = span.masts;
            if (room > 0 && view.contains((x + other.x) / 2, y, (z + other.z) / 2, span.length / 8)) {
                room--;
                this.move(span, dt);
                span.wires.forEach((wire, i) => this.draw(span, wire, i));
                this.shed(span, dt);
            }
            span.left -= span.fallen.length ? dt : 0;
            return span.left > 0;
        });
    }
    /** Every mast with the next one along both axes of the map. */
    private connect(): void {
        const { masts, spans } = this;
        const kept = new Set<Span>();
        for (const from of masts) {
            for (const isAlongX of [true, false]) {
                const to = findNext(from, masts, isAlongX);
                const old = to && spans.find((span) => !span.fallen.length && span.masts[0] === from && span.masts[1] === to);
                const span = old ?? (to && this.create(from, to));
                if (span) {
                    kept.add(span);
                }
            }
        }
        this.spans = [...kept, ...spans.filter((span) => !kept.has(span) && (span.fallen.length || this.cut(span)))];
    }
    private create(from: Landmark, to: Landmark): Span | undefined {
        const ends = [findArms(from), findArms(to)];
        const wires = ends[0].slice(0, ends[1].length).map((point, i) => ({ from: point, to: ends[1][i] }));
        const alongX = to.x - from.x, alongZ = to.z - from.z, length = Math.hypot(alongX, alongZ);
        return !wires.length || this.isBlocked(wires[0]) ? undefined : {
            masts: [from, to], wires, chance: from.chance, length, acrossX: alongZ / length, acrossZ: -alongX / length,
            swing: 0, pace: 0, bent: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], snow: 0, fallen: [], fall: 0, left: FALLEN_SECONDS,
        };
    }
    /** A house stands in the way. */
    private isBlocked({ from, to }: Wire): boolean {
        const { ground } = this.ctx;
        return [0.2, 0.4, 0.6, 0.8].some((share) => ground.hasRoof(from.x + (to.x - from.x) * share, from.z + (to.z - from.z) * share));
    }
    /** The ends at a mast that is gone fall down. @returns False if both masts still stand */
    private cut(span: Span): boolean {
        const { ctx: { kit, signals, ground, amount }, masts } = this;
        span.wires.forEach((wire) => {
            for (const [end, mast] of [["from", span.masts[0]], ["to", span.masts[1]]] as const) {
                if (!masts.includes(mast)) {
                    const { x, y, z } = wire[end];
                    span.fallen.push(wire[end] = { x, y, z });
                    kit.burst(kit.spark, amount(5), x, y, z, 260, 200);
                    signals.clatter.emit({ x, y, z, speed: 260, material: "metal", surface: ground.surfaceAt(x, z) });
                }
            }
        });
        return span.fallen.length > 0;
    }
    private move(span: Span, dt: number): void {
        const { air, motion, ctx, ctx: { ground, models, weather: { ice, snowfall, snow } } } = this;
        const [from, to] = span.masts, [{ from: high }] = span.wires, middleX = (from.x + to.x) / 2, middleY = high.y - span.length * SAG, middleZ = (from.z + to.z) / 2;
        const wind = air.at(middleX, middleZ, undefined, middleY);
        const push = (wind.x * span.acrossX + wind.z * span.acrossZ) / PUSHING, shock = ctx.air.isShaken ? ctx.air.shockAt(middleX, middleY, middleZ) : 0;
        const target = Math.atan(push * Math.abs(push) * (1 - ICE_WEIGHT * ice)) * motion;
        for (let i = 0; i < 2; i++) {
            const mast = span.masts[i], model = models.find(mast.thing), way = span.bent[i];
            way.x = way.y = way.z = 0;
            model && addLean(model, high.y - mast.y, way);
        }
        const spring = GRAVITY / (span.length * SAG);
        span.pace = (span.pace + (target - span.swing) * spring * dt) * Math.exp(-2 * DAMPING * Math.sqrt(spring) * dt);
        span.swing += span.pace * dt;
        span.pace += Math.sign(push) * shock * FRONT * motion * dt;
        const isShaken = Math.abs(span.pace) > SHAKING;
        if (isShaken && span.snow > COVERED) {
            this.powder(span);
            span.snow = 0;
        }
        span.snow = snow > 0.1 && !isShaken ? Math.min(1, span.snow + (snowfall * dt) / SNOWING_SECONDS) : Math.max(0, span.snow - dt / 8);
        if (span.fallen.length) {
            span.fall += GRAVITY * dt;
            for (const end of span.fallen) {
                end.y = Math.max(ground.groundY(end.x, end.z) + 6, end.y - span.fall * dt);
            }
        }
    }
    private draw(span: Span, { from, to }: Wire, index: number): void {
        const { stage, types: { wire: sprite }, ctx: { view, weather: { ice } } } = this;
        const cover = ice > ICICLES ? WireCover.Ice : ice > GLAZED ? WireCover.Glaze : span.snow > COVERED ? WireCover.Snow : WireCover.None;
        const right = view.toScreenX(to.x - from.x, to.z - from.z), down = view.toScreenY(to.x - from.x, to.y - from.y, to.z - from.z);
        const pieces = Math.ceil((Math.hypot(right, down) * 1.08) / (WIRE_LENGTH - 1));
        const coverage = Math.min(1, span.left / FADE_SECONDS);
        // The 3D view has no steps of pixels: there straight thin pieces lead wherever they have to.
        const { isSolid } = viewFrame, snap = (value: number) => isSolid ? value : Math.round(value);
        let x = from.x + span.bent[0].x, y = from.y, z = from.z + span.bent[0].z, column = snap(view.toScreenX(x, z)), row = snap(view.toScreenY(x, y, z));
        for (let i = 1; i <= pieces; i++) {
            this.follow(span, from, to, i / pieces, index);
            const nextColumn = snap(view.toScreenX(node.x, node.z)), nextRow = snap(view.toScreenY(node.x, node.y, node.z));
            const across = nextColumn - column, along = nextRow - row, side = across < 0 ? -1 : 1;
            const image = isSolid ? getWireImage(1, 0, cover, i + index) : getWireImage(across, along, cover, i + index);
            const nextX = node.x, nextY = node.y, nextZ = node.z;
            node.x = (x + nextX) / 2;
            node.y = (y + nextY) / 2;
            node.z = (z + nextZ) / 2;
            stage.put(sprite, image, node, 5, isSolid ? {
                coverage, rotation: Math.atan2(along * side, across * side), length: Math.min(1, (Math.hypot(across, along) + 0.6) / (WIRE_LENGTH + 1)), squash: GIRTH[cover],
            } : { coverage });
            x = nextX;
            y = nextY;
            z = nextZ;
            column = nextColumn;
            row = nextRow;
        }
    }
    /** Where the wire is after a share of its length. */
    private follow({ swing, length, acrossX, acrossZ, chance, fallen, bent: [first, last] }: Span, from: Point, to: Point, share: number, index: number): void {
        const { time, motion, ctx: { ground, weather: { ice, gale } } } = this;
        const hang = 4 * share * (1 - share) * length * SAG * (1 + ICE_WEIGHT * ice);
        const own = swing * (1 + 0.12 * index), jump = Math.sin(share * Math.PI * 2) * Math.sin(time * 7.3 + chance * 20 + index) * GALLOP * gale * motion;
        node.x = from.x + (to.x - from.x) * share + acrossX * Math.sin(own) * hang + first.x + (last.x - first.x) * share;
        node.z = from.z + (to.z - from.z) * share + acrossZ * Math.sin(own) * hang + first.z + (last.z - first.z) * share;
        node.y = from.y + (to.y - from.y) * share - Math.cos(own) * hang + jump;
        if (fallen.length) {
            node.y = Math.max(node.y, ground.groundY(node.x, node.z) + 6);
        }
    }
    private shed(span: Span, dt: number): void {
        const { showers } = this, { x, y, z } = span.wires[0].from;
        for (let i = showers?.isStirred ? showers.shed(span, x, y, z, dt, HANGING * span.wires.length) : 0; i > 0; i--) {
            const wire = this.ctx.random.pick(span.wires);
            this.follow(span, wire.from, wire.to, this.ctx.random.range(0.05, 0.95), 0);
            showers!.fall(node);
        }
        const { types, ctx: { random, particles, quality, weather: { wetness, rain, ice, gale, heat } } } = this;
        const density = quality.weatherDensity * span.wires.length * dt;
        const drops = wetness > 0.06 ? wetness * (1 - ice) * (1 - 0.6 * rain) * DROPS : 0;
        const isDrop = random.chance(drops * density);
        if (isDrop || random.chance(Math.max(0, ice - GLAZED) * (0.2 + gale + heat) * ICE_CHIPS * density)) {
            const wire = random.pick(span.wires);
            this.follow(span, wire.from, wire.to, random.range(0.1, 0.9), 0);
            particles.spawn(isDrop ? types.drip : types.iceShard, node.x, node.y - 8, node.z, 0, 0, 0);
        }
    }
    private powder(span: Span): void {
        const { types, ctx: { random, kit, amount } } = this;
        for (const { from, to } of span.wires) {
            for (let i = amount(4); i > 0; i--) {
                this.follow(span, from, to, random.range(0.1, 0.9), 0);
                kit.burst(types.powder, 1, node.x, node.y, node.z, 40, 0);
            }
        }
    }
}
function findNext(from: Landmark, masts: readonly Landmark[], isAlongX: boolean): Landmark | undefined {
    let next: Landmark | undefined, nearest = DISTANCE[1] * TILE + 1;
    for (const mast of masts) {
        const along = isAlongX ? mast.x - from.x : mast.z - from.z, side = isAlongX ? mast.z - from.z : mast.x - from.x;
        if (along >= DISTANCE[0] * TILE && along < nearest && Math.abs(side) <= SKEW * TILE) {
            nearest = along;
            next = mast;
        }
    }
    return next;
}
/** Where wires are fixed to a mast, from the left to the right of the screen. */
function findArms(mast: Landmark): Point[] {
    const { figure } = mast;
    if (!figure) {
        return [];
    }
    const { outline, centerY } = figure;
    const top = outline.highest();
    const arms = [outline.left + 1, outline.right - 1].map((x) => ({ x, y: outline.topAt(x) }));
    const areHigh = outline.width >= ARMS && arms.every(({ y }) => y < (top.y + centerY) / 2);
    return (areHigh ? arms : [top]).map(({ x, y }) => placeOnFigure(mast, figure, x, y, { x: 0, y: 0, z: 0 }));
}
