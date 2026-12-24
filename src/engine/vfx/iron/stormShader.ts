import { CLOUDS, PRELUDE, STEPS } from "./fieldShader";
/** Sheets of cloud that hang one below the other, each of them smaller than the one above. */
export const SHEETS = 3;
/** Turns that its arms wind around the eye for every unit of the logarithm of the distance. */
const WINDING = 0.36;
/**
 * The sky above a target: black iron dust that turns around an eye, faster and faster towards its middle, is sucked down into a
 * funnel, and glows from within where the field runs through it. `uStorm`: radius, height of its roof above the place, how far
 * the funnel hangs down from it, how strong it is 0..1.
 */
export const STORM_VERTEX = `${PRELUDE}
in vec2 aTube;
uniform vec4 uStorm;
/** From its axis, 1 = edge. */
out vec2 vWay;
/** 0 = the tip of the funnel, 1 = the roof. */
flat out float vSheet;
void main() {
    // The lowest one comes first: whoever looks from above sees the others in front of it.
    vSheet = float(gl_InstanceID) / ${(SHEETS - 1).toFixed(1)};
    float turn = aTube.x * 6.2831853, far = aTube.y;
    vWay = vec2(cos(turn), sin(turn)) * far;
    // Every sheet is a bowl that is drawn down in the middle.
    float high = uStorm.y - uStorm.z * (1.0 - vSheet) + uStorm.x * 0.17 * (sqrt(far) - 1.0);
    vec2 side = vWay * uStorm.x * mix(0.40, 1.0, vSheet * vSheet);
    gl_Position = projectionMatrix * viewMatrix * vec4(uPlace + vec3(side.x, high, side.y), 1.0);
}`;
export const STORM_FRAGMENT = `${PRELUDE}
in vec2 vWay;
flat in float vSheet;
uniform vec4 uStorm;
out vec4 outColor;
${STEPS}
${CLOUDS}
void main() {
    float share = length(vWay), seconds = uField.x, deep = log(share + 0.05);
    // Its arms are long threads of dust that wind into the eye: many of them, large ones and fine ones.
    float around = atan(vWay.y, vWay.x) / 6.2831853 + ${WINDING.toFixed(2)} * deep - seconds * mix(0.75, 0.42, vSheet) + vSheet * 0.37;
    float large = cloudy(vec2(around * 7.0, deep * 2.1 + seconds * 1.6 + vSheet * 9.0), 7.0);
    float middling = cloudy(vec2(around * 19.0, deep * 4.7 + seconds * 3.4 + 5.0), 19.0);
    float fine = cloudy(vec2(around * 53.0, deep * 11.0 + seconds * 6.0 + 17.0), 53.0);
    float heap = large * 0.50 + middling * 0.32 + fine * 0.18;
    // Torn into wisps towards its edge, thick farther in, and open at the eye.
    float whole = uStorm.w * (1.0 - smoothstep(0.42, 1.0, share)), eye = smoothstep(0.05, 0.26, share);
    float dust = smoothstep(0.0, 0.42, heap - mix(0.92, 0.12, whole)) * eye;
    float near = 1.0 - smoothstep(0.10, 1.10, share), beat = 0.80 + 0.20 * sin(seconds * 31.0 + share * 11.0);
    // The light of the field stands behind the dust: thin places are red, thick ones black, and the eye is a fire.
    float light = uStorm.w * beat * near * mix(1.0, 0.62, vSheet) * (smoothstep(0.62, 0.34, heap) * 0.9 + smoothstep(0.34, 0.04, share));
    light = stepped(clamp(light, 0.0, 1.0), 8.0);
    // What the sun falls on is dull red, everything below that is black: it has to darken a bright meadow.
    vec3 color = mix(vec3(0.045, 0.014, 0.020), vec3(0.350, 0.090, 0.078), smoothstep(0.50, 0.84, heap)) * daylight(0.55);
    color = mix(color, mix(vec3(0.42, 0.030, 0.026), vec3(1.0, 0.36, 0.17), light * light), light);
    float cover = max(dust * 0.96, light * 0.80 * smoothstep(0.80, 0.35, share));
    if (cover < 0.02) {
        discard;
    }
    outColor = vec4(color * cover, cover);
}`;
