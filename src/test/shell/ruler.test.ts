import { describe, expect, test } from 'bun:test';
import { formatPlace } from '@/gui/shell/formatPlace';
import { formatLongitude, tickStep } from '@/gui/shell/ruler';
describe('the ruler at the foot of the menus', () => {
    test('coordinates have degrees and minutes', () => {
        expect(formatPlace({ lon: 26.6, lat: 66.6 })).toBe('66°36′N 26°36′E');
        expect(formatPlace({ lon: -21.9, lat: -4.05 })).toBe('4°03′S 21°54′W');
        expect(formatPlace({ lon: 0.999, lat: 0 })).toBe('0°00′N 0°59′E');
    });
    test('longitudes go on beyond the date line', () => {
        expect(formatLongitude(0)).toBe('0°');
        expect(formatLongitude(-30)).toBe('30°W');
        expect(formatLongitude(180)).toBe('180°');
        expect(formatLongitude(-180)).toBe('180°');
        expect(formatLongitude(190)).toBe('170°W');
        expect(formatLongitude(-190)).toBe('170°E');
        expect(formatLongitude(375)).toBe('15°E');
    });
    test('there are never too many ticks', () => {
        for (let degrees = 10; degrees < 800; degrees += 7) {
            expect(degrees / tickStep(degrees)).toBeLessThanOrEqual(45);
        }
    });
});
