import { ROAD_MARKS } from "../breach/road/roadPainter";
import { PACKED_SCALE, WAVE_ZERO } from "./crater/PitLayer";
import { PIT_SHADER } from "./crater/pitShader";
import { LEAST_GRIT } from "./crater/strata";
import { PUDDLE_DEPTH } from "./TerrainFlow";
import { Tone, TONE_STEPS } from "./terrainTones";
import { Surface } from "../core/GroundModel";
import { BREAK_BITS, LAND_KINDS, PLAIN_BIT } from "./paint/landKinds";
import { FROST } from "./paint/frost";
import { LAND_PAINTER } from "./paint/landPainter";
import { RAIN_RINGS } from "./paint/rainRings";
import { CELL, PAGE, PAGE_SIZE, STRIDE } from "./TerrainPage";
import { ROOTS, STAGES } from "./turf/turfRules";
import { TURF_MAP } from "./turf/turfShader";
/** How values of a page are stored in one byte each. */
export const RELIEF_ZERO = 200;
export const WATER_SCALE = 1.4;
export const FLUID_SCALE = 100;
export const COVER_FULL = 127;
export const RED_SCALE = 90;
/** Tile pictures are a pixel wider than the tile. This covers it where no ground of the same height goes on behind it. */
export const OVERLAP = 16;
/**
 * Way towards the viewer, in front of the tile images, which stand upright at the far corner of their tile. On the back
 * of a hill that corner is less than two pixels away from the ground of the tile behind it.
 */
export const TOWARDS_VIEWER = 16;
/** Way over flat ground per unit of height along a line of sight. */
const REACH = "1.2247";
export const TERRAIN_VERTEX_SHADER = `
precision highp float;
precision highp int;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform highp sampler2D uPages;
uniform highp sampler2D uTiles;
uniform highp sampler2D uPartNumbers;
uniform vec4 uWeather;
uniform float uMud;
uniform float uWaves;
/** 1 while the ground is painted without the pictures of the map, where water hides what lies behind it too. */
uniform float uAlone;
in vec3 position;
in vec2 aTile;
in vec2 aSlope;
out vec2 vPlace;
out vec2 vSlope;
flat out vec2 vTile;
void main() {
    ivec2 tile = ivec2(aTile + 0.5);
    vPlace = position.xz;
    vSlope = aSlope;
    vTile = aTile;
    int surface = int(texelFetch(uTiles, tile, 0).a * 255.0 + 0.5) & 7;
#if PAINTED > 0
    bool wanted = surface != ${Surface.Water} || uWaves + uAlone > 0.0 || texelFetch(uPartNumbers, tile, 0).rg != vec2(0.0);
#else
    // Two texels per page: slot, depth and rim height, then one bit per tile that has changed.
    vec4 bits = texelFetch(uPages, ivec2((tile.x >> 2) * 2 + 1, tile.y >> 2), 0) * 255.0 + 0.5;
    int mask = int(bits.r) | (int(bits.g) << 8);
    bool changed = ((mask >> ((tile.x & 3) + (tile.y & 3) * 4)) & 1) == 1;
    vec2 number = texelFetch(uPartNumbers, tile, 0).rg;
    bool mixed = number.r + number.g > 0.0;
    bool wanted = surface == ${Surface.Water} ? uWaves > 0.0 || (mixed && uWeather.x + uWeather.y > 0.01)
        : changed || uWeather.x + uMud > 0.01 || (uWeather.y > 0.01 && (mixed || (surface != ${Surface.Snow} && surface != ${Surface.Rock})));
#endif
    if (!wanted) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    view.z += ${TOWARDS_VIEWER.toFixed(1)};
    gl_Position = projectionMatrix * view;
}`;
export const TERRAIN_FRAGMENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2DArray uGround;
uniform sampler2DArray uMarks;
uniform sampler2DArray uMuds;
uniform highp sampler2D uPages;
uniform highp sampler2D uTones;
uniform vec4 uOrigin;
uniform float uPixel;
/** Wetness, snow, puddle level, rain. */
uniform vec4 uWeather;
/** How soaked untouched ground is. */
uniform float uMud;
uniform vec3 uAmbient;
uniform float uFrozen;
uniform float uParched;
uniform float uWaves;
${LAND_KINDS}
#if PAINTED > 0
${TURF_MAP}
${LAND_PAINTER}
#else
uniform highp sampler2D uNoise;
uniform float uTime;
${RAIN_RINGS}
#endif
${FROST}
in vec2 vPlace;
in vec2 vSlope;
flat in vec2 vTile;
out vec4 fragColor;
const vec3 LIGHT = vec3(-0.857, 0.5, -0.125);
const float BLOOD = ${(255 / FLUID_SCALE).toFixed(2)};
const float COVER = ${(255 / COVER_FULL).toFixed(4)};
const vec4 UNTOUCHED_GROUND = vec4(${RELIEF_ZERO}.0 / 255.0, 0.0, 0.0, 0.0);
const vec4 UNTOUCHED_MARKS = vec4(0.0, 0.0, ${COVER_FULL}.0 / 255.0, 0.0);
vec2 page;
float slot;
float bayer2(vec2 p) {
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}
float bayer4(vec2 p) {
    p = mod(p, 4.0);
    return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}
void enter(vec2 p) {
    vec2 at = floor(p / ${PAGE_SIZE}.0);
    if (at != page) {
        page = at;
        ivec2 texel = ivec2(at.x * 2.0, at.y);
        ivec2 size = textureSize(uPages, 0);
        slot = texel.x < 0 || texel.y < 0 || texel.x >= size.x || texel.y >= size.y ? 0.0
            : floor(texelFetch(uPages, texel, 0).r * 255.0 + 0.5);
    }
}
vec3 locate(vec2 p) {
    return vec3((p / ${CELL}.0 - page * ${PAGE}.0 + 1.0) / ${STRIDE}.0, slot - 1.0);
}
/** Relief, water, bare soil, soot. */
vec4 ground(vec2 p) {
    enter(p);
    return slot < 0.5 ? UNTOUCHED_GROUND : textureLod(uGround, locate(p), 0.0);
}
/** Blood, oil, snow with the blood in it, dried blood. */
vec4 marks(vec2 p) {
    enter(p);
    return slot < 0.5 ? UNTOUCHED_MARKS : textureLod(uMarks, locate(p), 0.0);
}
/** Extra water in churned earth, crust of dried mud, broken stones, their dust. */
vec4 muds(vec2 p) {
    enter(p);
    return slot < 0.5 ? vec4(0.0) : textureLod(uMuds, locate(p), 0.0);
}
/** Height of the ground or of the water on it. */
float heightOf(vec4 g) {
    return g.r * 255.0 - ${RELIEF_ZERO}.0 + g.g * ${(255 / WATER_SCALE).toFixed(1)};
}
float hollow(vec2 p) {
    return 0.62 * textureLod(uNoise, p / 4096.0, 0.0).r + 0.38 * textureLod(uNoise, (p / 11.3 + vec2(71.0, 23.0)) / 256.0, 0.0).r;
}
/** Light that moves over water. */
float glitter(vec2 p) {
    float a = textureLod(uNoise, (p + vec2(uTime * 13.0, uTime * 6.0)) / 1900.0, 0.0).g;
    float b = textureLod(uNoise, (p * vec2(1.0, 1.3) - vec2(uTime * 9.0, -uTime * 11.0)) / 1300.0, 0.0).g;
    return a * b;
}
/** Light on the ripples of the open sea: short level dashes, more of them where it glitters. Negative in the troughs. */
float glints(vec2 p) {
    float shine = glitter(p);
    float column = (p.x - p.y) * ${(30 / 256).toFixed(6)};
    float row = floor((p.x + p.y) * ${(15 / 256).toFixed(6)});
    float drift = uTime * (fract(row * 0.5) > 0.25 ? 1.3 : -0.9);
    float dash = textureLod(uNoise, vec2(column / 3.2 + drift + row * 61.0, row * 37.0 + 0.5) / 256.0, 0.0).g;
    return 0.13 * step(1.0 - shine * 0.42, dash) + 0.22 * step(1.0 - shine * 0.13, dash) - 0.12 * step(dash, 0.16 - shine * 0.3);
}
vec3 pick(int row, float tone) {
    return texelFetch(uTones, ivec2(int(clamp(tone, 0.0, ${TONE_STEPS - 1}.0)), row), 0).rgb;
}
/** Lays a colour of some strength over a film. */
vec4 layOver(vec4 film, vec3 color, float strength) {
    return film * (1.0 - strength) + vec4(color * strength, strength);
}
#if PAINTED > 0
/** Steps of tone: hills are shaded softly, craters and ruts deeply. */
float shadeOf(float light, float change) {
    return clamp((light - 1.0) * 2.0, -1.4, 1.2) + clamp(change * 3.4, -3.0, 2.2);
}
#endif
float lightOn(vec2 slope) {
    return max(0.0, slope.x * -LIGHT.x + LIGHT.y + slope.y * -LIGHT.z) / (LIGHT.y * length(vec3(slope, 1.0)));
}
/** The kind of ground at a place, with the border that the picture gives it. */
int groundAt(vec2 p) {
#if PAINTED > 0
    return landPlain ? kindAt(p) : bordered(p, kindAt(p));
#else
    return kindAt(p);
#endif
}
${PIT_SHADER}
${ROAD_MARKS}
void main() {
    vec2 cell = floor((gl_FragCoord.xy - uOrigin.zw) / uPixel);
    vec2 shift = (cell + 0.5) * uPixel - (gl_FragCoord.xy - uOrigin.xy);
    vec2 place = vPlace + dFdx(vPlace) * shift.x + dFdy(vPlace) * shift.y;
#if PAINTED > 0
    // Clean steps of colour, as painted.
    float threshold = 0.5;
#else
    float threshold = bayer4(cell);
#endif
    float grain = texelFetch(uNoise, ivec2(cell) & 255, 0).a;
    ivec2 tile = ivec2(vTile + 0.5);
    // The mesh reaches further at the far edge of a plateau: a little to cover it, more for blades that stand out over it.
    vec2 inside = clamp(place, vec2(tile) * 256.0 + 0.5, vec2(tile) * 256.0 + 255.5);
    vec2 beyond = place - inside;
    float rim = max(-beyond.x, -beyond.y);
    bool isRim = rim > ${OVERLAP}.0;
    place = inside;
    vec4 info = texelFetch(uTiles, tile, 0);
    vec3 lamp = info.rgb * 1.99 * uAmbient;
    int code = int(info.a * 255.0 + 0.5);
    int surface = partKind(place, tile, code & 7);
#if PAINTED > 0
    landPlain = (code & ${PLAIN_BIT}) != 0;
    surface = landPlain ? surface : bordered(place, surface);
#endif
#if PAINTED > 1
    landPlain = landPlain || isRim;
    bool standsOut = isSoft(surface);
#else
    const bool standsOut = false;
#endif
    if (isRim && !standsOut) {
        discard;
    }
    if (surface == ${Surface.Water}) {
        float shine = uWaves > 0.0 ? glints(place) * uWaves : 0.0;
        fragColor = vec4(vec3(0.62, 0.86, 1.0) * max(shine, 0.0) * lamp, max(-shine, 0.0));
        return;
    }
    ivec2 at = tile >> 2;
    vec3 known = floor(texelFetch(uPages, ivec2(at.x * 2, at.y), 0).rgb * 255.0 + 0.5);
    page = vec2(at);
    slot = known.r;
    float roots = 0.0;
#if PAINTED > 0
    vec4 turf = turfAt(place);
    landBare = bareIn(turf);
    landAsh = turf.b;
    landWintry = surface == ${Surface.Snow};
    landWithered = turf.a;
    landHurt = landBare + landAsh + landWithered + dot(turfAt(place - uView * 60.0), vec4(0.0, 1.0, 1.0, 1.0)) > 0.0;
    // Living turf holds the earth: under grass it only gets wet.
    roots = surface == ${Surface.Grass} ? ${ROOTS.toFixed(2)} * (1.0 - landBare) : 0.0;
#endif
    // Dry and untouched, like most of the map most of the time.
    bool isIdle = slot < 0.5 && uWeather.x + uWeather.y + uWeather.z + uMud < 0.004;
    vec2 p = place;
    float height = 0.0;
    vec4 g = UNTOUCHED_GROUND;
    vec4 m = UNTOUCHED_MARKS;
    vec2 slope = vSlope;
    if (slot > 0.5) {
#if STEPS > 0
        if (known.g + known.b > 5.0) {
            // Follows the line of sight down until it meets the ground: this makes craters deep.
            float reach = clamp(${REACH} * 0.5 * abs(dFdy(vPlace.x + vPlace.y) / dFdx(vPlace.x - vPlace.y)), 0.5, 3.0);
            // The levels it looks at are the same however deep the page is, or a new crater would make the old ones beside it flicker.
            float span = known.b + known.g + 1.0;
            float stride = 6.0;
            for (int i = 0; i < 6 && span + stride > stride * float(STEPS); i++) {
                stride *= 2.0;
            }
            float top = ceil(known.b / stride) * stride;
            int steps = int(ceil((top + known.g + 1.0) / stride));
            float above = max(0.0, top - heightOf(ground(place + reach * top)));
            height = -known.g;
            for (int i = 1; i <= STEPS && i <= steps; i++) {
                float level = top - stride * float(i);
                float gap = level - heightOf(ground(place + reach * level));
                if (gap <= 0.0) {
                    // Walls are steep, so the last step is divided further.
                    for (int half_ = 0; half_ < 6 && stride > 4.0; half_++) {
                        stride *= 0.5;
                        float middle = level + stride;
                        float between = middle - heightOf(ground(place + reach * middle));
                        if (between <= 0.0) {
                            level = middle;
                            gap = between;
                        }
                        else {
                            above = between;
                        }
                    }
                    height = level + stride * (-gap / max(0.001, above - gap));
                    break;
                }
                above = gap;
            }
            p = place + reach * height;
            surface = groundAt(p);
        }
#endif
        g = ground(p);
        m = marks(p);
#if STEPS > 0
        slope.x += (heightOf(ground(p + vec2(12.0, 0.0))) - heightOf(ground(p - vec2(12.0, 0.0)))) / 24.0;
        slope.y += (heightOf(ground(p + vec2(0.0, 12.0))) - heightOf(ground(p - vec2(0.0, 12.0)))) / 24.0;
#else
        float here = heightOf(g);
        slope.x += (heightOf(ground(p + vec2(16.0, 0.0))) - here) / 16.0;
        slope.y += (heightOf(ground(p + vec2(0.0, 16.0))) - here) / 16.0;
#endif
    }
    float light = lightOn(slope);
    // What craters and tracks add to the light on the slope of the map.
    float change = light - lightOn(vSlope);
#if STEPS > 0
    if (known.g > 8.0) {
        light *= 1.0 - shadowAt(p, heightOf(g));
    }
#endif
    float relief = g.r * 255.0 - ${RELIEF_ZERO}.0;
    float water = g.g * ${(255 / WATER_SCALE).toFixed(1)};
    float steep = smoothstep(0.08, 0.32, length(vSlope));
    // The painter shows how sand gets dark and firm.
    bool soaks = surface != ${Surface.Hard} && surface != ${Surface.Rock} && (PAINTED > 0 || surface != ${Surface.Sand});
    // Hollows get soft first, churned earth long before firm grass, slopes late.
    vec4 churned = muds(p);
    float dip = uMud + churned.r + uWeather.z > 0.0 ? hollow(p) : 1.0;
    float mud = soaks ? clamp(uMud * (1.5 + 0.6 * g.b) - 0.8 * dip - 0.45 * steep - roots + churned.r, 0.0, 1.0) : 0.0;
    float crust = churned.g * (1.0 - mud);
    if (uWeather.z > 0.0 && steep < 1.0 && surface <= ${Surface.Hard}) {
        float share = surface == ${Surface.Grass} ? 0.7 : 1.0;
        water = max(water, (uWeather.z - dip / share - steep) * ${PUDDLE_DEPTH}.0 - max(max(relief, -relief - 6.0), 0.0));
    }
    float blood = m.r * BLOOD;
    float oil = m.g * BLOOD;
    float cover = min(1.0, m.b * COVER);
    float red = max(0.0, m.b * 255.0 - ${COVER_FULL + 1}.0) / ${RED_SCALE}.0;
    float frost = frozenAt(p), wet = uWeather.x;
    // Only what a hit has moved comes from somewhere, not what wheels have pressed down.
    vec4 dug = pit(p);
    bool pitted = dug.g > ${LEAST_GRIT / 2} && (dug.r > 0.02 || relief < -5.0);
    bool deep = pitted && relief < -7.0;
    bool sea = deep && water > 0.6 && isSeaWater(p);
    // Snow that has fallen, or what is left of the snow of a winter map: how much more than needed lies here.
    float lies = -1.0;
    float drifts = 0.0;
    if (surface != ${Surface.Rock} && (water < 0.6 || (frost > 0.5 && !sea)) && !isIdle) {
        float amount = cover * (surface == ${Surface.Snow} ? 1.0 : uWeather.y);
        if (amount > 0.02) {
            vec4 noise = textureLod(uNoise, p / 4096.0, 0.0);
            drifts = noise.b - 0.5;
            // Old snow melts first on mud, new snow covers it again.
            lies = amount * 1.12 - noise.g * 0.8 - (PAINTED > 0 ? 0.05 + grain * 0.02 : grain * 0.12)
                - (surface == ${Surface.Hard} ? 0.1 : 0.0) - mud * 0.35 * (1.0 - uWeather.y);
            // It slips off steep walls, but not off every clod on the rim.
            lies -= pitted ? smoothstep(0.55, 1.1, length(slope - vSlope)) * (relief < -5.0 ? 0.9 : 0.25) : 0.0;
        }
    }
    bool isSlushy = PAINTED == 0 && frost < 0.5 && lies < 0.07 + 0.2 * mud && red < 0.05;
    float rough = grain - 0.5;
    // Clods and tufts: natural edges, not a regular pattern.
    float clump = isIdle ? 0.0 : textureLod(uNoise, p / 1330.0, 0.0).g * 0.7 + grain * 0.3;
    // Crumbs that were thrown far leave the ground between them as it is.
    bool isSprinkled = pitted && relief > -3.0 && isScattered(cell, dug, g.b);
    bool isBare = pitted && !isRim && !isSprinkled && (relief < -9.0 || g.b > 0.12 + 0.6 * clump);
    vec4 base = vec4(0.0);
    float lift = 0.0;
    bool isPainted = false;
#if PAINTED > 0
    landRise = clamp(dot(slope, uView), -0.4, 0.8);
    landShade = shadeOf(light - change, change);
    landCrust = crust;
    landFrost = frost;
    landRain = uWeather.w;
    vec2 edge = place - vec2(tile) * 256.0 + 256.0 * vec2(equal(ivec2(code) & ivec2(${BREAK_BITS[0]}, ${BREAK_BITS[2]}), ivec2(0)));
    landVerge = 1.0 - smoothstep(0.0, 110.0, min(edge.x, edge.y));
    p += isRim ? beyond : vec2(0.0);
    survey(p);
    isPainted = isSoft(surface) && !isBare;
    bool isWorn = surface != ${Surface.Snow} || cover < 0.98;
    landDug = pitted;
    Ground grown;
    if (isBare && surface == ${Surface.Grass} && landBare < ${STAGES.sprouts} && paintStanding(p, surface, 0.0, mud, grown)) {
        // Holes grow over too, from the rim down.
        isBare = false;
        isPainted = true;
        base = vec4(grown.color, 1.0);
        lift = grown.lift;
    }
    else if (!isBare) {
        base = coverLand(p, isWorn && surface == ${Surface.Snow} ? ${Surface.Soil} : surface, isWorn ? g.b : 0.0,
            isPainted && water > 0.0 ? max(mud, min(1.0, 0.35 + water * 0.12)) : mud, wet, isWorn ? lies : -1.0, lift);
    }
    if (isRim) {
        // What has its roots on the plateau and is not burnt, and the lumps of a bare edge.
        float way = rim * 1.4142;
        bool isLump = surface != ${Surface.Grass} && way < landDepth * 6.0 * noiseAt(p - uView * way, 900.0).g;
        if (!isLump && (lift * uReach <= way || g.a >= 0.4)) {
            discard;
        }
        fragColor = vec4(base.rgb * lamp, 1.0);
        return;
    }
    if (isIdle) {
        fragColor = vec4(base.rgb * lamp, base.a);
        return;
    }
#endif
    // The topmost layer that hides everything below it.
    int row = -1;
    float tone = 0.0;
    // A see-through film on top of that: colour times strength, strength.
    vec4 film = vec4(0.0, 0.0, 0.0, wet * (surface == ${Surface.Grass} ? (isPainted ? 0.12 : 0.17) : isPainted || surface == ${Surface.Snow} ? 0.0 : 0.3));
    if (isBare) {
        tone = drawEarth(p, cell, dug, surface, relief, light, length(slope - vSlope), max(wet, mud), row);
        if (churned.b > 0.06) {
            tone = drawRubble(cell, tone, light, churned.b, max(0.0, dug.a * 255.0 - ${WAVE_ZERO}.0) / ${PACKED_SCALE}.0, row);
        }
#if STEPS > 0
        tone += edgeOf(place, height);
#endif
        // Shadows are blue, not black.
        film = vec4(vec3(0.07, 0.06, 0.13), 1.0) * 0.2 * clamp(1.0 - light, 0.0, 1.0);
    }
    else if (!isPainted) {
        // Between the tufts of a soaked meadow the earth shows, first around the puddles.
        float open = mud > 0.0 ? max(g.b, clamp(uMud * 0.62 - dip, 0.0, 0.5) * 2.0) : g.b;
        if (isSprinkled) {
            film.a = max(film.a, g.b * 0.35);
        }
        else if (open > 0.12 + 0.6 * clump) {
            row = surface;
            tone = 3.7 + clamp((light - 1.0) * 3.4, -3.2, 2.6) + rough * 2.0 + min(0.0, relief) * 0.012 - max(wet, mud) * 1.1;
            // Wet mud shines, a dry crust is pale and cracked.
            tone += mud * step(0.1, change + rough * 0.2) * 1.6;
            tone += min(1.0, crust * 2.0) * (1.9 - 3.4 * step(abs(textureLod(uNoise, p / 900.0, 0.0).g - 0.5), 0.045));
            film.a = 0.0;
        }
        else if (slot > 0.5) {
            film.a = max(film.a, max(clamp(-change * 0.55 - 0.03, 0.0, 0.5), g.b * 0.5 + step(0.6, clump + g.b) * min(0.12, g.b)));
            film.rgb = vec3(clamp(change * 0.2 - 0.02, 0.0, 0.14));
        }
    }
    if (churned.a > 0.02) {
        vec4 dusty = dustFilm(churned.a, clump, max(wet, mud));
        film = film * (1.0 - dusty.a) + dusty;
    }
    // Blades that stand in it stay visible.
    bool stands = lift > 24.0;
    if (deep) {
        // Soot on the walls lets the layers shine through, and every shell throws clean pieces of broken rock over it.
        film = layOver(film, vec3(0.05, 0.043, 0.045), min(churned.b > 0.06 ? 0.32 : 0.62, g.a * (g.a > 0.1 + 0.6 * clump ? 1.1 : 0.45)));
    }
    else if (g.a > 0.12 + 0.78 * clump + 0.1 * threshold && !isPainted) {
        row = ${Tone.Soot};
        tone = 3.0 + (light - 1.0) * 2.4 + rough * 2.6;
    }
    else if (isPainted) {
        // Charred, with some ash on it.
        float burnt = g.a * (0.7 + clump);
#if PAINTED > 0
        if (surface == ${Surface.Grass}) {
            // What has come up since the fire is clean, and the earth below it takes the soot in.
            burnt = max(g.a, landAsh) * (0.7 + clump) * smoothstep(0.0, 0.4, landAsh) * (1.0 - landYoung) * landSooted;
        }
#endif
        burnt = min(0.86, floor(burnt * 6.0) / 6.0);
        film = layOver(film, grain > 0.96 ? vec3(0.3, 0.28, 0.27) : vec3(0.045, 0.035, 0.03), burnt);
    }
    else {
        film.a = max(film.a, g.a * 0.55);
        tone -= g.a * 1.5;
    }
    if (m.a > 0.08 + 0.55 * clump + 0.12 * threshold && !stands) {
        row = ${Tone.Stain};
        tone = 3.4 + (light - 1.0) * 2.0 + rough * 2.0;
    }
    else {
        film = layOver(film, vec3(0.2, 0.05, 0.03), m.a * 0.7);
    }
    if (oil > 0.05 + 0.12 * threshold) {
        if (stands) {
            film = layOver(film, vec3(0.04, 0.04, 0.06), 0.6);
        }
        else {
            row = ${Tone.Oil};
            tone = 2.6 + step(0.7, hollow(p * 3.0 + oil * 40.0)) * 2.0 + step(0.93, grain) * 2.5;
            film = vec4(0.0);
        }
    }
    if (blood > 0.13 + 0.16 * clump && !stands) {
        row = ${Tone.Blood};
        tone = 3.6 - min(1.3, blood * 1.6) + (light - 1.0) * 1.5 + rough * 0.8;
        // That of the dead has something thick and black in it, up to the rim.
        float around = max(max(marks(p + vec2(22.0, 0.0)).g, marks(p - vec2(22.0, 0.0)).g), max(marks(p + vec2(0.0, 22.0)).g, marks(p - vec2(0.0, 22.0)).g));
        tone -= 1.9 * smoothstep(0.03, 0.25, max(oil, 0.8 * around * BLOOD) / blood);
        film = vec4(0.0);
#if STEPS > 0
        // The bulging edge on the side of the light shines.
        if (blood > 0.2 && marks(p + vec2(-15.0, -2.0)).r * BLOOD < blood * 0.45) {
            tone += 1.6 + step(0.72, grain) * 2.0;
        }
#endif
    }
    else if (blood > 0.01) {
        // Thin blood lets the ground shine through, rain makes it lighter.
        film = layOver(film, mix(vec3(0.42, 0.04, 0.035), vec3(0.62, 0.17, 0.15), wet), min(0.72, blood * 6.5));
    }
    if (water > (deep ? 0.6 + 1.4 * clump : 0.25 + 0.5 * clump) && lift < water + 24.0) {
        // One soldier colours a small crater, a lot of water thins the blood.
        float mixed = 1.0 - exp(-2.4 * blood / (0.12 + water * 0.022));
        float share = mixed * 3.6 + (deep ? clump : threshold) - 0.5;
        int pool;
        float shine;
        float strength = 1.0;
        float murky = 0.0;
        if (frost > 0.5 && !sea) {
            pool = mixed > 0.12 + threshold * 0.4 ? ${Tone.IceRed} : ${Tone.Ice};
            shine = drawIce(p, cell, dug, pool) - mixed * 1.5;
        }
        else {
            // Stirred up by a hit it is brown, later the silt settles.
            murky = floor(clamp(dug.b * 4.0 - 2.0, 0.0, 1.0) * 5.0 + clump) / 6.0;
            bool muddy = max(g.b, mud) > 0.25 && surface != ${Surface.Hard};
            pool = share >= 1.0 ? ${Tone.Water} + int(min(share, 3.0))
                : sea ? ${Tone.Sea} : deep ? ${Tone.Pond} : muddy ? ${Tone.Mud} : ${Tone.Water};
            shine = 2.9 - min(water, 40.0) * 0.02 + mixed * 0.4;
            strength = min(1.0, 0.5 + water * 0.09 + mixed * 0.3);
#if STEPS > 0
            if (deep && g.g > 0.004) {
                shine = drawPool(p, cell, relief + water) - mixed * 0.9;
                strength = min(1.0, 0.62 + water * 0.05 + mixed * 0.3);
            }
            else {
                shine += step(0.44 + threshold * 0.12, glitter(p * 1.6)) * 1.2;
                if (g.g > 0.004) {
                    // The far bank is mirrored dark, the near one catches the light.
                    shine += ground(p - vec2(11.0)).g < 0.004 ? -1.4 : 0.0;
                    shine += ground(p + vec2(11.0)).g < 0.004 ? 2.0 : 0.0;
                }
                else {
                    shine += water < 0.9 ? 1.3 : 0.0;
                }
            }
#else
            shine += water < 0.9 ? 1.3 : deep ? 1.2 + step(0.55, textureLod(uNoise, p / 5600.0, 0.0).g) * 0.9 : 0.0;
#endif
            shine += rings(p, uWeather.w) * 2.8;
        }
        float rounding = deep ? 0.5 : threshold;
        vec3 color = pick(pool, shine + rounding);
#if PAINTED > 0
        if (frost < 0.5 && share < 1.0 && !deep) {
            color = poolColor(p, water * 0.05, clamp(max(g.b, mud), 0.0, 1.0), shine - 2.9);
        }
#endif
        film = layOver(film, mix(color, pick(${Tone.Silt}, shine + rounding), murky), strength);
        light = 1.0;
        lift = 0.0;
    }
    bool hides = surface != ${Surface.Snow} || row >= 0 || film.a > 0.12 || red > 0.03 || relief < -1.0 || (isPainted && cover < 0.98);
    if (lies > 0.0 && hides && lift == 0.0) {
        // In a pit there is less light from the sky, and the shadow of its edge is deep blue.
        float depths = 2.3 * log2(0.45 / (1.0 - relief * 0.014) + 0.55 * light);
        // The painter has already put its snow there.
        row = isSlushy ? (mud > 0.3 + 0.5 * clump ? ${Tone.Mud} : ${Tone.Slush}) : PAINTED > 0 ? -1 : ${Tone.Snow};
        tone = isSlushy ? 4.0 + rough * 3.0
            : deep ? 4.7 + depths + drifts * 1.8
            : 4.1 + drifts * 2.4 + clamp((light - 1.0) * 3.6, -3.0, 1.9) + (grain > 0.965 ? 1.6 : 0.0) + clamp(relief * 0.3, -1.4, 0.4);
#if PAINTED > 0
        if (isBare) {
            landShade = deep ? depths : landShade;
            base = vec4(paintSnow(p, lies, 0.3, mud).color, 1.0);
        }
#endif
        film = blood > 0.13 ? vec4(pick(${Tone.Blood}, 4.0 + rough), 1.0) : vec4(0.0);
    }
    if (red > 0.015 && surface != ${Surface.Rock} && (water < 0.6 || (frost > 0.5 && !sea))) {
        // Fresh and deep in the middle, pink where the snow has drawn it outwards.
        float strength = floor((1.0 - exp(-red * 5.0)) * 7.0 + clump) / 7.0;
        // That of the dead is black in the snow too, with a dirty red rim.
        vec3 soaked = mix(vec3(0.86, 0.3, 0.27), vec3(0.6, 0.06, 0.05), min(1.0, red * 1.6));
        soaked = mix(soaked, mix(vec3(0.7, 0.4, 0.37), vec3(0.12, 0.035, 0.045), smoothstep(0.0, 0.75, red)), smoothstep(0.04, 0.3, oil / red));
        film = layOver(film, soaked, min(0.93, strength));
    }
    base = row < 0 ? base : vec4(pick(row, tone + (pitted ? 0.5 : threshold)), 1.0);
    base = film + base * (1.0 - film.a);
    fragColor = vec4(base.rgb * lamp + embers(cell, dug, water), base.a);
}`;
