import { RAMP_START } from '../model/MasterPalette';
import { SURFACE_NUMBER } from './surfacePicture';
const { concrete, plaster, brick, stone, felt, tile, planks, gravel, rough, grain } = SURFACE_NUMBER;
/** What the years do to a whole wall or roof, not only to its edges. Needs `lumps` and `toneOf`. */
export const STAINS = `
bool canStain(int fabric) {
    return fabric == ${concrete} || fabric == ${plaster} || fabric == ${brick} || fabric == ${stone} || fabric == ${felt} || fabric == ${tile} || fabric == ${planks} || fabric == ${gravel} || fabric == ${rough} || fabric == ${grain};
}
/**
 * Masonry: the rain leaves dark runs on walls, moss and lichen grow on roofs, and what is level gets blotches. Wood turns silver and loses its paint.
 * kind  2 masonry, 3 wood
 * open  0 sheltered .. 1 free sky above it
 * own   place on the part it belongs to
 * age   0..1, everything grows from the same places as the years go by
 */
vec3 stained(vec3 color, int kind, int fabric, vec3 normal, vec3 own, float open, float age) {
    float old = smoothstep(0.03, 0.8, age), bright = dot(color, vec3(0.3, 0.59, 0.11)), wide = lumps(own / 52.0 + 27.0);
    if (kind == 3) {
        float grey = clamp(old * (0.35 + 0.75 * wide) * (0.4 + 0.6 * open), 0.0, 0.8);
        // Light wood is painted, and the paint comes off in flakes.
        float flakes = lumps(own / 8.0 + 47.0) * 0.55 + lumps(own / 3.0 + 7.0) * 0.45, peeled = smoothstep(0.5, 0.7, bright) * smoothstep(0.88 - 0.5 * old, 0.93 - 0.5 * old, flakes);
        return mix(mix(color, vec3(0.97, 1.0, 1.04) * (0.1 + bright * 0.95), grey), vec3(0.42, 0.36, 0.30) * (0.5 + 0.6 * bright), peeled * 0.85);
    }
    float level = smoothstep(0.3, 0.6, normal.y);
    // Runs begin where water comes over an edge and get thinner on their way down.
    float runs = level < 1.0 ? lumps(vec3(own.x / 7.0, own.y / 110.0, own.z / 7.0) + 13.0) * 0.6 + lumps(vec3(own.x / 21.0, own.y / 170.0, own.z / 21.0) + 5.0) * 0.4 : 0.0;
    float dirty = smoothstep(0.86 - 0.5 * old, 1.12 - 0.5 * old, runs) * (1.0 - level);
    color *= mix(vec3(1.0), vec3(0.60, 0.585, 0.55), dirty * 0.85);
    if (level > 0.0) {
        float spots = wide * 0.5 + lumps(own / 15.0 + 9.0) * 0.32 + lumps(own / 5.0 + 3.0) * 0.18;
        // On level places people walk and drive, and moss does not last there.
        bool isRoof = fabric == ${tile} || normal.y < 0.93;
        // The side away from the sun stays damp.
        float grown = smoothstep(0.93 - 0.46 * old, 1.0 - 0.46 * old, spots + (isRoof ? 0.1 * smoothstep(0.1, -0.5, normal.z) : 0.0)) * level * open;
        vec3 over = isRoof ? mix(toneOf(${RAMP_START.field}, 1.6 + bright * 3.4), toneOf(${RAMP_START.stone}, 3.0 + bright * 3.0), lumps(own / 24.0 + 71.0)) : color * vec3(0.72, 0.70, 0.67);
        color = mix(color, over, grown * (isRoof ? 0.62 : 0.7));
        // Sun and frost take the colour out of the rest.
        color = mix(color, vec3(bright * 0.9 + 0.06), old * (isRoof ? 0.24 : 0.1) * open);
    }
    return color;
}
`;
