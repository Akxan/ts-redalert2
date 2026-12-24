/** Stones that lie loose, for the painters of the land and of the walls. Needs `dice`. */
export const LOOSE_STONES = `
struct Pebble {
    /** Units to its outline, less than 0 beside it. */
    float edge;
    /** A number of its own, 0..1. */
    float own;
    /** From its middle, about 1 at its outline. */
    vec2 way;
    float size;
};
/** The stone on top at a place. Each cell of the pattern has at most one, with corners and turned as it likes. */
Pebble pebbleAt(vec2 p, float size, float share) {
    vec2 q = p / size;
    ivec2 base = ivec2(floor(q));
    Pebble found = Pebble(-1.0, 0.0, vec2(0.0), size);
    for (int i = 0; i < 9; i++) {
        ivec2 cell = base + ivec2(i % 3, i / 3) - 1;
        vec4 r = dice(cell * 3 + int(size) * 41);
        float reach = 0.26 + 0.3 * r.z * r.z, turn = r.z * 37.7;
        vec2 way = q - vec2(cell) - 0.2 - 0.6 * r.xy, turned = vec2(way.x * cos(turn) + way.y * sin(turn), way.y * cos(turn) - way.x * sin(turn));
        float far = max(max(abs(turned.x), abs(turned.y) * (1.1 + 0.5 * r.x)), (abs(turned.x) + abs(turned.y + 0.1 * turned.x)) * 0.76);
        if (r.w < share && reach - far > found.edge) {
            found = Pebble(reach - far, fract(r.z * 7.7 + r.x), way / reach, size);
        }
    }
    found.edge *= size;
    return found;
}
/** Stones of all sizes, the larger ones on top of the smaller ones. */
Pebble pileAt(vec2 p, float share) {
    Pebble stone = pebbleAt(p, 58.0, share * 0.62);
    if (stone.edge < 0.0) {
        stone = pebbleAt(p + 517.0, 29.0, share);
    }
    if (stone.edge < 0.0) {
        stone = pebbleAt(p + 1033.0, 13.0, share * 1.1);
    }
    return stone;
}
/** Light and shade on it in steps of tone. sun: the way to the sun in the plane of the pattern. */
float toneOf(Pebble stone, vec2 sun) {
    float large = smoothstep(9.0, 40.0, stone.size);
    return (stone.own - 0.5) * 1.5 + dot(stone.way, sun) * mix(0.6, 1.5, large) - mix(0.5, 1.9, large) * smoothstep(mix(1.0, 3.2, large), 0.4, stone.edge);
}
`;
/**
 * The land beside a wall. rim: how close it is, 0 half a cell away or farther, 1 right at an old edge, 2 at one that has come up in the
 * match, which has torn the ground behind it as well. The same less than 0 at the foot.
 */
export const RIM_SHADER = `
${LOOSE_STONES}
/** Along the edge wind, feet and rain wear the turf off, at the foot stones and mud come down on it. */
float bareAt(vec2 p, float rim) {
    float ragged = textureLod(uNoise, p / 700.0, 0.0).g * 0.6 + textureLod(uNoise, p / 240.0, 0.0).r * 0.4;
    return rim > 0.0 ? smoothstep(0.45 + 0.75 * ragged, 0.9 + 0.3 * ragged, rim) * 0.95
        : smoothstep(0.4 + 0.65 * ragged, 0.7 + 0.45 * ragged, -rim);
}
/** Cracks that run along behind a fresh edge: the next pieces that will go. */
float splitAt(vec2 p, float rim) {
    vec4 slow = textureLod(uNoise, p / 1300.0, 0.0);
    float at = rim + (slow.g - 0.5) * 0.55 + (textureLod(uNoise, p / 260.0, 0.0).r - 0.5) * 0.1;
    float first = abs(at - 1.62) - 0.012 - 0.03 * smoothstep(0.35, 0.8, slow.r), second = abs(at - 1.2) - 0.024 * smoothstep(0.55, 0.85, slow.r);
    return mix(0.22, 1.0, smoothstep(0.0, 0.02, min(first, second)));
}
/** What has come down from a cliff over the years: stones of all sizes in earth, moss and tufts of grass between them. */
Ground paintFoot(vec2 p, float wet) {
#if DETAIL > 0
    vec4 spots = noiseAt(p + 700.0, 1700.0), fine = noiseAt(p + 90.0, 420.0);
    vec2 bent = p + (fine.rb - 0.5) * 9.0;
    float many = smoothstep(0.3, 0.7, spots.r) * 0.55 + 0.3;
    Pebble stone = pileAt(bent, many);
    vec3 color;
    if (stone.edge > 0.0) {
        color = ink(ROCK, 3.5 + toneOf(stone, SUN_WAY) + (landGrain - 0.5) * 0.8 - 0.9 * wet);
        color = mix(color, inkPlant(MOSS, 2.6 + (landGrain - 0.5) * 1.6), 0.7 * smoothstep(0.6, 0.74, spots.g + (fine.g - 0.5) * 0.3));
        return Ground(color, vec3(0.0, 1.0, 0.0), 0.35 * wet, 0.0);
    }
    Thing tuft = thingAt(p + 90.0, 120.0, 2.0, 0.7);
    if (tuft.chance.w < 0.35 * spots.b + 0.1 && paintTuft(tuft.place, tuft.chance, color)) {
        return Ground(color, vec3(0.0, 1.0, 0.0), 0.0, 0.0);
    }
    // Earth with fine grit, dark beside the larger stones.
    Pebble before = pebbleAt(bent + SUN_WAY * 8.0, 58.0, many * 0.62);
    float shade = step(0.0, before.edge);
    float tone = 2.7 + (fine.g - 0.5) * 1.8 + (spots.g - 0.5) * 1.4 + (landGrain - 0.5) * 1.5 - 1.1 * shade - 0.8 * wet;
    color = mix(ink(EARTH, tone), ink(ROCK, tone + 0.5), 0.35 + 0.5 * smoothstep(0.35, 0.7, fine.r));
    color = mix(color, inkPlant(MOSS, tone), 0.75 * smoothstep(0.58, 0.72, spots.g + (fine.b - 0.5) * 0.35));
    return Ground(color, vec3(0.0, 1.0, 0.0), 0.3 * wet, 0.0);
#else
    return paintRock(p, wet);
#endif
}
`;
