import { RockSort } from '@/engine/vfx/breach/fall/breakBoulder';
import { Coat } from '@/engine/vfx/breach/fall/Stone';
import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { MASTER_COLORS, RAMP_START } from '../model/MasterPalette';
/** Stones side by side in one row of the texture that places them, two texels for each. */
export const STONES_PER_ROW = 128;
/** Bits of the `Coat`, above them is the `RockSort`. */
export const SORT_SHIFT = 4;
/** World units of earth below what grows on a cliff. */
const SOIL = 15;
const ramp = (name: string, colors: readonly number[]) =>
    `const vec3 ${name}[8] = vec3[8](${colors.slice(0, 8).map((color) => `vec3(${[color >> 16, (color >> 8) & 255, color & 255].map((part) => (part / 255).toFixed(3)).join(', ')})`).join(', ')});`;
/**
 * Stones that were cut out of a cliff. They are painted where they were in the rock and take their paint along, so that
 * nothing changes when they break off, and pieces of one block still show the same layers when they lie side by side.
 * aPlace  place in the rock, world units below its old surface
 * aRim    world units to the nearest edge
 * aStone  number of the stone in two bytes, `Coat` and `RockSort`, bits: 1 has an outline, the rest a random number for the side
 */
export const STONE_VERTEX_SHADER = `
in vec4 aPlace;
in vec3 aFace;
in float aRim;
in uvec4 aStone;
uniform highp sampler2D uStones;
out vec4 vRock;
out vec3 vNormal;
out float vRim;
flat out vec3 vFace;
flat out uvec3 vKind;
/** Soot and dust, 0..1. */
flat out vec2 vDirt;
vec3 turned(vec4 q, vec3 v) {
    return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
    int number = int(aStone.x) | int(aStone.y) << 8;
    ivec2 at = ivec2(number % ${STONES_PER_ROW} * 2, number / ${STONES_PER_ROW});
    vec4 turn = texelFetch(uStones, at, 0), move = texelFetch(uStones, at + ivec2(1, 0), 0);
    vRock = aPlace;
    vRim = aRim;
    vFace = aFace;
    vNormal = turned(turn, aFace);
    vKind = uvec3(aStone.z, aStone.w, (aStone.w & 1u) == 1u ? uint(number % 255 + 1) : 0u);
    vDirt = vec2(floor(move.w) / 255.0, fract(move.w));
    // One that is not there has no turn at all.
    gl_Position = dot(turn, turn) < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(turned(turn, aPlace.xyz) + move.xyz, 1.0);
}`;
export const STONE_FRAGMENT_SHADER = `
in vec4 vRock;
in vec3 vNormal;
in float vRim;
flat in vec3 vFace;
flat in uvec3 vKind;
flat in vec2 vDirt;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** World units per pixel. */
uniform vec2 uPixel3;
${ramp('ROCK', LAND_TONES.ROCK)}
${ramp('SANDSTONE', MASTER_COLORS.slice(RAMP_START.sand, RAMP_START.sand + 8))}
${ramp('REDSTONE', MASTER_COLORS.slice(RAMP_START.terracotta, RAMP_START.terracotta + 8))}
${ramp('EARTH', LAND_TONES.EARTH)}
${ramp('MOSS', LAND_TONES.MOSS)}
${ramp('MEADOW', LAND_TONES.MEADOW_SUN)}
${ramp('SHADE', LAND_TONES.MEADOW_SHADE)}
${ramp('SNOW', LAND_TONES.SNOW)}
${ramp('SAND', LAND_TONES.SAND)}
${ramp('PAVING', LAND_TONES.PAVING)}
float chance(vec3 cell) {
    return fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
/** Soft lumps in all three directions, 0..1. */
float lumps(vec3 p) {
    vec3 cell = floor(p), part = p - cell;
    part *= part * (3.0 - 2.0 * part);
    vec2 near = vec2(0.0, 1.0);
    vec4 low = vec4(chance(cell), chance(cell + near.yxx), chance(cell + near.xyx), chance(cell + near.yyx));
    vec4 high = vec4(chance(cell + near.xxy), chance(cell + near.yxy), chance(cell + near.xyy), chance(cell + near.yyy));
    vec4 level = mix(low, high, part.z);
    vec2 row = mix(level.xz, level.yw, part.x);
    return mix(row.x, row.y, part.y);
}
/** Fields of one tone with soft borders, as the land has them. */
vec3 ink(vec3 colors[8], float tone) {
    float at = clamp(tone - 0.5, 0.0, 6.999);
    int low = int(at);
    return mix(colors[low], colors[min(7, low + 1)], smoothstep(0.12, 0.88, at - float(low)));
}
/** The rock that a stone was cut from. */
vec3 rockOf(int sort, float tone) {
    return sort == ${RockSort.Sandstone} ? ink(SANDSTONE, tone + 0.3) : sort == ${RockSort.Redstone} ? ink(REDSTONE, tone + 0.2) : ink(ROCK, tone);
}
void main() {
#ifndef SHADOW
    vec3 p = vRock.xyz;
    int coat = int(vKind.x) & ${(1 << SORT_SHIFT) - 1}, sort = int(vKind.x) >> ${SORT_SHIFT};
    float own = float(vKind.y >> 1) / 127.0, close = 1.0 - smoothstep(3.0, 7.0, uPixel3.x), upright = 1.0 - abs(vFace.y);
    float broad = lumps(p / 190.0), fine = lumps(p / 27.0), grain = lumps(p / 8.0);
    // The same layers that the wall shows.
    float high = (p.y + (broad - 0.5) * 60.0) / 26.0, layer = floor(high), within = high - layer, band = chance(vec3(layer, 3.0, 7.0));
    vec3 color, normal = normalize(vNormal);
    float gloss = 0.35 * uClimate.y, snow = 0.0;
    if (coat == ${Coat.Fresh}) {
        float seam = smoothstep(0.16, 0.0, min(within, 1.0 - within)) * upright * smoothstep(0.3, 0.6, chance(vec3(layer, floor(p.xz / 90.0))));
        float tone = 4.5 + (band - 0.5) * 1.5 * upright + (own - 0.5) * 0.9 + (fine - 0.5) * 1.7 + (grain - 0.5) * 1.3 * close - 2.0 * seam;
        // Its edges are knocked off and lighter, right behind them it is darkest.
        tone += 1.5 * smoothstep(5.0, 1.0, vRim) - 0.5 * smoothstep(3.0, 8.0, vRim) * smoothstep(22.0, 9.0, vRim);
        color = rockOf(sort, tone);
        // Water has run through the joints for ages.
        color = mix(color, ink(EARTH, tone + 0.6), 0.45 * smoothstep(0.56, 0.76, lumps(p / 88.0 + 17.0)));
    }
    else if (coat == ${Coat.Old}) {
        color = rockOf(sort, 3.4 + (broad - 0.5) * 1.6 + (fine - 0.5) * 2.4 + (grain - 0.5) * close);
        float moss = lumps(p / 120.0 + 5.0) + (fine - 0.5) * 0.5, shade = own;
        if (sort == ${RockSort.Cliff}) {
            // The blocks of the wall that it was a part of.
            float along = abs(vFace.x) > abs(vFace.z) ? p.z : p.x, block = along / 74.0 + band * 5.0 + (broad - 0.5) * 2.0, inside = fract(block);
            float edge = min(min(inside, 1.0 - inside) * 74.0, min(within, 1.0 - within) * 26.0);
            shade = chance(vec3(floor(block), layer, 1.0));
            color *= (0.82 + shade * 0.3) * (edge < 3.5 ? 0.62 : 1.0) * (within > 0.8 ? 1.12 : 1.0);
        }
        color = moss > 0.78 && (sort == ${RockSort.Cliff} || sort == ${RockSort.Greystone}) ? ink(MOSS, 2.4 + (grain - 0.5) * 2.6 + 0.8 * shade) : color;
    }
    else {
        float tone = 3.6 + (broad - 0.5) * 2.2 + (fine - 0.5) * 1.8 + (grain - 0.5) * 2.4 * close;
        color = coat == ${Coat.Meadow} ? mix(ink(SHADE, tone + 0.6), ink(MEADOW, tone + 0.4), smoothstep(0.3, 0.7, lumps(p / 420.0 + 3.0)))
            : coat == ${Coat.Snow} ? ink(SNOW, tone + 2.4) : coat == ${Coat.Sand} ? ink(SAND, tone + 0.8) : coat == ${Coat.Paving} ? ink(PAVING, tone) : ink(EARTH, tone);
        // Where it was torn, the earth shows.
        color = mix(color, ink(EARTH, 2.2 + grain), (1.0 - smoothstep(1.0, 5.0 + 6.0 * fine, vRim)) * 0.85);
        snow = uClimate.x;
    }
    // Earth with its roots lies on the rock.
    float soil = coat > ${Coat.Fresh} ? 0.0 : smoothstep(3.0, -3.0, vRock.w - ${SOIL.toFixed(1)} * (0.45 + 1.3 * fine));
    color = mix(color, ink(EARTH, 1.7 + 2.4 * grain), soil);
    if (close > 0.0) {
        vec3 q = p / 11.0;
        normal = normalize(normal + (vec3(lumps(q + 31.0), lumps(q + 57.0), lumps(q + 83.0)) - 0.5) * 0.75 * close);
    }
    color *= 1.0 - 0.28 * uClimate.y;
    color = mix(color, vec3(0.72, 0.66, 0.56), vDirt.y * (0.25 + 0.45 * clamp(normal.y, 0.0, 1.0)) * (0.6 + 0.8 * fine) * (1.0 - 0.8 * uClimate.y));
    color = mix(color, vec3(0.93, 0.95, 0.99), snow * smoothstep(0.35, 0.6, normal.y));
    color *= 1.0 - 0.8 * vDirt.x * (0.6 + 0.6 * fine);
    writeSurface(color, normal, gloss, 0.0, int(vKind.z));
#endif
}`;
