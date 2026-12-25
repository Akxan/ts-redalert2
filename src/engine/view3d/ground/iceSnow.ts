import { LAND_SNAKES } from '@/engine/vfx/terrain/paint/landSnakes';
/**
 * GLSL: snow on the floes along cold banks, `snowOnIce(p, ice)`. It lies in patches that end softly, the wind keeps the ice between them bare
 * and drives streamers of loose snow over all of it. What a rotor or a front blows over is swept clean. Expects the painter of the water and LAND_AIR.
 */
export const ICE_SNOW = `
/** The wind as the land has it: direction, strength, gust, and how far the air has come. */
uniform vec4 uLandWind;
uniform vec2 uWindWay;
/** y: how loose the snow is. */
uniform vec2 uSnowMoved;
${LAND_SNAKES}
vec3 snowOnIce(vec2 p, vec3 ice, vec2 rush) {
    // The sides of the floes and the light on their edges stay as they are.
    float face = smoothstep(0.55, 0.66, ice.g) * (1.0 - smoothstep(0.97, 0.99, ice.g));
    vec4 broad = textureLod(uNoise, p / 1150.0, 0.0), fine = textureLod(uNoise, p / 270.0, 0.0);
    float patches = broad.g * 0.66 + fine.g * 0.34 - 0.3 * length(rush);
    // Clear ice is dark, with white scratches and bubbles in it. A thin rime goes before the snow.
    vec3 clear = mix(ice * vec3(0.62, 0.77, 0.86), vec3(0.86, 0.93, 0.97), 0.5 * smoothstep(0.62, 0.8, fine.r) + 0.35 * smoothstep(0.3, 0.44, patches));
    vec3 color = mix(clear, vec3(0.915, 0.945, 0.975) + (broad.b - 0.5) * 0.12 + (fine.b - 0.5) * 0.06, smoothstep(0.42, 0.5, patches));
    vec2 run = snakesAt(p, uLandWind, uWindWay) * uSnowMoved.y;
    color = mix(color, vec3(0.965, 0.98, 1.0), min(1.0, 0.85 * run.x + 0.12 * run.y + 0.7 * rushVeil * uSnowMoved.y));
    return mix(ice, color, face);
}`;
