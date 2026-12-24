import { RAMP_START } from '../../model/MasterPalette';
import { PIECE } from './members';
import type { PiecePen } from './PiecePen';
import { findFront, findHeight, findIndex, type Crane, type SitePlan } from './SitePlan';
/** Shares of the construction in which a crane is put up and folded again. */
const CRANE_UP = [0.07, 0.2] as const;
const CRANE_DOWN = [0.925, 0.99] as const;
/** One trip with a pallet. */
const TRIP = 0.105;
/** World units between the crane and what it picks up. */
const NEAR = 105;
const HOOK = RAMP_START.gold + 3;
const ROPE = RAMP_START.gun + 1;
const LOOKS = {
    allied: { mast: RAMP_START.gold + 4, base: RAMP_START.gun + 4, cab: RAMP_START.glass + 5 },
    soviet: { mast: RAMP_START.red + 4, base: RAMP_START.gun + 2, cab: RAMP_START.glass + 4 },
} as const;
export const ease = (share: number): number => {
    const t = Math.max(0, Math.min(1, share));
    return t * t * (3 - 2 * t);
};
export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
/** A light crane on the Allied sites, a tower with a jib on the Soviet ones. It carries what is set down from above, and pallets in between. */
export class SiteCrane {
    /** Where the hook is, and which part hangs on it, -1 = none. */
    readonly hook = { x: 0, z: 0, load: -1 };
    constructor(private readonly plan: SitePlan, private readonly crane: Crane, private readonly pen: PiecePen) { }
    /** It picks something up near its foot, swings it over its place and sets it down there. */
    move(share: number): void {
        const { plan: { loads, parts, falls }, crane, hook } = this;
        hook.load = -1;
        let from: number = CRANE_UP[1];
        for (const i of loads) {
            const { begin, lower, end, courses: { x, z } } = parts[i];
            if (share < begin) {
                break;
            }
            if (share < end) {
                this.reach(x, z, ease((share - begin - (lower - begin) * 0.35) / ((end - begin) * 0.5)));
                hook.load = i;
                return;
            }
            from = end;
        }
        // Between two loads it brings pallets to where the walls grow.
        const next = loads.find((i) => parts[i].begin > share), until = next === undefined ? CRANE_DOWN[0] : parts[next].begin;
        const trips = Math.max(1, Math.round((until - from) / TRIP)), trip = Math.max(0, (share - from) / Math.max(0.001, until - from)) * trips, number = Math.min(trips - 1, Math.floor(trip)), way = Math.min(1, trip - number);
        const time = from + (number + 0.5) * (until - from) / trips, busy = falls.filter(({ part }) => parts[part].role === 'wall' && parts[part].end > time && parts[part].begin < time);
        const fall = busy[number % Math.max(1, busy.length)] ?? falls[0], blocks = fall?.blocks;
        if (blocks?.length) {
            const { x, z } = blocks[Math.min(blocks.length - 1, findIndex(blocks, findFront(parts[fall.part], time)))];
            this.reach(x, z, way < 0.5 ? ease(way * 2) : ease(2 - way * 2));
        }
        else {
            this.reach(crane.x, crane.z, 0);
        }
    }
    private reach(x: number, z: number, over: number): void {
        const { plan: { box }, crane, hook } = this;
        const dx = x - crane.x, dz = z - crane.z, far = Math.hypot(dx, dz), near = Math.min(far, NEAR * crane.size);
        // It picks up beside the house: a quarter of a turn away, on the side where there is more room.
        const home = Math.atan2((box.z0 + box.z1) / 2 - crane.z, (box.x0 + box.x1) / 2 - crane.x), angle = far > 1 ? Math.atan2(dz, dx) : home;
        const turn = angle + (1 - over) * 0.9 * (Math.sin(angle - home) >= 0 ? 1 : -1), reach = mix(near, far, over);
        hook.x = crane.x + Math.cos(turn) * reach;
        hook.z = crane.z + Math.sin(turn) * reach;
    }
    show(share: number): void {
        const { plan: { side }, crane: { x, z, size, height, foot: ground }, hook, pen } = this;
        const up = ease((share - CRANE_UP[0]) / (CRANE_UP[1] - CRANE_UP[0])) * (1 - ease((share - CRANE_DOWN[0]) / (CRANE_DOWN[1] - CRANE_DOWN[0])));
        if (up <= 0.01) {
            return;
        }
        const { mast, base, cab } = LOOKS[side], foot = ground + 4, grown = Math.min(1, up * 3);
        const dx = hook.x - x, dz = hook.z - z, far = Math.max(1, Math.hypot(dx, dz)), ux = dx / far, uz = dz / far, angle = Math.atan2(-dz, dx);
        // Four legs that keep it from tipping over.
        pen.crate(PIECE.plate, base, x, foot, z, 116 * size * grown, 9 * size, 15 * size, Math.PI / 4);
        pen.crate(PIECE.plate, base, x, foot, z, 116 * size * grown, 9 * size, 15 * size, -Math.PI / 4);
        pen.crate(PIECE.block, base, x, foot + 15 * size, z, 40 * size * grown, 24 * size * grown, 40 * size * grown, angle);
        let tip: number;
        if (side === 'allied') {
            // A telescope that leans out over the house.
            const y = foot + 36 * size, high = Math.max(y + 30, y + (height - y) * up), out = far * Math.min(1, up * 1.4);
            tip = high;
            pen.crate(PIECE.block, mast, x, y, z, 46 * size * grown, 26 * size * grown, 30 * size * grown, angle);
            pen.crate(PIECE.block, cab, x + uz * 23 * size, y + 6 * size, z - ux * 23 * size, 20 * size * grown, 24 * size * grown, 16 * size * grown, angle);
            pen.crate(PIECE.block, base, x - ux * 30 * size, y, z - uz * 30 * size, 20 * size * grown, 24 * size * grown, 34 * size * grown, angle);
            for (let i = 0; i < 3; i++) {
                const a = i * 0.3, b = i === 2 ? 1 : (i + 1) * 0.3 + 0.12, thick = (21 - i * 5) * size, low = y + 8 * size;
                pen.beam(PIECE.lattice, mast - i % 2, x + ux * out * a, low + (high - y) * a, z + uz * out * a, x + ux * out * b, low + (high - y) * b, z + uz * out * b, thick, thick * 0.9);
            }
        }
        else {
            const top = tip = foot + (height - foot) * up, jib = Math.max(150 * size, far + 24 * size) * Math.max(0, up * 2 - 1), thick = 24 * size;
            pen.beam(PIECE.lattice, mast, x, foot + 20 * size, z, x, top, z, thick, thick);
            pen.crate(PIECE.block, cab, x + uz * 20 * size, top - 16 * size, z - ux * 20 * size, 22 * size * grown, 24 * size * grown, 18 * size * grown, angle);
            if (jib > 4) {
                pen.beam(PIECE.lattice, mast - 1, x - ux * jib * 0.34, top + 4, z - uz * jib * 0.34, x + ux * jib, top + 4, z + uz * jib, 18 * size, 15 * size);
                pen.crate(PIECE.block, base + 1, x - ux * jib * 0.3, top - 8 * size, z - uz * jib * 0.3, 24 * size, 30 * size, 26 * size, angle);
                pen.beam(PIECE.lattice, mast, x, top, z, x, top + 52 * size, z, 14 * size, 14 * size);
                pen.beam(PIECE.cable, ROPE, x, top + 50 * size, z, x + ux * jib * 0.86, top + 12 * size, z + uz * jib * 0.86, 3, 3);
                pen.beam(PIECE.cable, ROPE, x, top + 50 * size, z, x - ux * jib * 0.3, top + 12 * size, z - uz * jib * 0.3, 3, 3);
            }
        }
        if (up >= 0.75) {
            this.showHook(share, tip, ease((up - 0.75) * 4), angle);
        }
    }
    /** @param tip Height of the end of the jib @param down Share of the rope that has been let out */
    private showHook(share: number, tip: number, down: number, angle: number): void {
        const { plan: { parts, falls, floor }, crane, hook: { x, z, load: number }, pen } = this, { size, height } = crane;
        const load = number < 0 ? undefined : parts[number];
        // It holds a load by its top. With a pallet it stays halfway up.
        const top = load ? load.box.y1 + findHeight(load, share) : Math.max(floor + 90, height - 150 * size) - 16 * size, y = mix(tip - 26 * size, Math.min(top + 16 * size, tip - 26 * size), down);
        pen.beam(PIECE.cable, ROPE, x, tip, z, x, y, z, 3.2, 3.2);
        pen.crate(PIECE.plate, HOOK, x, y, z, 13 * size, 15 * size, 13 * size, angle);
        if (load) {
            // The ropes spread as it is put together.
            const there = ease((share - load.begin) / Math.max(0.001, load.lower - load.begin) * 1.5), wide = Math.min(110, (load.box.x1 - load.box.x0) * 0.3) * there, deep = Math.min(110, (load.box.z1 - load.box.z0) * 0.3) * there;
            for (let i = 0; i < 4; i++) {
                pen.beam(PIECE.cable, ROPE, x, y, z, x + (i & 1 ? wide : -wide), top - 6, z + (i & 2 ? deep : -deep), 2.6, 2.6);
            }
        }
        else if (Math.hypot(x - crane.x, z - crane.z) > NEAR * size * 1.05) {
            const paint = falls.find(({ part }) => parts[part].role === 'wall')?.blocks[0]?.paint ?? RAMP_START.stone + 4, low = y - 30 * size;
            pen.crate(PIECE.block, paint, x, low + 8, z, 34 * size, 18 * size, 26 * size, angle);
            pen.crate(PIECE.planks, RAMP_START.timber + 4, x, low - 4, z, 40 * size, 5, 32 * size, angle);
            pen.beam(PIECE.cable, ROPE, x, y, z, x, low + 16, z, 2.6, 2.6);
        }
    }
}
