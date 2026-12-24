import { OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import type { FlagDesign } from './Flag';
/** Width of a flag in heights. */
const LONG = 1.6;
const stripe = (count: number, at: number): number => Math.min(count - 1, Math.floor(at * count));
/** Is a place inside a five-pointed star that stands upright? Distances in heights of the flag. */
function inStar(dx: number, dy: number, radius: number): boolean {
    const away = Math.hypot(dx, dy), sector = (Math.PI * 2) / 5;
    if (away > radius) {
        return false;
    }
    const turn = Math.abs(((((Math.atan2(dx, -dy) + sector / 2) % sector) + sector) % sector) - sector / 2);
    // The edge between a tip and the next inner corner.
    return away * (Math.sin(turn + Math.PI / 10) / Math.sin(Math.PI / 10)) < radius || away < radius * 0.38;
}
const french: FlagDesign = { colors: ['#1c3c98', '#f1ecdf', '#d8292c'], at: (along) => stripe(3, along) };
const german: FlagDesign = { colors: ['#1d1a1f', '#cf2020', '#f2b91d'], at: (_along, down) => stripe(3, down) };
const american: FlagDesign = {
    colors: ['#c22334', '#f4efe4', '#24336f'],
    at(along, down, grain = 0) {
        if (along < 0.42 && down < 7 / 13) {
            if (grain > 0.028) {
                // Too small for the real pattern: every star is one pixel.
                const x = Math.floor((along * LONG) / grain), y = Math.floor(down / grain);
                return y % 2 === 1 && (x + ((y >> 1) & 1)) % 2 === 1 ? 1 : 2;
            }
            const row = stripe(9, down / (7 / 13)), column = stripe(11, along / 0.42);
            const dx = (along / 0.42 - (column + 0.5) / 11) * 0.42 * LONG, dy = down - ((row + 0.5) / 9) * (7 / 13);
            return (row + column) % 2 === 0 && Math.hypot(dx, dy) < 0.021 ? 1 : 2;
        }
        return stripe(13, down) % 2;
    },
};
const british: FlagDesign = {
    colors: ['#1c2f6e', '#f2eee2', '#cb1f2c'],
    at(along, down) {
        const x = (along - 0.5) * LONG, y = down - 0.5;
        if (Math.abs(x) < 0.1 || Math.abs(y) < 0.1) {
            return 2;
        }
        if (Math.abs(x) < 0.168 || Math.abs(y) < 0.168) {
            return 1;
        }
        // Distance to the diagonal of this quarter; its red part lies on one side of the middle.
        const away = (Math.abs(y) - Math.abs(x) / LONG) * (LONG / Math.hypot(LONG, 1)), side = Math.sign(x) * Math.sign(y);
        return Math.abs(away) > 0.1 ? 0 : away * side < 0 && away * side > -0.066 ? 2 : 1;
    },
};
const russian: FlagDesign = {
    colors: ['#c4161c', '#ffd23c'],
    at(along, down) {
        const x = along * LONG - 0.34, y = down - 0.36, a = Math.hypot(x + 0.01, y - 0.01);
        if (inStar(x, y + 0.23, 0.075) && !inStar(x, y + 0.23, 0.036)) {
            return 1;
        }
        const sickle = a < 0.165 && Math.hypot(x + 0.045, y + 0.035) > 0.135 && x - y > -0.15 || Math.abs(x + y) < 0.026 && x < -0.06 && x > -0.17;
        const hammer = Math.abs(x - y) < 0.026 && x > -0.09 && x < 0.15 || Math.abs(x + y + 0.15) < 0.04 && Math.abs(x - y) < 0.085;
        return sickle || hammer ? 1 : 0;
    },
};
const cuban: FlagDesign = {
    colors: ['#1f3f9a', '#f3efe6', '#cc2130'],
    at(along, down) {
        const x = along * LONG;
        if (x < 0.866 * (1 - Math.abs(down - 0.5) * 2)) {
            return inStar(x - 0.29, down - 0.5, 0.17) ? 1 : 2;
        }
        return stripe(5, down) % 2;
    },
};
const libyan: FlagDesign = { colors: ['#23883d', '#1d7634'], at: (along, down) => (Math.min(along * LONG, (1 - along) * LONG, down, 1 - down) < 0.05 ? 1 : 0) };
const iraqi: FlagDesign = {
    colors: ['#c8202c', '#f2ede0', '#1b191d', '#1f7d3c'],
    at(along, down) {
        const row = stripe(3, down), x = along * LONG - LONG / 2;
        return row === 1 && [-0.42, 0, 0.42].some((at) => inStar(x - at, down - 0.51, 0.13)) ? 3 : row;
    },
};
const korean: FlagDesign = {
    colors: ['#f4f1ea', '#d32839', '#1f4596', '#26242b'],
    at(along, down) {
        const x = (along - 0.5) * LONG, y = down - 0.5, away = Math.hypot(x, y);
        if (away < 0.27) {
            // Two halves that flow into each other along the diagonal.
            const u = x * 0.832 + y * 0.555, v = y * 0.832 - x * 0.555;
            const red = Math.hypot(u + 0.135, v) < 0.135 || (v < 0 && Math.hypot(u - 0.135, v) >= 0.135);
            return red ? 1 : 2;
        }
        for (const [sx, sy, broken] of [[-1, -1, [0, 0, 0]], [1, 1, [1, 1, 1]], [1, -1, [1, 0, 1]], [-1, 1, [0, 1, 0]]] as const) {
            const cx = x - sx * 0.53, cy = y - sy * 0.31, u = cx * sx * 0.86 + cy * sy * 0.51, v = cy * sy * 0.86 - cx * sx * 0.51, bar = Math.round(u / 0.075);
            if (Math.abs(bar) <= 1 && Math.abs(u - bar * 0.075) < 0.026 && Math.abs(v) < 0.13 && !(broken[bar + 1] && Math.abs(v) < 0.016)) {
                return 3;
            }
        }
        return 0;
    },
};
/** An eye, for those who only watch. */
const observing: FlagDesign = {
    colors: ['#1d3a66', '#e6eef2', '#4f9fdc', '#101427', '#142a4e'],
    at(along, down) {
        const x = (along - 0.5) * LONG, y = down - 0.5, away = Math.hypot(x, y), lid = 0.29 * (1 - (x / 0.62) ** 2);
        if (Math.abs(y) > lid) {
            return Math.abs(y) < lid + 0.09 ? 4 : 0;
        }
        return away < 0.085 ? 3 : away < 0.2 ? 2 : 1;
    },
};
const flags = new Map<string, FlagDesign>()
    .set('Americans', american)
    .set('Alliance', korean)
    .set('French', french)
    .set('Germans', german)
    .set('British', british)
    .set('Africans', libyan)
    .set('Arabs', iraqi)
    .set('Confederation', cuban)
    .set('Russians', russian)
    .set(OBS_COUNTRY_NAME, observing);
/** Undefined for countries that a mod adds. */
export const flagOf = (countryName: string): FlagDesign | undefined => flags.get(countryName);
