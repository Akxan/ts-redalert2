/** GLSL: rings of rain drops on standing water, a new place for every drop. Expects `uTime`. */
export const RAIN_RINGS = `
float hash(ivec3 p) {
    uint n = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ uint(p.z) * 83492791u;
    n = (n ^ (n >> 13u)) * 1274126177u;
    return float((n >> 8u) & 0xffffu) / 65535.0;
}
float rings(vec2 p, float rain) {
    if (rain < 0.02) {
        return 0.0;
    }
    vec2 cell = floor(p / 72.0);
    float turn = uTime * 1.25 + hash(ivec3(cell, 3)) * 5.0;
    ivec3 seed = ivec3(cell, int(turn));
    if (hash(seed) > rain * 0.75) {
        return 0.0;
    }
    float age = fract(turn);
    float way = distance(p, (cell + 0.4 + 0.2 * vec2(hash(seed + 11), hash(seed + 23))) * 72.0);
#ifdef GRADUAL
    float radius = 32.0 * sqrt(age), wide = 1.6 + 2.0 * age;
    return (smoothstep(wide, 0.0, abs(way - radius)) + 0.5 * smoothstep(wide, 0.0, abs(way - radius * 0.55))) * smoothstep(0.0, 0.05, age) * (1.0 - age) * (1.0 - age);
#endif
    return age < 0.14 ? step(way, 7.0) * 1.3 : age < 0.85 ? step(abs(way - 4.0 - age * 30.0), 4.6) * (1.0 - age) : 0.0;
}`;
