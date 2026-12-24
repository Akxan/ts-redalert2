/**
 * GLSL: `paintMist(middle)`, drops so fine that they float. No heap and no edge as smoke has them: only a veil that the air combs into threads
 * along its way, and through which everything is seen. The longer its image is, the finer they are. Belongs to `CLOUD_PAINTERS`.
 */
export const MIST_PAINTER = `
vec4 paintMist(vec2 middle) {
    vec2 q = middle / (vRect.zw * vec2(0.66, 1.0));
    float way = dot(q, q), age = vNature.y;
    if (way > 1.0) {
        return vec4(0.0);
    }
    float combed = clamp(vRect.z / vRect.w * 0.55, 1.0, 3.0), mass = (1.0 - way) * (1.0 - way);
    vec2 at = middle * vCloud.x * vec2(1.0, combed) + vCloud.z * vec2(3.7, 5.3) - vec2(vNature.w * 3.0, 0.0);
    float large = billow(at * 0.085), small = billow(at * 0.21 + 31.0), grain = billow(at * vec2(0.55, 0.7) + 63.0);
    // It gets thinner in shreds, not evenly.
    float shreds = 0.5 * large + 0.33 * small + 0.17 * grain;
    float body = mass * smoothstep(0.16 + 0.3 * age, 0.66 + 0.2 * age, shreds + 0.2 * mass) * vTint.a * smoothstep(0.0, 0.14, age) * smoothstep(1.0, 0.6, age);
    if (body < 0.004) {
        return vec4(0.0);
    }
    return vec4(mix(vec3(0.70, 0.80, 0.85), vec3(0.90, 0.95, 0.97), shreds + 0.25 * mass) * vTint.rgb, 1.0) * body * findRoom(vRect.w * vCloud.x * 1.5);
}`;
