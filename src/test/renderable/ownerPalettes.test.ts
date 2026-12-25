import { expect, test } from 'bun:test';
import { Palette } from '@/data/Palette';
import { createOwnerPalettes } from '@/engine/renderable/entity/ownerPalettes';
import { Color } from '@/util/Color';

test('an owner has his palette in the list, also if his colour is not one of the players', () => {
    const colors = new Map([['Gold', new Color(226, 170, 40)], ['DarkRed', new Color(180, 20, 20)]]);
    const create = () => new Palette({ colors: Array.from({ length: 256 }, (_, i) => new Color(i, i, i)) });
    const dead = new Color(126, 158, 62), hashes = createOwnerPalettes(colors, create(), dead).map(({ hash }) => hash);
    expect(hashes).toHaveLength(3);
    expect(hashes).toContain(create().remap(dead).hash);
    expect(createOwnerPalettes(colors, create(), colors.get('Gold'))).toHaveLength(2);
});
