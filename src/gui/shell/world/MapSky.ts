import { clamp, turnTo } from './geo';
import { Glides } from './Glides';
import type { MapCamera, Projected } from './MapCamera';
import type { Lamp, MapLight } from './relief/MapPainter';
import type { Box, MapView } from './WorldMap';
/** Night falls before the camera has arrived. */
const NIGHTFALL_MS = 400;
/** Day breaks after a victory, or ends after a defeat. */
const SUNRISE_MS = 2600;
/** Countries begin to shine and go out again. */
const SHINE_MS = { night: 260, day: 900 }, FADE_MS = 160;
/** From so many degrees on a view shows half the world, and its lamp is large and faint. */
const WIDE = 90;
/** Day, night, clouds, the lamp and the countries that shine: everything about the light, with its changes over time. */
export class MapSky {
    readonly light: MapLight = { dim: 1, clouds: 0.4, shade: 0.5, grid: 0.7, lamp: 0, nations: 0, former: 0 };
    readonly sun = { lon: 70, lat: -14 };
    /** The lamp in the picture, as of the last `aim`. */
    readonly lamp: Lamp = { x: 0, y: 0, size: 0.3, power: 5 };
    /** No changes over time. */
    isStill = false;
    private readonly spot = { lon: 10, lat: 50 };
    private readonly glides = new Glides();
    private readonly here: Projected = { x: 0, y: 0, nearness: 1 };
    get isChanging(): boolean {
        return this.glides.isBusy;
    }
    /** @param free The part of the window that is not covered, and the window: the lamp lights as much as one can see */
    turnTo(view: MapView, ms: number, free: Pick<Box, 'width' | 'height'>, windowHeight: number): void {
        const { light, sun, spot, lamp, glides } = this, { daylight = 'half', lon, lat, width } = view, time = this.isStill ? 0 : ms;
        const next = { dim: daylight === 'night' ? 1 : 0, clouds: view.clouds ?? 0.37, shade: view.shade ?? 0, grid: view.grid ?? 0.8, lamp: view.lamp ?? 0 };
        if (next.lamp) {
            const isWide = width > WIDE;
            lamp.size = isWide ? Math.max(0.3, free.width / windowHeight * 0.62) : clamp(free.height / windowHeight * 0.62, 0.2, 0.32);
            lamp.power = isWide ? 3.4 : 5.6;
            // It wanders from one place to the next, but it is not switched on somewhere else.
            glides.start(spot, { lon: spot.lon + turnTo(spot.lon, lon), lat: isWide ? lat + 3 : lat }, light.lamp > 0.05 ? time * 0.8 : 0);
        }
        glides.start(light, next, daylight === 'half' ? time : Math.min(time, NIGHTFALL_MS));
        if (daylight === 'half') {
            glides.start(sun, view.sun ?? { lon: lon + 60, lat: -13 }, time);
        }
        else if (daylight === 'morning') {
            this.moveSun(lon + 106, 6, lon + 72);
        }
        else if (daylight === 'dusk') {
            // The last light goes to the west, where the words stand: it has to be gone when they are read.
            this.moveSun(lon - 95, 2, lon - 150);
        }
    }
    /** Other countries shine from now on; those from before go out. */
    shine(isAnything: boolean, ms?: number): void {
        const { light, glides } = this, kind = light.dim > 0.5 ? 'night' : 'day';
        light.former = light.nations;
        light.nations = 0;
        glides.start(light, { former: 0 }, this.isStill ? 0 : FADE_MS);
        // By day the colours of the land are to be seen as well.
        glides.start(light, { nations: !isAnything ? 0 : kind === 'night' ? 1 : 0.8 }, this.isStill ? 0 : ms ?? SHINE_MS[kind]);
    }
    advance(millis: number): void {
        this.glides.advance(millis);
    }
    settle(): void {
        this.glides.finish();
    }
    /** The lamp stands on a place of the map. */
    aim(camera: MapCamera): void {
        const { x, y } = camera.project(this.spot.lon, this.spot.lat, 0, this.here);
        this.lamp.x = x;
        this.lamp.y = y;
    }
    private moveSun(from: number, lat: number, to: number): void {
        Object.assign(this.sun, { lon: from, lat });
        this.glides.start(this.sun, { lon: to, lat: 2 }, this.isStill ? 0 : SUNRISE_MS);
    }
}
