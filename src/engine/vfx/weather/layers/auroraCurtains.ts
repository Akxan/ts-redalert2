/**
 * `curtains(tile, rays)`: light of the aurora above a place on the map, from 0 to about 1: green in x, violet in y.
 * Ribbons that fold and drift, bright at their sharp lower edge. Needs `uNoise` and `uTime` in seconds.
 * @param rays 0 = a glow without structure, 1 = the single rays are seen
 */
export const CURTAINS = `
vec2 curtains(vec2 tile, float rays) {
    float along = tile.x - tile.y;
    float across = tile.x + tile.y;
    vec2 light = vec2(0.0);
    for (int i = 0; i < 2; i++) {
        float n = float(i);
        float fold = textureLod(uNoise, vec2(along / 150.0 + n * 0.31 + uTime * 0.0012, uTime * 0.0019 + n * 0.47), 0.0).r - 0.5;
        float ripple = textureLod(uNoise, vec2(along / 52.0 - uTime * 0.004, across / 700.0 + n * 0.2), 0.0).r - 0.5;
        float place = across / (n < 0.5 ? 41.0 : 63.0) + fold * 1.7 + ripple * 0.5 + n * 0.43 + uTime * 0.0055;
        float cell = fract(place);
        float number = floor(place) + n * 7.0;
        float power = 0.3 + 0.7 * smoothstep(0.15, 0.7, textureLod(uNoise, vec2(along / 240.0 + number * 0.27, number * 0.19 + uTime * 0.007), 0.0).r);
        float ray = textureLod(uNoise, vec2(across / 500.0 + number * 0.1, along / 34.0 + ripple * 0.7 + uTime * 0.005), 0.0).a;
        float glow = smoothstep(0.0, 0.05, cell) * (pow(1.0 - cell, 3.0) + 0.5 * exp(-cell * 22.0)) * power * mix(1.0, 0.3 + 1.2 * ray, rays);
        light += vec2(1.0 - smoothstep(0.08, 0.4, cell), smoothstep(0.1, 0.36, cell) * 1.3) * glow;
    }
    return light;
}
/** Their light on the ground in the 3D view. It comes from so high up that nothing in it has an edge. */
vec2 glowBelow(vec2 tile) {
    float along = tile.x - tile.y;
    float across = tile.x + tile.y;
    vec2 light = vec2(0.0);
    for (int i = 0; i < 2; i++) {
        float n = float(i);
        float fold = textureLod(uNoise, vec2(along / 150.0 + n * 0.31 + uTime * 0.0012, uTime * 0.0019 + n * 0.47), 0.0).r - 0.5;
        float place = across / (n < 0.5 ? 41.0 : 63.0) + fold * 1.7 + n * 0.43 + uTime * 0.0055;
        float cell = fract(place), number = floor(place) + n * 7.0;
        float power = 0.35 + 0.65 * smoothstep(0.15, 0.7, textureLod(uNoise, vec2(along / 240.0 + number * 0.27, number * 0.19 + uTime * 0.007), 0.0).r);
        float glow = smoothstep(0.0, 0.42, cell) * smoothstep(1.0, 0.42, cell) * power;
        light += vec2(1.0 - smoothstep(0.25, 0.75, cell), smoothstep(0.3, 0.8, cell)) * glow;
    }
    return light;
}`;
