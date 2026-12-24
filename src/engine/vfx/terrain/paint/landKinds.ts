import { PART_CELLS, PART_COLUMNS } from "../TileParts";
/** Bit next to the kind of ground in the alpha channel of the tile texture: the tile and all its neighbours are of one kind. */
export const PLAIN_BIT = 16;
/** More bits there: sides of the tile where the ground breaks off, towards lower and higher x, lower and higher z. */
export const BREAK_BITS = [8, 64, 32, 128];
/** GLSL: the picture of `createLandMap`, for all who need it, whoever comes first. */
export const GROUND_MAP = `
#ifndef GROUND_MAP
#define GROUND_MAP
uniform highp sampler2D uGroundMap;
#endif`;
/** GLSL: the kind of ground at a place of the map, as a value of `Surface`. */
export const LAND_KINDS = `
${GROUND_MAP}
uniform highp sampler2D uTiles;
uniform highp sampler2D uParts;
int tileCode(ivec2 tile) {
    return int(texelFetch(uTiles, tile, 0).a * 255.0 + 0.5);
}
int partKind(vec2 p, ivec2 tile, int whole) {
    ivec2 number = ivec2(texelFetch(uGroundMap, tile, 0).rb * 255.0 + 0.5);
    int mask = number.x + number.y * 256 - 1;
    if (mask < 0) {
        return whole;
    }
    ivec2 part = ivec2(fract(p / 256.0) * ${PART_CELLS}.0) + ivec2(mask % ${PART_COLUMNS}, mask / ${PART_COLUMNS}) * ${PART_CELLS};
    return int(texelFetch(uParts, part, 0).r * 255.0 + 0.5);
}
ivec2 tileAt(vec2 p) {
    return clamp(ivec2(floor(p / 256.0)), ivec2(0), textureSize(uTiles, 0) - 1);
}
int kindAt(vec2 p) {
    ivec2 tile = tileAt(p);
    return partKind(p, tile, tileCode(tile) & 7);
}
/** A place next to p, but not beyond an edge where the ground breaks off: up there is another meadow. */
vec2 beside(vec2 p, vec2 way) {
    ivec2 tile = tileAt(p);
    ivec2 code = ivec2(tileCode(tile));
    vec2 low = vec2(tile) - vec2(equal(code & ivec2(${BREAK_BITS[0]}, ${BREAK_BITS[2]}), ivec2(0)));
    vec2 high = vec2(tile) + 1.0 + vec2(equal(code & ivec2(${BREAK_BITS[1]}, ${BREAK_BITS[3]}), ivec2(0)));
    return clamp(p + way, low * 256.0 + 0.5, high * 256.0 - 0.5);
}`;
