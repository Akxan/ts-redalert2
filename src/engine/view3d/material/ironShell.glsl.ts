/** World units that a wave runs through the shell from the place that was hit. */
const WAVE_REACH = 170;
/** What a shell adds to every instance. */
export const IRON_FIELDS = ['aIron', 'aRipple'];
/** Vertex shader, before `main`. See `IronShell` for what the numbers mean. */
export const IRON_VERTEX = `
in vec4 aIron;
in vec4 aRipple;
flat out vec4 vIron;
flat out vec4 vRipple;
/** The pixel, seen from the origin of the thing. */
out vec3 vBeside;
`;
/** In `main`, when the place in the world is known. */
export const IRON_CORNER = `
    vIron = aIron;
    vRipple = aRipple;
    vBeside = place - aPlace.xyz;
`;
/** Fragment shader of the picture and of the shadow: a figure of iron falls to rust from its upper end down. */
export const IRON_RUST = `
flat in vec4 vIron;
float scattered(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
/** Is there nothing but iron below the iron? */
bool isHollow() {
    return vIron.y < -0.5;
}
/** @param place On the part, and the height in the model */
bool isCrumbled(vec4 place) {
    return isHollow() && place.w + (scattered(floor(place.xyz / 2.7)) - 0.5) * 17.0 > -1000.0 - vIron.y;
}
`;
/**
 * A shell of burnished iron that closes over a surface plate by plate from the ground up, and comes off again.
 * The plates lie on the parts of the model, so they turn with the turret and the wheels.
 */
export const IRON_SHELL = `
flat in vec4 vRipple;
in vec3 vBeside;
/** Towards the viewer in the classic view: what the iron mirrors stays where it is when the camera walks around it. */
const vec3 ONLOOKER = vec3(0.6124, 0.5, 0.6124);
const vec3 IRON_RED = vec3(0.60, 0.060, 0.032);
/**
 * A shell that has risen no further than this has no plates at all: only the edges of the thing glow, and vRipple holds the
 * middle of the ball in the coils and how hot it is, 0..1.
 */
const float BARE = -9000.0;
/** Radius of that ball, and the first colour of the palette that shines by itself. */
const float BALL = 96.0;
const int SHINING = 240;
bool isBall(int index) {
    vec3 way = vPlace.xyz - vRipple.xyz;
    return vIron.x < BARE && index >= SHINING && dot(way, way) < BALL * BALL;
}
/** Dark red fire that streams around the ball: a few embers when it is cold, white veins when it is full. */
vec3 ballOf(vec3 normal) {
    float heat = vRipple.w, angle = uTime * (0.24 + 0.9 * heat), c = cos(angle), s = sin(angle);
    vec3 q = normalize(vPlace.xyz - vRipple.xyz) * 3.4;
    q = vec3(q.x * c + q.z * s, q.y, q.z * c - q.x * s);
    q += 0.9 * sin(q.yzx * 1.7 + uTime * vec3(0.7, 0.9, 0.8));
    q += 0.55 * sin(q.zxy * 2.9 - uTime * vec3(1.1, 0.8, 1.3));
    float vein = 1.0 - abs(sin(q.x * 1.1 + q.y * 0.9) * cos(q.z * 1.2 - q.x * 0.5)), rim = 1.0 - max(dot(normal, ONLOOKER), 0.0);
    float t = floor(clamp(0.08 + 0.40 * heat + (0.42 + 0.54 * heat) * (vein - 0.45) + 0.2 * heat * rim, 0.0, 1.0) * 8.0 + 0.5) / 2.0;
    vec3 color = mix(vec3(0.085, 0.022, 0.034), vec3(0.30, 0.034, 0.036), min(t, 1.0));
    color = mix(color, vec3(0.66, 0.085, 0.042), clamp(t - 1.0, 0.0, 1.0));
    color = mix(color, vec3(1.0, 0.33, 0.10), clamp(t - 2.0, 0.0, 1.0));
    return mix(color, vec3(1.0, 0.86, 0.60), clamp(t - 3.0, 0.0, 1.0));
}
struct Plate {
    /** Two numbers of its own, 0..1. */
    float number;
    float second;
    /** Of its middle, in the model. */
    float height;
    /** World units to its nearest edge, and the way there on its two axes. */
    float edge;
    vec2 towards;
};
/** @param p Place on the part, @param facing its normal there */
Plate plateAt(vec3 p, vec3 facing, float height, float size) {
    vec3 a = abs(facing);
    float side = a.y > 0.85 * max(a.x, a.z) ? 1.0 : a.x > a.z ? 0.0 : 2.0;
    vec2 q = side == 1.0 ? p.xz : side == 0.0 ? p.zy : p.xy;
    float row = floor(q.y / size), wide = size * (1.3 + 0.7 * scattered(vec3(row, side, 3.0)));
    float along = q.x / wide + scattered(vec3(row, side, 7.0));
    vec2 part = vec2(fract(along) * wide, q.y - row * size), rest = vec2(wide, size) - part, near = min(part, rest);
    vec3 cell = vec3(floor(along), row, side + 5.0 * step(0.0, side == 1.0 ? facing.y : side == 0.0 ? facing.x : facing.z));
    vec2 towards = near.x < near.y ? vec2(part.x < rest.x ? -1.0 : 1.0, 0.0) : vec2(0.0, part.y < rest.y ? -1.0 : 1.0);
    return Plate(scattered(cell), scattered(cell + 17.0), side == 1.0 ? height : height - part.y + 0.5 * size, min(near.x, near.y), towards);
}
/** World units by which the closing has gone past this plate: below 0 there is no iron yet. */
float closedBy(Plate plate, float size) {
    return vIron.x - plate.height - (plate.number - 0.5) * 2.2 * size;
}
/** Light in clear steps. */
float stepped(float light) {
    return floor(light * 4.0 + 0.5) / 4.0;
}
/** The light of the field wanders along the edges: 0 where they are as dark as the iron .. 1 where they glow. */
float wandering(float seed) {
    float a = sin(dot(vBeside, vec3(0.031, 0.043, -0.024)) + uTime * 1.3 + seed * 2.1), b = sin(dot(vBeside, vec3(-0.019, 0.058, 0.035)) - uTime * 0.9 + seed * 3.7);
    return smoothstep(-0.25, 1.15, a + 0.7 * b);
}
struct Iron {
    vec3 color;
    float gloss;
    /** Own light, and the light of its edges for the light pass. */
    float glow;
    float seams;
};
/**
 * @param color  Of what lies below it, clean
 * @param facing Normal on the part, @param x @param y @param z its axes in the world
 * @param open   0 in a corner .. 1 below the free sky
 * @param rust   0..1, only what is iron through and through has any
 */
Iron ironOf(vec3 color, bool isTeam, Plate plate, float size, inout vec3 normal, vec3 facing, vec3 x, vec3 y, vec3 z, float open, float seed, float rust) {
    float bright = dot(color, vec3(0.3, 0.59, 0.11)), pale = fract(vIron.w), light = vIron.z, along = 0.05 + wandering(seed);
    // Cold and dark, a little lighter where the paint was. That of the owner shines through.
    vec3 iron = mix(vec3(0.118, 0.125, 0.157), vec3(0.250, 0.262, 0.312), smoothstep(0.05, 0.9, bright)) * (0.88 + 0.24 * plate.number);
    iron = isTeam ? mix(iron, color * 0.6, isHollow() ? 0.32 : 0.72) : iron;
    vec3 red = mix(IRON_RED, vec3(0.95, 0.62, 0.52), pale);
    // No plate lies quite like the next one: each of them mirrors something else. From close by one sees their bent edges and the gaps.
    float fine = smoothstep(4.6, 2.2, uPixel3.x), gap = (1.0 - smoothstep(0.55, 1.5, plate.edge / max(0.8, uPixel3.x * 0.75))) * fine;
    vec2 lean = (vec2(plate.number, plate.second) - 0.5) * 0.26 + plate.towards * (1.0 - smoothstep(1.0, 4.5, plate.edge)) * fine * 0.3;
    vec3 a = abs(facing);
    normal = normalize(normal + (a.y > 0.85 * max(a.x, a.z) ? x * lean.x + z * lean.y : a.x > a.z ? z * lean.x + y * lean.y : x * lean.x + y * lean.y));
    // What it mirrors: dark ground, a pale strip of sky above that, and dark red clouds that go by.
    vec3 mirrored = reflect(-ONLOOKER, normal);
    float roll = dot(mirrored, vec3(2.7, 3.2, -1.9)) + dot(vBeside, vec3(0.012, 0.019, 0.008)) - uTime * 1.15 + seed * 1.7;
    float sky = stepped(smoothstep(-0.05, 0.25, mirrored.y) * smoothstep(1.05, 0.45, mirrored.y));
    float cloud = stepped(pow(0.5 + 0.5 * sin(roll), 4.0) * smoothstep(-0.3, 0.2, mirrored.y));
    iron += vec3(0.15, 0.16, 0.19) * sky * (isTeam ? 0.4 : 1.0) + red * 0.42 * cloud * (isHollow() ? light : 0.4 + 0.6 * light);
    iron *= 0.62 + 0.38 * smoothstep(0.1, 0.75, open);
    iron = mix(iron, mix(iron * 0.3, red * 1.2, along * (0.3 + 0.7 * light)), gap);
    if (rust > 0.0) {
        float grain = scattered(floor(vPlace.xyz / 3.3)), spots = smoothstep(0.0, 0.3, rust * 1.3 - 0.6 * grain - 0.4 * plate.number);
        iron = mix(iron, mix(vec3(0.235, 0.105, 0.06), vec3(0.47, 0.235, 0.105), stepped(grain)), spots);
    }
    // Between the parts the light of the field comes out.
    iron = mix(iron, red * 1.25, smoothstep(0.42, 0.08, open) * light * along * 0.8);
    float glow = 0.0;
    if (vRipple.w < 1.0) {
        // A wave runs away from the place that was hit.
        vec3 way = vBeside - vRipple.xyz;
        float far = length(way), rest = 1.0 - vRipple.w, front = vRipple.w * ${WAVE_REACH}.0, wide = 9.0 + 16.0 * vRipple.w;
        float ring = stepped((1.0 - smoothstep(0.2 * wide, wide, abs(far - front))) * rest), spot = (1.0 - smoothstep(4.0, 26.0, far)) * rest * rest;
        normal = normalize(normal + way / max(far, 1.0) * ring * 0.8);
        iron = mix(iron, mix(vec3(0.95, 0.30, 0.10), vec3(1.0, 0.86, 0.62), spot), max(ring * 0.9, spot));
        glow = max(ring * 0.8, spot);
    }
    // A plate that has just slammed on is still hot.
    float hot = 1.0 - smoothstep(0.0, 2.6 * size, closedBy(plate, size));
    // One that is about to come off gets hot once more, from its edges.
    float loose = 1.0 - smoothstep(0.0, 0.16, plate.second - vIron.y);
    loose = vIron.y > 0.0 ? loose * (0.45 + 0.55 * smoothstep(0.5 * size, 0.0, plate.edge)) : 0.0;
    float heat = stepped(max(hot, loose));
    if (heat > 0.0) {
        iron = mix(iron, heat < 0.4 ? vec3(0.42, 0.055, 0.03) : heat < 0.65 ? vec3(0.86, 0.20, 0.05) : heat < 0.9 ? vec3(1.0, 0.50, 0.15) : vec3(1.0, 0.86, 0.55), smoothstep(0.0, 0.5, heat));
        glow = max(glow, heat * 0.85);
    }
    return Iron(iron, 0.66 * (1.0 - 0.9 * rust), glow, pale > 0.5 ? 5.0 + 4.0 * light * along : 5.0 * light * along);
}
`;
