import { mix } from '../geo';
import type { MapCamera, Projected } from '../MapCamera';
import { ink, type PixelSheet } from './PixelSheet';
import { createRoutes, fronts, SPACING, type Route } from './routes';
/** Light, middle and dark of both sides. */
const INKS = { allied: [ink('#8fc4ff'), ink('#3f7fd0')], soviet: [ink('#ff9d86'), ink('#d8422f')] } as const;
const WAYS = { allied: ink('#78b0f0', 0.42), soviet: ink('#f07860', 0.42) } as const;
const TRENCH = ink('#fff1cf'), RED = ink('#e2412c'), BLUE = ink('#4f9bf0');
const HULL = ink('#0a1226'), BRIDGE = ink('#dfe9f5'), FAR_WAKE = ink('#bedcf0', 0.35), WAKE = ink('#d2e8f8', 0.6), SHADOW = ink('#040816', 0.45);
const TRAILS = [0.44, 0.32, 0.2, 0.08].map((alpha) => ink('#ebf0fa', alpha));
const FLASH = ink('#fff3c4'), FIRE = ink('#ff9c34');
/** Between two points of a way, in degrees. */
const STRIDE = 1.2;
/** Such a step in the picture goes round the back of the world. */
const JUMP = 90;
/** Beyond the edges, but its line may still come into the picture. */
const MARGIN = 60;
/** Guns fire so often in a second, at up to so many places. */
const SALVOS = 5, GUNS = 6;
/** The war on the map: fronts, convoys and planes. It has no meaning for the game, it only shows that something is going on. */
export class War {
    private readonly routes = createRoutes();
    private readonly here: Projected = { x: 0, y: 0, nearness: 1 };
    private readonly there: Projected = { x: 0, y: 0, nearness: 1 };
    private seed = 1;
    advance(seconds: number): void {
        for (const route of this.routes) {
            route.advance(seconds);
        }
    }
    /** What only changes with the camera: the ways of the ships and the fronts. */
    paintGround(sheet: PixelSheet, camera: MapCamera): void {
        for (const route of this.routes) {
            if (route.ships) {
                this.paintWay(sheet, camera, route);
            }
        }
        for (const front of fronts) {
            this.paintFront(sheet, camera, front);
        }
    }
    /** @param cover 0..16, for what is not at the end of its way */
    paint(sheet: PixelSheet, camera: MapCamera, time: number, cover: number): void {
        for (const route of this.routes) {
            route.ships ? this.paintConvoy(sheet, camera, route, cover) : this.paintPlane(sheet, camera, route, cover);
        }
        sheet.cover = cover;
        this.paintGuns(sheet, camera, time);
    }
    private isNear({ x, y }: Projected, camera: MapCamera): boolean {
        return x > -MARGIN && y > -MARGIN && x < camera.width + MARGIN && y < camera.height + MARGIN;
    }
    private paintWay(sheet: PixelSheet, camera: MapCamera, route: Route): void {
        const { here } = this, color = WAYS[route.party];
        let run = 0, lastX = NaN, lastY = NaN;
        const dash = (x: number, y: number): void => {
            if (run++ % 6 < 2) {
                sheet.dot(x, y, color);
            }
        };
        for (let way = 0; way <= route.length; way += STRIDE) {
            const { lon, lat } = route.placeAt(way), { x, y } = camera.project(lon, lat, 0, here);
            if (Math.abs(x - lastX) < JUMP && this.isNear(here, camera)) {
                sheet.line(lastX, lastY, x, y, dash);
            }
            lastX = x;
            lastY = y;
        }
    }
    private paintFront(sheet: PixelSheet, camera: MapCamera, front: (typeof fronts)[number]): void {
        const { here } = this;
        let run = 0, lastX = NaN, lastY = NaN, sideX = 0, sideY = 0;
        const dig = (x: number, y: number): void => {
            sheet.dot(x, y, TRENCH);
            sheet.dot(x + sideX * 1.4, y + sideY * 1.4, RED);
            sheet.dot(x - sideX * 1.4, y - sideY * 1.4, BLUE);
            // A tooth now and then, as on the maps of the staff.
            if (run++ % 7 === 3) {
                sheet.dot(x + sideX * 2.6, y + sideY * 2.6, RED);
                sheet.dot(x - sideX * 2.6, y - sideY * 2.6, BLUE);
            }
        };
        for (let i = 1; i < front.length; i++) {
            for (let part = 0; part <= 1; part += 0.25) {
                const { x, y } = camera.project(mix(front[i - 1][0], front[i][0], part), mix(front[i - 1][1], front[i][1], part), 0, here);
                if (Math.abs(x - lastX) < JUMP && this.isNear(here, camera)) {
                    const length = Math.hypot(x - lastX, y - lastY) || 1;
                    sideX = (y - lastY) / length;
                    sideY = (lastX - x) / length;
                    sheet.line(lastX, lastY, x, y, dig);
                }
                lastX = x;
                lastY = y;
            }
        }
    }
    private paintConvoy(sheet: PixelSheet, camera: MapCamera, route: Route, cover: number): void {
        const { here, there } = this, [light, body] = INKS[route.party];
        for (let i = 0; i < route.ships; i++) {
            const way = route.at - i * SPACING;
            sheet.cover = Math.round(cover * route.clarityAt(way));
            if (!sheet.cover) {
                continue;
            }
            const next = route.placeAt(way + 0.6);
            camera.project(next.lon, next.lat, 0, there);
            // Every second one a little aside.
            const { lon, lat } = route.placeAt(way);
            camera.project(lon, lat + (i % 2 ? 0.7 : 0), 0, here);
            if (here.x < sheet.left + 8 || here.x > sheet.width + 9 || here.y > sheet.bottom - 2) {
                continue;
            }
            const x = Math.round(here.x), y = Math.round(here.y), bow = there.x >= here.x ? 1 : -1;
            sheet.dot(x - bow * 7, y + 1, FAR_WAKE, 3);
            sheet.dot(x - bow * 4, y + 1, WAKE, 3);
            sheet.dot(x - 2, y, HULL, 6, 2);
            sheet.dot(x - 2, y - 1, body, 5);
            sheet.dot(x - 1, y - 2, BRIDGE, 2);
            sheet.dot(x + bow * 2, y - 1, light);
        }
    }
    private paintPlane(sheet: PixelSheet, camera: MapCamera, route: Route, cover: number): void {
        const way = Math.min(route.at, route.length), lift = 9 * Math.sin(way / route.length * Math.PI) + 5, { here, there } = this;
        sheet.cover = route.at > route.length ? 0 : Math.round(cover * route.clarityAt(way));
        if (!sheet.cover) {
            return;
        }
        const before = route.placeAt(Math.max(0, way - 0.8));
        camera.project(before.lon, before.lat, lift, there);
        const now = route.placeAt(way);
        camera.project(now.lon, now.lat, lift, here);
        const { x, y } = here, turnX = x - there.x, turnY = y - there.y;
        camera.project(now.lon, now.lat, 0, there);
        if (x < sheet.left || x > sheet.width + 9 || there.y > sheet.bottom - 4) {
            return;
        }
        paintWings(sheet, there.x + 2, there.y + 2, turnX, turnY, SHADOW, SHADOW);
        for (let i = 0; i < TRAILS.length; i++) {
            const { lon, lat } = route.placeAt(Math.max(0, way - (i * 2 + 1) * 0.7));
            camera.project(lon, lat, lift, there);
            sheet.dot(there.x, there.y, TRAILS[i]);
        }
        const [light, body] = INKS[route.party];
        paintWings(sheet, x, y, turnX, turnY, light, body);
    }
    private paintGuns(sheet: PixelSheet, camera: MapCamera, time: number): void {
        const { here } = this;
        this.seed = (Math.floor(time * SALVOS) * 7919 + 17) % 2147483647;
        for (let i = 0; i < GUNS; i++) {
            this.dice();
            const front = fronts[Math.floor(this.dice() * fronts.length)], next = 1 + Math.floor(this.dice() * (front.length - 1)), part = this.dice();
            const lon = mix(front[next - 1][0], front[next][0], part) + (this.dice() - 0.5) * 2.2, lat = mix(front[next - 1][1], front[next][1], part) + (this.dice() - 0.5) * 1.6;
            if (this.dice() < 0.55) {
                continue;
            }
            const isLarge = this.dice() < 0.3, { x, y } = camera.project(lon, lat, 0, here), size = isLarge ? 2 : 1;
            sheet.dot(x, y, FLASH, size, size);
            if (isLarge) {
                sheet.dot(x - 1, y, FIRE);
                sheet.dot(x + 2, y + 1, FIRE);
                sheet.dot(x, y - 1, FIRE);
            }
        }
    }
    private dice(): number {
        return (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
    }
}
/** A plane from above, in the one of four directions that is nearest to its way. */
function paintWings(sheet: PixelSheet, atX: number, atY: number, turnX: number, turnY: number, light: number, body: number): void {
    const x = Math.round(atX), y = Math.round(atY);
    if (Math.abs(turnX) > Math.abs(turnY)) {
        const nose = Math.sign(turnX);
        sheet.dot(x - 2, y, body, 5);
        sheet.dot(x + nose * 2, y, light);
        sheet.dot(x, y - 2, body, 1, 5);
        sheet.dot(x - nose * 2, y - 1, body, 1, 3);
    }
    else {
        const nose = Math.sign(turnY) || 1;
        sheet.dot(x, y - 2, body, 1, 5);
        sheet.dot(x, y + nose * 2, light);
        sheet.dot(x - 2, y, body, 5);
        sheet.dot(x - 1, y - nose * 2, body, 3);
    }
}
