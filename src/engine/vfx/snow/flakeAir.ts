import { MOST_RUSHES } from "../terrain/paint/LandAir";
/** Rounds in which a flake goes around with the air of a rotor before it is another one, seconds each. The clock of the air starts again after a multiple of it. */
const ROUND = 2;
/** World units per second at which the pressure of an explosion pushes at its fireball, how far it reaches in fireballs, how fast it runs: see `air/front.ts`. */
const PUSH = 2400;
const REACH = 7;
const FRONT = 2600;
/**
 * GLSL for the vertex shader of whatever floats in the air, after `MAP_PLACES`. `flakeAt(at, dice, ago, shown)` takes something from where it
 * would be in calm air to where rotors and explosions have it: around the ring in which the air of a rotor goes round, or thrown
 * away by a front. Places are world units (x, up, z), `ago` are seconds before now, `shown` is multiplied by how much of it is left.
 * Needs the uniforms of `landAir`.
 */
export const FLAKE_AIR = `
uniform vec4 uRushes[${MOST_RUSHES}];
uniform vec4 uRushOrigins[${MOST_RUSHES}];
uniform vec4 uRushForces[${MOST_RUSHES}];
uniform int uRushCount;
uniform float uRushTime;
vec3 flakeAt(vec3 at, vec2 dice, float ago, inout float shown) {
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        vec4 rush = uRushes[i], origin = uRushOrigins[i], force = uRushForces[i];
        if (rush.w < 0.0) {
            vec3 way = at - origin.xyz;
            float far = max(length(way), 1.0), reach = force.x * ${REACH}.0, share = far / reach;
            if (share < 1.0) {
                // The front takes it along, then it drifts back with the air that is drawn in again.
                float front = rush.z - ago * ${FRONT}.0 * (1.0 - 0.8 * rush.z / reach), behind = (front - far) / (46.0 + 0.22 * front);
                float seconds = (46.0 + 0.22 * far) / (${FRONT}.0 * (1.0 - 0.8 * share)), left = min(1.0, -rush.w * 6.0);
                float thrown = smoothstep(-0.35, 1.0, behind) * (1.0 - smoothstep(1.0, 3.6, behind)) * left;
                at += way / far * (${(PUSH * 0.9).toFixed(1)} * pow(1.0 - share, 1.6) * seconds * thrown);
                at.y += thrown * 14.0;
                // Nothing of it is left in the fire.
                shown *= mix(1.0, smoothstep(0.7, 1.15, far / force.x), left * step(0.0, behind));
            }
            continue;
        }
        float strong = clamp(force.z / 700.0, 0.0, 1.0) * smoothstep(0.0, 200.0, force.y), wide = 0.84 * force.x;
        vec2 way = at.xz - rush.xy;
        float far = max(length(way), 1.0);
        if (strong < 0.02 || far > 4.6 * wide) {
            continue;
        }
        // It runs down through the blades, out over the ground, up where it gets slow, and back in above them: around the middle of that ring.
        float high = max(origin.y - origin.w, 0.5 * force.x), middle = 2.2 * wide, across = 1.75 * wide, up = 0.5 * high + 0.55 * force.x;
        vec2 q = vec2((far - middle) / across, (at.y - origin.w - 0.92 * up) / up);
        float d = length(q), taken = strong * smoothstep(1.32, 0.95, d);
        if (taken <= 0.0) {
            continue;
        }
        float cycle = fract(uRushTime * ${(1 / ROUND).toFixed(4)} + dice.y), pace = 0.62 * force.y / (0.5 * (across + up)) * (1.7 - 0.8 * d) * (0.75 + 0.5 * dice.x);
        float angle = pace * (cycle * ${ROUND.toFixed(1)} - ago), turn = 0.32 * angle;
        q = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * q;
        vec2 outward = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * way / far * max(8.0, middle + q.x * across);
        vec3 there = vec3(rush.x + outward.x, max(origin.w + 5.0 + 40.0 * dice.x, origin.w + 0.92 * up + q.y * up), rush.y + outward.y);
        // At the end of a round it is another flake.
        float seen = smoothstep(0.0, 0.14, cycle) * smoothstep(1.0, 0.84, cycle), isTaken = step(dice.x * 0.98 + 0.01, taken * 1.15);
        at = mix(at, there, isTaken);
        shown *= mix(1.0, seen, isTaken);
    }
    return at;
}`;
