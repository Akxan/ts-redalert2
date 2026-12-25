import { mix } from '../geo';
import type { MapCamera, Projected } from '../MapCamera';
import { nations, type NationSide } from '../nations';
import type { Box, MapFlag, MapPoint, Place, Point } from '../WorldMap';
import { ink, type PixelSheet } from './PixelSheet';
const AMBER = 'f5b548';
const GOLD = ink('#ffdc93'), LEAD = ink(`#${AMBER}`), LEAD_SHADOW = ink('#060b1a', 0.55), DASH_SHADOW = ink('#060b1a', 0.4), HEART = ink('#fff6df');
const READY = ink('#e2a13e'), NOT_READY = ink('#7f90ae');
const POINT_EDGE = ink('#0a1226'), OWN_POINT = ink('#9fb4d4'), OFFICIAL_POINT = ink('#ffd98a'), OFFICIAL_GLOW = ink('#d99a36');
const POLE = ink('#eef3fa'), FLAG_EDGE = ink('#0a1226'), FLAG_SHADOW = ink('#040814', 0.6), SHEEN = ink('#ffffff', 0.4), FOLD = ink('#0a1226', 0.22), HEM = ink('#0a1226', 0.25);
const SIDES: Record<NationSide, number> = { allied: ink('#4a8fe0'), soviet: ink('#d8422f'), neutral: ink('#9fb4d4') };
/** Radius of the ring in map pixels, and how far its echo runs. */
const RING = 7, ECHO = 9;
/** Echoes in a second, and the part of the time in which one is seen. */
const BEAT = 0.8, SEEN = 0.7;
/** The echo fades in so many shades. */
const ECHOES = Array.from({ length: 16 }, (_, i) => ink(`#${AMBER}`, SEEN * (i + 1) / 16));
/** Height of an arc between two flags, in parts of the way. */
const BOW = 0.16;
/** So long after its start the ring's line has grown. */
export const LEAD_MS = 260;
/** Everything that marks a place on the map: points, flags with their arcs, the ring and the line that leads to it. */
export class Marks {
    place?: Place;
    from?: Point | Box;
    points: readonly MapPoint[] = [];
    private list: readonly MapFlag[] = [];
    /** From north to south: whoever stands further south stands in front. */
    private ordered: readonly MapFlag[] = [];
    /** Page pixels per map pixel, and the height of a line of words in page pixels. */
    unit = 2;
    line = 16;
    private readonly here: Projected = { x: 0, y: 0, nearness: 1 };
    private readonly home: Projected = { x: 0, y: 0, nearness: 1 };
    /** Does anything of it move while the camera rests? */
    get isAlive(): boolean {
        return !!this.place || this.list.some(({ isReady }, i) => i > 0 && isReady);
    }
    get flags(): readonly MapFlag[] {
        return this.list;
    }
    set flags(list: readonly MapFlag[]) {
        this.list = list;
        this.ordered = [...list].sort((a, b) => b.lat - a.lat);
    }
    /**
     * Points at the right of the list and above the foot of the page.
     * @param free The part of the picture that is not covered
     */
    paintPoints(sheet: PixelSheet, camera: MapCamera, free: Box, bottom: number): void {
        const { here } = this, left = free.x - 8, top = Math.max(0, free.y - 40);
        for (const { lon, lat, isOfficial } of this.points) {
            const { x, y } = camera.project(lon, lat, 0, here);
            if (x <= left || y <= top || x >= sheet.width - 3 || y >= bottom) {
                continue;
            }
            sheet.dot(x - 1, y - 1, POINT_EDGE, 3, 3);
            if (isOfficial) {
                sheet.dot(x - 1, y, OFFICIAL_GLOW, 3);
                sheet.dot(x, y - 1, OFFICIAL_GLOW, 1, 3);
            }
            sheet.dot(x, y, isOfficial ? OFFICIAL_POINT : OWN_POINT);
        }
    }
    paintFlags(sheet: PixelSheet, camera: MapCamera): void {
        const { list, home, here } = this;
        if (!list.length) {
            return;
        }
        camera.project(list[0].lon, list[0].lat, 0, home);
        for (let i = 1; i < list.length; i++) {
            const { lon, lat, isReady } = list[i];
            if (isReady === undefined) {
                continue;
            }
            camera.project(lon, lat, 0, here);
            const bow = this.bow(), color = isReady ? READY : NOT_READY;
            let run = 0, lastX = home.x, lastY = home.y;
            for (let piece = 1; piece <= 20; piece++) {
                const part = piece / 20, x = mix(home.x, here.x, part), y = mix(home.y, here.y, part) - Math.sin(part * Math.PI) * bow;
                sheet.line(lastX, lastY, x, y, (a, b) => (isReady || run++ % 4 < 2) && sheet.dot(a, b, color));
                lastX = x;
                lastY = y;
            }
        }
        for (const { lon, lat, colour, nation } of this.ordered) {
            const { x, y } = camera.project(lon, lat, 0, here);
            paintFlag(sheet, x, y, readColor(colour) ?? SIDES[nations[nation].side]);
        }
    }
    /** Points of light run from the first flag to everybody who is ready. */
    paintRunners(sheet: PixelSheet, camera: MapCamera, time: number): void {
        const { list, home, here } = this;
        if (list.length < 2) {
            return;
        }
        camera.project(list[0].lon, list[0].lat, 0, home);
        for (let i = 1; i < list.length; i++) {
            const { lon, lat, isReady } = list[i];
            if (isReady) {
                camera.project(lon, lat, 0, here);
                const part = (time * 0.32 + (i - 1) * 0.27) % 1;
                sheet.dot(mix(home.x, here.x, part) - 1, mix(home.y, here.y, part) - Math.sin(part * Math.PI) * this.bow() - 1, HEART, 3, 3);
            }
        }
    }
    /** @param grown 0..1, how much of the golden line is there already */
    paintLead(sheet: PixelSheet, camera: MapCamera, grown: number): void {
        const { place, from } = this;
        if (!place || !from) {
            return;
        }
        const target = camera.project(place.lon, place.lat, 0, this.here);
        'width' in from ? this.leadToPicture(sheet, target, from) : this.leadFromWord(sheet, target, from, grown);
    }
    paintRing(sheet: PixelSheet, camera: MapCamera, time: number): void {
        const { place } = this;
        if (!place) {
            return;
        }
        const { x, y } = camera.project(place.lon, place.lat, 0, this.here), beat = time * BEAT % 1;
        paintCircle(sheet, x, y, RING, GOLD);
        if (beat < SEEN) {
            paintCircle(sheet, x, y, RING + beat * ECHO, ECHOES[Math.min(15, Math.floor((SEEN - beat) / SEEN * 16))]);
        }
        sheet.dot(x - 1, y - 1, HEART, 3, 3);
    }
    /** Along the word's line first, then slanting to the ring. */
    private leadFromWord(sheet: PixelSheet, target: Projected, from: Point, grown: number): void {
        const startX = from.x / this.unit, startY = from.y / this.unit, drop = target.y - startY, slope = Math.abs(drop);
        const bendX = Math.max(startX + 8, target.x - slope - 9), length = (target.x - startX) * grown;
        let run = 0;
        const draw = (x: number, y: number): void => {
            if (run++ < length) {
                sheet.dot(x, y + 1, LEAD_SHADOW);
                sheet.dot(x, y, LEAD);
            }
        };
        sheet.line(startX, startY, bendX, startY, draw);
        if (slope > 9) {
            // It ends at the edge of the ring.
            sheet.line(bendX, startY, target.x - (target.x - bendX) * 9 / (slope + 9), target.y - Math.sign(drop) * RING, draw);
        }
        sheet.dot(startX - 2, startY - 1, GOLD, 3, 3);
    }
    /** Straight down to the picture, or beside it first down and then across. */
    private leadToPicture(sheet: PixelSheet, target: Projected, from: Box): void {
        const { unit, line } = this, isAside = target.x * unit < from.x - 12, endY = Math.round((isAside ? from.y + line * 2.5 : from.y) / unit) - 3;
        let run = 0;
        const draw = (x: number, y: number): void => sheet.dot(x, y, run++ % 3 < 2 ? LEAD : DASH_SHADOW);
        if (endY > target.y + 9) {
            sheet.line(target.x, target.y + 8, target.x, endY, draw);
        }
        else if (isAside && endY < target.y - 9) {
            sheet.line(target.x, target.y - 8, target.x, endY, draw);
        }
        if (isAside) {
            sheet.line(Math.round(target.x) + 1, endY, from.x / unit - 2, endY, draw);
        }
    }
    private bow(): number {
        return Math.hypot(this.here.x - this.home.x, this.here.y - this.home.y) * BOW;
    }
}
/** Four arcs with gaps between them, seen a little from the side. */
function paintCircle(sheet: PixelSheet, x: number, y: number, radius: number, color: number): void {
    for (let i = 0; i < 40; i++) {
        if (i % 10 >= 2) {
            const angle = i / 40 * Math.PI * 2 + 0.3;
            sheet.dot(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.8, color);
        }
    }
}
/** The foot of its pole stands on the place. */
function paintFlag(sheet: PixelSheet, atX: number, atY: number, color: number): void {
    const x = Math.round(atX), y = Math.round(atY);
    sheet.dot(x - 1, y, FLAG_SHADOW, 4);
    sheet.dot(x - 1, y - 15, FLAG_EDGE, 3, 15);
    sheet.dot(x + 1, y - 15, FLAG_EDGE, 12, 8);
    sheet.dot(x, y - 14, POLE, 1, 14);
    sheet.dot(x + 1, y - 14, color, 10, 6);
    sheet.dot(x + 1, y - 14, SHEEN, 10);
    sheet.dot(x + 4, y - 13, FOLD, 2, 5);
    sheet.dot(x + 9, y - 14, HEM, 2, 6);
}
function readColor(color: string | undefined): number | undefined {
    return color && /^#[\da-f]{6}$/i.test(color) ? ink(color) : undefined;
}
