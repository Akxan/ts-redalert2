import { describe, expect, spyOn, test } from 'bun:test';
import { SequenceType } from '@/game/art/SequenceType';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { SpriteBank } from '@/engine/vfx/core/SpriteBank';
import { SpriteFlag } from '@/engine/vfx/core/SpriteBatch';
import { FigureArt } from '@/engine/vfx/gore/dying/FigureArt';
import { crop } from '@/engine/vfx/gore/dying/figureShapes';
import { PictureSheet } from '@/engine/vfx/gore/dying/PictureSheet';
import { Gesture, GESTURES, Lay, POSTURES } from '@/engine/vfx/gore/dying/postures';
import { sprawl, UPRIGHT } from '@/engine/vfx/gore/dying/sprawl';
import { Limb } from '@/engine/vfx/gore/figureCutter';
import { drawStandIn } from '@/engine/vfx/gore/goreSprites';
import { createGore, createLook } from './goreFixture';

const INKS = { flesh: 240, bone: 241, blood: 242 } as any;
const STANDING = crop(drawStandIn(false))!.image;
const FRONT = { angle: UPRIGHT, thickness: 1, isFromBehind: false };
const LYING = { angle: 0, thickness: 0.72, isFromBehind: false };
const count = (image: IndexedCanvas) => image.data.reduce((sum, color) => sum + (color ? 1 : 0), 0);
const picture = (width = 10, height = 12, color = 5) => {
    const image = new IndexedCanvas(width, height);
    image.map(() => color);
    return image;
};

describe('the sheet of pictures', () => {
    test('uses always the same part of the atlas, however many there are', () => {
        const bank = new SpriteBank();
        const sheet = new PictureSheet(bank);
        const { nextShelfY } = bank as any;
        for (let i = 0; i < 1000; i++) {
            sheet.nextFrame();
            expect(sheet.put(picture(8 + (i % 30), 6 + (i % 28)), () => { })).toBeDefined();
        }
        expect((bank as any).nextShelfY).toBe(nextShelfY);
    });

    test('takes the place of what nobody has shown for the longest time', () => {
        const sheet = new PictureSheet(new SpriteBank());
        const lost: number[] = [];
        const put = (name: number) => sheet.put(picture(), () => lost.push(name));
        const first = put(0)!;
        let name = 1;
        for (; put(name) !== undefined; name++);
        expect(name).toBeGreaterThan(150);
        expect(lost).toEqual([]);
        for (let i = 0; i < 3; i++) {
            sheet.nextFrame();
            sheet.hold(first);
        }
        put(name);
        expect(lost).toHaveLength(1);
        expect(lost).not.toContain(0);
    });

    test('has no place for what is too large, and none at all in a full atlas', () => {
        const bank = new SpriteBank();
        expect(new PictureSheet(bank).put(picture(60, 20), () => { })).toBeUndefined();
        spyOn(bank, 'capture').mockReturnValue(undefined);
        expect(new PictureSheet(bank).put(picture(), () => { })).toBeUndefined();
    });
});

describe('a body that lies as it fell', () => {
    test('keeps its size and colours in every way to lie', () => {
        const colors = new Set(STANDING.data);
        for (const postures of Object.values(POSTURES)) {
            for (const posture of postures) {
                const { image } = crop(sprawl(STANDING, posture, [], INKS, LYING))!;
                expect(count(image)).toBeGreaterThan(count(STANDING) * 0.5);
                expect(count(image)).toBeLessThan(count(STANDING) * 1.35);
                expect(image.width).toBeGreaterThan(image.height * 0.9);
                expect([...image.data].every((color) => colors.has(color))).toBe(true);
            }
        }
    });

    test('is a different one each time', () => {
        const pictures = Object.values(POSTURES).flat().map((posture) => sprawl(STANDING, posture, [], INKS, LYING).data.join());
        expect(new Set(pictures).size).toBe(pictures.length);
    });

    test('has no more what it lost', () => {
        const [posture] = POSTURES[Lay.Back];
        const whole = count(sprawl(STANDING, posture, [], INKS, LYING));
        for (const limb of [Limb.Head, Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg]) {
            expect(count(sprawl(STANDING, posture, [limb], INKS, LYING))).toBeLessThan(whole);
        }
    });
});

describe('gestures', () => {
    test('move the arms of somebody who stands, not his feet', () => {
        const still = crop(sprawl(STANDING, GESTURES[Gesture.None], [], INKS, FRONT))!.image;
        const raised = crop(sprawl(STANDING, GESTURES[Gesture.ArmsUp], [], INKS, FRONT))!.image;
        expect(raised.data.join()).not.toBe(still.data.join());
        const { figures, look } = createArt();
        const feet = [Gesture.None, Gesture.ArmsUp, Gesture.HoldBelly, Gesture.HoldHead].map((gesture) => {
            const { sprite, image, dy } = figures.gesture(look, gesture, SequenceType.Ready, 4, 0, []);
            return Math.round(dy + sprite.h[image] / 2);
        });
        expect(Math.max(...feet) - Math.min(...feet)).toBeLessThanOrEqual(1);
    });
});

describe('on weak devices', () => {
    test('arms and legs stay as the game draws them, unless one is missing', () => {
        const { figures, look } = createArt();
        const raise = (lost: Limb[]) => figures.gesture(look, Gesture.ArmsUp, SequenceType.Ready, 4, 0, lost);
        const still = figures.pose(look, SequenceType.Ready, 4);
        expect(raise([]).image).not.toBe(still.image);
        figures.isPlain = true;
        expect(raise([])).toEqual(still);
        expect(raise([Limb.LeftArm]).image).not.toBe(still.image);
    });
});

function createArt() {
    const { ctx, module } = createGore();
    const { dying, art } = module as any;
    const figures: FigureArt = dying.figures;
    return { figures, art, bank: ctx.sprites, look: createLook('GUARD') };
}
describe('pictures of bodies that lie', () => {
    test('are flatter the more a body points away from the viewer, and the same for both sides', () => {
        const { figures, look } = createArt();
        const measure = (headX: number, headZ: number) => {
            const { sprite, image, flags } = figures.lying(look, headX, headZ, Lay.Back, [], 0);
            return { height: sprite.h[image], isMirrored: !!(flags & SpriteFlag.FlipX) };
        };
        const right = measure(1, -1);
        expect(right.isMirrored).toBe(false);
        expect(measure(-1, 1)).toEqual({ height: right.height, isMirrored: true });
        // Straight away from the viewer his whole length would make him look like somebody who stands.
        const { height } = measure(-0.92, -0.38);
        expect(height).toBeLessThan(crop(drawStandIn(false))!.image.height * 0.8);
    });
});

describe('pictures of bodies that stay', () => {
    const lie = ({ figures, look }: Pick<ReturnType<typeof createArt>, 'figures' | 'look'>, turn: number, lay = Lay.Back, lost: Limb[] = []) =>
        figures.lying(look, Math.cos(turn), Math.sin(turn), lay, lost, Math.round(turn * 3));

    test('do not change when their place in the sheet is needed', () => {
        const art = createArt();
        const figure = lie(art, 0);
        const kept = art.figures.keep(figure)!;
        expect(kept.sprite).not.toBe(figure.sprite);
        expect([kept.dx, kept.dy]).toEqual([figure.dx, figure.dy]);
        expect(art.figures.keep(lie(art, 0))!.sprite).toBe(kept.sprite);
        expect(art.figures.keep(kept)).toBe(kept);
    });

    test('are limited: the most similar one takes the place of what has no room', () => {
        const art = createArt();
        const sprites = new Set<object>();
        for (const lay of [Lay.Back, Lay.Belly, Lay.Flung, Lay.Curled]) {
            for (const lost of [[], [Limb.Head], [Limb.LeftArm], [Limb.RightLeg]]) {
                for (let i = 0; i < 24; i++) {
                    art.figures.nextFrame();
                    sprites.add(art.figures.keep(lie(art, i * 0.26, lay, lost))!.sprite);
                }
            }
        }
        expect(sprites.size).toBeGreaterThan(20);
        expect(sprites.size).toBeLessThanOrEqual(28);
    });

    test('there is something to show in a full atlas, too', () => {
        const art = createArt();
        spyOn(art.bank, 'capture').mockReturnValue(undefined);
        const figure = lie(art, 0);
        expect(figure.sprite).toBeDefined();
        expect(art.figures.keep(figure)).toBeUndefined();
    });
});
