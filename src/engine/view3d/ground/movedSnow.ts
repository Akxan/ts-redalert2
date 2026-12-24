import { EVEN, FULL, SNOW_CELL, SNOW_CELLS } from '@/engine/vfx/snow/SnowField';
/** Share of the picture that the snow takes, below it lies the strip of the buildings with one row per tile. */
const SNOW_ROWS = (SNOW_CELLS / (SNOW_CELLS + 1)).toFixed(6);
/** GLSL: the picture of the snow that moving air and heat have changed, and of the buildings. See `SnowField` and `snowLand`. */
export const SNOW_FIELD = `
uniform highp sampler2D uSnowField;
/** Whether anything is on it, and how loose the snow is: 0 = wet or frozen hard. */
uniform vec2 uSnowMoved;
/** 1 where a building stands, falls off over the cell around it. */
float builtAt(vec2 p) {
    vec2 size = vec2(textureSize(uSnowField, 0)), tiles = size * vec2(${(1 / SNOW_CELLS).toFixed(4)}, 1.0 - ${SNOW_ROWS});
    return textureLod(uSnowField, (clamp(p / 256.0, vec2(0.5), tiles - 0.5) + vec2(0.0, size.y * ${SNOW_ROWS})) / size, 0.0).r;
}
/** Blown away: x, brought: y, just melted: z, frozen again: w. All 0..1. */
vec4 movedAt(vec2 p, out vec2 way) {
    vec2 size = vec2(textureSize(uSnowField, 0));
    vec4 raw = textureLod(uSnowField, clamp(p / ${SNOW_CELL.toFixed(1)}, vec2(0.5), vec2(size.x, size.y * ${SNOW_ROWS}) - 0.5) / size, 0.0);
    float level = (raw.r * 255.0 - ${EVEN}.0) / ${FULL}.0;
    way = (raw.ba * 255.0 - ${EVEN}.0) / ${FULL}.0;
    return vec4(max(0.0, -level), max(0.0, level), max(0.0, raw.g * 2.0 - 1.0), min(1.0, raw.g * 2.0));
}`;
/** GLSL: how that is seen. Expects the painter of the land, SNOW_FIELD. */
export const MOVED_SNOW = `
/** Filled once per pixel by findMoved(). */
vec4 moved = vec4(0.0);
vec2 movedWay = vec2(0.0);
/** Lanes that the air has swept along its way, 0..1, and how the ridges between them lean. */
float movedLane = 0.0;
vec2 movedLean = vec2(0.0);
/** How the snow rises along x and z where it was piled up or scooped out. */
vec2 movedRise = vec2(0.0);
/** World units that the thickest new layer is high, and that the wind can take away. */
const vec2 MOVED_HIGH = vec2(30.0, 13.0);
float movedHeight(vec2 p) {
    vec2 size = vec2(textureSize(uSnowField, 0));
    float level = (textureLod(uSnowField, clamp(p / ${SNOW_CELL.toFixed(1)}, vec2(0.5), vec2(size.x, size.y * ${SNOW_ROWS}) - 0.5) / size, 0.0).r * 255.0 - ${EVEN}.0) / ${FULL}.0;
    return level > 0.0 ? level * MOVED_HIGH.x : level * MOVED_HIGH.y;
}
/** Noise that is smeared along the way of the air: broad rays and narrow ones. */
float laneAt(vec2 p) {
    float broad = 0.0, narrow = 0.0;
    for (int i = -5; i <= 5; i++) {
        broad += textureLod(uNoise, (p + movedWay * float(i) * 44.0) / 700.0, 0.0).r;
        narrow += textureLod(uNoise, (p + movedWay * float(i) * 19.0 + 210.0) / 290.0, 0.0).r;
    }
    return clamp(0.5 + (broad / 11.0 - 0.5) * 1.7 + (narrow / 11.0 - 0.5) * 2.2, 0.0, 1.0);
}
void findMoved(vec2 p) {
    if (uSnowMoved.x < 0.5) {
        return;
    }
    // Its cells are a metre wide, what lies on the ground is ragged.
    vec4 rough = textureLod(uNoise, p / 1100.0, 0.0);
    vec2 at = p + (rough.rg - 0.5) * 110.0;
    moved = movedAt(at, movedWay);
    moved.z = clamp(moved.z * 1.5 - 0.5 * rough.b, 0.0, 1.0);
#if DETAIL > 1
    if (moved.x + moved.y > 0.01) {
        float here = movedHeight(at);
        movedRise = (vec2(movedHeight(at + vec2(40.0, 0.0)), movedHeight(at + vec2(0.0, 40.0))) - here) / 40.0;
    }
#endif
#if DETAIL > 0
    if (moved.x > 0.02 && dot(movedWay, movedWay) > 0.04) {
        movedLane = laneAt(p);
#if DETAIL > 1
        vec2 aside = vec2(-movedWay.y, movedWay.x);
        movedLean = aside * (laneAt(p + aside * 7.0) - movedLane);
#endif
    }
#else
    movedLane = 0.5;
#endif
}
/** How much more of the ground is bare there. The powder goes everywhere, then single rays are swept down to the ground, and between them stay ridges of what was packed too hard. */
float movedOpen() {
    float ray = smoothstep(0.42, 1.0, moved.x);
    return moved.x * 0.12 + 1.3 * ray * smoothstep(0.76 - 0.22 * ray, 0.9 - 0.16 * ray, movedLane) + moved.z * 1.3 - 0.45 * moved.y;
}`;
