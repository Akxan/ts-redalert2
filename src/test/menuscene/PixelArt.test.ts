import { describe, expect, test } from 'bun:test';
import { alliedTank, sovietTank, trackDust } from '@/gui/screen/game/loadingScreen/loadingArt';
import { alliedEmblem, silhouette, sovietEmblem, tarnish } from '@/gui/screen/mainMenu/component/emblems';
import { pixelPath, type PixelPicture } from '@/gui/screen/mainMenu/component/PixelArt';
import { litSegments } from '@/gui/screen/mainMenu/component/SegmentBar';
import { defeatedSkull, winnerStar } from '@/gui/screen/mainMenu/score/scoreArt';

const pictures: Record<string, PixelPicture> = {
    alliedTank, sovietTank, trackDust, alliedEmblem, sovietEmblem, winnerStar, defeatedSkull,
    dull: tarnish(alliedEmblem), flash: silhouette(sovietEmblem),
};

describe('pixel art', () => {
    test('a run of pixels becomes one rectangle', () => {
        expect(pixelPath(['.aa.a', 'b....', '....a'], 'a')).toBe('M1 0h2v1H1zM4 0h1v1H4zM4 2h1v1H4z');
        expect(pixelPath(['.aa.a'], 'z')).toBe('');
    });

    test('all rows of a picture are equally long and every letter has a colour that is used', () => {
        for (const [name, { rows, colors }] of Object.entries(pictures)) {
            const letters = new Set(rows.join('').replace(/\./g, ''));
            expect([name, new Set(rows.map(row => row.length)).size]).toEqual([name, 1]);
            expect([name, [...letters].sort()]).toEqual([name, Object.keys(colors).sort()]);
        }
    });

    test('colours come from the ramps of the theme and bring a fallback', () => {
        for (const { colors } of Object.values(pictures)) {
            for (const color of Object.values(colors)) {
                expect(color).toMatch(/^(var\(--(fc-[a-z]+\d|player), )?#[0-9a-f]{6}\)?$/);
            }
        }
    });
});

describe('segment bar', () => {
    test('only a full value fills it and the smallest one shows', () => {
        expect(litSegments(0, 16)).toBe(0);
        expect(litSegments(0.001, 16)).toBe(1);
        expect(litSegments(0.5, 16)).toBe(8);
        expect(litSegments(0.999, 16)).toBe(15);
        expect(litSegments(1, 16)).toBe(16);
        expect(litSegments(7, 16)).toBe(16);
    });

    test('survives values that are no share', () => {
        expect(litSegments(-1, 16)).toBe(0);
        expect(litSegments(Number.NaN, 16)).toBe(0);
    });
});
