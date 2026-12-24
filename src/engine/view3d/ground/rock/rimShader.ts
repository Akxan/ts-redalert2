/**
 * The land beside a wall. rim: how close it is, 0 half a cell away or farther, 1 right at an old edge, 2 at one that has come up in the
 * match, which has torn the ground behind it as well. The same less than 0 at the foot.
 */
export const RIM_SHADER = `
/** Along the edge wind, feet and rain wear the turf off, at the foot stones and mud come down on it. */
float bareAt(vec2 p, float rim) {
    float ragged = textureLod(uNoise, p / 700.0, 0.0).g * 0.6 + textureLod(uNoise, p / 240.0, 0.0).r * 0.4;
    return rim > 0.0 ? smoothstep(0.62 + 0.42 * ragged, 0.98 + 0.12 * ragged, rim) * 0.95
        : smoothstep(0.5 + 0.55 * ragged, 0.75 + 0.4 * ragged, -rim);
}
/** Cracks that run along behind a fresh edge: the next pieces that will go. */
float splitAt(vec2 p, float rim) {
    vec4 slow = textureLod(uNoise, p / 1300.0, 0.0);
    float at = rim + (slow.g - 0.5) * 0.55 + (textureLod(uNoise, p / 260.0, 0.0).r - 0.5) * 0.1;
    float first = abs(at - 1.62) - 0.012 - 0.03 * smoothstep(0.35, 0.8, slow.r), second = abs(at - 1.2) - 0.024 * smoothstep(0.55, 0.85, slow.r);
    return mix(0.22, 1.0, smoothstep(0.0, 0.02, min(first, second)));
}
`;
