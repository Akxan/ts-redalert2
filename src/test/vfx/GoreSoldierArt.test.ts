import { describe, expect, test } from 'bun:test';
import { SequenceType } from '@/game/art/SequenceType';
import { SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { VfxPalette } from '@/engine/vfx/core/VfxPalette';
import { LIMBS, SNOW_STAGES } from '@/engine/vfx/gore/figureCutter';
import { SoldierArt } from '@/engine/vfx/gore/SoldierArt';
import { createFile, createLook, SEQUENCES } from './goreFixture';

function createArt() {
    const bank = new SpriteBank();
    const palette = new VfxPalette();
    return { bank, palette, art: new SoldierArt(bank, palette) };
}
const isStandIn = (name: string) => /^gore:(human|animal):/.test(name);

describe('SoldierArt', () => {
    test('cuts a type only once, for all players', () => {
        const { art } = createArt();
        const file = createFile();
        const blue = createLook('GI', { file });
        const red = createLook('GI', { file, owner: 0xd83a2f, colors: { ...blue.colors!, owner: 0xd83a2f } });
        const first = art.limbs(blue);
        const { reads } = file;
        const second = art.limbs(blue);
        const other = art.limbs(red);
        expect(file.reads).toBe(reads);
        expect(first.sprite.variants).toBe(LIMBS);
        expect(second).toEqual(first);
        expect(other.sprite).toBe(first.sprite);
        expect(other.palette).not.toBe(first.palette);
    });

    test('keeps blood and snow apart from the colours of the picture', () => {
        const { art, bank, palette } = createArt();
        const { sprite, inks, palette: row } = art.last(createLook());
        const drawn = new Set<number>();
        for (let y = 0; y < sprite.h[0]; y++) {
            for (let x = 0; x < sprite.w[0]; x++) {
                drawn.add(bank.data[sprite.x[0] + x + (sprite.y[0] + y) * 2048]);
            }
        }
        const added = [...inks.blood, ...inks.snow, inks.foam];
        expect(new Set(added).size).toBe(8);
        expect(added.some((color) => drawn.has(color))).toBe(false);
        const bright = palette.getColor(row, inks.blood[3]);
        expect(bright >> 16).toBeGreaterThan(2 * (bright & 255));
    });

    test('shows the whole fall and its last image', () => {
        const { art } = createArt();
        expect(art.fall(createLook())!.sprite.frames).toBe(4);
        expect(isStandIn(art.last(createLook()).sprite.name)).toBe(false);
    });

    test('draws a stand-in for a missing image, palette or frame, and never asks again', () => {
        const { art } = createArt();
        const empty = { ...createFile(), numImages: 0 };
        const broken = [
            createLook('NOFILE', { file: undefined }), createLook('NOCOLORS', { colors: undefined }), createLook('NOFRAMES', { file: empty }),
        ];
        for (const look of broken) {
            for (const picture of [art.limbs(look), art.lying(look), art.headless(look), art.crushed(look), art.last(look), art.limbs(look)]) {
                expect(isStandIn(picture.sprite.name)).toBe(true);
            }
            expect(art.fall(look)).toBeUndefined();
        }
    });

    test('a unit without a death sequence lies down', () => {
        const { art } = createArt();
        const look = createLook('STATUE', { sequences: new Map([[SequenceType.Ready, SEQUENCES.get(SequenceType.Ready)!]]) });
        expect(art.fall(look)).toBeUndefined();
        expect(art.last(look).sprite).toBe(art.lying(look).sprite);
        const unknown = createLook('UNKNOWN', { sequences: new Map() });
        expect(art.limbs(unknown).sprite.variants).toBe(LIMBS);
    });

    test('animals are cut as animals', () => {
        const { art } = createArt();
        const dog = createLook('DOG', { animal: true, file: createFile(true) });
        expect(isStandIn(art.limbs(dog).sprite.name)).toBe(false);
        expect(art.limbs(createLook('WOLF', { animal: true, file: undefined })).sprite.name).toBe('gore:animal:limbs');
    });

    test('derives covered, floating and charred pictures from the same image', () => {
        const { art } = createArt();
        const picture = art.last(createLook());
        expect(art.snowed(picture)!.frames).toBe(SNOW_STAGES);
        expect(art.snowed(picture)).toBe(art.snowed(picture));
        expect(art.afloat(picture)!.frames).toBe(1);
        expect(art.charred(picture)).toBe(art.charred(picture));
        expect(art.charred(picture)).not.toBe(picture.palette);
    });

    test('an empty parachute looks like the one of the match, or like a drawn one', () => {
        const { art } = createArt();
        const file = createFile();
        const chute = (name: string, frame: number, owner?: number) => art.chute({ name, file, frame, colors: { ...createLook().colors!, owner } })!;
        const blue = chute('PARACH', 2, 0x2f6fd8);
        const { reads } = file;
        const red = chute('PARACH', 2, 0xd83a2f);
        expect([blue.flutter.frames, blue.cloth.frames]).toEqual([4, 1]);
        expect(red.flutter).toBe(blue.flutter);
        expect(red.palette).not.toBe(blue.palette);
        expect(file.reads).toBe(reads);
        const drawn = art.chute()!;
        expect(drawn.flutter).not.toBe(blue.flutter);
        expect(chute('BROKEN', 999).flutter).toBe(drawn.flutter);
    });

    test('stops capturing after a number of types and colours', () => {
        const { art, bank } = createArt();
        const names = new Set<string>();
        for (let i = 0; i < 200; i++) {
            names.add(art.lying(createLook('TYPE' + i)).sprite.name);
        }
        expect(names.size).toBeLessThan(50);
        expect(names.has('gore:human:lying')).toBe(true);
        for (let owner = 0; owner < 100; owner++) {
            const look = createLook('TYPE0', { owner, colors: { ...createLook().colors!, owner } });
            expect(bank.has(art.lying(look).sprite.name)).toBe(true);
        }
    });
});
