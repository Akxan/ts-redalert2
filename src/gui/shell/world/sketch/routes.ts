import { clamp, turnTo } from '../geo';
export type Party = 'allied' | 'soviet';
type Corner = readonly [lon: number, lat: number];
/** Where the war is. The red side lies to the right of the way, the blue one to its left. */
export const fronts: readonly (readonly Corner[])[] = [
    [[10.9, 54.3], [12.4, 53.2], [14.4, 52.6], [14.8, 51], [13, 50.1], [14, 48.8], [16.8, 48.5], [16.4, 47], [14, 45.8]],
    [[126.3, 37.6], [127.2, 38.2], [128.5, 38.6]],
    [[41.6, 41.5], [43.6, 40.8], [44.8, 39.4], [44.5, 37.4], [42.3, 37.1], [40, 36.8], [36.8, 36.6]],
    [[-169, 68], [-169, 65], [-174, 62]],
];
interface Convoy {
    readonly party: Party;
    readonly ships: number;
    readonly speed: number;
    readonly corners: readonly Corner[];
}
const CONVOYS: readonly Convoy[] = [
    { party: 'allied', ships: 5, speed: 1, corners: [[-72, 40.3], [-60, 42], [-42, 47], [-22, 51], [-10, 50.6], [-5.6, 49.6]] },
    { party: 'allied', ships: 4, speed: 0.9, corners: [[-74, 36.6], [-50, 35], [-28, 35], [-10, 35.8], [-4.4, 36.1], [4, 37.9], [11, 37.8], [17, 35.6], [27, 33.6], [31, 32.2]] },
    { party: 'soviet', ships: 3, speed: 1.1, corners: [[33.6, 70.2], [20, 72], [4, 69.4], [-7, 65], [-14, 60], [-20, 55]] },
    { party: 'soviet', ships: 2, speed: 0.8, corners: [[-81, 23.6], [-70, 27.5], [-56, 33], [-42, 36]] },
    { party: 'allied', ships: 3, speed: 0.8, corners: [[-157, 21], [-175, 27], [165, 31], [142, 32], [130, 32.6]] },
    { party: 'allied', ships: 3, speed: 0.7, corners: [[17, -35], [6, -20], [-10, 0], [-19, 15], [-13, 32], [-10.4, 43], [-6, 48]] },
    { party: 'soviet', ships: 2, speed: 0.7, corners: [[13.6, 33.6], [18, 33.6], [23, 34], [28, 35.4]] },
];
const SORTIES: readonly Omit<Convoy, 'ships'>[] = [
    { party: 'allied', speed: 7, corners: [[-1, 52], [13.6, 53]] },
    { party: 'allied', speed: 8, corners: [[-22, 64], [6, 70], [24, 72]] },
    { party: 'soviet', speed: 8, corners: [[37.6, 55.8], [22, 53.4]] },
    { party: 'soviet', speed: 7, corners: [[44, 48], [41, 40.4]] },
    { party: 'allied', speed: 9, corners: [[-70, 44], [-36, 55], [-6, 54]] },
    { party: 'allied', speed: 7, corners: [[12, 38], [18, 34], [14, 38]] },
    { party: 'soviet', speed: 9, corners: [[60, 57], [92, 62], [131, 60]] },
    { party: 'allied', speed: 7, corners: [[126, 36], [130, 40], [139, 38]] },
];
/** Degrees per second of something with the speed 1. Slow, but every picture shows it a little further. */
const PACE = 0.32;
/** Between two ships of a convoy, in degrees. */
export const SPACING = 1.5;
/** On so many degrees ships and planes come into view and go out again: nobody pops up. */
const FADE = { ship: 1.2, plane: 0.8 };
/** So far beyond the end of its way a convoy begins again, at least. */
const PAUSE = 6;
/** Something on its way over the map again and again. Distances are in degrees, those of longitude a little shorter. */
export class Route {
    readonly length: number;
    /** How far the first one has come. */
    at: number;
    /** Way up to every corner. */
    private readonly marks: number[] = [0];
    private readonly out = { lon: 0, lat: 0 };
    /** @param ships 0 = a plane */
    constructor(readonly party: Party, readonly ships: number, private readonly speed: number, private readonly corners: readonly Corner[]) {
        for (let i = 1; i < corners.length; i++) {
            const [lon, lat] = corners[i - 1];
            this.marks.push(this.marks[i - 1] + Math.hypot(turnTo(lon, corners[i][0]) * 0.7, corners[i][1] - lat));
        }
        this.length = this.marks[corners.length - 1];
        // Everybody is somewhere on the way when the map opens, and at the same place every time.
        this.at = dice(Math.floor(this.length * 97)) * this.length;
    }
    advance(seconds: number): void {
        this.at = (this.at + this.speed * seconds * PACE) % (this.length + Math.max(PAUSE, this.ships * SPACING));
    }
    /** How well something can be seen that has come so far, 0..1. */
    clarityAt(way: number): number {
        const fade = this.ships ? FADE.ship : FADE.plane, { length } = this;
        // Ships still lie in the harbour for a moment, planes land.
        return clamp(Math.min(way / fade, (this.ships ? length + fade - way : length - way) / fade), 0, 1);
    }
    /** The place after a part of the way. The same object is used again and again. */
    placeAt(way: number): { lon: number; lat: number } {
        const { marks, corners, out } = this, gone = clamp(way, 0, this.length);
        let i = 1;
        while (i < marks.length - 1 && marks[i] < gone) {
            i++;
        }
        const part = (gone - marks[i - 1]) / (marks[i] - marks[i - 1]), [lon, lat] = corners[i - 1], next = corners[i];
        out.lon = lon + turnTo(lon, next[0]) * part;
        out.lat = lat + (next[1] - lat) * part;
        return out;
    }
}
export function createRoutes(): Route[] {
    return [
        ...CONVOYS.map(({ party, ships, speed, corners }) => new Route(party, ships, speed, corners)),
        ...SORTIES.map(({ party, speed, corners }) => new Route(party, 0, speed, corners)),
    ];
}
/** A number 0..1 that belongs to another one. */
function dice(seed: number): number {
    return ((seed * 7919 + 13) % 2147483647) * 16807 % 2147483647 / 2147483647;
}
