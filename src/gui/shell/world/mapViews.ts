import { clamp, type Place } from './geo';
import { nations, type NationId } from './nations';
import type { MapView } from './WorldMap';
/** Windows that are narrower than this have no room for the camera to stand far to the right. */
const NARROW = 1.5;
/** What the map shows behind the pages of the design. */
export const mapViews = {
    /** Before the first click: the whole west and Europe in the night. */
    start: (): MapView => ({ lon: 18, lat: 41, width: 210, span: 0.335, tilt: 40, at: { x: 0.6, y: 0.5 }, daylight: 'night', hasWar: true, shade: 0.5, clouds: 0.4, grid: 0.7, isLeaning: true }),
    /** The main menu: half in daylight, and the camera leans over to the place the chosen entry points at. */
    home: ({ lon, lat }: Place, windowAspect = window.innerWidth / window.innerHeight): MapView => ({
        lon: 6 + clamp((lon - 14) * 0.1, -6, 6), lat: 41.5 + (lat - 45) * 0.08, width: 170, span: 0.272, tilt: 36, at: { x: windowAspect < NARROW ? 0.64 : 0.6, y: 0.5 },
        daylight: 'half', sun: { lon: 66, lat: -13 }, isQuick: true, hasWar: true, shade: 1, clouds: 0.37, grid: 1, words: 19.4, isLeaning: true,
    }),
    /** A battlefield under a lamp, in the free part of the window. */
    battlefield: ({ lon, lat }: Place): MapView => ({ lon, lat, width: 45, span: 0.125, tilt: 38, daylight: 'night', lamp: 1, clouds: 0.36, grid: 0.8 }),
    /** The same while the match is loaded: the camera goes down to it. */
    landing: ({ lon, lat }: Place): MapView => ({ lon, lat, width: 25, span: 0.07, tilt: 38, daylight: 'night', isQuick: true, lamp: 1, clouds: 0.36, grid: 0.8 }),
    /** A whole country, while somebody chooses among them. */
    nation: (id: NationId): MapView => ({ lon: nations[id].lon, lat: nations[id].lat, width: 45, freeSpan: nations[id].span * 0.62, tilt: 34, daylight: 'night', isQuick: true, lamp: 0.5, clouds: 0.36, grid: 0.8 }),
    /** Behind plates that cover nearly everything. */
    options: (): MapView => ({ lon: 20, lat: 40, width: 190, span: 0.3, tilt: 38, at: { x: 0.55, y: 0.5 }, daylight: 'night', hasWar: true, clouds: 0.38, grid: 0.8 }),
    /** All countries at once, for the flags of the people in a room. */
    room: (): MapView => ({ lon: 14, lat: 44, width: 250, minSpan: 0.5, tilt: 20, daylight: 'night', lamp: 0.75, clouds: 0.3, grid: 0.8 }),
    /** The country that was fought for, at the right: day breaks over it, or it ends. */
    result: ({ lon, lat }: Place, isWon: boolean): MapView => ({ lon, lat: lat - 1.2, width: 65, span: 0.105, tilt: 42, at: { x: 0.8, y: 0.4 }, daylight: isWon ? 'morning' : 'dusk', shade: 1.2, clouds: 0.33, grid: 0.6 }),
};
