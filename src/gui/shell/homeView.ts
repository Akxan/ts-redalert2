import { mapViews, type MapView, type Place } from './world';
/** Europe and what lies round it are in the usual picture of the main menu, right of its entries and in windows of every form. */
const WEST = -28, EAST = 45, SOUTH = 12, NORTH = 70;
/** So many degrees left of a far place stands the camera, and it follows only this part of the way to the north: there the land ends soon. */
const BESIDE = 14, NORTHWARD = 0.6;
/** What the main menu looks at: the camera leans over to a place nearby. To a battlefield elsewhere in the world it flies, and evening and morning go with it. */
export function homeView(place: Place): MapView {
    const view = mapViews.home(place), { lon, lat } = place, isBeside = lon < WEST || lon > EAST;
    if (!isBeside && lat > SOUTH && lat < NORTH) {
        return view;
    }
    return { ...view, lon: isBeside ? lon - BESIDE : view.lon, lat: lat > 45 ? 45 + (lat - 45) * NORTHWARD : lat, sun: undefined };
}
