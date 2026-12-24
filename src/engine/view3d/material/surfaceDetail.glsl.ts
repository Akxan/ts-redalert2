import { METER } from '../things/proportions';
import { SLOPE_RANGE, SURFACE_NUMBER, SURFACE_SPANS, TONE_RANGE } from './surfacePicture';
/** Lays the tile of a surface over the side of a thing that it lies on, see `surfacePicture`. Needs `uSurfaces`. */
export const SURFACE_DETAIL = `
uniform mediump sampler2DArray uSurfaces;
const float SPAN[${SURFACE_SPANS.length}] = float[](${SURFACE_SPANS.map((span) => (span * METER).toFixed(2)).join(', ')});
struct Detail {
    /** Share by which it is lighter or darker. */
    float tone;
    /** To add to the normal, in the space of the part. */
    vec3 lean;
    /** -1 dull .. 1 shiny. */
    float gloss;
};
/** Courses that one can count begin at the foot of the wall and run along it, whatever else differs from thing to thing. */
bool isCounted(int surface) {
    return surface >= ${SURFACE_NUMBER.brick} && surface <= ${SURFACE_NUMBER.planks} && surface != ${SURFACE_NUMBER.felt} || surface == ${SURFACE_NUMBER.concrete};
}
/** Walls, roofs and floors. On anything smaller the marks of years are painted. */
bool isBig(int surface) {
    return surface >= ${SURFACE_NUMBER.sheet} && surface <= ${SURFACE_NUMBER.planks} || surface == ${SURFACE_NUMBER.rough};
}
/**
 * spot   place on the part in world units
 * face   normal in the space of the part
 * much   how much of it can be seen, 0..1
 * stains how much of the clouds and runs that rain and soot leave on big surfaces, 0..1
 */
Detail detailOf(int surface, vec3 spot, vec3 face, float much, float stains) {
    vec3 size = abs(face);
    bool counts = isCounted(surface), isFloor = size.y > max(size.x, size.z);
    // The picture lies along z on the sides that look along x, otherwise along x. On floors only what has courses is turned like that:
    // it follows the slope, v runs down it.
    bool isTurned = size.x > size.z && (counts || !isFloor);
    float along = isTurned ? spot.z : spot.x, upward = isFloor ? (isTurned ? spot.x : spot.z) : spot.y, way = 1.0;
    if (counts) {
        way = isFloor ? ((isTurned ? face.x : face.z) < 0.0 ? -1.0 : 1.0) : surface == ${SURFACE_NUMBER.tile} ? -1.0 : 1.0;
        // Courses are as high on a slope as on a wall.
        upward *= way / max(isFloor ? size.y : length(face.xz), 0.5);
    }
    vec4 texel = (texture(uSurfaces, vec3(vec2(along, upward) / SPAN[surface], float(surface))) * (255.0 / 127.0) - (127.5 / 127.0)) * much;
    float across = texel.y * ${SLOPE_RANGE.toFixed(2)}, rise = texel.z * way * ${SLOPE_RANGE.toFixed(2)};
    vec3 lean = isFloor ? (isTurned ? vec3(rise, 0.0, across) : vec3(across, 0.0, rise)) : isTurned ? vec3(0.0, rise, across) : vec3(across, rise, 0.0);
    float tone = texel.x * ${TONE_RANGE.toFixed(2)};
    if (isBig(surface)) {
        // Never smaller than its texels: the first level is the right one.
        vec4 old = textureLod(uSurfaces, vec3(vec2(along + (isFloor ? 0.0 : isTurned ? spot.x : spot.z) * 0.37, upward) / SPAN[${SURFACE_NUMBER.stains}], ${SURFACE_NUMBER.stains}.0), 0.0) * 2.0 - 1.0;
        // Rain runs down whatever is not flat.
        tone += (old.x * 0.085 + old.w * 0.075 * smoothstep(0.97, 0.88, size.y)) * much * stains;
    }
    return Detail(tone, lean, texel.w);
}
`;
