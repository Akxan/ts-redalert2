import { Bitmap } from "./Bitmap";
import { AMBER, BAYER8, CLEAR, INK, RED, SMOKE, STEEL } from "./Palette";
import type { Random } from "./Random";
import type { Stage } from "./Stage";
/** Something small in the scenery that moves or glows. Coordinates are world columns and screen rows. */
export interface Fixture {
    readonly kind: "beacon" | "window" | "fire" | "smoke" | "steam" | "lamp" | "flag";
    readonly x: number;
    readonly y: number;
    /** Pixels, or the army of a flag. */
    readonly size: number;
    readonly phase: number;
}
export interface Scenery {
    readonly bitmap: Bitmap;
    /** Screen row of the first bitmap row. */
    readonly top: number;
    /** World column of the first bitmap column. */
    readonly left: number;
    readonly fixtures: Fixture[];
}
const BODY = STEEL;
const LIT = STEEL + 1;
const DARK = INK + 4;
const HILL = STEEL + 1;
interface Site {
    readonly out: Bitmap;
    readonly base: number;
    readonly random: Random;
    /** -1 light comes from the left, 1 from the right */
    readonly light: number;
    add(kind: Fixture["kind"], x: number, y: number, size?: number): void;
}
/** Draws a landmark whose foot is centred on x. */
type Landmark = (site: Site, x: number) => void;
const mast: Landmark = ({ out, base, add }, x) => {
    const top = base - 74;
    for (let y = top + 10; y < base; y++) {
        const half = Math.round(((y - top) / 74) * 6);
        out.set(x - half, y, DARK);
        out.set(x + half, y, DARK);
        if ((y - top) % 8 === 0) {
            out.line(x - half, y, x + half, y, DARK);
            out.line(x - half, y, x + half + 1, y + 8, BODY);
        }
    }
    out.rect(x, top, 1, 12, DARK);
    out.rect(x - 3, top + 14, 7, 1, DARK).rect(x - 2, top + 22, 5, 1, DARK);
    add("beacon", x, top - 1);
    add("beacon", x, top + 30);
};
const coolingTowers: Landmark = ({ out, base, light, add }, x) => {
    [[-17, 40, 13], [14, 46, 15]].forEach(([dx, height, radius]) => {
        for (let row = 0; row < height; row++) {
            const t = row / height;
            const half = Math.round(radius * (0.66 + 0.5 * (t - 0.32) ** 2 * (t > 0.32 ? 1.5 : 1.1)));
            const y = base - height + row;
            for (let column = -half; column <= half; column++) {
                const shade = (column / half) * light;
                out.set(x + dx + column, y, shade > 0.55 ? LIT : shade < -0.35 ? DARK : BODY);
            }
        }
        out.rect(x + dx - Math.round(radius * 0.7), base - height, Math.round(radius * 1.4), 1, DARK);
        add("steam", x + dx, base - height - 2, 5);
    });
};
const brokenBridge: Landmark = ({ out, base, light, random }, x) => {
    const deck = base - 15;
    const pylons = [x - 27, x + 27];
    pylons.forEach((px) => {
        out.rect(px - 2, base - 52, 2, 52, DARK).rect(px + 1, base - 52, 2, 52, light > 0 ? LIT : BODY);
        for (const y of [base - 50, base - 38, base - 26]) {
            out.rect(px - 2, y, 5, 2, BODY);
        }
    });
    const cable = (from: number, to: number, y0: number, y1: number, sag: number): void => {
        for (let cx = from; cx <= to; cx++) {
            const t = (cx - from) / (to - from);
            const y = Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag);
            out.set(cx, y, BODY);
            if ((cx - from) % 4 === 0 && y < deck) {
                out.line(cx, y, cx, deck, BODY);
            }
        }
    };
    cable(x - 62, x - 27, deck - 1, base - 51, 7);
    cable(x + 27, x + 62, base - 51, deck - 1, 7);
    cable(x - 27, x - 7, base - 51, deck - 10, 5);
    out.line(x - 7, deck - 10, x - 5, deck + 6, BODY);
    out.rect(x - 64, deck, 57, 3, DARK).rect(x + 12, deck, 54, 3, DARK);
    // The middle has dropped into the river.
    out.line(x - 8, deck + 1, x + 2, base + 2, DARK, 3);
    for (let i = 0; i < 5; i++) {
        out.line(x + 12 - i, deck + 1 + (i >> 1), x + 9 - random.int(0, 3), deck + 5 + random.int(0, 4), BODY);
    }
};
const ferrisWheel: Landmark = ({ out, base, light, random }, x) => {
    const radius = 21;
    const cy = base - radius - 7;
    for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const b = ((i + 1) / 24) * Math.PI * 2;
        out.line(x + Math.cos(a) * radius, cy + Math.sin(a) * radius, x + Math.cos(b) * radius, cy + Math.sin(b) * radius, DARK);
        if (i % 2 === 0) {
            out.line(x, cy, x + Math.cos(a) * radius, cy + Math.sin(a) * radius, BODY);
            if (!random.chance(0.35)) {
                const gx = Math.round(x + Math.cos(a) * (radius + 1));
                const gy = Math.round(cy + Math.sin(a) * (radius + 1));
                out.rect(gx - 1, gy, 3, 3, DARK).set(gx + (light > 0 ? 1 : -1), gy, LIT);
            }
        }
    }
    out.line(x, cy, x - 11, base, DARK, 2).line(x, cy, x + 11, base, DARK, 2);
};
const domes: Landmark = ({ out, base, light }, x) => {
    const tower = (cx: number, height: number, radius: number): void => {
        const top = base - height;
        out.rect(cx - radius + 1, top, radius * 2 - 1, height, BODY);
        out.rect(light > 0 ? cx + radius - 2 : cx - radius + 1, top, 2, height, LIT);
        out.rect(cx - radius, top, radius * 2 + 1, 2, DARK);
        for (let row = 0; row <= radius * 2; row++) {
            const t = row / (radius * 2);
            const half = Math.round(radius * 1.15 * Math.sin(Math.min(1, t * 1.25 + 0.02) * Math.PI * 0.62));
            for (let column = -half; column <= half; column++) {
                out.set(cx + column, top - radius * 2 + row, column * light > half * 0.3 ? LIT : DARK);
            }
        }
        out.rect(cx, top - radius * 2 - 7, 1, 7, DARK).rect(cx - 1, top - radius * 2 - 5, 3, 1, DARK);
    };
    tower(x - 16, 17, 4);
    tower(x + 16, 19, 4);
    out.rect(x - 20, base - 13, 41, 13, BODY);
    tower(x, 27, 7);
    for (let i = -17; i <= 17; i += 5) {
        out.rect(x + i, base - 9, 2, 5, DARK);
    }
};
const cranes: Landmark = ({ out, base, add }, x) => {
    [[-12, 58, 1], [15, 46, -1]].forEach(([dx, height, side]) => {
        const cx = x + dx;
        const top = base - height;
        for (let y = top; y < base; y++) {
            out.set(cx - 1, y, DARK);
            out.set(cx + 1, y, BODY);
            if (y % 3 === 0) {
                out.set(cx, y, DARK);
            }
        }
        out.rect(cx + (side > 0 ? -9 : -26), top + 5, 36, 2, DARK);
        out.line(cx, top - 4, cx + side * 24, top + 5, BODY).line(cx, top - 4, cx - side * 8, top + 5, BODY);
        out.rect(cx - side * 9 - 1, top + 6, 4, 4, DARK);
        out.rect(cx + side * 17, top + 7, 1, side > 0 ? 17 : 11, BODY);
        add("beacon", cx, top - 5);
    });
};
const factory: Landmark = ({ out, base, light, add }, x) => {
    out.rect(x - 26, base - 14, 52, 14, BODY);
    for (let i = 0; i < 5; i++) {
        out.polygon([x - 26 + i * 8, base - 14, x - 18 + i * 8, base - 14, x - 18 + i * 8, base - 20], i % 2 ? DARK : BODY);
    }
    [[17, 46], [10, 38], [24, 30]].forEach(([dx, height]) => {
        out.rect(x + dx - 2, base - height, 4, height, DARK).rect(x + dx + (light > 0 ? 1 : -2), base - height, 1, height, LIT);
        out.rect(x + dx - 2, base - height + 4, 4, 2, BODY);
        add("smoke", x + dx, base - height - 1, 3);
    });
    for (let i = 0; i < 9; i++) {
        out.rect(x - 24 + i * 4, base - 8, 2, 3, DARK);
        if (i % 3 === 1) {
            add("window", x - 24 + i * 4, base - 8, 2);
        }
    }
};
const bittenTower: Landmark = ({ out, base, light, random, add }, x) => {
    const height = 78;
    const width = 20;
    const left = x - width / 2;
    for (let column = 0; column < width; column++) {
        const bite = Math.max(0, 14 - Math.abs(column - (light > 0 ? 3 : 16)) * 1.6) + random.int(0, 2);
        for (let y = base - height + Math.round(bite); y < base; y++) {
            const edge = light > 0 ? column > width - 5 : column < 4;
            const pane = (y - base) % 4 !== 0 && column % 4 !== 3;
            out.set(left + column, y, edge ? LIT : pane && random.chance(0.55) ? DARK : BODY);
        }
    }
    // A hole blown through the upper third.
    for (let y = -7; y <= 7; y++) {
        for (let column = -6; column <= 6; column++) {
            if (Math.hypot(column, y * 1.1) < 5.2 + random.next() * 1.6) {
                out.set(x + column + 2, base - 48 + y, Math.abs(y) % 4 === 3 ? DARK : CLEAR);
            }
        }
    }
    add("smoke", x + 1, base - 46, 4);
    add("fire", x, base - 43, 5);
    for (let i = 0; i < 4; i++) {
        add("window", left + 1 + random.int(0, 3) * 4, base - 6 - random.int(0, 7) * 4, 2);
    }
};
const waterTower: Landmark = ({ out, base, light }, x) => {
    const top = base - 40;
    out.line(x - 7, top + 12, x - 10, base, DARK).line(x + 7, top + 12, x + 10, base, DARK);
    out.line(x - 7, top + 14, x + 9, base - 6, BODY).line(x + 7, top + 14, x - 9, base - 6, BODY);
    out.rect(x - 8, top, 17, 13, BODY).rect(light > 0 ? x + 5 : x - 8, top, 4, 13, LIT);
    out.polygon([x - 9, top, x + 10, top, x, top - 6], DARK);
};
const LANDMARKS: readonly Landmark[] = [
    mast, coolingTowers, brokenBridge, ferrisWheel, domes, cranes, factory, bittenTower, waterTower,
];
function paintRidge(out: Bitmap, base: number, random: Random, height: number, color: number): void {
    const a = random.range(0, 6);
    const b = random.range(0, 6);
    for (let x = 0; x < out.width; x++) {
        const rise = 0.5 + 0.3 * Math.sin(x * 0.017 + a) + 0.2 * Math.sin(x * 0.043 + b) + 0.06 * Math.sin(x * 0.19 + a);
        const top = Math.round(base - height * rise);
        for (let y = top; y < base; y++) {
            out.set(x, y, color);
        }
    }
}
function paintBlock(site: Site, x: number, width: number, height: number): void {
    const { out, base, random, light } = site;
    const slope = random.pick([0, 0, 1, -1]);
    const broken = random.chance(0.45);
    for (let column = 0; column < width; column++) {
        const jag = broken ? random.int(0, 4) + (slope > 0 ? column >> 1 : slope < 0 ? (width - column) >> 1 : 0) : 0;
        for (let y = base - height + jag; y < base; y++) {
            const edge = light > 0 ? column >= width - 2 : column < 2;
            const window = (y - base) % 5 < -2 && column % 4 === 1 + (light > 0 ? 0 : 1);
            out.set(x + column, y, window && !edge ? DARK : edge ? LIT : BODY);
        }
    }
    if (!broken && random.chance(0.4)) {
        out.rect(x + random.int(2, width - 3), base - height - random.int(4, 9), 1, 10, DARK);
    }
    if (random.chance(0.5)) {
        site.add("window", x + 1 + 4 * random.int(0, Math.max(0, (width >> 2) - 1)), base - height + 9 + random.int(0, 2) * 5, 1);
    }
}
/** The burning city on the horizon. It dips below the sun or moon so that the light keeps an open view. */
export function paintSkyline(stage: Stage, random: Random, light: number, discX: number): Scenery {
    const margin = stage.margin(stage.city.factor);
    const width = stage.width + margin * 2;
    const height = 112;
    const top = stage.city.ground - height;
    const out = new Bitmap(width, height + 12);
    const fixtures: Fixture[] = [];
    const site: Site = {
        out, base: height, random, light,
        add: (kind, x, y, size = 1) => {
            fixtures.push({ kind, x: x - margin, y: y + top, size, phase: random.next() });
        },
    };
    paintRidge(out, height, random, 34, HILL);
    out.each((x, y, color) => (BAYER8[((y & 7) << 3) | (x & 7)] < 20 ? SMOKE + 5 : color));
    // Houses, low in front of the light and higher towards the edges.
    for (let x = -4; x < width; ) {
        const span = random.int(9, 19);
        const middle = x + span / 2 - margin;
        const open = Math.min(1, Math.abs(middle - discX) / 85);
        paintBlock(site, x, span, Math.round(7 + open * 15 + random.next() * (8 + open * 14)));
        x += span + random.int(-2, 3);
    }
    const slots = [0.14, 0.4, 0.64, 0.88].map((at) => margin + at * stage.width + random.int(-9, 9));
    const pool = LANDMARKS.slice();
    slots.forEach((x) => {
        const near = Math.abs(x - margin - discX) < 34;
        const index = random.int(0, pool.length - 1);
        const [landmark] = pool.splice(index, 1);
        if (!near || landmark === mast || landmark === brokenBridge || landmark === ferrisWheel) {
            landmark(site, Math.round(x));
        }
    });
    out.rect(0, height, width, 12, BODY);
    return { bitmap: out, top, left: -margin, fixtures };
}
export const BEACON_COLORS = [RED + 4, RED + 2] as const;
export const WINDOW_COLORS = [AMBER + 3, AMBER + 2, AMBER + 1] as const;
