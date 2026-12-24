/** GLSL: roads, squares and rock. A film goes over the pictures of the map, so that their markings stay. */
export const LAND_HARD = `
vec4 layOn(vec4 film, vec3 color, float strength) {
    return film * (1.0 - strength) + vec4(color * strength, strength);
}
/** Grass in a joint, a hand of blades. */
bool paintTuft(vec2 q, vec4 chance, inout vec3 color) {
    float blade = floor(q.x + 3.5);
    if (blade < 0.0 || blade > 6.0) {
        return false;
    }
    vec4 r = dice(ivec2(int(blade), int(chance.x * 255.0)));
    float high = (2.0 + 4.0 * r.x) * (1.0 - abs(blade - 3.0) * 0.17);
    if (q.y < -0.5 || q.y > high || r.y < 0.15) {
        return false;
    }
    color = mix(ink(GRASS_SUN, 2.0 + 2.6 * q.y / high + r.z), ink(GRASS_DRY, 2.0 + 2.6 * q.y / high + r.z), max(step(0.5, chance.y) * 0.6, landFrost));
    return true;
}
/** A jagged crack with a branch: below 1 in it, below 2 on its light edge, 0 elsewhere. */
float crackAt(vec2 p) {
    ivec2 cell = ivec2(floor(p / 620.0));
    vec4 r = dice(cell + 8009);
    if (r.w > 0.45) {
        return 0.0;
    }
    float turn = floor(r.x * 5.0) * 0.628 + 0.2;
    vec2 along = vec2(cos(turn), sin(turn));
    vec2 across = vec2(-along.y, along.x);
    vec2 way = p - (vec2(cell) + 0.5 + (r.yz - 0.5) * 0.3) * 620.0;
    vec2 q = vec2(dot(way, along), dot(way, across));
    // Half a pixel of the picture, seen from this side.
    float thick = 0.6 * (abs(dot(across, landRight)) * BRUSH + abs(dot(across, uView)) * landDepth);
    float found = 0.0;
    for (int i = 0; i < 2; i++) {
        float at = q.x / 34.0 + 40.0;
        float knee = floor(at);
        float path = mix(dice(ivec2(int(knee), cell.x + i * 57)).x, dice(ivec2(int(knee) + 1, cell.x + i * 57)).x, at - knee) - 0.5;
        float off = q.y - path * 62.0;
        if (abs(q.x) < 200.0 - 70.0 * r.y - 60.0 * float(i)) {
            found = abs(off) < thick ? 0.5 : found == 0.0 && off > 0.0 && off < 3.0 * thick ? 1.5 : found;
        }
        // The branch leaves at an angle.
        q = vec2(q.x * 0.8 - q.y * 0.6 - 70.0, q.x * 0.6 + q.y * 0.8 - 20.0);
    }
    return found;
}
/** Wear of a hard ground: colour times strength, and strength. */
vec4 hardFilm(vec2 p, float wet) {
    vec4 film = vec4(0.0);
    vec4 spots = noiseAt(p + 1300.0, 2100.0);
    // Bleached and dirty places, in steps.
#ifdef GRADUAL
    float worn = (landFine.g * 0.55 + spots.g * 0.45) * 1.1 - 0.55;
#else
    float worn = floor((landFine.g * 0.55 + spots.g * 0.45) * 7.0) / 6.0 - 0.5;
#endif
    film = layOn(film, worn > 0.0 ? vec3(0.8, 0.76, 0.67) : vec3(0.09, 0.09, 0.13), abs(worn) * 0.24);
#if DETAIL > 0
    // Repaired: a plate of newer asphalt with a seam, along the axes of the map.
    ivec2 lot = ivec2(floor(p / 700.0));
    vec4 r = dice(lot + 5003);
    if (r.w < 0.22) {
        vec2 reach = vec2(80.0 + 110.0 * r.x, 60.0 + 80.0 * r.y);
        vec2 way = abs(p - (vec2(lot) + 0.5) * 700.0 - (r.yz - 0.5) * 260.0) - reach;
        float edge = max(way.x, way.y);
        if (edge < 0.0) {
            film = edge > -9.0 ? layOn(film, vec3(0.05, 0.05, 0.07), 0.5) : layOn(film, r.z > 0.5 ? vec3(0.12, 0.12, 0.16) : vec3(0.72, 0.7, 0.66), 0.17);
        }
    }
    // Oil: a dark pool with a soft edge, and drops next to it.
    Thing t = thingAt(p + 400.0, 820.0, 0.0, 0.7);
    if (t.chance.w < 0.3) {
        vec2 q = t.place + (spots.rb - 0.5) * 5.0;
        float pool = length(q / vec2(6.0 + 5.0 * t.chance.x, 3.0 + 2.5 * t.chance.x));
        float drop = length((q - vec2(12.0, 3.0)) / vec2(2.4, 1.4));
        film = pool < 1.0 ? layOn(film, vec3(0.05, 0.045, 0.07), pool < 0.7 ? 0.5 : 0.28) : drop < 1.0 ? layOn(film, vec3(0.05, 0.045, 0.07), 0.38) : film;
    }
#endif
    float crack = crackAt(p);
    film = crack > 0.0 ? layOn(film, crack < 1.0 ? vec3(0.07, 0.065, 0.08) : vec3(0.9, 0.87, 0.78), crack < 1.0 ? 0.6 : 0.16) : film;
#if DETAIL > 0
    vec3 color;
    Thing tuft = thingAt(p, 230.0, 2.0, 0.7);
    if ((tuft.chance.w < 0.05 && paintTuft(tuft.place, tuft.chance, color)) || paintLeaf(p, 0.035, color)) {
        return vec4(color, 1.0);
    }
#endif
    return film;
}
vec4 rockFilm(vec2 p, float wet) {
    vec4 film = vec4(0.0);
    vec4 spots = noiseAt(p + 700.0, 1700.0);
    float moss = spots.g + (landGrain - 0.5) * 0.25;
    if (moss > 0.79) {
        return layOn(film, inkPlant(MOSS, 2.2 + (spots.b - 0.5) * 4.0 + landGrain), 0.85);
    }
#if DETAIL > 0
    vec3 color;
    Thing tuft = thingAt(p + 90.0, 210.0, 2.0, 0.7);
    if (tuft.chance.w < 0.07 && paintTuft(tuft.place, tuft.chance, color)) {
        return vec4(color, 1.0);
    }
#endif
    return film;
}
/** Whole pavement for views without a picture below it. */
Ground paintHard(vec2 p, float wet) {
    vec2 slab = p / 128.0;
    ivec2 cell = ivec2(floor(slab));
    vec2 edge = abs(fract(slab) - 0.5);
#ifdef GRADUAL
    float joint = smoothstep(0.5 - 7.5 / 128.0, 0.5 - 4.0 / 128.0, max(edge.x, edge.y));
#else
    float joint = step(0.5 - 6.0 / 128.0, max(edge.x, edge.y));
#endif
    float tone = 4.0 + (dice(cell).x - 0.5) * 1.2 + (landFine.g - 0.5) * 1.4 + (landGrain - 0.5) * 0.7 - joint * 2.4 - wet;
    vec4 film = hardFilm(p, wet);
    return Ground(ink(PAVING, tone) * (1.0 - film.a) + film.rgb, vec3(0.0, 1.0, 0.0), 0.05 + 0.6 * wet, 0.0);
}
Ground paintRock(vec2 p, float wet) {
    // Layers that lie a little askew, each with a light upper edge.
    vec4 folds = noiseAt(p, 2300.0);
    float s = fract(dot(p, vec2(0.0062, 0.0098)) + folds.r * 1.6 + landFine.g * 0.8);
    float tone = 3.3 + (s < 0.16 ? 2.0 : s > 0.86 ? -1.8 : 0.6 - s) + (folds.b - 0.5) * 2.2 + (landGrain - 0.5) * 0.7 - wet;
    vec4 film = rockFilm(p, wet);
    return Ground(ink(ROCK, tone) * (1.0 - film.a) + film.rgb, vec3(0.0, 1.0, 0.0), 0.35 * wet, 0.0);
}`;
