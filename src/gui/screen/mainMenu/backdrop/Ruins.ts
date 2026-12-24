import { Bitmap } from "./Bitmap";
import { BAYER8, CLEAR, EARTH, INK, OLIVE, RED, SMOKE, STEEL } from "./Palette";
import type { Random } from "./Random";
import type { Fixture, Scenery } from "./Skyline";
import type { Stage } from "./Stage";
interface Wall {
    readonly body: number;
    readonly lit: number;
    readonly shade: number;
    readonly brick: number;
    readonly mortar: number;
}
const WALLS: readonly Wall[] = [
    { body: SMOKE + 3, lit: SMOKE + 5, shade: SMOKE + 2, brick: RED + 1, mortar: EARTH + 1 },
    { body: EARTH + 2, lit: EARTH + 4, shade: EARTH + 1, brick: RED + 1, mortar: SMOKE + 2 },
    { body: STEEL, lit: STEEL + 2, shade: INK + 4, brick: EARTH + 1, mortar: SMOKE + 2 },
    { body: SMOKE + 4, lit: SMOKE + 6, shade: SMOKE + 3, brick: EARTH + 2, mortar: SMOKE + 2 },
];
const DEEP = INK + 1;
const FLOOR = 15;
interface Plot {
    readonly out: Bitmap;
    /** Bitmap row of the ground. */
    readonly base: number;
    readonly random: Random;
    readonly light: number;
    add(kind: Fixture["kind"], x: number, y: number, size: number): void;
}
/**
 * One bombed-out house. `open` says on which side it has collapsed, so that the broken edge
 * always steps down towards the middle of the picture. The army on that side may fly its flag there.
 */
function paintHouse(plot: Plot, x: number, width: number, floors: number, open: 1 | -1, flag: boolean): void {
    const { out, base, random, light } = plot;
    const wall = random.pick(WALLS);
    const full = floors * FLOOR + 4;
    const tops = new Int16Array(width);
    const fall = random.range(0.35, 0.62);
    let column = 0;
    while (column < width) {
        const run = random.int(2, 7);
        const fromOpen = open > 0 ? 1 - column / width : column / width;
        const loss = Math.max(0, 1 - fromOpen / fall);
        const drop = Math.round(full * 0.72 * loss ** 1.5 + random.next() * (4 + 10 * loss));
        for (let i = 0; i < run && column < width; i++, column++) {
            tops[column] = base - full + drop + (random.chance(0.25) ? 1 : 0);
        }
    }
    for (let i = 0; i < width; i++) {
        for (let y = tops[i]; y < base; y++) {
            const depth = (y - (base - full)) / full;
            const edge = light > 0 ? i > width - 4 : i < 3;
            const dither = BAYER8[((y & 7) << 3) | ((x + i) & 7)] / 64;
            out.set(x + i, y, edge ? wall.lit : dither < depth * 0.42 - 0.08 ? wall.shade : wall.body);
        }
    }
    paintBareBrick(plot, x, width, tops, wall);
    // Cornices between the floors stick out where the wall is gone.
    for (let floor = 1; floor <= floors; floor++) {
        const y = base - floor * FLOOR - 1;
        for (let i = 0; i < width; i++) {
            if (y >= tops[i]) {
                out.set(x + i, y, wall.lit);
                out.set(x + i, y + 1, wall.shade);
            }
        }
        const edge = open > 0 ? width - 1 : 0;
        if (y - 3 >= tops[edge]) {
            const reach = random.int(3, 9);
            for (let i = 1; i <= reach; i++) {
                out.set(x + edge + i * open, y + (i > reach - 2 ? 1 : 0), wall.lit);
                if (i < reach - 1) {
                    out.set(x + edge + i * open, y + 1, wall.shade);
                }
            }
            const tip = x + edge + reach * open;
            out.line(tip, y + 1, tip + random.int(1, 4) * open, y + random.int(-3, 5), EARTH + 1);
        }
    }
    paintWindows(plot, x, width, floors, tops, wall);
    for (let i = 0; i < width; i++) {
        out.set(x + i, tops[i], wall.lit);
        if (random.chance(0.12)) {
            out.line(x + i, tops[i], x + i + random.int(-3, 3), tops[i] - random.int(3, 8), EARTH + 1);
        }
    }
    if (random.chance(0.7)) {
        const at = open > 0 ? random.int(3, width >> 1) : random.int(width >> 1, width - 4);
        plot.add("smoke", x + at, tops[at] - 1, 4);
    }
    if (flag) {
        const at = open > 0 ? random.int(2, 6) : random.int(width - 7, width - 3);
        plot.add("flag", x + at, tops[at], open > 0 ? 0 : 1);
    }
    paintRubble(plot, x - 8, width + 16, 5 + floors * 2, open);
}
function paintBareBrick({ out, random }: Plot, x: number, width: number, tops: Int16Array, wall: Wall): void {
    const base = tops.reduce((max, top) => Math.max(max, top), 0);
    for (let patch = random.int(2, 4); patch > 0; patch--) {
        const cx = random.int(2, width - 3);
        const cy = random.int(tops[cx] + 6, base + 30);
        const rx = random.int(4, 9);
        const ry = random.int(3, 7);
        for (let y = -ry; y <= ry; y++) {
            for (let i = -rx; i <= rx; i++) {
                const column = cx + i;
                if (column < 1 || column >= width - 1 || cy + y <= tops[column] || (i / rx) ** 2 + (y / ry) ** 2 > 0.7 + random.next() * 0.4) {
                    continue;
                }
                const mortar = (cy + y) % 3 === 0 || (column + ((cy + y) % 6 < 3 ? 0 : 2)) % 5 === 0;
                out.tint(x + column, cy + y, mortar ? wall.mortar : wall.brick);
            }
        }
    }
    for (let i = random.int(10, 22); i > 0; i--) {
        const column = random.int(1, width - 2);
        out.tint(x + column, random.int(tops[column] + 2, base + 40), wall.shade);
    }
}
function paintWindows({ out, base, random, light, add }: Plot, x: number, width: number, floors: number, tops: Int16Array, wall: Wall): void {
    const pitch = random.pick([10, 11, 12]);
    const pane = pitch - random.pick([4, 5]);
    const count = Math.floor((width - 4) / pitch);
    const start = Math.floor((width - count * pitch + (pitch - pane)) / 2);
    for (let floor = 0; floor < floors; floor++) {
        const y = base - floor * FLOOR - 11;
        for (let i = 0; i < count; i++) {
            const left = start + i * pitch;
            if (tops[left] > y - 2 && tops[Math.min(width - 1, left + pane)] > y - 2) {
                continue;
            }
            const roofless = floor > 0 && y - Math.min(tops[left], tops[left + pane - 1]) < 26 && random.chance(0.8);
            const burning = !roofless && floor > 0 && random.chance(0.07);
            for (let wy = 0; wy < 8; wy++) {
                for (let wx = 0; wx < pane; wx++) {
                    if (y + wy > tops[left + wx]) {
                        out.set(x + left + wx, y + wy, roofless ? CLEAR : DEEP);
                    }
                }
            }
            if (!roofless) {
                // A sliver of the inner wall catches the light.
                const inner = light > 0 ? left : left + pane - 1;
                for (let wy = 1; wy < 8; wy++) {
                    out.tint(x + inner, y + wy, wall.shade);
                }
                if (random.chance(0.4)) {
                    out.line(x + left, y, x + left + pane - 1, y + 7, SMOKE + 2);
                }
            }
            for (let wx = -1; wx <= pane; wx++) {
                if (y + 8 > tops[Math.max(0, Math.min(width - 1, left + wx))]) {
                    out.tint(x + left + wx, y + 8, wall.lit);
                }
            }
            if (burning) {
                add("fire", x + left + (pane >> 1), y + 7, pane);
                for (let soot = 1; soot < 7; soot++) {
                    for (let wx = 0; wx < pane; wx++) {
                        if (random.next() * 7 > soot) {
                            out.tint(x + left + wx, y - soot, SMOKE + 1);
                        }
                    }
                }
            }
        }
    }
}
function paintRubble({ out, base, random, light }: Plot, x: number, width: number, height: number, open: number): void {
    const tones = [SMOKE + 2, SMOKE + 3, EARTH + 1, STEEL, SMOKE + 4];
    for (let i = 0; i < width * 1.1; i++) {
        const at = random.next();
        const peak = open > 0 ? 0.72 : 0.28;
        const envelope = at < peak ? at / peak : (1 - at) / (1 - peak);
        const w = random.int(2, 6);
        const h = random.int(1, 4);
        const bx = Math.round(x + at * width);
        const by = Math.round(base - random.next() * height * envelope);
        const tone = random.pick(tones);
        out.rect(bx, by, w, h + 2, tone);
        out.rect(bx, by, w, 1, SMOKE + 5);
        out.set(light > 0 ? bx : bx + w - 1, by + 1, SMOKE + 1);
    }
    out.rect(0, base, out.width, 3, SMOKE + 1);
}
function paintLowWall({ out, base, random, light }: Plot, x: number, width: number): void {
    const wall = random.pick(WALLS);
    let height = random.int(8, 20);
    for (let i = 0; i < width; i++) {
        if (random.chance(0.4)) {
            height = Math.max(3, Math.min(24, height + random.int(-5, 4)));
        }
        for (let y = base - height; y < base; y++) {
            const mortar = y % 3 === 0 || (i + (y % 6 < 3 ? 0 : 2)) % 5 === 0;
            out.set(x + i, y, y === base - height ? wall.lit : mortar ? wall.shade : wall.body);
        }
    }
    out.rect(light > 0 ? x + width - 1 : x, base - 3, 1, 3, wall.lit);
}
function paintPole({ out, base, light }: Plot, x: number, height: number, lean: number): void {
    const tip = x + lean;
    out.line(x, base, tip, base - height, EARTH, 2);
    out.line(x + (light > 0 ? 1 : 0), base, tip + (light > 0 ? 1 : 0), base - height, EARTH + 2);
    out.rect(tip - 7, base - height + 4, 16, 1, EARTH + 1);
    out.rect(tip - 7, base - height + 2, 1, 2, STEEL).rect(tip + 8, base - height + 2, 1, 2, STEEL);
    out.rect(tip - 5, base - height + 9, 12, 1, EARTH + 1);
}
function paintWire(out: Bitmap, x0: number, y0: number, x1: number, y1: number, sag: number): void {
    for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / (x1 - x0);
        out.set(x, Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag), INK + 3);
    }
}
function paintLamp({ out, base, add }: Plot, x: number, side: number): void {
    out.rect(x, base - 34, 1, 34, INK + 3).rect(x - 1, base - 4, 3, 4, INK + 3);
    out.line(x, base - 34, x + side * 6, base - 37, INK + 3);
    out.rect(x + side * 6 - 1, base - 37, 4, 2, STEEL);
    add("lamp", x + side * 6 + 1, base - 35, 1);
}
/** Ruined street between the city and the battlefield, tallest at the edges, open where the sky shines. */
export function paintRuins(stage: Stage, random: Random, light: number, discX: number): Scenery {
    const { factor, ground } = stage.ruins;
    const margin = stage.margin(factor);
    const height = Math.round(stage.height * 0.5);
    const out = new Bitmap(stage.width + margin * 2, height + 3);
    const fixtures: Fixture[] = [];
    const top = ground - height;
    const plot: Plot = {
        out, base: height, random, light,
        add: (kind, x, y, size) => {
            fixtures.push({ kind, x: x - margin, y: y + top, size, phase: random.next() });
        },
    };
    const at = (x: number): number => Math.round(x + margin);
    const heavy: 1 | -1 = discX > stage.width / 2 ? -1 : 1;
    // Wires first: everything else stands in front of them.
    const poles = [random.int(66, 92), random.int(150, 176), random.int(236, 262)];
    const poleHeights = poles.map(() => random.int(44, 56));
    const leans = poles.map(() => random.int(-5, 5));
    for (let i = 0; i + 1 < poles.length; i++) {
        const y0 = height - poleHeights[i] + 2;
        const y1 = height - poleHeights[i + 1] + 2;
        if (random.chance(0.75)) {
            paintWire(out, at(poles[i]) + leans[i] + 8, y0, at(poles[i + 1]) + leans[i + 1] - 7, y1, random.int(7, 12));
            paintWire(out, at(poles[i]) + leans[i] - 7, y0, at(poles[i + 1]) + leans[i + 1] + 8, y1, random.int(10, 15));
        }
        else {
            out.line(at(poles[i]) + leans[i] + 8, y0, at(poles[i]) + leans[i] + 15, height - 4, INK + 3);
        }
    }
    const big = heavy < 0 ? -margin - 6 : stage.width + margin + 6;
    const small = heavy < 0 ? stage.width + margin + 6 : -margin - 6;
    const row = (edge: number, inward: 1 | -1, plan: readonly (readonly [number, number])[]): void => {
        let x = edge;
        const houses = plan.map(([width, floors]) => {
            const left = inward > 0 ? x : x - width;
            x += (width + random.int(2, 7)) * inward;
            return { left, width, floors };
        });
        const flag = random.chance(0.7) ? random.int(0, 1) : -1;
        for (let i = houses.length - 1; i >= 0; i--) {
            paintHouse(plot, at(houses[i].left), houses[i].width, houses[i].floors, inward, i === flag);
        }
    };
    row(big, heavy < 0 ? 1 : -1, [[random.int(50, 60), random.int(7, 8)], [random.int(36, 46), random.int(5, 6)], [random.int(24, 34), random.int(2, 4)]]);
    row(small, heavy < 0 ? -1 : 1, [[random.int(46, 56), random.int(5, 6)], [random.int(28, 38), random.int(3, 4)]]);
    poles.forEach((x, i) => paintPole(plot, at(x), poleHeights[i], leans[i]));
    for (let i = random.int(2, 3); i > 0; i--) {
        paintLowWall(plot, at(random.int(110, stage.width - 120)), random.int(14, 32));
    }
    paintLamp(plot, at(random.int(120, 200)), random.sign());
    paintHedgehogs(plot, at(random.int(110, 210)));
    return { bitmap: out, top, left: -margin, fixtures };
}
function paintHedgehogs({ out, base, random }: Plot, x: number): void {
    for (let i = 0; i < 3; i++) {
        const cx = x + i * 13 + random.int(-2, 2);
        out.line(cx - 4, base, cx + 4, base - 8, STEEL).line(cx + 4, base, cx - 4, base - 8, INK + 3).line(cx - 5, base - 3, cx + 5, base - 5, OLIVE + 2);
    }
}
