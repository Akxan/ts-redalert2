/**
 * What a drop does where it lands, for the shaders of the 3D view. `at` = pixels from there, y down, `age` runs from 0 to 1,
 * `lying` says how flat a round thing on the ground looks, `soft` is half a point of the screen in pixels.
 */
export const DROP_BURST = `
/**
 * Three to five droplets that fly apart and fall back, each as long as its own way takes. They are hardly more than points of the
 * screen, however near the camera is. Returns how much of a point they cover.
 */
float crownAt(vec2 at, float age, float seed, float lying, float soft) {
    int count = 3 + int(fract(seed * 0.531) * 2.99);
    float all = clamp(1.0 - age * 7.0, 0.0, 1.0) * clamp((soft * 2.4 - length(at)) / soft, 0.0, 1.0) * 0.8;
    for (int i = 0; i < count; i++) {
        vec3 chance = fract(seed * vec3(0.713, 0.377, 0.917) + float(i) * vec3(0.618, 0.281, 0.439));
        float turn = (float(i) + 0.9 * chance.x) * 6.2832 / float(count), power = 0.45 + 0.55 * chance.y, way = age / (0.55 + 0.45 * power);
        if (way < 1.0) {
            vec2 drop = vec2(cos(turn), sin(turn) * lying) * way * power * 2.4 - vec2(0.0, 8.4 * way * (1.0 - way) * power * power);
            float radius = soft * mix(1.35, 0.7, way) * (0.75 + 0.55 * chance.z);
            all = max(all, clamp((radius + soft - length(at - drop)) / (2.0 * soft), 0.0, 1.0));
        }
    }
    return all;
}
/** A heavy drop that falls off an edge, drawn out by its speed, so many seconds after it let go. */
float fallAt(vec2 at, float time, float soft) {
    float reach = 0.12 + min(0.9, 1.3 * time), across = length(vec2(at.x, at.y - clamp(at.y, -reach, reach)));
    return clamp((0.03 + soft * 1.5 - across) / soft, 0.0, 1.0);
}
/** Grass swallows a drop: a blade nods and shines for a moment. */
float shiverAt(vec2 at, float age, float seed, float soft) {
    float lean = (fract(seed * 0.613) - 0.5) * 1.6 + 0.35 * sin(age * 19.0) * (1.0 - age), size = 0.45 + 0.5 * fract(seed * 0.291);
    vec2 blade = normalize(vec2(lean, -1.0));
    float along = dot(at, blade) / size, across = abs(dot(at, vec2(-blade.y, blade.x)));
    return clamp((soft * 1.7 - across) / soft, 0.0, 1.0) * clamp(1.6 - abs(along) * 1.6, 0.0, 1.0) * (1.0 - age) * (1.0 - age);
}
/** Two rings that run away from it on water. */
float ringAt(vec2 at, float age, float lying, float soft) {
    float way = length(at / vec2(1.0, lying)), radius = 0.5 + 5.0 * sqrt(age), wide = 0.14 + 1.3 * soft;
    return (smoothstep(wide, 0.0, abs(way - radius)) + 0.5 * smoothstep(wide, 0.0, abs(way - radius * 0.55))) * (1.0 - age);
}`;
