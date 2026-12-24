import { NOISE_SIZE, NOISE_TEXEL } from "../../terrain/terrainNoise";
import { MAP_PIXELS, toGlsl, type Tone } from "../../weather/layers/WeatherLayer";
/** What the ground of a tile does with the traces of war. */
export enum Soil {
    /** Water and rock: nothing stays there. */
    None = 0,
    /** Streets: soot and litter, but nothing that burns. */
    Hard = 1,
    Bare = 2,
    Grass = 3,
    Snow = 4
}
const CHURNED: readonly Tone[] = [[0.082, 0.062, 0.045], [0.133, 0.1, 0.067], [0.204, 0.153, 0.098], [0.29, 0.22, 0.137]];
const STRAW: readonly Tone[] = [[0.27, 0.225, 0.094], [0.365, 0.31, 0.133]];
/** World units for a pixel of the litter in the 3D view. */
const LITTER_UNITS = 5;
/** World units above and below the ground of the map over which the traces fade away in the 3D view: on stones and machines, and over holes. */
const ABOVE = [9, 30], BELOW = [7, 24];
export const SCAR_VERTEX_SHADER = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 position;
in vec2 aSoil;
out vec2 vPlace;
out vec2 vMap;
flat out float vSoil;
out float vBroken;
out float vDistance;
${MAP_PIXELS}
void main() {
    vPlace = position.xz;
    vSoil = aSoil.x;
    vBroken = aSoil.y;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vDistance = -view.z;
    // In front of the tile images and of the changed ground, which stands 16 units before them.
    view.z += 17.0;
    gl_Position = projectionMatrix * view;
    vMap = toMapPixels(gl_Position.xy / gl_Position.w);
}`;
/** Everything sticks to the map, whichever way the camera looks. */
export const SCAR_FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform sampler2D uWar;
uniform vec2 uSize;
/** Distance to the bank, positive on the water, and the part of the map that it is known for. */
uniform highp sampler2D uShore;
uniform vec4 uField;
/** What is missing of the grass (green), and the size of the map that it belongs to, 0 as long as nobody knows. */
uniform highp sampler2D uTurf;
uniform vec2 uTurfSize;
uniform vec3 uLight;
uniform float uPixel;
uniform float uSolid;
/** Distance of what is seen in the 3D view, 1 = uFar world units, and the way to the viewer. */
uniform highp sampler2D uSolidDepth;
uniform float uFar;
uniform vec3 uBack;
in vec2 vPlace;
in vec2 vMap;
flat in float vSoil;
/** 1 where rock has broken. */
in float vBroken;
in float vDistance;
out vec4 fragColor;
const vec3 CHURNED[${CHURNED.length}] = vec3[](${toGlsl(CHURNED)});
const vec3 STRAW[${STRAW.length}] = vec3[](${toGlsl(STRAW)});
const vec3 ASH = vec3(0.45, 0.435, 0.415);
const vec3 DIRTY_SNOW = vec3(0.43, 0.44, 0.46);
/** World units between two places where litter can lie. */
const float SPACING = 74.0;
vec3 scatter(vec2 at) {
    vec3 p = fract(vec3(at.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
}
vec3 color;
float cover;
void put(vec3 tone, float share) {
    color = mix(color * cover, tone, share);
    cover = 1.0 - (1.0 - cover) * (1.0 - share);
    color /= max(cover, 0.001);
}
/** Cartridge cases, splinters and stones, each a few pixels big. @param at Pixels away from the middle, y down */
void drawLitter(vec2 at, vec3 luck) {
    vec2 p = floor(at);
    if (luck.y < 0.3) {
        float slant = luck.z < 0.5 ? 0.0 : p.x;
        if (p.x >= -1.0 && p.x <= 1.0 && p.y == slant) {
            put(p.x < 0.0 ? vec3(0.8, 0.66, 0.34) : vec3(0.47, 0.33, 0.12), 1.0);
        }
        else if (p.x >= -1.0 && p.x <= 1.0 && p.y == slant + 1.0) {
            put(vec3(0.05, 0.04, 0.03), 0.45);
        }
    }
    else if (luck.y < 0.68) {
        float way = luck.z < 0.33 ? 0.5 : luck.z < 0.66 ? -0.5 : 0.0;
        float line = p.y - floor(p.x * way);
        if (abs(p.x) <= 2.0 + luck.z * 2.0 && (line == 0.0 || line == 1.0)) {
            put(line == 0.0 ? vec3(0.33, 0.23, 0.13) : vec3(0.08, 0.06, 0.04), line == 0.0 ? 1.0 : 0.6);
        }
    }
    else if (dot(p * vec2(1.0, 1.4), p * vec2(1.0, 1.4)) < 3.5 + luck.z * 2.0) {
        put(p.y < 0.0 && p.x < 1.0 ? vec3(0.45, 0.43, 0.4) : p.y > 0.0 ? vec3(0.1, 0.09, 0.08) : vec3(0.27, 0.26, 0.24), 1.0);
    }
}
void main() {
    int soil = int(vSoil + 0.5);
    vec2 way = uSolid > 0.5 ? vec2(0.0) : (floor(vMap) + 0.5 - vMap) * uPixel * vec2(1.0, -1.0);
    mat2 stride = mat2(dFdx(vPlace), dFdy(vPlace));
    vec2 place = vPlace + stride * way;
    float clings = 1.0;
    if (uSolid > 0.5) {
        // The traces lie on the ground as it is seen, not on the flat one of the map: that one would span every hole like a pane of
        // brown glass. Broken rock shows its own fresh faces, soot and craters.
        float nearer = vDistance - texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uFar, above = nearer * uBack.y;
        clings = smoothstep(${ABOVE[1].toFixed(1)}, ${ABOVE[0].toFixed(1)}, above) * smoothstep(-${BELOW[1].toFixed(1)}, -${BELOW[0].toFixed(1)}, above) * smoothstep(0.95, 0.35, vBroken);
        if (clings <= 0.0) {
            discard;
        }
        place += uBack.xz * nearer;
    }
    vec4 war = texture(uWar, place / uSize) * clings;
    if (soil == ${Soil.None} || war.g + war.b + war.a < 0.02) {
        discard;
    }
    // The coast runs through the tiles. Waves wash off what is left on the beach.
    float dry = 1.0;
    vec2 coast = (place - uField.xy) / max(uField.zw, 1.0);
    if (uField.z > 0.0 && clamp(coast, 0.0, 1.0) == coast) {
        dry = smoothstep(-4.0, -44.0, textureLod(uShore, coast, 0.0).r);
        if (dry <= 0.0) {
            discard;
        }
    }
    color = vec3(0.0);
    cover = 0.0;
    vec2 at = place / ${(NOISE_SIZE * NOISE_TEXEL).toFixed(1)};
    vec4 broad = texture(uNoise, at);
    vec4 fine = texture(uNoise, at * 5.0 + 0.37);
    float shape = broad.g * 0.62 + fine.g * 0.38;
    // The scars shrink from the outside while the ground grows over.
    float burn = war.g * (soil == ${Soil.Hard} ? 0.45 : 0.86) - shape;
    if (uSolid * uTurfSize.x > 0.5 && soil == ${Soil.Grass}) {
        // Where a meadow lives or comes back nothing lies on its blades.
        burn = min(burn, 0.5 * smoothstep(0.35, 0.85, textureLod(uTurf, place / uTurfSize, 0.0).g) - 0.12);
    }
    if (burn > 0.0) {
        float tone = clamp((fine.b - 0.5) * 3.4 + 2.2 - burn * 3.2, 0.0, 3.0);
        if (soil == ${Soil.Hard}) {
            put(CHURNED[0], floor(min(1.0, burn * 4.0) * 4.0) * 0.09);
        }
        else if (burn < 0.07 && soil == ${Soil.Grass}) {
            // Where the shells have dug up everything there is no grass left that could wither.
            put(STRAW[fine.a > 0.5 ? 1 : 0], 0.6 * smoothstep(0.62, 0.42, war.g));
        }
        else if (uSolid > 0.5) {
            put(mix(CHURNED[int(tone)], CHURNED[min(int(tone) + 1, ${CHURNED.length - 1})], fract(tone)), 0.76 * smoothstep(0.0, 0.24, burn));
        }
        else {
            put(CHURNED[int(tone)], burn < 0.13 ? 0.55 : 0.78);
        }
    }
    // Thin grey dust that lies in drifts, on snow everywhere.
    float ash = war.b - (0.3 * broad.b + 0.3 * fine.g) * (soil == ${Soil.Snow} ? 0.35 : 1.0);
    if (ash > 0.0) {
        put(soil == ${Soil.Snow} ? DIRTY_SNOW : ASH, uSolid > 0.5 ? min(0.5, ash * 1.1) : 0.12 + 0.1 * min(4.0, floor(ash * 9.0)));
        if (fine.a > 0.86) {
            put(ASH * (soil == ${Soil.Snow} ? 0.6 : 1.3), 0.5);
        }
    }
    vec2 spot = floor(place / SPACING);
    vec3 luck = scatter(spot);
    // It lies in heaps.
    if (luck.x < war.a * (0.06 + 0.6 * smoothstep(0.42, 0.72, texture(uNoise, at * 2.0 + 0.61).b))) {
        vec2 middle = (spot + 0.25 + 0.5 * luck.yz) * SPACING;
        vec2 away = inverse(stride) * (place - middle) / uPixel;
        if (uSolid > 0.5) {
            // It lies on the ground and turns with it, and it is smaller than in the classic view.
            float turn = luck.x * 90.0;
            away = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (place - middle) / ${LITTER_UNITS.toFixed(1)};
        }
        drawLitter(vec2(away.x, -away.y) + 0.5, fract(luck * 7.31));
    }
    cover *= dry;
    if (cover < 0.01) {
        discard;
    }
    fragColor = vec4(color * cover * uLight, 1.0 - cover);
}`;
