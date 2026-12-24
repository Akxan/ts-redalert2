import { describe, expect, test } from 'bun:test';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from '@/engine/view3d/ground/landShader';
import { WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from '@/engine/view3d/ground/waterShader';
import { LIGHT_SHADER } from '@/engine/view3d/light/lightShader';
import { MODEL_FRAGMENT_SHADER, MODEL_VERTEX_SHADER } from '@/engine/view3d/model/modelShader';

/** Most graphics cards take no more in one shader. What has more is not drawn at all, and the processor that draws our test pictures does not tell. */
const MOST_TEXTURES = 16;
type Defines = Record<string, number | ''>;

/** Leaves the lines that a driver would compile. Knows just the conditions that our shaders have. */
function preprocess(source: string, given: Defines): string {
    const defines = new Map<string, string>(Object.entries(given).map(([name, value]) => [name, String(value)]));
    const levels: { isOn: boolean; isDone: boolean }[] = [];
    const isOn = () => levels.every((level) => level.isOn);
    const isTrue = (condition: string): boolean => {
        const known = condition.replace(/defined\s*\(\s*(\w+)\s*\)/g, (_, name) => (defines.has(name) ? '1' : '0'));
        return !!Function(`return (${known.replace(/\b[A-Za-z_]\w*\b/g, (name) => defines.get(name) || '0')});`)();
    };
    return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n').filter((line) => {
        const [, word, rest = ''] = /^\s*#\s*(\w+)\s*(.*)$/.exec(line) ?? [];
        if (word === 'if' || word === 'ifdef' || word === 'ifndef') {
            const holds = isOn() && (word === 'if' ? isTrue(rest) : defines.has(rest.trim()) === (word === 'ifdef'));
            levels.push({ isOn: holds, isDone: holds });
        }
        else if (word === 'elif' || word === 'else') {
            const { isDone } = levels.pop()!;
            const holds = isOn() && !isDone && (word === 'else' || isTrue(rest));
            levels.push({ isOn: holds, isDone: isDone || holds });
        }
        else if (word === 'endif') {
            levels.pop();
        }
        else if (word === 'define' && isOn()) {
            const [, name, value] = /^(\w+)(?:\([^)]*\))?\s*(.*)$/.exec(rest)!;
            defines.set(name, value.trim());
        }
        return !word && isOn();
    }).join('\n');
}
/** What a shader defines outside of its functions. Functions of one name may differ in what they take. */
function getDefinitions(text: string): string[] {
    const names: string[] = [];
    let depth = 0, statement = '';
    for (const sign of text) {
        depth -= sign === '}' ? 1 : 0;
        if (depth === 0 && sign === '{') {
            const [, name, takes] = /(\w+)\s*\(([^()]*)\)\s*$/.exec(statement) ?? [];
            const types = takes?.split(',').map((one) => /(\w+)\s+\w+(\[.*\])?$/.exec(one.trim())?.[1] ?? '');
            names.push(name ? `${name}(${types})` : statement.trim());
        }
        else if (depth === 0 && sign === ';' && !/^\s*(precision|$)/.test(statement) && !/^[^=]*\w\s*\([^=]*\)\s*$/.test(statement.replace(/layout\s*\([^)]*\)/, ''))) {
            names.push(/(\w+)\s*(?:\[[^\]]*\]\s*)?(?:=|$)/.exec(statement.replace(/layout\s*\([^)]*\)/, ''))![1]);
        }
        depth += sign === '{' ? 1 : 0;
        statement = depth === 0 && !';{}'.includes(sign) ? statement + sign : '';
    }
    return names.filter((name) => name);
}
function countTextures(text: string): number {
    return [...text.matchAll(/uniform\s+(?:\w+p\s+)?[iu]?sampler\w+\s+\w+\s*(?:\[\s*(\d+)\s*\])?/g)].reduce((sum, [, count]) => sum + Number(count ?? 1), 0);
}

const shaders: [name: string, source: string, defines: Defines][] = [
    ...[0, 1, 2].flatMap((DETAIL) => [0, 1].flatMap((PITS) => [{}, { SHORE: '' as const }].map((shore): [string, string, Defines] =>
        [`land ${DETAIL}${PITS ? ' dug' : ''}${'SHORE' in shore ? ' with a shore' : ''}`, LAND_FRAGMENT_SHADER, { DETAIL, PITS, FINE_MEADOW: '', ...shore }]))),
    ['corners of the land', LAND_VERTEX_SHADER, { DETAIL: 2, PITS: 1, FINE_MEADOW: '', SHORE: '' }],
    ['walls of the land', WALL_FRAGMENT_SHADER, { DETAIL: 2 }],
    ['corners of its walls', WALL_VERTEX_SHADER, { DETAIL: 2 }],
    ...[1, 2, 3].flatMap((WATER_DETAIL) => [{}, { WATER_ICE: 1 }].map((ice): [string, string, Defines] =>
        [`water ${WATER_DETAIL}${'WATER_ICE' in ice ? ' that freezes' : ''}`, WATER_FRAGMENT_SHADER, { WATER_DETAIL, WATER_RAIN: '', WATER_SOFT: '', ...ice }])),
    ['corners of the water', WATER_VERTEX_SHADER, { WATER_DETAIL: 3 }],
    ['models', MODEL_FRAGMENT_SHADER, {}],
    ['pieces of models', MODEL_FRAGMENT_SHADER, { PIECE: '' }],
    ['corners of models', MODEL_VERTEX_SHADER, {}],
    ['light', LIGHT_SHADER, { SHADOWS: 2 }],
];

describe('shaders of the 3D view', () => {
    test.each(shaders)('the %s takes no more textures than a graphics card has', (_name, source, defines) => {
        expect(countTextures(preprocess(source, defines))).toBeLessThanOrEqual(MOST_TEXTURES);
    });
    test.each(shaders)('nothing in the %s is defined twice', (_name, source, defines) => {
        const names = getDefinitions(preprocess(source, defines));
        expect(names.length).toBeGreaterThan(0);
        expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
    });
    test('both checks notice a fault', () => {
        const text = preprocess('uniform highp sampler2D uMany[17];\nfloat dead = 0.0;\n#if LEVEL > 1\nfloat dead = 1.0;\n#endif\nfloat at(vec2 p) { return dead; }\nfloat at(vec3 p) { return dead; }', { LEVEL: 2 });
        expect(countTextures(text)).toBe(17);
        expect(getDefinitions(text)).toEqual(['uMany', 'dead', 'dead', 'at(vec2)', 'at(vec3)']);
    });
});
