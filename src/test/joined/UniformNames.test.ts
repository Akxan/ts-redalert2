import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { landCovers } from '@/engine/vfx/terrain/paint/LandCovers';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { landScars } from '@/engine/vfx/terrain/paint/LandScars';
import { rockMap } from '@/engine/vfx/breach/RockMap';
import { SiteGround } from '@/engine/view3d/ground/SiteGround';

const ENGINE = `${import.meta.dir}/../../engine/`;
/** Names of the uniforms in the first block of a file that begins with a certain text. */
function namesIn(file: string, begin: string): string[] {
    const text = readFileSync(ENGINE + file, 'utf8'), from = text.indexOf('{', text.indexOf(begin));
    let end = from, depth = 0;
    do {
        depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
        end++;
    } while (depth > 0 && end < text.length);
    return [...new Set([...text.slice(from, end).matchAll(/\b(u[A-Z]\w*)\s*:/g)].map(([, name]) => name))];
}

describe('what the land and the water are painted with', () => {
    const picture = namesIn('vfx/terrain/TerrainPicture.ts', 'this.uniforms = {'), shore = namesIn('view3d/ground/shore/Shore3D.ts', 'this.uniforms = {');
    const others = Object.entries({ landAir, landCovers, landPoison, landScars, rockMap, sites: new SiteGround() }).map(([name, { uniforms }]) => [name, Object.keys(uniforms)] as const);

    test('is found', () => {
        expect(picture).toContain('uPits');
        expect(shore).toContain('uBeach');
        others.forEach(([, names]) => expect(names.length).toBeGreaterThan(0));
    });

    // They are laid over each other: a value with the name of a texture would take that away without any error.
    test('has a name of its own', () => {
        const owners = new Map<string, string[]>();
        for (const [owner, names] of [['picture', picture], ['shore', shore], ...others] as [string, string[]][]) {
            names.forEach((name) => owners.set(name, [...owners.get(name) ?? [], owner]));
        }
        expect([...owners].filter(([, list]) => list.length > 1)).toEqual([]);
    });
});
