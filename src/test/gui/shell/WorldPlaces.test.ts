import { describe, expect, test } from 'bun:test';
import { toLat, toLon } from '@/gui/shell/world/geo';
import { nationOfCountry, nations, seatOf } from '@/gui/shell/world/nations';
import { loadOutlines, trace, type Shape } from '@/gui/shell/world/outlines';
import { placeOf } from '@/gui/shell/world/places';
/** Degrees from a place to a shape; 0 inside. */
function distanceTo(shape: Shape, lon: number, lat: number): number {
    let isInside = false, nearest = Infinity, lastX = 0, lastY = 0, firstX = 0, firstY = 0;
    const edge = (ax: number, ay: number, bx: number, by: number): void => {
        if ((ay > lat) !== (by > lat) && lon < (bx - ax) * (lat - ay) / (by - ay) + ax) {
            isInside = !isInside;
        }
        const along = Math.max(0, Math.min(1, ((lon - ax) * (bx - ax) + (lat - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        nearest = Math.min(nearest, Math.hypot((ax + (bx - ax) * along - lon) * Math.cos(lat * Math.PI / 180), ay + (by - ay) * along - lat));
    };
    let isOpen = false;
    trace(shape, (u, v, isFirst) => {
        const x = toLon(u), y = toLat(v);
        if (isFirst) {
            isOpen && edge(lastX, lastY, firstX, firstY);
            [firstX, firstY] = [x, y];
        }
        else {
            edge(lastX, lastY, x, y);
        }
        isOpen = true;
        [lastX, lastY] = [x, y];
    });
    edge(lastX, lastY, firstX, firstY);
    return isInside ? 0 : nearest;
}
const at = (fileName: string, uiName?: string) => { const { lon, lat } = placeOf({ fileName, uiName }); return [lon, lat]; };
describe('places of the battlefields', () => {
    test('a map of the original lies where its name says, in every one of its versions', () => {
        expect(at('mp33u4.map', 'DESC:MP33U4')).toEqual([2.35, 48.86]);
        expect(at('mp05t4.map', 'DESC:MP05T4')).toEqual(at('MP05DU.MAP', 'DESC:MP05T4'));
        expect(at('tn04mw.map')).toEqual(at('tn04t2.map'));
        expect(at('bayopigs.map', 'NAME:WEEK35')).toEqual([-81.2, 22.2]);
    });
    test('the name of a map from somebody else is understood in English and in Chinese', () => {
        expect(at('4_heck_freezes_over_le.map', 'NOSTR:Heck Freezes Over LE')).toEqual(at('mp32s8.map'));
        expect(at('x.map', 'NOSTR:[2]诺曼底登陆')).toEqual([-0.6, 49.2]);
        expect(at('tourofegypt.map')).toEqual(at('a.map', 'NOSTR:Tour of Egypt NF'));
    });
    test('a word inside another one means nothing', () => {
        const other = [at('a.map', 'NOSTR:Alps'), at('a.map', 'NOSTR:Rio'), at('a.map', 'NOSTR:Rome'), at('a.map', 'NOSTR:Crete')];
        for (const name of ['Alpha Strike', 'Serious Business', 'Chrome', 'Concrete']) {
            expect(other).not.toContainEqual(at('a.map', `NOSTR:${name}`));
        }
    });
    test('an unknown map always lies at the same place, in a land that suits it', () => {
        expect(at('qwertz.map')).toEqual(at('C:\\maps\\qwertz.mpr'));
        expect(at('6_near_ore_far.map', 'NOSTR:Near Ore Far')).toEqual(at('2_near.map', 'NOSTR:Near Ore Far LE (YR Port)'));
        for (const name of ['snow_a', 'winter7', '雪原']) {
            expect(at(`${name}.map`)[1]).toBeGreaterThan(40);
        }
        expect(at('constructor.map').every(Number.isFinite)).toBe(true);
        expect(at('.map').every(Number.isFinite)).toBe(true);
    });
});
describe('outlines', () => {
    test('battlefields lie on land or on its coast', async () => {
        const { land } = await loadOutlines();
        const files = [...Array.from({ length: 34 }, (_, i) => `mp${String(i + 1).padStart(2, '0')}x`), 'tn01', 'tn02', 'tn04', 'amazon01', 'eb1', 'eb2', 'eb3', 'eb4', 'eb5', 'invasion', 'arena', 'barrel', 'bayopigs', 'break', 'carville',
            'deadman', 'death', 'disaster', 'dustbowl', 'goldst', 'grinder', 'hailmary', 'hills', 'kaliforn', 'killer', 'lostlake', 'newhghts', 'oceansid', 'pacific', 'potomac', 'powdrkeg', 'rockets', 'roulette', 'round', 'shrapnel', 'tanyas', 'tower',
            'tsunami', 'valley', 'xmas', 'yuriplot'];
        const lost = files.map((file) => [file, ...at(file)] as const).filter(([, lon, lat]) => distanceTo(land, Number(lon), Number(lat)) > 1.2);
        // Two islands are too small for the outlines.
        expect(lost).toEqual([]);
    });
    test('every country has an outline with its flag inside', async () => {
        const { nations: shapes } = await loadOutlines();
        for (const { id, country } of Object.values(nations)) {
            const { lon, lat } = seatOf(id);
            expect([id, distanceTo(shapes[id], lon, lat) < 0.6]).toEqual([id, true]);
            expect(nationOfCountry(country)).toBe(id);
        }
        expect(nationOfCountry('YuriCountry')).toBeUndefined();
        expect(nationOfCountry(undefined)).toBeUndefined();
    });
});
