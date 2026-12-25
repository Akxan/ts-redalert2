import { LAG_SHADER } from '@/engine/vfx/core/GroundMotion';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { ROAD_DUST, ROAD_PAINTER } from '@/engine/vfx/breach/road/roadPainter';
import { LEAST_GRIT } from '@/engine/vfx/terrain/crater/strata';
import { BREAK_BITS, LAND_KINDS, PLAIN_BIT } from '@/engine/vfx/terrain/paint/landKinds';
import { LAND_AIR } from '@/engine/vfx/terrain/paint/LandAir';
import { POISON_UNIFORMS } from '@/engine/vfx/terrain/paint/LandPoison';
import { TONE_ROWS } from '@/engine/vfx/terrain/paint/landTones';
import { FROST } from '@/engine/vfx/terrain/paint/frost';
import { LAND_PAINTER } from '@/engine/vfx/terrain/paint/landPainter';
import { LAND_SNAKES } from '@/engine/vfx/terrain/paint/landSnakes';
import { SCAR_PAINTER, SCAR_UNIFORMS } from '@/engine/vfx/terrain/paint/LandScars';
import { PUDDLE_DEPTH } from '@/engine/vfx/terrain/TerrainFlow';
import { CELL, PAGE, PAGE_SIZE, STRIDE } from '@/engine/vfx/terrain/TerrainPage';
import { SAND_COVER } from './sandShader';
import { COVER_FULL, FLUID_SCALE, RED_SCALE, RELIEF_ZERO, WATER_SCALE } from '@/engine/vfx/terrain/terrainShader';
import { Tone, TONE_STEPS } from '@/engine/vfx/terrain/terrainTones';
import { ASHES, ROOTS, RUSH_BANK, RUSH_PIT, STAGES } from '@/engine/vfx/terrain/turf/turfRules';
import { TURF_MAP } from '@/engine/vfx/terrain/turf/turfShader';
import { COVER_PAINTER, COVER_UNIFORMS } from './coverShader';
import { MOVED_SNOW } from './movedSnow';
import { CRACK_SHADER } from './crackShader';
import { FRAY } from './ore/oreNoise';
import { ORE_PAINTER } from './ore/orePainter';
import { PIT_PAINTER } from './pitPainter';
import { POISON_PAINTER } from './poisonShader';
import { PRESS_REACH, PRESS_ZERO } from './PressField';
import { BEACH, BEACH_KINDS, BEACH_LAND } from './shore/beachShader';
import { SITE_GROUND } from './SiteGround';
import { RIM_SHADER } from './rock/rimShader';
import { SNOW_COVER } from './snowShader';
import { WET_AIR } from './wetAirShader';
import { KEPT_LAND } from '../pipeline/LandPicture';
export const LAND_VERTEX_SHADER = `
in vec3 position;
in vec2 aTile;
in vec2 aSlope;
in float aRim;
out vec3 vPoint;
out vec2 vSlope;
/** How close the edge of a wall is, see RockRim.outline. */
out float vRim;
flat out vec2 vTile;
/** What the grid of the terrain knows about the page of this tile, see PAGES. Nothing if none of its changes are seen in this tile. */
flat out vec4 vKnown;
uniform highp sampler2D uPages;
#ifdef SHADOW
/** Number of the page of changes with holes in it, 0 for all others. */
flat out float vHoles;
uniform highp sampler2D uTiles;
#endif
invariant gl_Position;
void main() {
    vPoint = position;
    vSlope = aSlope;
    vRim = aRim;
    vTile = aTile;
    ivec2 at = ivec2(aTile + 0.5) >> 2;
    vec4 known = floor(texelFetch(uPages, ivec2(at.x * 2, at.y), 0) * 255.0 + 0.5);
    ivec2 changed = ivec2(texelFetch(uPages, ivec2(at.x * 2 + 1, at.y), 0).rg * 255.0 + 0.5), tile = ivec2(aTile + 0.5) & 3;
    // Where shells have dug is told by the columns and the rows of the tiles.
    known.a = float(int(known.a) >> tile.x & int(known.a) >> (4 + tile.y) & 1);
    vKnown = ((changed.x | changed.y << 8) >> (tile.x + tile.y * 4) & 1) == 1 ? known : vec4(0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
#ifdef SHADOW
    vHoles = known.g > 4.0 ? known.r : 0.0;
    // Light that gets below the ground has come through a wall, for no slope is steeper than the sun is high. So only the tiles
    // beside a step throw a shadow, with the edge that reaches over it, and those with a hole or with one behind them.
    bool isLid = vHoles > 0.5 || (int(texelFetch(uTiles, ivec2(aTile + 0.5), 0).a * 255.0 + 0.5) & ${BREAK_BITS.reduce((all, bit) => all | bit)}) != 0;
    for (int i = 1; i < 4; i++) {
        ivec2 behind = max(ivec2(aTile + 0.5) + ivec2(i & 1, -(i >> 1)), ivec2(0)) >> 2;
        isLid = isLid || texelFetch(uPages, ivec2(behind.x * 2, behind.y), 0).g * 255.0 > 4.5;
    }
    gl_Position = isLid ? gl_Position : vec4(2.0, 2.0, 2.0, 1.0);
#else
    // Two shaders share the land: one draws the tiles in reach of a crater, the other one all the rest.
    gl_Position = (vKnown.a > 0.5) == (PITS == 1) ? gl_Position : vec4(2.0, 2.0, 2.0, 1.0);
#endif
}`;
/** The changes of the ground (craters, tracks, puddles, blood), read from the pages of the terrain grid. */
export const PAGES = `
uniform highp sampler2DArray uGround;
uniform highp sampler2DArray uMarks;
uniform highp sampler2DArray uMuds;
uniform highp sampler2D uPages;
/** Wetness, snow, puddle level, rain. */
uniform vec4 uWeather;
/** How soaked untouched ground is. */
uniform float uMud;
uniform float uFrozen;
const float BLOOD = ${(255 / FLUID_SCALE).toFixed(2)};
const float COVER = ${(255 / COVER_FULL).toFixed(4)};
const vec4 UNTOUCHED_GROUND = vec4(${RELIEF_ZERO}.0 / 255.0, 0.0, 0.0, 0.0);
const vec4 UNTOUCHED_MARKS = vec4(0.0, 0.0, ${COVER_FULL}.0 / 255.0, 0.0);
vec2 page;
float slot;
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
/** Extra water in churned earth, crust of dried mud, broken stones and their dust where the ground has moved. */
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
vec3 pick(int row, float tone) {
    float at = clamp(tone - 0.5, 0.0, ${TONE_STEPS - 1}.0);
    int low = int(at);
    row += ${TONE_ROWS};
    return mix(texelFetch(uLandTones, ivec2(low, row), 0).rgb, texelFetch(uLandTones, ivec2(min(low + 1, ${TONE_STEPS - 1}), row), 0).rgb, fract(at));
}
`;
export const LAND_FRAGMENT_SHADER = `
#define GRADUAL
const bool HAS_PITS = PITS == 1;
in vec3 vPoint;
in vec2 vSlope;
in float vRim;
flat in vec2 vTile;
flat in vec4 vKnown;
#ifdef SHADOW
flat in float vHoles;
#endif
uniform float uNearer;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** Where feet, tracks and bodies press the grass flat. */
uniform sampler2D uPress;
#ifdef SHORE
${LAND_KINDS.replace('int kindAt(', 'int mapKindAt(')}
int kindAt(vec2 p);
#else
${LAND_KINDS}
#endif
${TURF_MAP}
${COVER_UNIFORMS}
${SITE_GROUND}
${SCAR_UNIFORMS}
#define PRESSED_GRASS
/** The direction in which the grass lies, as long as it lies flat. A tornado leaves whole lanes of it. */
vec2 pressAt(vec2 p) {
    vec2 lie = (textureLod(uPress, p / ${PRESS_REACH}.0, 0.0).rg - ${PRESS_ZERO}.0 / 255.0) * ${(255 / 127).toFixed(4)};
    if (uTrailed > 0.0) {
        vec4 trail = trailAt(p);
        lie = trail.g > length(lie) ? (trail.ba * 2.0 - 1.0) * min(1.0, trail.g * 1.15) : lie;
    }
    if (uScarCount > 0) {
        vec2 blown = blownDown(p);
        lie = dot(blown, blown) > dot(lie, lie) ? blown : lie;
    }
    return lie;
}
${LAND_PAINTER}
${LAND_SNAKES}
${LAND_AIR}
${PAGES}
${FROST}
${SAND_COVER}
${PIT_PAINTER}
${SCAR_PAINTER}
#if PITS == 1
${ROAD_PAINTER}
#endif
${ROAD_DUST}
${COVER_PAINTER}
${POISON_UNIFORMS}
${POISON_PAINTER}
${ORE_PAINTER}
${MOVED_SNOW}
${SNOW_COVER}
${RIM_SHADER}
${WET_AIR}
#ifdef SHORE
uniform vec4 uField;
${BEACH}
${BEACH_KINDS}
${BEACH_LAND}
#endif
${KEPT_LAND}
void paint() {
    ivec2 tile = ivec2(vTile + 0.5);
    vec2 place = clamp(vPoint.xz, vec2(tile) * 256.0 + 0.5, vec2(tile) * 256.0 + 255.5);
    vec4 info = texelFetch(uTiles, tile, 0);
    int code = int(info.a * 255.0 + 0.5);
    int surface = partKind(place, tile, code & 7);
#ifdef SHORE
    float bank = bankAt(place);
    if (bank > 0.0) {
        discard;
    }
#else
    float bank = -9999.0;
    if (surface == ${Surface.Water}) {
        discard;
    }
#endif
#ifdef SHADOW
    // The level ground is no lid over its holes: the sun shines into them, and their edges throw the shadow.
    // What lies less deep is kept out of the shadow by the distance that the light allows for.
    if (vHoles > 0.5) {
        page = floor(place / ${PAGE_SIZE}.0);
        slot = vHoles;
        if (heightOf(ground(place)) < -1.5) {
            discard;
        }
    }
#else
    landPlain = (code & ${PLAIN_BIT}) != 0;
#ifdef SHORE
    if ((surface == ${Surface.Sand} || surface == ${Surface.Water}) && bank > -2000.0) {
        landPlain = false;
        surface = beachKind(place);
    }
#endif
    surface = landPlain ? surface : bordered(place, surface);
    // What the pictures of the map show as water beyond the smooth line of the bank is wet sand or mud.
    surface = surface == ${Surface.Water} ? ${Surface.Sand} : surface;
    vec3 known = vKnown.rgb;
    // Where nothing has changed here whoever asks for a place beside it has to look for its page.
    page = known.r > 0.5 ? vec2(tile >> 2) : vec2(-1.0);
    slot = known.r;
    vec2 p = place;
    float height = 0.0;
    vec4 g = UNTOUCHED_GROUND;
    vec4 m = UNTOUCHED_MARKS;
    vec2 slope = vSlope;
    if (slot > 0.5) {
        if (known.g + known.b > 3.0) {
            // Follows the line of sight down until it meets the ground: this makes craters deep.
            vec2 sight = -uView * uReach;
            // The levels it looks at are the same however deep the page is. Otherwise a new crater beside an old one would shift everything in the
            // old one a little with every clod that slides down its wall, and the ground there would flicker.
            float span = known.b + known.g + 1.0;
            float stride = span > 176.0 ? span > 352.0 ? 32.0 : 16.0 : span > 88.0 ? 8.0 : 4.0;
            float top = ceil(known.b / stride) * stride;
            int steps = int(ceil((top + known.g + 1.0) / stride));
            float above = max(0.0, top - heightOf(ground(place + sight * top)));
            height = -known.g;
            for (int i = 1; i <= 24 && i <= steps; i++) {
                float level = top - stride * float(i);
                float gap = level - heightOf(ground(place + sight * level));
                if (gap <= 0.0) {
                    // Down to the finest levels, and where a wall is in between, the last step is divided further.
                    for (int part = 0; part < 5 && (stride > 4.0 || HAS_PITS && stride > 3.0 && above - gap > stride + 1.5); part++) {
                        stride *= 0.5;
                        float middle = level + stride, between = middle - heightOf(ground(place + sight * middle));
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
            p = place + sight * height;
            if (HAS_PITS) {
                surface = kindAt(p);
                surface = landPlain ? surface : bordered(p, surface);
                surface = surface == ${Surface.Water} ? ${Surface.Sand} : surface;
            }
        }
        g = ground(p);
        m = marks(p);
        slope.x += (heightOf(ground(p + vec2(12.0, 0.0))) - heightOf(ground(p - vec2(12.0, 0.0)))) / 24.0;
        slope.y += (heightOf(ground(p + vec2(0.0, 12.0))) - heightOf(ground(p - vec2(0.0, 12.0)))) / 24.0;
    }
    // Around a new building the earth is open.
    vec2 frayed = textureLod(uNoise, p / 420.0, 0.0).rg - 0.5;
    vec2 works = uSites > 0 ? worksAt(p + frayed * 70.0) : vec2(0.0);
    float worked = smoothstep(0.17, 0.36, works.y);
    float relief = g.r * 255.0 - ${RELIEF_ZERO}.0;
    float water = g.g * ${(255 / WATER_SCALE).toFixed(1)};
    float steep = smoothstep(0.08, 0.32, length(vSlope));
    bool soaks = surface != ${Surface.Hard} && surface != ${Surface.Rock};
    // Its cells are larger than a tuft: their edges are frayed.
    vec4 turf = turfAt(p + frayed * 58.0);
    // Diggers leave no blade, long before the turf knows of them.
    landBare = max(turf.g, worked);
    landAsh = turf.b;
    landWintry = surface == ${Surface.Snow};
    landWithered = turf.a;
    landHurt = landBare + landAsh + landWithered > 0.0;
#if DETAIL > 0
    // Also what has its roots in front of it and hides it.
    landHurt = landHurt || dot(turfAt(p - uView * 48.0), vec4(0.0, 1.0, 1.0, 1.0)) > 0.0;
#endif
    vec4 churned = known.r > 0.5 ? muds(p) : vec4(0.0);
    // Whoever builds in the rain does it in the mud.
    churned.r = max(churned.r, 1.7 * worked * smoothstep(0.15, 0.6, uWeather.x) * (1.0 - steep));
    float dip = uMud + churned.r + uWeather.z > 0.0 ? hollow(p) : 1.0;
    // Living turf holds the earth: under grass it only gets wet.
    float roots = surface == ${Surface.Grass} ? ${ROOTS.toFixed(2)} * (1.0 - landBare) : 0.0;
    float mud = soaks ? clamp(uMud * (1.5 + 0.6 * g.b) - 0.8 * dip - 0.45 * steep - roots + churned.r, 0.0, 1.0) : 0.0;
    float crust = churned.g * (1.0 - mud);
    vec2 blown = uBlownOn > 0.5 ? blownAt(p) : vec2(0.0);
    blown.x += uSquall.z > 0.0 && dip < 0.75 ? leanAt(p) : 0.0;
    water = max(0.0, water + min(0.0, blown.x) * ${PUDDLE_DEPTH}.0);
    if (uWeather.z > 0.0 && steep < 1.0 && surface <= ${Surface.Hard}) {
        // Sand swallows most of it.
        float share = surface == ${Surface.Grass} ? 0.7 : surface == ${Surface.Sand} ? 0.45 : 1.0;
        float level = (uWeather.z + blown.x - dip / share - steep) * ${PUDDLE_DEPTH}.0 - max(max(relief, -relief - 6.0), 0.0);
        water = max(water, level);
    }
    float blood = m.r * BLOOD;
    float oil = m.g * BLOOD;
    float cover = min(1.0, m.b * COVER);
    float red = max(0.0, m.b * 255.0 - ${COVER_FULL + 1}.0) / ${RED_SCALE}.0;
    float wet = uWeather.x;
#ifdef SHORE
    // Close to the water its waves run over the land, and rain runs down to it.
    bool isBeach = bank > -170.0 - 160.0 * uTide.z - 230.0 * min(1.0, 4.0 * uTide.y) && surface != ${Surface.Rock};
    Beach beach;
    Wash wash;
    float damp = 0.0;
    if (isBeach) {
        beach = beachAt(p, lineAt(p));
        wash = washAt(p, beach);
        damp = dampAt(p, beach, wash);
        // Tracks and foot prints do not last where the waves run over them, holes of shells do for some time. Blood, oil and soot are washed out.
        float washed = smoothstep(wash.high * 0.8, wash.high * 0.25, -beach.way) * (1.0 - beach.edge);
        slope = mix(slope, vSlope, 0.9 * washed * step(-9.0, relief));
        blood *= 1.0 - 0.7 * washed;
        oil *= 1.0 - 0.7 * washed;
        g.a *= 1.0 - 0.85 * washed;
        landAsh *= 1.0 - 0.85 * washed;
    }
#endif
    // Only what a hit has moved comes from somewhere, not what wheels have pressed down.
    vec4 dug = HAS_PITS ? pit(p) : UNTOUCHED_PIT;
    bool isPitted = HAS_PITS && dug.g > ${LEAST_GRIT / 2} && (dug.r > 0.02 || relief < -2.0);
    bool isDeep = isPitted && relief < -7.0;
    landDug = isPitted;
    landRise = clamp(dot(isPitted ? slope : vSlope, uView), -0.4, 0.8);
    float frost = frozenAt(p);
    landWet = uWeather.x * (1.0 - frost);
    landCrust = crust;
    landFrost = frost;
    landRain = uWeather.w;
    survey(p);
    if (uBlownOn > 0.5) {
        // Air dries a film of water in rays, first where nothing holds it.
        float film = blown.y + (landFine.g - 0.5) * 0.5 * step(0.02, abs(blown.y));
        wet = max(wet * (1.0 - 0.9 * smoothstep(0.12, 0.62, -film)), smoothstep(0.1, 0.55, film));
    }
    wet *= uSquall.z > 0.0 && wet > 0.0 && uWeather.w < 0.4 ? 1.0 - driedAt(p, slope) * (1.0 - 2.5 * uWeather.w) : 1.0;
    findMoved(p);
    // The heat of an explosion leaves it wet, later it freezes again.
    wet = max(wet, 0.8 * moved.z);
    mud = soaks ? max(mud, 0.4 * moved.z) : mud;
#ifdef SHORE
    // The painter would darken all sand next to water, but here it is known how far it is wet.
    landFacts.g = max(landFacts.g, 0.2);
#endif
    // Ice of freezing rain grows patch by patch. Where something has driven it is broken.
    float iced = uCovers.y > 0.0 ? clamp((uCovers.y + (landFine.r - 0.5) * 0.5) * 2.2 - 0.12, 0.0, 1.0) : 0.0;
    float broken = iced > 0.0 && uTrailed > 0.0 ? trailAt(p).r : 0.0;
    iced = max(iced, (1.0 - moved.z) * smoothstep(0.1, 0.8, moved.w - 0.5 * landFine.r));
    bool isFrozen = frost > 0.5 || (iced > 0.0 && water < uCovers.y * uCovers.y * 60.0 + (landFine.b - 0.45) * 5.0 * uCovers.y);
    landIced = iced * (1.0 - 0.8 * broken);
    landParched = uCovers.z;
    landBeaten = uCovers.x;
    vec4 poison = uPoisoned > 0.0 ? poisonAt(p) : vec4(0.0);
    landKilled = poison.g > 0.0 ? witheredAt(p, poison) : 0.0;
    vec3 seeping = vec3(0.0);
    landDrops = uSunny * min(1.0, 2.0 * uWeather.x) * (1.0 - frost);
    bool isSea = isDeep && water > 0.6 && isSeaWater(p);
    // A shell goes through the ice: there is open water until the hole has frozen over again, from its edge inwards.
    isFrozen = isFrozen && !isSea && !(isDeep && dug.b > 0.68 + 0.14 * landFine.b);
    vec2 ragged = frayed * 70.0;
    // Whatever has blown a hole there has thrown the ore out of it, and waves wash the bank clean.
    float kept = (1.0 - smoothstep(5.0, 18.0, -relief)) * smoothstep(-8.0, -70.0, bank);
    Ore ore = oreAt(p, lotAt(p + ragged * ${(FRAY / 70).toFixed(3)}) * vec4(1.0, kept, kept, kept));
    bool hasOre = ore.worn > 0.0;
    // Heaps of ore stick out of the snow, and miners tread it down between them.
    snowShed = 0.72 * ore.rich + 0.12 * ore.worn;
    // Snow that has fallen, or what is left of the snow of a winter map. Miners and ore have broken it up, so that no border of a cell is seen in a field.
    float opened = surface == ${Surface.Snow} ? (hasOre ? smoothstep(0.0, 0.5, ore.worn) : 0.0) : 1.0;
    // What the air has brought lies there too when nothing falls.
    float fall = max(mix(1.0, uWeather.y, opened), 0.5 * moved.y);
    Snow snow = Snow(-1.0, 0.0, vec2(0.0), 0.0);
    // A blast throws it off in one piece, elsewhere it thins out.
    float covered = isPitted ? smoothstep(0.2, 0.8, cover) : cover;
    if (fall * covered > 0.004 && (water < 0.6 || isFrozen)) {
        snow = snowAt(p, fall, surface, length(slope), -relief, water, works.y);
        // What seethes below it eats holes into it that grow together.
        snow.over -= landKilled * (0.12 + 1.25 * poison.r);
        // It slips off steep walls, but not off every clod on the rim.
        snow.over -= isPitted ? smoothstep(0.55, 1.1, length(slope - vSlope)) * (relief < -5.0 ? 0.9 : 0.25) : 0.0;
#ifdef SHORE
        // The waves melt it.
        snow.over -= isBeach ? 2.0 * smoothstep(wash.high + 9.0, wash.high - 3.0, -beach.way + (landFine.g - 0.5) * 20.0) : 0.0;
#endif
        // No flakes lie yet on earth that was turned over a moment ago.
        landSnow = opened * fall * covered * (1.0 - smoothstep(0.15, 0.3, works.y)) * (1.0 - moved.x * (0.6 + 0.4 * movedLane)) * (1.0 - moved.z);
        landThaw = max(moved.z, opened * (1.0 - smoothstep(0.0, 0.05, uClimate.w)));
    }
    float lies = snow.over;
    int kind = surface == ${Surface.Snow} && lies <= 0.0 ? ${Surface.Soil} : surface;
    // The turf knows how the grass at the walls of buildings is trodden down.
    float soil = kind == ${Surface.Grass} ? g.b : max(g.b, smoothstep(0.3, 0.62, turf.r));
    soil = vRim != 0.0 ? max(soil, bareAt(p, vRim)) : soil;
    soil = hasOre ? max(soil, wornBy(p, ore)) : soil;
    if (uRushCount > 0) {
        landBlown = rushAt(p);
        landWave = rushWave;
        landVeil = rushVeil;
    }
#if DETAIL > 0
    // Also what stands in front of it may lie, as far as grass is high.
    landLie = pressAt(p);
    float laid = length(landLie);
    landTrench = laid > 0.2 ? max(0.0, laid - length(pressAt(p + SUNWARD * 24.0))) : 0.0;
    if (landBare > 0.03) {
        // Short grass stands in the shade of the taller one beside it: old ruts stay dark lines in the meadow until they are as high as the rest.
        landTrench = max(landTrench, smoothstep(0.03, 0.26, landBare - turfAt(p + SUNWARD * 40.0).g));
    }
    landTrodden = max(laid, max(length(pressAt(p - uView * 28.0)), length(pressAt(p - uView * 56.0)))) > 0.03;
    // Rushes stand in the shallow water of a hole, on its banks and on the bottom of deep ones. The turf knows where they have had time to grow.
    landMarsh = 0.0;
    if (isPitted && relief < ${RUSH_BANK.toFixed(1)} && landBare > 0.0) {
        float fallen = length(slope);
        float damp = max(dug.b, fallen > 0.02 ? pit(p - slope / fallen * 44.0).b : 0.0);
        landMarsh = smoothstep(0.004, 0.03, landBare) * max(smoothstep(0.55, 0.9, 2.0 * damp), smoothstep(${(-RUSH_PIT - 6).toFixed(1)}, ${(-RUSH_PIT + 6).toFixed(1)}, -relief));
    }
#endif
    float soaked = isSoft(kind) && water > 0.0 ? max(mud, min(1.0, 0.35 + water * 0.12)) : mud;
    float grain = landGrain;
    // Nothing but what has happened here asks for it.
    float clump = known.r > 0.5 || water > 0.0 || landAsh > 0.0 ? textureLod(uNoise, p / 1330.0, 0.0).g * 0.7 + grain * 0.3 : 0.5;
    if (uSites > 0) {
        // The grass goes as far as somebody has got with the floor, not in the moment in which the building is ordered.
        float opened = max(smoothstep(0.3, 0.62, builtAt(p + ragged) - works.x), 0.66 * smoothstep(0.08, 0.7, g.a));
        soil = max(worked, max(g.b, min(soil, opened)));
    }
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    // Crumbs that were thrown far leave the ground between them as it is.
    vec2 grid = vec2(p.x - p.y, -0.5 * (p.x + p.y)) * ${(30 / 256).toFixed(6)};
    bool isBare = isPitted && !(relief > -3.0 && isScattered(grid, dug, g.b)) && (relief < -9.0 || g.b > 0.12 + 0.6 * clump);
    Ground base;
    // The first snow falls between the blades, and they vanish in it as it gets deeper. The dry tufts of a winter map never do.
    float sunk = (3.0 + 2.2 * snow.high) * (kind == ${Surface.Grass} ? mix(0.28, 1.0, smoothstep(0.08, 0.62, fall * covered)) : 1.0);
    // Only what the air brings buries them there.
    sunk = surface == ${Surface.Snow} ? 80.0 * smoothstep(0.01, 0.34, moved.y) : sunk;
    // In a hole in a road the earth is open: after some time there are weeds on it.
    landWeeds = isPitted && surface == ${Surface.Hard} ? 0.65 * smoothstep(4.0, 11.0, -relief) * smoothstep(0.42, 0.62, landFine.g) : 0.0;
    // Holes grow over too, from the rim down.
    bool stood = (!isBare || landBare < ${STAGES.sprouts}) && paintStanding(p, kind, soil, soaked, base);
    if (!stood || (lies > 0.0 && sunk > 0.0 && base.lift <= sunk)) {
        float closed = smoothstep(0.0, mix(0.1, 0.05, landThaw), lies);
        if (closed < 1.0 && !stood) {
            int below = kind == ${Surface.Snow} ? ${Surface.Soil} : kind;
            if (isBare || (isPitted && kind < ${Surface.Hard})) {
                // The crumbs between the blades around a crater are of the same earth as its rim.
#if PITS == 1
                if (churned.b > 0.06) {
                    base = paintRoad(vec3(p.x, relief, p.y), normal, dug, churned.ba, surface, max(wet, mud));
                }
                else
#endif
                base = paintDug(vec3(p.x, relief, p.y), normal, dug, surface, max(wet, mud));
                normal = base.normal;
                if (kind == ${Surface.Grass}) {
                    growOver(p, base.color);
                }
                else if (landWeeds > 0.0) {
                    vec3 green = base.color;
                    growOver(p, green);
                    base.color = mix(base.color, green, landWeeds);
                }
            }
            else if (isSoft(below)) {
                // What was dug up lies in wet lumps, only wheels press it smooth and black.
                base = paintFloor(p, below, mix(soil, min(soil, 0.3), worked * soaked), soaked, wet, -1.0);
            }
            else if (below == ${Surface.Hard}) {
                base = paintHard(p, wet);
            }
            else {
                base = paintFoot(p, wet);
            }
            base.normal = vec3(0.0, 1.0, 0.0);
            base.lift = 0.0;
            if (hasOre) {
                paintOre(p, ore, max(wet, mud), kind, base);
            }
            if (landParched > 0.0 && !isBare && soaks && surface != ${Surface.Snow} && mud < 0.2) {
                float deep = smoothstep(0.0, 0.3, landParched * (surface == ${Surface.Sand} ? 0.3 : 0.62) + 0.2 * smoothstep(3.0, 20.0, -relief) - hollow(p));
                if (deep > 0.0) {
                    crackClay(p, deep, wet, base.color, base.normal);
                }
            }
            if (landKilled > 0.0) {
                poisonFloor(p, below, isPitted ? 0.35 : 0.06, poison, base.color, base.normal, base.gloss, seeping);
            }
            if (landSick > 0.0) {
                base.color = ashOver(base.color);
            }
            if (landFrost > 0.0 && !isBare && opened > 0.0) {
                vec4 frost = frostFilm(p) * landFrost * opened * (1.0 - landKilled);
                base.color = frost.rgb + base.color * (1.0 - frost.a);
            }
            // The air never gets the last of it: some stays in every hollow.
            float dust = max(landSnow, moved.x * min(0.44, 2.0 * fall) * (1.0 - moved.z));
            if (dust > 0.0) {
                base.color = dustedWith(p, base.color, dust);
            }
            if (landVeil > 0.0 && lies <= 0.0 && kind != ${Surface.Snow} && kind != ${Surface.Sand} && wet < 0.2 && mud < 0.2) {
                // Dust runs over bare earth, and a thin film of it over roads and rock. Between snow it is powder.
                bool isPowder = fall > 0.12 && uSnowMoved.y > 0.2;
                base.color = mix(base.color, isPowder ? blend(SNOW, 4.6 + 1.2 * landGrain) : blend(CRUST, 5.0 + 1.6 * landGrain), landVeil * (isPowder ? 0.5 * uSnowMoved.y : kind == ${Surface.Soil} ? 0.62 : 0.3));
            }
#if DETAIL > 0
            base.color = runOver(p, base.color, wet);
#endif
            // On ground that is white already the edge of a drift is hardly seen.
            base.color *= 1.0 - vec3(0.42, 0.37, 0.28) * snow.shade * (1.0 - 0.8 * min(1.0, 1.4 * landSnow));
        }
        if (closed > 0.0) {
            Ground white = paintSnowCover(p, snow, mud);
            if (landSick > 0.0) {
                white.color = mix(white.color, blend(SALLOW, 7.4 * dot(white.color, vec3(0.32, 0.5, 0.18)) - 1.4 * landKilled + (landFine.g - 0.5) * 2.0), 0.9 * max(landKilled, 0.5 * landSick));
                // Thin snow lets the light through.
                seeping = max(seeping * (1.0 - closed), poisonColor(0.5) * landKilled * poison.r * 0.5 * smoothstep(0.35, 0.0, lies));
            }
            if (closed < 1.0) {
                white = Ground(mix(base.color, white.color, closed), mix(base.normal, white.normal, closed), mix(base.gloss, white.gloss, closed), mix(base.lift, white.lift, closed));
            }
            base = white;
        }
        if (uTrailed > 0.0) {
            vec4 trail = trailAt(p);
            float swept = clamp(trail.g * 1.3 - landFine.r * 0.35, 0.0, 1.0);
            base.color = swept > 0.0 ? combed(p, trail.ba * 2.0 - 1.0, swept * (kind == ${Surface.Hard} ? 0.5 : 1.0), base.color) : base.color;
        }
    }
    if (uFrost.y > 0.01) {
        base.color = sanded(p, lies > 0.0 ? ${Surface.Snow} : kind, base.lift, -relief, base.color, base.normal, base.gloss);
    }
    vec3 color = base.color;
    if (stood && isPitted) {
        // Less of the sky shines into a hollow: an old crater stays a dark bowl in the meadow, with a light rim.
        color *= 1.0 - vec3(0.35, 0.28, 0.27) * smoothstep(3.0, 48.0, -relief) + 0.1 * smoothstep(2.0, 14.0, relief);
    }
    float gloss = base.gloss;
#ifdef SHORE
    if (isBeach && lies <= 0.0 && base.lift < 3.0 && !isDeep) {
        washBeach(p, beach, wash, damp, color, normal, gloss);
    }
#endif
    // Blades that stand in it stay visible.
    bool stands = base.lift > 14.0 && lies <= 0.0;
    // Soot on the walls lets the layers shine through.
    float burnt = isDeep ? min(0.62, g.a * (0.45 + 0.65 * smoothstep(-0.1, 0.1, g.a - 0.1 - 0.6 * clump))) : min(0.88, g.a * (0.7 + clump));
    if (kind == ${Surface.Grass}) {
        // The turf remembers every fire, also where nothing is known of the ground.
        burnt = isDeep ? burnt : min(0.88, max(g.a, landAsh) * (0.7 + clump));
        // What has come up since is clean, and the earth below it takes the soot in.
        burnt *= smoothstep(0.0, 0.4, landAsh) * (1.0 - landYoung) * landSooted;
    }
    // Rock does not burn, and every shell throws clean pieces over the soot of the last one.
    burnt = churned.b > 0.06 ? min(0.3, burnt * (0.1 + 0.6 * clump)) : burnt;
    if (kind == ${Surface.Grass} && burnt > 0.0 && lies <= 0.0 && !isBare) {
        // Black at first, with some pale flecks. Soon all of it lies below grey ash, that the wind and the rain take away patch by patch.
        float aged = smoothstep(${ASHES.black.toFixed(2)}, ${ASHES.grey.toFixed(2)}, landAsh + 0.2 * (clump - 0.5));
        float fleck = textureLod(uNoise, p / 760.0, 0.0).g * 0.75 + grain * 0.25;
        float ash = smoothstep(0.56 - 0.5 * aged, 0.82 - 0.3 * aged, fleck) * (0.55 + 0.45 * aged) * (1.0 - 0.6 * landWet);
        color = mix(color, vec3(0.045, 0.037, 0.032) + color * (0.17 + 0.1 * aged) + vec3(0.28, 0.284, 0.29) * ash * (0.75 + 0.5 * landFine.r), smoothstep(0.1, 0.56, burnt));
        gloss *= 1.0 - burnt;
    }
    else if (burnt > 0.0) {
        // Flakes of ash. Where they are hardly larger than a pixel only their mean is shown: they would jump from pixel to pixel whenever the view moves.
        float flakes = mix(smoothstep(0.66, 0.84, textureLod(uNoise, p / 1700.0, 0.0).a), 0.17, smoothstep(3.6, 6.5, uPixel3.x));
        color = mix(color, vec3(0.045, 0.035, 0.03) + vec3(0.115, 0.108, 0.104) * flakes, burnt);
    }
    if (uScarCount > 0 && lies <= 0.0 && !isDeep) {
        float ash = ashAt(p) * (base.lift > 4.0 ? 0.35 : 1.0);
        color = mix(color, vec3(0.42, 0.405, 0.385) * (0.86 + 0.28 * grain), 0.72 * ash);
        gloss *= 1.0 - ash;
    }
    color = churned.a > 0.02 && (!isBare || lies > 0.0) ? dustOver(p, color, churned.a, max(wet, mud)) : color;
    float stained = stands ? 0.0 : smoothstep(0.0, 0.12, m.a - 0.08 - 0.55 * clump);
    color = stained > 0.0 ? mix(color, pick(${Tone.Stain}, 3.4 + (grain - 0.5)), stained) : color;
    if (oil > 0.08) {
        color = stands ? mix(color, vec3(0.04, 0.04, 0.06), 0.6) : pick(${Tone.Oil}, 2.6 + step(0.7, hollow(p * 3.0 + oil * 40.0)) * 2.0);
        gloss = max(gloss, 0.7);
    }
    // That of the dead has something thick and black in it, up to the rim, where it is too thin to be seen by itself.
    float old = 0.0;
    if (blood > 0.01) {
        float around = max(max(marks(p + vec2(22.0, 0.0)).g, marks(p - vec2(22.0, 0.0)).g), max(marks(p + vec2(0.0, 22.0)).g, marks(p - vec2(0.0, 22.0)).g));
        old = smoothstep(0.03, 0.25, max(oil, 0.8 * around * BLOOD) / blood);
    }
    if (blood > 0.13 + 0.16 * clump && !stands) {
        color = pick(${Tone.Blood}, 3.6 - min(1.3, blood * 1.6) + (grain - 0.5) * 0.8) * mix(vec3(1.0), vec3(0.36, 0.3, 0.4), old);
        gloss = 0.75;
    }
    else if (blood > 0.01) {
        color = mix(color, mix(mix(vec3(0.42, 0.04, 0.035), vec3(0.62, 0.17, 0.15), wet), vec3(0.14, 0.03, 0.035), old), min(0.72, blood * 6.5));
    }
    normal = normalize(normal + vec3(base.normal.x, 0.0, base.normal.z));
    float film = lies > 0.0 || base.lift > 2.0 || isFrozen || (stood && isPitted) ? 0.0 : max(max(wet, mud), isPitted ? min(0.7, 1.4 * dug.b) : 0.0);
    if (film > 0.02) {
        shineWet(p, normal, film, kind == ${Surface.Hard}, color, gloss);
    }
    if (film > 0.2 && uSquall.z > 0.0 && kind == ${Surface.Hard}) {
        // Thin sheets of water race over it.
        float chase = chaseAt(p) * film;
        color += vec3(0.08, 0.095, 0.105) * chase;
        gloss = max(gloss, 0.85 * chase);
    }
    vec3 glow = isDeep ? embers(p, dug, water) : vec3(0.0);
    // Rain comes in sheets with the gusts, and drums on the puddles in waves.
    float falls = uSquall.w > 0.0 ? uWeather.w * mix(1.0, 0.25 + 1.2 * sheetAt(p), uSquall.w) : uWeather.w;
    // Below a rotor hardly a drop comes down.
    falls *= uRushCount > 0 ? 1.0 - 0.85 * smoothstep(0.15, 0.5, length(landBlown)) : 1.0;
    if (isDeep && uScarCount > 0 && lies <= 0.0) {
        glow = max(glow, paintMelt(p, length(slope), water, color, normal, gloss));
    }
    // Shallow water is only a wet place, and blades stand in it: the deeper it gets the fewer of them reach out.
    float rim = water - (isDeep ? 0.6 + 1.4 * clump : 0.25 + 0.5 * clump);
    bool isPool = rim > 0.0 && base.lift < water + (isDeep ? mix(24.0, 3.0, landMarsh) : 3.0 + 30.0 * smoothstep(1.5, 11.0, water - 3.0 * clump)) && (!isFrozen || lies <= 0.0);
    if (isPool) {
        float mixed = 1.0 - exp(-2.4 * blood / (0.12 + water * 0.022));
        vec2 tilt = vec2(0.0);
        if (isFrozen) {
            // Whoever has driven through or hit it lately has broken it.
            color = iceAt(p, water, max(broken, isDeep ? clamp(dug.b * 2.0 - 1.0, 0.0, 1.0) : 0.0), color, gloss, tilt);
            // The rim, frozen to the ground, is white.
            color = mix(color, vec3(0.86, 0.93, 0.96), 0.55 * (1.0 - smoothstep(0.4, 1.6, water)));
            color = mix(color, vec3(0.62, 0.13, 0.12) * (0.5 + 0.6 * color.g), mixed * 0.75);
            // Before it breaks up it gets thin and grey, and water stands on it.
            float rotten = iced > 0.0 ? 0.0 : 1.0 - smoothstep(0.5, 0.95, frost);
            color = mix(color, color * vec3(0.5, 0.6, 0.66), rotten);
            gloss = mix(gloss, 0.9, rotten);
        }
        else if (isDeep && g.g > 0.004) {
            // Stirred up by a hit it is brown, later the silt settles.
            float murky = clamp(dug.b * 4.0 - 2.0, 0.0, 1.0) * (0.65 + 0.35 * clump), share = clamp(mixed * 3.6 + clump - 1.0, 0.0, 2.0);
            float shine = drawPool(p, relief + water, water, tilt) - mixed * 0.9 + rings(p, falls) * 2.8;
            vec3 pool = pick(isSea ? ${Tone.Sea} : ${Tone.Pond}, shine);
#ifdef SHORE
            // Close to the water the holes fill through the sand: they are as clear as the river, and the bottom shows through.
            float clear = isSea ? 1.0 : smoothstep(-620.0, -300.0, bank);
            pool = clear > 0.0 ? mix(pool, seeThrough(mix(color, bedTone(2.6 + 1.8 * clump), 0.7), pick(${Tone.Sea}, shine), 7.0 + 2.2 * water, 0.0), clear) : pool;
#endif
            if (share > 0.0) {
                int row = ${Tone.Water + 1} + int(share);
                pool = mix(pool, mix(pick(row, shine), pick(min(row + 1, ${Tone.WaterRed}), shine), fract(share)), min(1.0, share * 2.0));
            }
            pool = mix(pool, pick(${Tone.Silt}, shine), murky);
            color = mix(color, pool, min(1.0, 0.5 + water * 0.03 + mixed * 0.3));
            tilt = -tilt;
            gloss = 0.9 - 0.5 * murky;
        }
        else {
            float share = mixed * 3.6, shine = rings(p, falls) * 2.8 - min(water, 40.0) * 0.02;
#ifdef SHORE
            float river = smoothstep(-620.0, -300.0, bank), clear = 0.8 * max(river, smoothstep(-1.0, -4.0, relief));
#endif
            // The sky lies in it, and in front of its far bank what stands there.
            vec2 bank = p + uView * (12.0 + 22.0 * clump);
            float beyond = max((uWeather.z + blown.x - hollow(bank) / (surface == ${Surface.Grass} ? 0.7 : 1.0)) * ${PUDDLE_DEPTH}.0, ground(bank).g * ${(255 / WATER_SCALE).toFixed(1)});
            shine += 1.0 - 2.1 * smoothstep(1.6, 0.0, beyond) * (kind == ${Surface.Hard} ? 0.5 : 1.0);
            vec3 pool = poolColor(p, water * 0.05, clamp(max(g.b, mud), 0.0, 1.0), shine);
#ifdef SHORE
            // In a hole, a rut and close to the river one sees its ground too, or it lies there like a piece of road. Far away there is more earth in it.
            pool = clear > 0.0 ? mix(pool, seeThrough(mix(color, bedTone(2.6 + 1.8 * clump), 0.4), pick(${Tone.Sea}, shine + 2.4), 4.0 + 1.3 * min(water, 24.0), max(0.8 - 0.8 * river, 0.4 * clamp(max(g.b, mud), 0.0, 1.0))) + 1.4 * max(pool - 0.46, 0.0), clear) : pool;
#endif
            if (share > 0.1) {
                int row = ${Tone.Water} + int(min(share, 2.9));
                pool = mix(pool, mix(pick(row, shine + 2.9), pick(row + 1, shine + 2.9), fract(min(share, 2.9))), min(1.0, share * 1.4));
            }
            // At its edge the wet ground shows through.
            color = mix(color * (1.0 - 0.35 * min(1.0, rim)), pool, smoothstep(0.0, 0.9, rim) * min(1.0, 0.5 + water * 0.07 + mixed * 0.3));
            gloss = mix(gloss, 0.9, min(1.0, rim));
        }
        if (!isFrozen && uSquall.z > 0.0) {
            vec2 chop = chopAt(p) * uSquall.z * smoothstep(0.0, 1.6, rim);
            tilt -= uSquall.xy * chop.x * 0.32;
            color *= 1.0 - 0.16 * uSquall.z - 0.1 * chop.x;
            color += vec3(0.24, 0.27, 0.29) * chop.y;
        }
        if (!isFrozen && uTremorCount > 0) {
            float ring = tremorAt(p, water);
            tilt += uView * ring * 0.22;
            color *= 1.0 + 0.2 * ring;
        }
        if (!isFrozen && uRushCount > 0) {
            // The wash of a rotor drives small waves over it. The sky breaks on them.
            tilt -= landBlown * rushRipple * 0.5;
            color *= 1.0 - 0.22 * length(landBlown);
            color += vec3(0.3, 0.33, 0.35) * smoothstep(0.25, 0.8, rushRipple);
        }
        normal = normalize(vec3(tilt.x, 1.0, tilt.y));
        base.lift = 0.0;
        if (landKilled > 0.0 && !isFrozen) {
            poisonPool(p, water, poison, color, gloss, seeping);
        }
    }
    else if (iced > 0.0 && lies > 0.0) {
        // A crust on the snow.
        gloss = max(gloss, 0.6 * landIced);
    }
    else if (iced > 0.04 && !stands) {
        glaze(p, kind, iced, broken, color, normal, gloss);
    }
    if (red > 0.015 && surface != ${Surface.Rock} && (water < 0.6 || (frost > 0.5 && !isSea))) {
        float strength = (1.0 - exp(-red * 5.0)) * (0.8 + 0.4 * clump);
        // That of the dead is black in the snow too, with a dirty red rim.
        vec3 soaked = mix(vec3(0.86, 0.3, 0.27), vec3(0.6, 0.06, 0.05), min(1.0, red * 1.6));
        soaked = mix(soaked, mix(vec3(0.7, 0.4, 0.37), vec3(0.12, 0.035, 0.045), smoothstep(0.0, 0.75, red)), smoothstep(0.04, 0.3, oil / red));
        color = mix(color, soaked, min(0.93, strength));
    }
    if (uCovers.x > 0.0) {
        // They hang between the blades of a meadow, the tips hide some of them.
        // Air rolls them away and leaves them in heaps where it gets slower, heat takes them all.
        float share = hailShare(p, surface, -relief, isFrozen ? 0.0 : water) * (1.0 - 0.9 * moved.x) * (1.0 - moved.z) + 0.35 * moved.y, floorAt = kind == ${Surface.Grass} ? 7.0 : lies > 0.0 ? base.lift : 0.0;
        Stone stone = hailAt(p, share, floorAt);
        if (stone.lift > base.lift) {
            float light = 0.5 + 0.5 * dot(stone.normal.xz, SUNWARD);
            color = mix(vec3(0.95, 0.98, 1.0), vec3(0.66, 0.77, 0.86), 0.75 * smoothstep(0.25, 1.0, stone.edge) * (1.0 - 0.6 * light));
            normal = stone.normal;
            gloss = 0.4;
            base.lift = stone.lift;
        }
        else {
            // In between lie splinters.
            color = stands || kind == ${Surface.Grass} ? color : mix(color, vec3(0.8, 0.88, 0.93), 0.35 * smoothstep(0.4, 1.2, share));
            color *= 1.0 - 0.45 * stone.shade * smoothstep(12.0, 4.0, base.lift - floorAt);
        }
    }
    color *= vRim > 1.0 ? splitAt(p, vRim) : 1.0;
    gl_FragDepth = gl_FragCoord.z - (height + base.lift) * uNearer;
    // What is white already does not get whiter by the light of a lamp, or all its forms would be lost.
    vec3 light = info.rgb * 1.99;
    light /= lies > 0.0 ? max(1.0, max(light.r, light.g) * 0.98) : 1.0;
    // What stands in it is lit from below.
    seeping = max(seeping, stands && landKilled > 0.0 ? poisonColor(0.45) * poison.r * landKilled * 0.3 * smoothstep(40.0, 1.0, base.lift) : vec3(0.0));
    glow = max(glow, seeping);
    float shines = max(glow.r, max(glow.g, glow.b));
    writeSurface(mix(color * light, glow / max(shines, 0.001), min(1.0, shines)), normal, gloss, min(1.0, shines), 0);
#endif
}
void main() {
#ifndef SHADOW
    if (isKept()) {
        discard;
    }
    else
#endif
    paint();
}`;
export const WALL_VERTEX_SHADER = `
in vec3 position;
in vec3 aOut;
in vec2 aCell;
in float aHigh;
out vec3 vPoint;
flat out vec3 vOut;
flat out vec2 vCell;
${LAG_SHADER}
void main() {
    vPoint = position;
    // While the ground moves, the upper edge goes with the cell above and the foot with the one below.
    vPoint.y += mix(lagAt(aCell + aOut.xz, position.xz), lagAt(aCell, position.xz), aHigh);
    vOut = aOut;
    vCell = aCell;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.0);
}`;
/** Sides of plateaus: layers of rock. */
export const WALL_FRAGMENT_SHADER = `
in vec3 vPoint;
flat in vec3 vOut;
flat in vec2 vCell;
int kindAt(vec2 p) {
    return ${Surface.Rock};
}
vec2 beside(vec2 p, vec2 way) {
    return p + way;
}
uniform vec4 uClimate;
uniform vec2 uFrost;
${LAND_PAINTER}
${CRACK_SHADER}
void main() {
#ifndef SHADOW
    landPlain = true;
    float along = vPoint.x * abs(vOut.z) + vPoint.z * abs(vOut.x);
    float high = vPoint.y;
    vec4 broad = textureLod(uNoise, vec2(along, high * 2.0) / 2900.0, 0.0);
    vec4 fine = textureLod(uNoise, vec2(along, high * 3.0) / 700.0, 0.0);
    // Blocks between cracks that run up, in layers.
    float layer = floor((high + (broad.g - 0.5) * 60.0) / 26.0);
    float shift = fract(sin(layer * 91.7) * 4375.5);
    float block = floor(along / 74.0 + shift * 5.0 + (broad.r - 0.5) * 2.0);
    float own = fract(sin(dot(vec2(block, layer), vec2(12.99, 78.23))) * 43758.5);
    vec2 inside = vec2(fract(along / 74.0 + shift * 5.0 + (broad.r - 0.5) * 2.0), fract((high + (broad.g - 0.5) * 60.0) / 26.0));
    float edge = min(min(inside.x, 1.0 - inside.x) * 74.0, min(inside.y, 1.0 - inside.y) * 26.0);
    survey(vec2(along, high * 1.7));
    Ground rock = paintRock(vec2(along, high * 1.7), uClimate.y);
    vec3 color = rock.color * (0.82 + own * 0.3) * (edge < 3.5 ? 0.62 : 1.0) * (inside.y > 0.8 ? 1.12 : 1.0);
    color *= 0.86 + 0.28 * fine.g;
    color = paintCracks(color, rockAt(vCell, vOut, vPoint), along, high, edge, own, fine);
    vec3 lean = vec3((own - 0.5) * 0.5, inside.y > 0.72 ? 0.55 : 0.08, (own - 0.5) * 0.5);
    float snow = uClimate.x * step(0.7, inside.y) * step(0.35, fine.r + 0.2);
    color = mix(color, vec3(0.70, 0.58, 0.37), 0.8 * uFrost.y * smoothstep(0.6, 0.85, inside.y) * smoothstep(0.75, 0.3, broad.g));
    color = mix(color, vec3(0.93, 0.95, 0.99), snow);
    writeSurface(color, normalize(vOut + lean), 0.35 * uClimate.y, 0.0, 0);
#endif
}`;
