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
/** Soot and dust, 0..1, 1 for a stone that is no part of a larger block any more, and the snow that has fallen on it since it lies there. */
flat out vec4 vDirt;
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
    float dirt = floor(move.w);
    vDirt = vec4(mod(dirt, 128.0) / 127.0, fract(move.w), step(127.5, mod(dirt, 256.0)), floor(dirt / 256.0) / 63.0);
    // One that is not there has no turn at all.
    gl_Position = dot(turn, turn) < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(turned(turn, aPlace.xyz) + move.xyz, 1.0);
}`;
export const STONE_FRAGMENT_SHADER = `
in vec4 vRock;
in vec3 vNormal;
in float vRim;
flat in vec3 vFace;
flat in uvec3 vKind;
flat in vec4 vDirt;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** World units per pixel. */
uniform vec2 uPixel3;
${ramp('ROCK', LAND_TONES.ROCK)}
${ramp('STONE', LAND_TONES.STONE)}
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
/** The inside of a cliff has never seen sun or rain: as light and clean as the wall that it left behind and the stones that stay. */
vec3 insideOf(float tone, float bright) {
    return mix(ink(ROCK, tone), ink(STONE, tone - 0.35 + 0.5 * bright), bright);
}
/** The rock that a stone was cut from. */
vec3 rockOf(int sort, float tone) {
    return sort == ${RockSort.Sandstone} ? ink(SANDSTONE, tone + 0.3) : sort == ${RockSort.Redstone} ? ink(REDSTONE, tone + 0.2) : ink(ROCK, tone);
}
/** Rock splits into flat facets that meet in straight creases. xyz: which way one leans, w: a number of its own. */
vec4 facetAt(vec2 p, float kind) {
    vec2 cell = floor(p - 0.5), found = cell;
    float nearest = 9.0;
    for (int i = 0; i < 4; i++) {
        vec2 at = cell + vec2(float(i % 2), float(i / 2)), way = p - at - 0.5 - 0.62 * (vec2(chance(vec3(at, kind)), chance(vec3(at, kind + 4.0))) - 0.5);
        // Corners instead of bubbles.
        float far = max(abs(way.x + 0.4 * way.y), abs(way.y - 0.3 * way.x)) + 0.4 * min(abs(way.x), abs(way.y));
        if (far < nearest) {
            nearest = far;
            found = at;
        }
    }
    return vec4(chance(vec3(found, kind + 1.0)) - 0.5, chance(vec3(found, kind + 2.0)) - 0.5, chance(vec3(found, kind + 3.0)) - 0.5, chance(vec3(found, kind + 5.0)));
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
    float gloss = 0.5 * uClimate.y, snow = 0.0;
    if (coat == ${Coat.Fresh}) {
        // Seen on its most open side. Facets are longer along the layers, and small ones lie within the large ones.
        vec2 flatly = abs(vFace.y) > 0.65 ? p.xz : vec2((abs(vFace.x) > abs(vFace.z) ? p.z : p.x) + 0.3 * p.y, p.y * 1.45);
        flatly += (vec2(fine, broad) - 0.5) * 16.0;
        vec4 facet = facetAt(flatly / 61.0 + own * 17.0, 1.0), flake = facetAt(flatly / 23.0 + own * 29.0, 11.0);
        float few = step(0.45, flake.w);
        normal = normalize(normal + facet.xyz * 0.75 + flake.xyz * 0.6 * few * close);
        // Some of the layers are softer and have crumbled along a part of their seam.
        float seam = smoothstep(0.1, 0.02, min(within, 1.0 - within)) * smoothstep(0.55, 0.75, lumps(vec3(p.x / 41.0, layer * 3.0, p.z / 41.0))) * step(0.5, band);
        float tone = 4.5 + (band - 0.5) * 1.1 * upright + (facet.w - 0.5) * 0.9 + (flake.w - 0.6) * 0.9 * few * close + (own - 0.5) * 1.1 + (fine - 0.5) * 0.5 + (grain - 0.5) * 1.2 * close - 1.4 * seam * upright;
        // Its edges have splintered and are lighter here and there.
        tone += 0.9 * smoothstep(2.6, 0.6, vRim) * smoothstep(0.5, 0.75, lumps(p / 15.0 + 3.0)) * vDirt.z;
        color = sort == ${RockSort.Cliff} ? insideOf(tone, 0.62 + 0.38 * own) : rockOf(sort, tone + 0.3);
        // Water has run through some of the joints for ages.
        color = mix(color, ink(EARTH, tone + 0.6), 0.4 * smoothstep(0.62, 0.8, lumps(p / 88.0 + 17.0)));
    }
    else if (coat == ${Coat.Old}) {
        float moss = lumps(p / 120.0 + 5.0) + (fine - 0.5) * 0.5, shade = own, tone = 3.3 + (broad - 0.5) * 1.4 + (fine - 0.5) * 1.9 + (grain - 0.5) * close;
        if (sort == ${RockSort.Cliff}) {
            // The folds and ledges that the wall had where it broke off: upright, uneven, each of them lit in its own way.
            float along = abs(vFace.x) > abs(vFace.z) ? p.z : p.x, storey = high / 2.6 + 0.7 * lumps(vec3(along / 120.0, 3.0, 1.0)), row = floor(storey), rise = storey - row;
            float fold = along / 47.0 + chance(vec3(row, 9.0, 2.0)) * 7.0 + (lumps(vec3(along / 60.0, p.y / 210.0, 5.0)) - 0.5) * 1.6, number = floor(fold), inside = fold - number;
            shade = chance(vec3(number, row, 4.0));
            float ledge = step(0.4, chance(vec3(number, row, 6.0)));
            tone += (shade - 0.5) * 1.7 - 1.7 * smoothstep(0.09, 0.02, min(inside, 1.0 - inside)) + 1.1 * ledge * smoothstep(0.86, 0.94, rise) - 1.3 * ledge * smoothstep(0.13, 0.02, rise);
            tone -= 0.8 * smoothstep(0.62, 0.8, lumps(vec3(along / 34.0, p.y / 260.0, 8.0)));
            moss += ledge * smoothstep(0.84, 0.92, rise) * 0.34 * step(0.45, broad);
            // The sides of a fold turn to the left and to the right.
            normal = normalize(normal + cross(normal, vec3(0.0, 1.0, 0.0)) * (shade - 0.5) * 0.9);
        }
        color = rockOf(sort, tone);
        color = moss + (grain - 0.5) * 0.3 > 0.82 && (sort == ${RockSort.Cliff} || sort == ${RockSort.Greystone}) ? ink(MOSS, 2.4 + (grain - 0.5) * 2.6 + 0.8 * shade) : color;
    }
    else {
        // Blades stand in tufts, and what has come down with the rock is bruised and full of dust.
        float tuft = lumps(vec3(p.x / 5.0, p.y / 9.0, p.z / 13.0)), tone = 3.0 + (broad - 0.5) * 2.0 + (fine - 0.5) * 2.4 + (tuft - 0.5) * 3.2 * close;
        color = coat == ${Coat.Meadow} ? mix(ink(SHADE, tone + 0.9), ink(MEADOW, tone + 0.2), smoothstep(0.35, 0.75, lumps(p / 130.0 + 3.0)))
            : coat == ${Coat.Sand} ? ink(SAND, tone + 1.4) : coat == ${Coat.Paving} ? ink(PAVING, tone + 0.6) : ink(EARTH, tone);
        // Where it was torn, the earth shows: along its edge in lobes, and in rags within.
        float torn = max(1.0 - smoothstep(2.0, 5.0 + 34.0 * fine * fine, vRim), coat == ${Coat.Paving} ? 0.0 : smoothstep(0.56, 0.66, lumps(p / 44.0 + 9.0) + (grain - 0.5) * 0.25));
        color = mix(color, ink(EARTH, 1.8 + 2.2 * grain), torn * 0.92 * vDirt.z);
        if (coat == ${Coat.Snow}) {
            // The fall has shaken most of it off. A crust with a sharp edge is left where the side does not hang over, and thin remains on frozen earth.
            float crust = lumps(p / 40.0 + 21.0) * 0.8 + fine * 0.35 + clamp(normal.y, -0.6, 0.9) * 0.55 - 0.72 - 0.25 * torn;
            color = mix(ink(EARTH, 2.4 + 1.6 * grain + 0.8 * fine), ink(SNOW, 3.4 + 2.6 * grain), 0.35 * smoothstep(-0.3, 0.0, crust));
            color = mix(color, ink(SNOW, 5.4 + (fine - 0.5) * 1.4 + 0.6 * grain), smoothstep(0.0, 0.03, crust));
        }
        snow = uClimate.x;
    }
    // Earth with its roots lies on the rock, reaches down into it in pockets and ends in crumbs.
    float soil = coat > ${Coat.Fresh} ? 0.0 : smoothstep(2.5, -2.5, vRock.w - ${SOIL.toFixed(1)} * (0.15 + 3.4 * broad * fine + 1.1 * (grain - 0.4) * close));
    color = mix(color, ink(EARTH, 1.5 + 2.0 * grain + 1.6 * fine), soil);
    // Broken sides are never flat.
    vec3 bent = p / 52.0;
    normal = normalize(normal + (vec3(lumps(bent + 31.0), lumps(bent + 57.0), lumps(bent + 83.0)) - 0.5) * (coat > ${Coat.Fresh} ? 0.3 : 0.22));
    if (close > 0.0) {
        vec3 q = p / 11.0;
        normal = normalize(normal + (vec3(lumps(q + 31.0), lumps(q + 57.0), lumps(q + 83.0)) - 0.5) * (coat == ${Coat.Fresh} ? 0.3 : 0.75) * close);
    }
    // As dark as the stones that stay, which lie between them.
    color *= mix(vec3(1.0), vec3(0.62, 0.65, 0.72), uClimate.y);
    color = mix(color, vec3(0.72, 0.66, 0.56), vDirt.y * (0.25 + 0.45 * clamp(normal.y, 0.0, 1.0)) * (0.6 + 0.8 * fine) * (1.0 - 0.8 * uClimate.y));
    snow = max(snow, vDirt.w);
    // It lies on what is level first, in patches with a clear edge, as it does on all other stones.
    float lying = snow * 1.25 - 0.1 - (1.0 - clamp((normal.y - 0.2) * 1.6, 0.0, 1.0)) * 0.95 - broad * 0.3 - fine * 0.2 - grain * 0.12;
    color = mix(color, ink(SNOW, 5.6 + (fine - 0.5) * 1.2), snow > 0.0 ? smoothstep(0.0, 0.08, lying) : 0.0);
    color *= 1.0 - 0.8 * vDirt.x * (0.6 + 0.6 * fine);
    writeSurface(color, normal, gloss, 0.0, int(vKind.z));
#endif
}`;
