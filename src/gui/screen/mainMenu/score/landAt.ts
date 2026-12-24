import { toU, toV } from '@/gui/shell/world/geo';
import type { NationId, Place } from '@/gui/shell/world';
import { loadOutlines, trace, type Outlines } from '@/gui/shell/world/outlines';
/** The country of the game on whose ground a place lies. Undefined on the sea and in all other countries. */
export function landIn({ nations }: Outlines, { lon, lat }: Place): NationId | undefined {
    const x = toU(lon), y = toV(lat);
    return (Object.keys(nations) as NationId[]).find((id) => {
        let isInside = false, firstU = 0, firstV = 0, lastU = 0, lastV = 0;
        const cross = (u: number, v: number): void => {
            if ((v > y) !== (lastV > y) && x < lastU + ((y - lastV) / (v - lastV)) * (u - lastU)) {
                isInside = !isInside;
            }
            lastU = u;
            lastV = v;
        };
        trace(nations[id], (u, v, isFirst) => {
            if (isFirst) {
                cross(firstU, firstV);
                firstU = lastU = u;
                firstV = lastV = v;
            }
            else {
                cross(u, v);
            }
        });
        cross(firstU, firstV);
        return isInside;
    });
}
export async function landAt(place: Place): Promise<NationId | undefined> {
    return landIn(await loadOutlines(), place);
}
