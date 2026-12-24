import { expect, test } from 'bun:test';
import { homeView } from '@/gui/shell/homeView';
import { MapCamera } from '@/gui/shell/world/MapCamera';
import { placeOf } from '@/gui/shell/world/places';
import type { Place } from '@/gui/shell/world/WorldMap';
const WINDOWS = [[1024, 768], [1280, 720], [1512, 860], [2560, 1080], [3840, 2160]] as const;
/** Where a place lies in the window, in parts of its size. */
function look(place: Place, [width, height]: readonly [number, number]): { x: number; y: number } {
    (globalThis as any).window = { innerWidth: width, innerHeight: height };
    const view = homeView(place), camera = new MapCamera();
    Object.assign(camera, { width: width / 2, height: height / 2 });
    Object.assign(camera.pose, { lon: view.lon, lat: view.lat, span: view.span, tilt: view.tilt, x: view.at!.x, y: view.at!.y });
    camera.aim();
    const { x, y } = camera.project(place.lon, place.lat);
    return { x: x / camera.width, y: y / camera.height };
}
test('the last battlefield is in view right of the entries, wherever in the world it was', () => {
    const before = (globalThis as any).window, names = ['Svalbard', 'Tahiti', 'New Zealand', 'Magellan', 'Antarctic', 'Alaska', 'Kamchatka', 'Paris', 'Baghdad', 'Iceland', 'Bering', 'Sahara', 'Congo', 'Fiji', 'Novaya'];
    const places = [...names.map((name) => placeOf({ fileName: 'x.map', uiName: `NOSTR:${name}` })), ...Array.from({ length: 30 }, (_, i) => placeOf({ fileName: `mp${String(i + 1).padStart(2, '0')}t2.map` }))];
    for (const place of places) {
        for (const size of WINDOWS) {
            const { x, y } = look(place, size), where = `${JSON.stringify(place)} in ${size}: ${x.toFixed(2)} ${y.toFixed(2)}`;
            expect(x > 0.36 && x < 0.95 && y > 0.12 && y < 0.8 ? '' : where).toBe('');
        }
    }
    (globalThis as any).window = before;
});
test('beside a place in Europe the picture hardly changes, elsewhere day and night go with the camera', () => {
    (globalThis as any).window ??= { innerWidth: 1512, innerHeight: 860 };
    const paris = homeView({ lon: 2.35, lat: 48.86 }), moscow = homeView({ lon: 37.6, lat: 55.7 }), kansas = homeView({ lon: -98.2, lat: 38.6 });
    expect(Math.abs(paris.lon - moscow.lon)).toBeLessThan(6);
    expect(paris.sun).toEqual(moscow.sun!);
    expect(kansas.sun).toBeUndefined();
    expect(kansas.lon).toBeCloseTo(-112.2);
});
