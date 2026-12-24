import { FLOOR } from "./FloorPicture";
/** Hulls that iron flies to, or that filings circle. */
export const MOST_HULLS = 24;
export const LINES = 14;
export const RINGS = 3;
/**
 * Lines of the field of a magnet that stands on the ground, as iron filings show them. `reach` is where they leave the
 * ground, `share` 0 = there .. 1 = back at the magnet.
 */
export const FIELD = `
const float TURN = 6.2831853;
vec3 onLine(float reach, float share, float azimuth, float steep) {
    float t = 1.5707963 * (1.0 - share), s = sin(t), r = reach * s * s;
    return vec3(cos(azimuth) * r * s, r * cos(t) * steep, sin(azimuth) * r * s);
}
/** Where the lines of a strike are: azimuth and reach. All of them turn as one. */
vec2 strikeLine(float line, float ring, float seconds, float slam) {
    float turned = 0.55 * seconds + 1.5 * pow(clamp(seconds / slam, 0.0, 1.0), 4.0);
    return vec2((line + 0.5 * mod(ring, 2.0)) / ${LINES}.0 * TURN + turned, 235.0 + 148.0 * ring);
}
`;
/**
 * Iron dust, nails and scrap that a magnetic field moves, all of it in one draw call. `uKind`:
 * 0 = strike. `uStage`: seconds since it began, seconds until it slams, number of hulls, reach
 * 1 = around the coils. `uStage`: charge 0..1, seconds since the shot (below 0 = none), power 0..1, height of the core
 * 2 = filings that circle hulls. `uStage`: number of filings per hull
 */
export const DUST_VERTEX = `
in vec3 aCorner;
/** Eight numbers of its own, 0..1. */
in vec4 aSeed;
in vec4 aMore;
uniform int uKind;
uniform vec3 uPlace;
uniform vec4 uStage;
/** Middle of a hull and its radius. */
uniform vec4 uHulls[${MOST_HULLS}];
/** Half of its height, how many filings are there 0..1, a number of its own, and how excited they are. */
uniform vec4 uCrowds[${MOST_HULLS}];
uniform float uTime;
uniform vec2 uPixel3;
#ifndef SHADOW
/** What it is made of, how hot it is, how rusty, and a number of its own. */
flat out vec4 vLook;
out vec3 vAt;
#endif
${FLOOR}
${FIELD}
float noiseOf(float a, float b) {
    return fract(sin(a * 12.9898 + b * 78.233) * 43758.5453);
}
vec3 tremble(float rate) {
    float beat = floor(uTime * rate);
    return vec3(noiseOf(aSeed.x + 1.0, beat), noiseOf(aSeed.y + 2.0, beat), noiseOf(aSeed.z + 3.0, beat)) - 0.5;
}
void main() {
    vec3 at, along = vec3(0.0, 1.0, 0.0);
    float azimuth = aSeed.x * TURN, grow = 1.0, heat = 0.0, roll = aMore.x * TURN;
    vec3 lying = normalize(vec3(cos(aMore.y * TURN), 0.06, sin(aMore.y * TURN)));
    // Half of its size, and how wide it is at both ends.
    float kind = aMore.w;
    bool isScrap = kind > 0.80;
    vec3 size = !isScrap ? vec3(2.2, 9.0 + 11.0 * aSeed.w, 2.2) : kind < 0.88 ? vec3(1.7, 13.0, 1.7) : kind < 0.95 ? vec3(8.0 + 6.0 * aSeed.w, 7.0 + 7.0 * aMore.x, 1.4) : vec3(3.0, 20.0, 3.0);
    vec2 ends = !isScrap ? vec2(0.35, 0.35) : kind < 0.88 ? vec2(0.3, 1.5) : vec2(1.0, 0.9);
    float wet = 0.0;
    if (uKind == 0) {
        float t = uStage.x, slam = uStage.y;
        bool isFree = aMore.x < 0.34, isStray = aMore.z > 0.72 || uStage.z < 0.5;
        float line = floor(aSeed.x * ${LINES}.0), ring = floor(aSeed.y * ${RINGS}.0);
        vec2 place = strikeLine(line, ring, t, slam) + vec2((aMore.y - 0.5) * 0.10, (aMore.z - 0.5) * 16.0);
        place = isFree ? vec2(azimuth + place.x - (line + 0.5 * mod(ring, 2.0)) / ${LINES}.0 * TURN, 110.0 + 520.0 * sqrt(aSeed.y)) : place;
        vec2 start = isFree ? vec2(azimuth, place.y) : strikeLine(line, ring, 0.0, slam);
        vec2 foot = vec2(cos(start.x), sin(start.x)) * place.y;
        vec2 ground = floorAt(uPlace.xz + foot);
        wet = ground.y;
        float late = 0.07 * ring + 0.10 * aMore.y, home = isFree ? 0.42 * aSeed.z * aSeed.z : 0.03 + 0.74 * aSeed.z;
        float up = smoothstep(0.0, 0.62 * slam, t - late), rush = isStray ? 0.0 : pow(clamp((t - (0.64 + 0.08 * aMore.z) * slam) / (0.28 * slam), 0.0, 1.0), 1.7);
        float share = home * up + (1.0 - home) * rush;
        int hull = int(aSeed.z * 0.999 * uStage.z);
        vec3 dip = onLine(place.y, share, place.x, 1.7), next = onLine(place.y, share + 0.03, place.x, 1.7);
        float down = (ground.x - uPlace.y) * (1.0 - share) * (1.0 - share);
        at = uPlace + dip + vec3(0.0, down, 0.0) + tremble(26.0) * 7.0 * up * (1.0 - rush);
        if (!isStray) {
            vec3 goal = uHulls[hull].xyz + normalize(vec3(noiseOf(aSeed.x, 5.0), noiseOf(aSeed.y, 6.0), noiseOf(aSeed.w, 7.0)) - 0.5) * uHulls[hull].w * 0.6 - uPlace;
            at += goal * smoothstep(0.25, 1.0, share);
            next += goal * smoothstep(0.25, 1.0, share + 0.03);
            next.y += down;
            next += uPlace;
        }
        else {
            next += at - dip;
        }
        along = normalize(mix(lying, normalize(next - at), smoothstep(0.0, 0.16, t - late * 0.7)));
        // It gets hot when it arrives, and goes into the shell.
        heat = 0.7 * smoothstep(0.45, 1.0, rush);
        grow = smoothstep(0.0, 0.14, t - late * 0.6) * (1.0 - smoothstep(0.78, 0.98, rush));
        if (wet > 0.35 && !isScrap) {
            // Water stands up in spikes below the magnet.
            float high = isFree ? 0.0 : 0.55, tall = (26.0 + 62.0 * aSeed.w) * smoothstep(0.05, 0.6 * slam, t - late) * (1.0 - smoothstep(0.9 * slam, 1.12 * slam, t)) * (0.86 + 0.28 * noiseOf(aSeed.x, floor(uTime * 18.0)));
            foot *= 0.9 + 0.1 * high;
            size = vec3(7.0 + 5.0 * aSeed.w, max(tall, 0.0), 7.0 + 5.0 * aSeed.w);
            ends = vec2(1.0, 0.05);
            at = vec3(uPlace.x + foot.x, ground.x + size.y - 3.0, uPlace.z + foot.y);
            along = normalize(vec3(-foot.x * 0.0011, 1.0, -foot.y * 0.0011));
            grow = step(1.0, size.y);
            heat = 0.0;
        }
        else {
            wet = 0.0;
            float fall = t - slam;
            if (isStray && fall > 0.0) {
                // The field lets go of it: it falls back, lies there for a while and crumbles.
                vec2 away = normalize(at.xz - uPlace.xz + 0.01) * (60.0 + 190.0 * aSeed.w);
                float rise = 40.0 + 170.0 * aMore.y, start = at.y;
                float land = floorAt(at.xz + away * 0.45).x + size.z;
                float flight = (rise + sqrt(rise * rise + 2.0 * 760.0 * max(0.0, start - land))) / 760.0, moved = min(fall, flight);
                at.xz += away * moved;
                at.y = fall < flight ? start + rise * fall - 380.0 * fall * fall : floorAt(at.xz).x + size.z;
                float spin = (3.0 + 9.0 * aSeed.w) * moved;
                along = fall < flight ? normalize(mix(along, vec3(cos(spin + roll), sin(spin), sin(spin + roll)), 0.8)) : lying;
                grow *= 1.0 - smoothstep(1.4 + 3.0 * aSeed.w, 2.2 + 4.2 * aSeed.w, fall);
            }
        }
    }
    else if (uKind == 1) {
        float charge = uStage.x, shot = uStage.y, power = uStage.z;
        float line = floor(aSeed.x * 34.0), ring = floor(aSeed.y * 3.0), wild = noiseOf(line, ring);
        azimuth = (line + wild * 0.8) / 34.0 * TURN;
        vec2 side = vec2(cos(azimuth), sin(azimuth));
        float edge = min(384.0 / max(abs(side.x), abs(side.y)), 470.0);
        float reach = edge + 34.0 + 74.0 * ring + 40.0 * wild;
        vec2 heap = (vec2(aMore.y, aMore.z) - 0.5) * 54.0;
        // Every spike rises and sinks a little on its own.
        float stand = smoothstep(0.04, 0.85, charge) * power * (0.82 + 0.18 * sin(uTime * (1.3 + charge * 5.0) + wild * 20.0));
        float share = 0.34 * stand * aSeed.z;
        float drawn = shot < 0.0 ? 0.0 : pow(clamp((shot - 0.12 * aSeed.w) / 0.34, 0.0, 1.0), 1.6);
        vec2 foot = uPlace.xz + side * reach + heap * (1.0 - 0.72 * stand);
        vec2 ground = floorAt(foot);
        vec3 core = vec3(0.0, uStage.w, 0.0);
        vec3 dip = onLine(reach, share, azimuth, 1.7), next = onLine(reach, share + 0.03, azimuth, 1.7);
        at = vec3(foot.x, ground.x + size.z, foot.y) + dip - onLine(reach, 0.0, azimuth, 1.7) + tremble(20.0) * (1.0 + 5.0 * charge * power);
        along = normalize(mix(lying, normalize(next - dip), smoothstep(0.02, 0.3, stand)));
        if (drawn > 0.0) {
            vec3 before = at, goal = uPlace + core + tremble(30.0) * 60.0;
            at = mix(before, goal, drawn) + vec3(0.0, sin(drawn * 3.1416) * 120.0, 0.0);
            along = normalize(goal - before + vec3(0.0, 300.0 * (0.5 - drawn), 0.0));
        }
        // New dust gathers while the coils charge again.
        grow = (1.0 - step(0.99, drawn)) * smoothstep(0.0, 0.05, charge - 0.10 * aSeed.w) * (1.0 - step(0.5, ground.y));
        heat = smoothstep(0.3, 1.0, drawn) * 0.8;
    }
    else {
        int hull = gl_InstanceID / int(uStage.x);
        vec4 body = uHulls[hull], crowd = uCrowds[hull];
        // Three rings of them, each tilted its own way and turning against the next one, thicker in some places than in others.
        float ring = floor(aMore.x * 3.0), way = ring == 1.0 ? -1.0 : 1.0, tilt = crowd.z * TURN + ring * 2.1 + uTime * 0.17 * way;
        float turn = azimuth + 0.55 * sin(azimuth * 2.0 + ring) + way * uTime * (1.15 + 0.22 * ring) + crowd.z * TURN;
        float far = body.w * (0.98 + 0.05 * ring + 0.10 * aSeed.z * aSeed.z) + 16.0 * crowd.w, lean = 0.30 + 0.07 * ring;
        at = body.xyz + vec3(cos(turn) * far, cos(turn - tilt) * far * lean + (ring - 1.0 + (aMore.z - 0.5) * 0.3) * crowd.x * 0.42, sin(turn) * far);
        along = normalize(vec3(-sin(turn) * way, -sin(turn - tilt) * lean * way, cos(turn) * way) + tremble(9.0) * 0.5);
        size = vec3(3.0, 9.0 + 12.0 * aSeed.w * aSeed.w, 3.0) * clamp(body.w / 190.0, 1.0, 1.7);
        ends = vec2(0.35, 0.35);
        grow = step(aMore.w, crowd.y);
        heat = max(crowd.w, 0.6 * step(0.72, noiseOf(aSeed.x, floor(uTime * 2.6 + aSeed.y * 9.0))));
    }
    // Never thinner than a pixel.
    size = max(size, vec3(uPixel3.x * 0.52));
    vec3 aside = normalize(cross(along, abs(along.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), front = cross(aside, along);
    vec3 a = aside * cos(roll) + front * sin(roll), b = front * cos(roll) - aside * sin(roll);
    float wide = mix(ends.x, ends.y, aCorner.y * 0.5 + 0.5);
    vec3 place = at + (a * aCorner.x * size.x * wide + along * aCorner.y * size.y + b * aCorner.z * size.z * wide) * grow;
#ifndef SHADOW
    vLook = vec4(wet > 0.0 ? 2.0 : isScrap ? 1.0 : 0.0, heat, aSeed.y * aSeed.y, aSeed.w);
    vAt = place;
#endif
    gl_Position = grow <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const DUST_FRAGMENT = `
#ifndef SHADOW
flat in vec4 vLook;
in vec3 vAt;
#endif
void main() {
#ifndef SHADOW
    vec3 normal = normalize(cross(dFdx(vAt), dFdy(vAt)));
    vec3 color = mix(vec3(0.10, 0.10, 0.125), vec3(0.30, 0.31, 0.345), vLook.x > 0.5 ? vLook.w : vLook.w * 0.35);
    color = mix(color, vec3(0.33, 0.165, 0.085), vLook.z * (vLook.x > 0.5 ? 0.9 : 0.45));
    color = vLook.x > 1.5 ? vec3(0.055, 0.075, 0.10) : color;
    float heat = floor(vLook.y * 4.0 + 0.5) / 4.0;
    color = mix(color, heat < 0.6 ? vec3(0.55, 0.07, 0.035) : vec3(1.0, 0.38, 0.12), smoothstep(0.1, 0.5, heat));
    writeSurface(color, normal, vLook.x > 1.5 ? 1.0 : 0.55, heat * 0.8, 0);
#endif
}`;
