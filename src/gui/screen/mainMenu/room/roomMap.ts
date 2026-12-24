import { OBS_COUNTRY_NAME } from '@/game/gameopts/constants';
import { PlayerStatus, SlotOccupation, SlotType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import type { StartFlag } from '@/gui/shell/parts';
import { nationOfCountry, nations, placeOf, seatOf, type MapFlag, type Place, type WorldMap } from '@/gui/shell/world';
/** What the map of the world and the picture of the battlefield need of a seat. */
export interface MappedSeat {
    occupation: SlotOccupation;
    type?: SlotType;
    name?: string;
    country: string;
    /** As `#rrggbb`, empty when it is drawn by lot. */
    color: string;
    startPos: number;
    status?: PlayerStatus;
}
type Seats = readonly (MappedSeat | undefined)[];
/** The people of a room as flags in their countries, the host first. Whoever takes a country by lot has no flag yet. */
export function findFlags(seats: Seats): MapFlag[] {
    return seats
        .filter((seat) => seat?.occupation === SlotOccupation.Occupied && seat.type !== SlotType.Ai)
        .sort((one, other) => Number(other!.status === PlayerStatus.Host) - Number(one!.status === PlayerStatus.Host))
        .flatMap((seat) => {
            const { country, color, name, status } = seat!, nation = nationOfCountry(country);
            return nation ? [{ ...seatOf(nation), nation, colour: color || undefined, name, isReady: status !== PlayerStatus.NotReady }] : [];
        });
}
/** Lays the people of a room over the map, and lets the country of the player shine. */
export class PeopleOnMap {
    private shown = '';
    /** A new page finds the map empty. */
    forget(): void {
        this.shown = '';
    }
    /** To be called after `setPage`. */
    show(world: WorldMap, seats: Seats, ownSeat: number): void {
        const own = nationOfCountry(seats[ownSeat]?.country), flags = findFlags(seats), shown = JSON.stringify([flags, own]);
        // A page is made many times a minute, for every delay of a line. The names beside the flags would flicker.
        if (shown !== this.shown) {
            this.shown = shown;
            world.flags(flags);
            world.light(own ? [{ id: own, side: nations[own].side }] : []);
        }
    }
}
/** Start places of a battlefield with those who have chosen them. */
export function findStarts(places: readonly { x: number; y: number }[], seats: Seats, ownSeat: number): StartFlag[] {
    return places.map(({ x, y }, start) => {
        const index = seats.findIndex((seat) => seat?.occupation === SlotOccupation.Occupied && seat.startPos === start && seat.country !== OBS_COUNTRY_NAME), seat = seats[index];
        return seat ? { x, y, colour: seat.color || '#8fa3bf', own: index === ownSeat, hint: seat.name } : { x, y };
    });
}
/** Where the battlefield of a room lies in the world. Maps of players only have the name they were given. */
export function placeOfRoomMap(mapName: string, mapTitle: string): Place {
    return placeOf({ fileName: mapName, uiName: `NOSTR:${mapTitle}` });
}
