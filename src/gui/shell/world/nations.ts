import type { Place } from './geo';
/** The nine countries that can be played. */
export type NationId = 'usa' | 'kor' | 'fra' | 'deu' | 'gbr' | 'lby' | 'irq' | 'cub' | 'rus';
export type NationSide = 'allied' | 'soviet' | 'neutral';
export interface Nation extends Place {
    readonly id: NationId;
    /** Its name in the rules of the game. */
    readonly country: string;
    readonly side: NationSide;
    /** Part of the world square in the height of a window that shows the whole country. */
    readonly span: number;
    /** Where its flag stands, when that is not the middle of the country. */
    readonly seat?: Place;
}
export const nations: Readonly<Record<NationId, Nation>> = {
    usa: { id: 'usa', country: 'Americans', side: 'allied', lon: -98, lat: 39, span: 0.2 },
    kor: { id: 'kor', country: 'Alliance', side: 'allied', lon: 127.8, lat: 36.4, span: 0.06 },
    fra: { id: 'fra', country: 'French', side: 'allied', lon: 2.6, lat: 46.6, span: 0.075 },
    deu: { id: 'deu', country: 'Germans', side: 'allied', lon: 10.4, lat: 51, span: 0.075 },
    gbr: { id: 'gbr', country: 'British', side: 'allied', lon: -2.6, lat: 54.4, span: 0.085 },
    lby: { id: 'lby', country: 'Africans', side: 'soviet', lon: 17.4, lat: 27, span: 0.09 },
    irq: { id: 'irq', country: 'Arabs', side: 'soviet', lon: 43.6, lat: 33.1, span: 0.07 },
    cub: { id: 'cub', country: 'Confederation', side: 'soviet', lon: -79.2, lat: 21.9, span: 0.06 },
    rus: { id: 'rus', country: 'Russians', side: 'soviet', lon: 72, lat: 58, span: 0.3, seat: { lon: 37.6, lat: 55.7 } },
};
const byCountry = new Map(Object.values(nations).map((nation) => [nation.country, nation.id]));
/** Undefined for observers, for a random choice and for the countries of a mod. */
export function nationOfCountry(country: string | undefined): NationId | undefined {
    return country === undefined ? undefined : byCountry.get(country);
}
/** Where the flag of a player of this country stands. */
export function seatOf(id: NationId): Place {
    return nations[id].seat ?? nations[id];
}
