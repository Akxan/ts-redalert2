import { SURFACE_NUMBER } from './surfacePicture';
/** Hair cracks in whatever has been poured or plastered, once it is old. Needs `lumps`. */
export const CRACKS = `
bool canCrack(int fabric) {
    return fabric == ${SURFACE_NUMBER.concrete} || fabric == ${SURFACE_NUMBER.plaster} || fabric == ${SURFACE_NUMBER.rough};
}
/**
 * How much of a crack is at a place, 0..1.
 * own   place on the part it belongs to
 * age   0..1, some corners stay whole and in others they spread with the years
 * pixel world units per pixel, a crack is never thinner than that
 */
float crackAt(vec3 own, float age, float pixel) {
    float spread = smoothstep(0.84 - 0.66 * age, 1.0 - 0.66 * age, lumps(own / 88.0 + 61.0));
    if (spread <= 0.0) {
        return 0.0;
    }
    // Soft noise crosses its middle along lines that wander.
    float way = lumps(own / 43.0 + 7.0) * 0.7 + lumps(own / 12.0 + 3.0) * 0.3 - 0.5;
    return spread * smoothstep(0.034 * max(0.8, 0.6 * pixel), 0.0, abs(way));
}
`;
