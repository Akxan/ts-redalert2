/**
 * GLSL: snow as a body of its own. It fills the hollows first, has a rounded edge, piles up behind buildings and in waves
 * across the wind, and gives way below tracks and feet. Expects the painter of the land, the pages of the terrain,
 * `builtAt`, `SUNWARD`, SITE_GROUND and the uniforms of the covers.
 */
export const SNOW_COVER = `
/** World units between two looks at its surface that tell how it leans. */
const float SNOW_STEP = 7.0;
/** What only changes from place to place, filled once per pixel by snowAt(). */
float snowFall;
float snowBroad;
float snowOpen;
vec2 snowCrumbs;
/** What sticks out of it besides steep walls, 0..1. Set it before snowAt(). */
float snowShed = 0.0;
/**
 * The snow at p. x: how much more lies there than the hollows swallow, up to 0 the ground is bare. y: the same without the
 * small hollows: the thicker it gets, the less is seen of them.
 */
vec2 snowOver(vec2 p) {
    float broad = snowBroad + textureLod(uNoise, (p + 300.0) / 1900.0, 0.0).r * 0.4;
    // Whatever presses it down leaves a ragged edge.
    float amount = (slot < 0.5 ? 1.0 : min(1.0, marks(p + snowCrumbs).b * COVER + 0.6 * moved.y)) * snowFall * 1.12 - 0.03 - snowOpen;
    float small = textureLod(uNoise, p / 640.0, 0.0).r * 0.24 + (textureLod(uNoise, p / 215.0, 0.0).g - 0.5) * 0.09;
    return amount - 0.8 * smoothstep(0.24, 0.76, vec2(broad + small, broad + 0.12));
}
/** Its height: a round edge, then it gets thicker and thicker. */
float snowHigh(vec2 over) {
    return over.x > 0.0 ? 8.0 - 8.0 * exp(-24.0 * over.x) + 34.0 * max(0.0, 0.25 * over.x + 0.75 * over.y) : 0.0;
}
/** Waves that the wind has built: a long rise and a short lee side. x: height, y: how fast it rises along the way of the wind. */
vec2 waveAt(vec2 p, float piled) {
    vec2 at = vec2(dot(p, uDriftWay), dot(p, vec2(-uDriftWay.y, uDriftWay.x)));
    float bend = textureLod(uNoise, at / vec2(9000.0, 3900.0), 0.0).r * 2.3 + textureLod(uNoise, at / vec2(5200.0, 1500.0) + 0.4, 0.0).r * 0.35;
    float phase = at.x / 270.0 + bend;
    float up = fract(phase);
    // Every wave is higher in some places and runs out in others.
    float strong = smoothstep(0.62, 1.05, textureLod(uNoise, vec2(at.y / 2100.0 + floor(phase) * 0.37, floor(phase) * 0.17), 0.0).r * 0.75 + 0.55 * piled);
    float high = 5.0 + 17.0 * piled;
    float rise = up / 0.76, fall = (up - 0.76) / 0.24;
    return up < 0.76 ? vec2(rise * rise * (3.0 - 2.0 * rise), 6.0 * rise * (1.0 - rise) / 0.76) * strong * high * vec2(1.0, 1.0 / 270.0)
        : vec2(1.0 - fall * fall * (3.0 - 2.0 * fall), -6.0 * fall * (1.0 - fall) / 0.24) * strong * high * vec2(1.0, 1.0 / 270.0);
}
struct Snow {
    float over;
    float high;
    /** How fast it rises along x and z. */
    vec2 slope;
    /** What the edge of a drift takes from the light on the bare ground next to it, 0..1. */
    float shade;
};
/**
 * @param fall How much has fallen, 0..1
 * @param steep How fast the ground below it falls away
 * @param low World units below the land around it
 * @param water Depth of the ice below it
 * @param dug How freshly somebody has worked there, see worksAt()
 */
Snow snowAt(vec2 p, float fall, int kind, float steep, float low, float water, float dug) {
    Snow s = Snow(-1.0, 0.0, vec2(0.0), 0.0);
    snowFall = fall;
    snowBroad = textureLod(uNoise, p / 4096.0, 0.0).g * 0.36;
    // It slides off steep walls into the pit, the wind blows it from rock, ice and roads, and it lies deep in the lee of buildings.
    snowOpen = 0.55 * smoothstep(0.45, 1.1, steep) - 0.22 * smoothstep(4.0, 40.0, low) + (kind == ROCK_KIND ? 0.16 : 0.0) + (water > 0.6 ? 0.42 : 0.0) + snowShed;
    // It is shovelled away for a building and lies in a heap around the place.
    float heap = smoothstep(0.015, 0.08, dug) * (1.0 - smoothstep(0.13, 0.24, dug));
    snowOpen += 1.6 * smoothstep(0.15, 0.3, dug) - 0.45 * heap;
    float piled = uCovers.w;
#if DETAIL > 0
    float walls = standsAt(p);
    float behind = smoothstep(0.08, 0.55, max(standsAt(p - uDriftWay * 250.0), 0.8 * standsAt(p - uDriftWay * 420.0))) * (1.0 - smoothstep(0.3, 0.7, walls));
    snowOpen -= behind * (0.12 + 0.3 * piled);
    if (kind == HARD_KIND) {
        // Streaks of the road stay clean, their ends are drawn out along the way of the wind.
        vec2 at = vec2(dot(p, uDriftWay) / 5200.0, dot(p, vec2(-uDriftWay.y, uDriftWay.x)) / 1500.0);
        snowOpen += 0.05 + piled * (0.95 * smoothstep(0.3, 0.75, textureLod(uNoise, at, 0.0).r) - 0.1);
    }
#endif
    snowOpen += movedOpen();
    snowCrumbs = slot < 0.5 ? vec2(0.0) : (textureLod(uNoise, p / 370.0, 0.0).rg - 0.5) * 24.0;
    vec2 over = snowOver(p);
    s.over = over.x;
    s.high = snowHigh(over);
#if DETAIL > 1
    if (s.over > 0.0) {
        s.slope = (vec2(snowHigh(snowOver(p + vec2(SNOW_STEP, 0.0))), snowHigh(snowOver(p + vec2(0.0, SNOW_STEP)))) - s.high) / SNOW_STEP;
        // Waves need one cover to run over.
        float closed = smoothstep(0.02, 0.3, s.over) * (kind == HARD_KIND ? 0.4 : 1.0);
        if (closed > 0.0) {
            vec2 wave = waveAt(p, piled) * closed;
            s.high += wave.x;
            s.slope += uDriftWay * wave.y;
        }
        s.high += behind * (4.0 + 14.0 * piled) + 16.0 * heap + 16.0 * moved.y;
        s.slope += movedRise - min(1.0, 1.6 * moved.x) * 2.2 * movedLean;
        if (heap > 0.0) {
            // Lumps of the shovel, higher in the middle.
            vec2 way = vec2(worksAt(p + vec2(26.0, 0.0)).y - worksAt(p - vec2(26.0, 0.0)).y, worksAt(p + vec2(0.0, 26.0)).y - worksAt(p - vec2(0.0, 26.0)).y);
            s.slope += (way / max(length(way), 0.01) * (0.1 - dug) * 7.0 + (textureLod(uNoise, p / 260.0, 0.0).rg - 0.5) * 1.6) * heap;
        }
    }
    else if (fall > 0.05) {
        s.shade = smoothstep(0.0, 0.07, snowOver(p + SUNWARD * 8.0).x);
    }
#endif
    return s;
}
/** Snow that melts: grey and glassy at its wet edge, brown where the ground below it is soaked. */
vec3 slushAt(vec2 p, float over, float mud) {
    vec4 lumps = noiseAt(p + 500.0, 1700.0);
    float tone = 2.6 + 22.0 * min(over, 0.1) + (lumps.b - 0.5) * 1.8 + (landGrain - 0.5) * 0.4;
    return mix(blend(SLUSH, tone), blend(MUD, tone), 0.7 * mud * smoothstep(0.35, 0.65, lumps.g + 0.5 - 6.0 * over));
}
/** Streamers of loose snow that the wind drives over the ground. Behind houses it is calm. */
vec2 runAt(vec2 p, float loose) {
    vec2 run = loose > 0.0 ? snakesAt(p, uWind, uWindWay) * loose : vec2(0.0);
    return run.x + run.y > 0.01 ? run * (1.0 - 0.9 * max(builtAt(p - uWind.xy * 230.0), 0.75 * builtAt(p - uWind.xy * 480.0))) : run;
}
/** What comes from the snow round about, over roads, rock and bare earth. */
vec3 runOver(vec2 p, vec3 color, float wet) {
    vec2 run = runAt(p, uSnowMoved.y * (1.0 - smoothstep(0.1, 0.3, wet)));
    return mix(color, blend(SNOW, 5.2 + 0.8 * landGrain), 0.9 * run.x + 0.14 * run.y);
}
Ground paintSnowCover(vec2 p, Snow s, float mud) {
    vec4 soft = noiseAt(p, 6100.0);
    vec4 lumps = noiseAt(p + 90.0, 610.0);
    // The light lies on every bump, on the side that is turned away it is blue.
    float facing = -dot(s.slope, SUNWARD);
    float tone = 4.05 + 4.6 * clamp(facing, -0.8, 0.45) + (soft.b - 0.5) * 1.1 + (landBroad.g - 0.5) * 0.6 + (lumps.r - 0.5) * 0.7 + (landGrain - 0.5) * 0.35;
#if DETAIL > 0
    // Crystals turn towards the light and away from it.
    vec4 glint = dice(ivec2(floor(p / 5.0)) + 71);
    float spark = glint.x > 0.985 ? smoothstep(0.35, 0.8, sin(uTime * 2.1 + glint.y * 40.0)) * smoothstep(2.0, 0.8, length(p - (floor(p / 5.0) + 0.3 + 0.4 * glint.zw) * 5.0)) : 0.0;
    tone += 2.4 * spark;
#endif
    // What the wind could not take is packed hard: darker, and combed along its way. What it has brought is soft and bright.
    tone += min(1.0, 1.6 * moved.x) * (4.2 * (0.5 - movedLane) - 1.5) - 1.2 * moved.w;
    tone = mix(tone, 5.6 + 0.5 * (soft.b - 0.5) + 1.8 * clamp(facing, -0.8, 0.45), 0.8 * smoothstep(0.02, 0.3, moved.y));
    vec3 color = blend(SNOW, tone);
#if DETAIL > 0
    color = landVeil > 0.0 ? mix(color, vec3(1.0), 0.5 * landVeil) : color;
    vec2 run = runAt(p, uSnowMoved.y * (1.0 - landThaw));
    color = mix(color * (1.0 - vec3(0.13, 0.1, 0.05) * run.y), vec3(0.985, 0.99, 1.0), 0.8 * run.x);
#endif
    // Only snow that melts is grey and glassy at its edge.
    float slushy = max(landThaw, 0.8 * mud) * (1.0 - smoothstep(0.03, 0.13 + 0.14 * mud, s.over));
    return Ground(slushy > 0.0 ? mix(color, slushAt(p, s.over, mud), slushy) : color, vec3(-s.slope.x, 0.0, -s.slope.y), 0.06 + 0.5 * slushy, min(s.high, 14.0));
}
/** The first flakes: powder that gathers here and there, more and more of it, before it closes to a cover. */
vec3 dustedWith(vec2 p, vec3 color, float fall) {
    vec4 fine = noiseAt(p + 40.0, 610.0);
    float bare = noiseAt(p, 2300.0).g * 0.4 + fine.g * 0.3 + noiseAt(p + 270.0, 240.0).g * 0.18 + landGrain * 0.12;
    return mix(color, blend(SNOW, 4.9 + (fine.r - 0.5) * 1.2), (1.0 - landThaw) * 0.82 * smoothstep(-0.02, 0.5, fall * 1.7 - bare));
}`;
