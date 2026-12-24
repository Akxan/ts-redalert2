import { LivingMap } from './LivingMap';
import type { WorldMap } from './WorldMap';
export { mapPixel } from './mapPixel';
export { mapViews } from './mapViews';
export { NoWorld } from './NoWorld';
export { nationOfCountry, nations, seatOf } from './nations';
export { placeOf, type ListedMap } from './places';
export type { Box, Daylight, MapFlag, MapLabel, MapPoint, MapView, NationId, NationSide, Place, Point, WorldMap } from './WorldMap';
/** Makes the map for the menu. Its element has to be put behind the pages; the picture comes by itself as soon as it is ready. */
export function createWorldMap(): WorldMap {
    return new LivingMap();
}
