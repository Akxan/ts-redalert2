/**
 * GLSL for the vertices of a plant in the wind: its trunk bends as a whole and swings with a time of its own, the boughs stream away on
 * top of that, each of them a little later than the next, and the leaves tremble and turn over.
 *
 * aSway  how far its top leans, how far its boughs are pushed, and up or down and how much they tremble: two numbers in each, all on top
 *        of what the steady wind does. The last one says what plant it is: height, swings per second, how far a storm bends it. 0 = no plant
 */
export const PLANT_SWAY = `
in vec4 aSway;
uniform vec4 uPlants;
/** World units that the tip of a bough can be pushed aside, for one unit of the height of the tree, and share of that for its wood. */
const float BOUGH_REACH = 0.36;
const float WOOD_REACH = 0.45;
/** How the plant leans here, and how much its leaves have turned over: both tilt the surface. */
vec2 plantTilt = vec2(0.0);
vec3 leafTilt = vec3(0.0);
vec2 halves(float both) {
    float high = floor(both / 4096.0);
    return (vec2(high, both - high * 4096.0) - 2048.0) / 2047.0;
}
/**
 * @param local Place in the model @param offset The same as seen in the world, from its foot
 * @param leafy How loosely it hangs, 0..1
 * @return Way that this place moves
 */
vec3 swayPlant(vec3 local, vec3 offset, float leafy) {
    float nature = aSway.w, supple = floor(nature / 65536.0), rate = floor((nature - supple * 65536.0) / 256.0);
    float tall = (nature - supple * 65536.0 - rate * 256.0) * 4.0, hold = 1.0 - 0.75 * uPlants.w;
    supple /= 512.0;
    float phase = 6.2831853 * fract(dot(aPlace.xz, vec2(0.0137, 0.0219))), time = uTime * rate * 0.09817477;
    vec2 aside = vec2(-uPlants.y, uPlants.x), up2 = halves(aSway.z);
    // The trunk: bent by the steady wind, and swinging around that in loops that swell and fade.
    float steady = uPlants.z * sqrt(uPlants.z) * supple * hold, swell = 0.65 + 0.35 * sin(time * 0.11 + phase * 2.0);
    vec2 lean = halves(aSway.x) + steady * (uPlants.xy * (1.0 + 0.55 * swell * sin(time + phase)) + aside * 0.32 * swell * sin(time * 0.91 + phase * 1.7));
    float up = clamp(offset.y / tall, 0.0, 1.3);
    plantTilt = 2.0 * lean * up;
    vec3 way = vec3(lean * tall * up * up, 0.0).xzy;
    // A bent trunk keeps its length and carries its crown along: that sinks on the lee side.
    way.y = -dot(lean, lean) * tall * 0.6667 * up * up * up - 0.8 * dot(plantTilt, offset.xz);
    // The boughs: the further out the more they give way, wood less than the leaves on it.
    float far = length(offset.xz) / tall, outer = 0.22 + 0.78 * max(smoothstep(0.0, 0.32, far), 0.55 * up * up);
    float loose = max(pow(leafy, 0.7) * outer, WOOD_REACH * min(1.0, 2.6 * far * up));
    float beat = time * 2.2 + dot(local, vec3(0.017, 0.011, 0.021)) + phase * 3.0;
    float blow = uPlants.z * 1650.0;
    vec2 pull = halves(aSway.y) + uPlants.xy * hold * (blow * inversesqrt(blow * blow + 1440000.0) + 0.16 * uWind.z);
    float force = length(pull), stir = min(1.0, up2.y + 0.8 * force);
    vec2 give = pull * (0.5 + 0.36 * sin(beat) + 0.14 * sin(beat * 1.9 + local.y * 0.02)) + vec2(-pull.y, pull.x) * 0.3 * sin(beat * 0.83 + 1.3);
    float reach = loose * tall * BOUGH_REACH;
    way.xz += give * reach;
    way.y += reach * (0.75 * up2.x * (0.8 + 0.2 * sin(beat * 1.3)) + 0.2 * force * sin(beat * 1.17 + 0.6) - 0.2 * force * force);
    // What presses a crown down spreads it.
    way.xz += offset.xz / max(tall * 0.05, length(offset.xz)) * max(0.0, -up2.x) * reach * 0.3;
    if (leafy > 0.0) {
        vec3 quick = sin(uTime * vec3(15.7, 21.4, 18.3) + local.yzx * vec3(0.13, 0.19, 0.16) + local.zxy * 0.09 + phase);
        way += quick * leafy * (0.6 + 5.0 * stir) * (0.6 + 0.4 * hold);
        leafTilt = vec3(quick.x * 0.34, 0.24 * quick.y, quick.z * 0.34) * stir * min(1.0, leafy * 3.0);
    }
    return way;
}
vec3 tiltPlant(vec3 normal) {
    return normalize(vec3(normal.xz + plantTilt * normal.y, normal.y - dot(plantTilt, normal.xz)).xzy + leafTilt);
}`;
