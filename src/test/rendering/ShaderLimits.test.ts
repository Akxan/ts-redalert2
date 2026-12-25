import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAND_FRAGMENT_SHADER, LAND_VERTEX_SHADER, WALL_FRAGMENT_SHADER, WALL_VERTEX_SHADER } from '@/engine/view3d/ground/landShader';
import { WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from '@/engine/view3d/ground/waterShader';
import { LIGHT_SHADER } from '@/engine/view3d/light/lightShader';
import { TERRAIN_FRAGMENT_SHADER } from '@/engine/vfx/terrain/terrainShader';
import { LAND_SHADER, WATER_SHADER } from '@/tools/models/PlainGround';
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

/** What the language brings along, as far as our shaders use it. */
const BUILT_IN = new Set(`if for while switch return defined abs acos all any asin atan ceil clamp cos cross dFdx dFdy degrees distance dot equal exp exp2 floatBitsToInt
    floatBitsToUint floor fract fwidth greaterThan greaterThanEqual intBitsToFloat inverse inversesqrt isinf isnan length lessThan lessThanEqual log log2 mat2 mat3 mat4 matrixCompMult
    max min mix mod modf normalize not notEqual outerProduct packHalf2x16 pow radians reflect refract round roundEven sign sin smoothstep sqrt step tan tanh texelFetch texelFetchOffset
    texture textureGrad textureLod textureLodOffset textureOffset textureProj textureSize transpose trunc uintBitsToFloat unpackHalf2x16
    float int uint bool vec2 vec3 vec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 bvec2 bvec3 bvec4 mat4x3 layout`.split(/\s+/));
/** Around every shader of the 3D view. */
const FRAME = readFileSync(join(import.meta.dir, '../../engine/view3d/material/surface.glsl.ts'), 'utf8');
/** Functions and types that are used, but not there with these defines: the shader is refused, and what it draws is just missing. */
function getMissing(source: string, defines: Defines): string[] {
    const text = preprocess(source, defines), known = new Set([...`${FRAME}${text}`.matchAll(/(\w+)\s*\([^()]*\)\s*\{|struct\s+(\w+)/g)].map(([, name, type]) => name ?? type));
    [...source.matchAll(/#\s*define\s+(\w+)\(/g)].forEach(([, name]) => known.add(name));
    return [...new Set([...text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map(([, name]) => name).filter((name) => !BUILT_IN.has(name) && !known.has(name)))];
}

/** Words that GLSL keeps for itself. A shader that names something like that is refused, and what it draws is just missing. */
const RESERVED = /(?:^|[,(]|\b[biu]?vec[234]|\bfloat|\bu?int|\bbool|\bmat[234])\s*(half|fixed|input|output|sample|filter|common|active|partition|patch|goto|union|class|enum|extern|external|interface|long|short|double|unsigned|template|this|resource|cast|using|namespace|volatile|public|static|inline|noinline|asm|typedef|subroutine|superp)\s*(?=[=,;)[]|$)/g;
/** Everything of the kind that is declared in a text, which may be a whole file with shaders in it. */
function getReserved(text: string): string[] {
    const bare = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    return [...bare.matchAll(/\b(?:[biu]?vec[234]|float|u?int|bool|mat[234])\s+\w[^;{}`]*/g)].flatMap(([declared]) => [...declared.matchAll(RESERVED)].map((found) => found[1]));
}

/** All that a map can ask for on top of the usual. */
const SHORES: [string, Defines][] = [['', {}], [' with a shore', { SHORE: '', BEACH_DETAIL: 3 }], [' with a shore in winter', { SHORE: '', BEACH_DETAIL: 3, BED_FROST: '' }], [' in winter', { BED_FROST: '' }]];
const WATERS: [string, Defines][] = [['', {}], [' that runs', { WATER_STREAM: '' }], [' that freezes', { WATER_ICE: 1, BED_FROST: '' }], [' that runs and freezes', { WATER_STREAM: '', WATER_ICE: 1, BED_FROST: '' }]];
const MODELS: [string, Defines][] = [
    ['models', {}], ['pieces of models', { PIECE: '' }], ['heaps of pieces', { PIECE: '', HEAP: '' }], ['buildings that go up', { SITE: '' }],
    ['shells of iron', { IRON: '' }], ['marks below iron', { IRON: '', COAT: '' }], ['things on their way through time', { PHASE: '' }],
];
const shaders: [name: string, source: string, defines: Defines][] = [
    ...[0, 1, 2].flatMap((DETAIL) => [0, 1].flatMap((PITS) => SHORES.map(([name, shore]): [string, string, Defines] =>
        [`land ${DETAIL}${PITS ? ' dug' : ''}${name}`, LAND_FRAGMENT_SHADER, { DETAIL, PITS, FINE_MEADOW: '', ...shore }]))),
    ['corners of the land', LAND_VERTEX_SHADER, { DETAIL: 2, PITS: 1, FINE_MEADOW: '', SHORE: '' }],
    ['walls of the land', WALL_FRAGMENT_SHADER, { DETAIL: 2 }],
    ['corners of its walls', WALL_VERTEX_SHADER, { DETAIL: 2 }],
    ...[1, 2, 3].flatMap((WATER_DETAIL) => WATERS.map(([name, water]): [string, string, Defines] =>
        [`water ${WATER_DETAIL}${name}`, WATER_FRAGMENT_SHADER, { WATER_DETAIL, WATER_RAIN: '', WATER_SOFT: '', BEACH_DETAIL: 3, ...water }])),
    ['corners of the water', WATER_VERTEX_SHADER, { WATER_DETAIL: 3 }],
    ...MODELS.flatMap(([name, defines]): [string, string, Defines][] => [[name, MODEL_FRAGMENT_SHADER, defines], [`corners of ${name}`, MODEL_VERTEX_SHADER, defines]]),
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
    test.each([
        ...shaders,
        ...[0, 1, 2, 3].map((PAINTED): [string, string, Defines] => [`ground of the map, painted ${PAINTED}`, TERRAIN_FRAGMENT_SHADER, { STEPS: PAINTED * 4, PAINTED, DETAIL: PAINTED - 1 }]),
        ['field of the test pages', LAND_SHADER, { DETAIL: 2, FINE_MEADOW: '' }], ['sea of the test pages', WATER_SHADER, { WATER_DETAIL: 3, WATER_RAIN: '', WATER_SOFT: '' }],
    ] as typeof shaders)('nothing in the %s is used that is not there', (_name, source, defines) => {
        expect(getMissing(source, defines)).toEqual([]);
    });
    test('the checks notice a fault', () => {
        const text = preprocess('uniform highp sampler2D uMany[17];\nfloat dead = 0.0;\n#if LEVEL > 1\nfloat dead = 1.0;\n#endif\nfloat at(vec2 p) { return dead; }\nfloat at(vec3 p) { return dead; }', { LEVEL: 2 });
        expect(countTextures(text)).toBe(17);
        expect(getDefinitions(text)).toEqual(['uMany', 'dead', 'dead', 'at(vec2)', 'at(vec3)']);
        expect(getMissing('float at(vec2 p);\n#if LEVEL > 1\nfloat at(vec2 p) { return max(p.x, p.y); }\n#endif\nvoid main() { at(vec2(0.0)); }', { LEVEL: 1 })).toEqual(['at']);
    });
    test('no shader of the engine names something with a word that GLSL keeps for itself', () => {
        expect(getReserved('float deep = sqrt(core), half = deep * 2.0;')).toEqual(['half']);
        expect(getReserved('vec3 mixAt(vec2 p, float sample) { return vec3(p, 0.0); }')).toEqual(['sample']);
        expect(getReserved('float halfway = 0.5; // half = 1')).toEqual([]);
        const folder = join(import.meta.dir, '../../engine');
        const faults = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'))
            .flatMap((name) => getReserved(readFileSync(join(folder, name), 'utf8')).map((word) => `${name}: ${word}`));
        expect(faults).toEqual([]);
    });
});
