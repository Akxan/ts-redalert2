import { POISON_SHINE } from '@/engine/vfx/terrain/paint/LandPoison';
import { SURFACE_INPUT } from '../material/surface.glsl';
/** Turns surfaces into the lit picture: sun in few clear steps, shadows, bluish shade, outlines, own light, shroud. */
export const LIGHT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
layout(location = 0) out vec4 outPicture;
${SURFACE_INPUT}
uniform sampler2DShadow uSunDepth;
uniform mat4 uSunMatrix;
uniform float uSunTexel;
uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform vec3 uShade;
uniform float uSky;
uniform vec3 uTint;
uniform float uOvercast;
uniform float uFlash;
uniform vec4 uClimate;
uniform float uTime;
const vec3 LINE = vec3(20.0, 23.0, 36.0) / 255.0;
const vec3 VOID = vec3(6.0, 7.0, 12.0) / 255.0;
const vec3 FILL = vec3(0.76, 0.17, 0.63);
/** Towards the viewer in the classic view. Highlights are made for it and stay where they are when the view turns. */
const vec3 VIEWER = vec3(0.6124, 0.5, 0.6124);
const ivec2 NEXT[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
/** The light in the seams of iron that is held by a magnetic field, see writeSeams, and its worn edges. */
const vec3 SEAM = vec3(0.88, 0.15, 0.06), PALE_SEAM = vec3(1.0, 0.83, 0.74), WORN = vec3(0.46, 0.48, 0.55);
${POISON_SHINE}
/** 0 in the shadow .. 1 in the sun. SHADOWS = samples per pixel, 1 or 2, each one is the mean of four texels. */
float sunReaches(vec3 place, vec3 normal) {
#ifdef SHADOWS
    vec3 at = (uSunMatrix * vec4(place + normal * uSunTexel * 1.5 + uSunDirection * uSunTexel * 0.8, 1.0)).xyz;
    if (at.z >= 1.0 || any(lessThan(at.xy, vec2(0.0))) || any(greaterThan(at.xy, vec2(1.0)))) {
        return 1.0;
    }
#if SHADOWS == 1
    return texture(uSunDepth, at);
#else
    vec3 beside = vec3(0.5 / vec2(textureSize(uSunDepth, 0)), 0.0);
    return smoothstep(0.1, 0.9, 0.5 * (texture(uSunDepth, at - beside) + texture(uSunDepth, at + beside)));
#endif
#else
    return 1.0;
#endif
}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    gl_FragDepth = depth;
    if (depth >= 1.0) {
        outPicture = vec4(VOID, 1.0);
        return;
    }
    vec4 surface = texelFetch(uColor, at, 0);
    if (surface == vec4(0.0, 0.0, 0.0, 1.0)) {
        // Never seen by the player, see the curtain of the ground.
        outPicture = vec4(VOID, 1.0);
        return;
    }
    vec4 shape = texelFetch(uShape, at, 0);
    float seams = floor(surface.a * 255.0 + 0.5);
    seams = seams < 10.0 ? seams : 0.0;
    surface.a = seams > 0.0 ? 0.0 : surface.a;
    float distance = depth * uEye.w;
    int id = int(shape.a * 255.0 + 0.5);
    // Things and the lines around them get smooth edges at the end, everything else stays as crisp as it is.
    float crisp = id > 0 ? 0.0 : 1.0;
    vec3 normal = unpackNormal(shape.xy);
    vec3 place = placeAt(gl_FragCoord.xy, distance);
    float facing = dot(normal, uSunDirection);
    float sun = facing > 0.02 ? facing * sunReaches(place, normal) : 0.0;
    // Bodies are modelled by the light, the ground gets only light and shadow: its picture is painted already.
    float lit = id > 0 ? 1.0 - pow(1.0 - min(sun, 1.0), 1.7) : 0.75 * smoothstep(0.08, 0.2, sun) + 0.25 * smoothstep(0.4, 0.6, sun);
    vec3 shade = uShade + max(normal.y, 0.0) * uSky;
    // Light that comes back from the ground and from the bright side of the sky gives the dark sides a form too. What turns its
    // back on the sun has nothing above it that keeps the sky out: the flatter it lies, the more of it.
    shade *= id > 0 ? 0.95 + 0.24 * dot(normal, FILL) + 0.42 * max(normal.y, -0.35) * smoothstep(0.4, 0.0, facing) : 1.0;
    vec3 light = mix(shade, uSunLight, lit);
    // Below clouds the light comes from the whole sky, and there is as much of it as the sun sends.
    vec3 grey = mix(uShade * 1.25, dot(uSunLight, vec3(0.3, 0.59, 0.11)) * vec3(0.876, 0.885, 0.904), 0.5 + 0.5 * normal.y);
    light = mix(light, grey, uOvercast * 0.8);
    vec3 color = surface.rgb * light * uTint;
    float gloss = shape.b;
    if (gloss > 0.02) {
        // The smoother it is, the smaller and the brighter: a sheen on paint, a crisp light on steel, a spark on glass.
        float shine = pow(max(dot(normal, normalize(uSunDirection + VIEWER)), 0.0), 11.0 + 150.0 * gloss * gloss) * gloss * smoothstep(0.0, 0.3, lit) * (1.0 - uOvercast * 0.7);
        color = mix(color, vec3(1.0, 0.98, 0.9) * uTint, (0.6 + 0.3 * gloss) * smoothstep(0.03, 0.45, shine));
        // Smooth and wet things show the sky.
        vec3 mirrored = reflect(-VIEWER, normal);
        float sky = smoothstep(0.1, 0.9, mirrored.y) * gloss * gloss;
        color = mix(color, vec3(0.62, 0.72, 0.84) * uTint, sky * 0.24);
    }
    // White things in the sun keep their forms: what is bright comes near to white, but not all of it gets there.
    color = mix(color, 1.0 - 0.2 * exp((0.8 - color) / 0.2), step(0.8, color));
    color += surface.rgb * uFlash * (0.4 + 0.6 * max(normal.y, 0.0));
    if (uPoisoned > 0.0 && id > 0) {
        // Edges catch more of it, so that it creeps around whoever stands in it.
        color += poisonShine(place, normal) * (surface.rgb * 1.2 + 0.1 + 0.35 * pow(1.0 - max(dot(normal, uBack), 0.0), 3.0));
    }
    color = mix(color, surface.rgb * 1.05, surface.a);
    // A dark line around things that stand in front of something farther away.
    float line = 0.0;
    // How the surface bends here: above 0 along an edge, below 0 along a groove.
    float bend = 0.0;
    bool isEdge = false;
    // Two samples between the pixels tell whether there is a thing beside this one. Most of the ground needs to know no more.
    vec2 between = 0.5 / uFrame.xy, spot = gl_FragCoord.xy / uFrame.xy;
    if (id > 0 || textureLod(uShape, spot - between, 0.0).a + textureLod(uShape, spot + between, 0.0).a > 0.0) {
        ivec2 last = ivec2(uFrame.xy) - 1;
        for (int i = 0; i < 4; i++) {
            ivec2 beside = clamp(at + NEXT[i], ivec2(0), last);
            vec4 other = texelFetch(uShape, beside, 0);
            int otherId = int(other.a * 255.0 + 0.5);
            if (otherId == 0) {
                continue;
            }
            float nearer = distance - distanceAt(beside);
            if (otherId != id) {
                line = nearer > 14.0 ? 1.0 : line;
            }
            else {
                line = nearer > max(16.0, uFrame.z * 3.0) ? max(line, 0.72) : line;
                vec3 bent = unpackNormal(other.xy);
                vec3 way = i < 2 ? uRight : uUp;
                bend += abs(nearer) < 9.0 ? dot(bent - normal, (i & 1) == 0 ? way : -way) : 0.0;
                isEdge = isEdge || (NEXT[i].y == -1 && dot(bent, normal) < 0.7 && abs(nearer) < 9.0 && normal.y > bent.y + 0.3);
            }
        }
    }
    if (surface.a == 0.0 && id > 0) {
        // Edges catch more light than the faces between them, grooves less: that shows small forms that the sun does not model.
        color *= 1.0 + clamp(sign(bend) * max(abs(bend) - 0.12, 0.0) * 0.2, -0.2, 0.13);
        color = isEdge && lit > 0.6 ? min(color * 1.1 + 0.02, 1.0) : color;
    }
    color = mix(color, LINE * mix(vec3(1.0), uTint, 0.5), line);
    if (seams > 0.0 && line < 1.0) {
        // The light comes out of the grooves and from behind what stands in front. From far away nearly every pixel lies on some edge.
        float from = 0.5 + 0.06 * uFrame.z, to = 1.0 + 0.1 * uFrame.z, ridge = smoothstep(from, to * 1.2, bend);
        float inside = max(0.95 * smoothstep(from * 0.7, to * 0.8, -bend), max(line * 0.75, ridge * 0.12));
        color = line > 0.0 ? color : mix(color, WORN * (0.35 + 0.75 * lit), ridge * 0.38);
        color = mix(color, seams > 5.0 ? PALE_SEAM : SEAM, inside * (seams > 5.0 ? (seams - 5.0) / 4.0 : seams / 5.0));
    }
    crisp = line > 0.0 ? 0.0 : crisp;
    outPicture = vec4(color, crisp);
}`;
