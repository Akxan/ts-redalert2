import { METER } from '../things/proportions';
import { RAMP_START } from '../model/MasterPalette';
import { SURFACE_NUMBER, TILE_SIZE } from './surfacePicture';
const { concrete, plaster, tile, planks, canvas, cloth, gravel, rough, grain, stains } = SURFACE_NUMBER;
/** World units that the tile of the marks covers here, somewhat more than in `surfaceDetail` so that the two do not fall together. */
const SPAN = 12.5 * METER;
/** What the years do to a whole wall or roof, not only to its edges. Needs `toneOf`, `uSurfaces` and `uPixel3`. */
export const STAINS = `
bool isWoven(int fabric) {
    return fabric == ${canvas} || fabric == ${cloth};
}
bool canStain(int kind, int fabric) {
    return kind == 4 ? isWoven(fabric) : (kind == 2 || kind == 3) && (fabric >= ${concrete} && fabric <= ${planks} || fabric == ${gravel} || fabric == ${rough} || fabric == ${grain});
}
bool canCrack(int fabric) {
    return fabric == ${concrete} || fabric == ${plaster} || fabric == ${rough};
}
/**
 * All patterns of old age with one look at a tile that has them ready, each 0..1: wide clouds, spots, veins, runs of the rain.
 * own   place on the part it belongs to
 * face  the way it looks in the space of the part, of any length
 */
vec4 marksAt(vec3 own, vec3 face) {
    vec3 size = abs(face);
    vec2 at = size.y > max(size.x, size.z) ? own.xz : vec2(size.x > size.z ? own.z + own.x * 0.37 : own.x + own.z * 0.37, own.y);
    // The clouds are pale there, the runs somewhat rare.
    return textureLod(uSurfaces, vec3(at / ${SPAN.toFixed(1)}, ${stains}.0), max(0.0, log2(uPixel3.x / ${(SPAN / TILE_SIZE).toFixed(1)}))) * vec4(1.5, 1.0, 1.0, 1.0) + vec4(-0.25, 0.0, 0.0, 0.04);
}
/**
 * Masonry: the rain leaves dark runs on walls, moss and lichen grow on roofs, and what is level gets blotches. Wood turns silver and
 * loses its paint. Sandbags, tents, awnings and flags bleach, and the damp leaves dark blotches on them.
 * kind  2 masonry, 3 wood, 4 what is woven
 * open  0 sheltered .. 1 free sky above it
 * age   0..1, everything grows from the same places as the years go by
 */
vec3 stained(vec3 color, int kind, int fabric, vec3 normal, vec4 marks, float open, float age) {
    float old = smoothstep(0.03, 0.8, age), bright = dot(color, vec3(0.3, 0.59, 0.11));
    if (kind == 4) {
        color = mix(color, vec3(bright * 0.9 + 0.05), old * 0.3);
        return color * mix(vec3(1.0), vec3(0.55, 0.56, 0.50), smoothstep(0.8 - 0.4 * old, 1.05 - 0.4 * old, marks.y) * 0.8);
    }
    if (kind == 3) {
        float grey = clamp(old * (0.35 + 0.75 * marks.x) * (0.4 + 0.6 * open), 0.0, 0.8);
        // Light wood that is not brown is painted, and the paint comes off in flakes.
        float painted = smoothstep(0.4, 0.56, bright) * (1.0 - smoothstep(0.14, 0.28, (color.r - color.b) / max(color.r, 0.01)));
        float peeled = painted * smoothstep(0.92 - 0.4 * old, 0.99 - 0.4 * old, marks.y);
        return mix(mix(color, vec3(0.97, 1.0, 1.04) * (0.1 + bright * 0.95), grey), vec3(0.47, 0.42, 0.37) * (0.5 + 0.6 * bright), peeled * 0.75);
    }
    float level = smoothstep(0.3, 0.6, normal.y);
    // Runs get thinner on their way down.
    float dirty = smoothstep(0.86 - 0.5 * old, 1.12 - 0.5 * old, marks.w) * (1.0 - level);
    color *= mix(vec3(1.0), vec3(0.60, 0.585, 0.55), dirty * 0.85);
    if (level > 0.0) {
        // On level places people walk and drive, and moss does not last there.
        bool isRoof = fabric == ${tile} || normal.y < 0.93;
        // The side away from the sun stays damp.
        float grown = smoothstep(0.93 - 0.46 * old, 1.0 - 0.46 * old, marks.y + (isRoof ? 0.1 * smoothstep(0.1, -0.5, normal.z) : 0.0)) * level * open;
        vec3 over = isRoof ? mix(toneOf(${RAMP_START.field}, 1.6 + bright * 3.4), toneOf(${RAMP_START.stone}, 3.0 + bright * 3.0), marks.z) : color * vec3(0.72, 0.70, 0.67);
        color = mix(color, over, grown * (isRoof ? 0.62 : 0.7));
        // Sun and frost take the colour out of the rest.
        color = mix(color, vec3(bright * 0.9 + 0.06), old * (isRoof ? 0.24 : 0.1) * open);
    }
    return color;
}
/**
 * Hair cracks in whatever has been poured or plastered: how much of one is at a place, 0..1.
 * age    0..1, some corners stay whole and in others they spread with the years
 * pixel  world units per pixel, a crack is never thinner than that
 */
float crackAt(vec4 marks, float age, float pixel) {
    return smoothstep(0.84 - 0.66 * age, 1.0 - 0.66 * age, marks.x) * smoothstep(0.034 * max(0.8, 0.6 * pixel), 0.0, abs(marks.z - 0.5));
}
`;
