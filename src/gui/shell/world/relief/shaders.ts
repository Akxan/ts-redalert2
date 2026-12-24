/*
 * The picture is made at a small inner size in three steps:
 *   ground  the relief seen from the south under an angle, written as "material and shade"; only while the camera moves
 *   tidy    single pixels disappear and coasts get their line; only after `ground`
 *   light   sun, night, lamp, clouds and lights of the cities; picks one of the painted colours, 15 times a second
 * Everything hangs on places of the map, never on places of the picture: nothing slides with the camera.
 */
export const VERTEX = `#version 300 es
in vec2 corner;
void main() {
    gl_Position = vec4(corner, 0., 1.);
}`;
const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uSize, uAnchor, uEye;
uniform float uScale, uFocus, uSin, uCos, uTall;
out vec4 color;
const float PI = 3.14159265;
// Without a gradient, which some drivers cannot work out in loops and branches. None of the pictures has smaller copies.
vec4 look(sampler2D picture, vec2 at) {
    return textureLod(picture, at, 0.);
}
// The place in the world square under a pixel, for something that is so high above it.
vec2 place(vec2 pixel, float high) {
    vec2 s = pixel - uAnchor;
    float eye = uFocus / uScale;
    float far = (eye * uCos - high) / max(uFocus * uCos - s.y * uSin, uFocus * .06);
    return vec2(uEye.x + s.x * far, uEye.y - (far * (uFocus * uSin + s.y * uCos) - eye * uSin));
}
`;
export const GROUND = `${COMMON}
uniform sampler2D uLand, uShelf, uHeight, uGreen, uLights, uFloor, uNoise;
uniform int uSteps;
float grain(vec2 at, float fineness, float shift) {
    return look(uNoise, at * fineness / 256. + shift).r;
}
// Grain that is finer than the pixels would flicker: it comes in slowly as the camera comes nearer.
float seen(float fineness) {
    return smoothstep(1.9, 4.2, uScale / fineness);
}
// Height of the land with its ridges, from the height on the picture of the whole world.
float relief(vec2 at, float high) {
    float share = .5, ridges = 0., all = .0001;
    for (int i = 0; i < 6; i++) {
        float fineness = 110. * exp2(float(i)), weight = share * seen(fineness);
        if (weight <= .002) break;
        float n = 1. - abs(grain(at, fineness, .37 * float(i)) * 2. - 1.);
        ridges += weight * n * n;
        all += weight;
        share *= .58;
    }
    ridges /= all;
    return high * (.3 + 1.3 * ridges) + (ridges - .5) * .022;
}
float relief(vec2 at) {
    return relief(at, look(uHeight, at).r);
}
// Above .5 = land. The coast is bent by grain, so that it stays rough from near.
float land(vec2 at) {
    vec2 bend = vec2(0.);
    for (int i = 0; i < 4; i++) {
        float fineness = 420. * exp2(float(i)), weight = seen(fineness) * .34 / fineness;
        if (weight <= 0.) break;
        bend += (vec2(grain(at, fineness, .11), grain(at, fineness, .63)) - .5) * weight * 2.;
    }
    return look(uLand, at + bend).r;
}
void main() {
    vec2 pixel = gl_FragCoord.xy, at = place(pixel, 0.);
    // Down along the view until it meets the land.
    float tall = uTall / uScale, stride = tall / float(uSteps), high = tall, top = 0.;
    for (int i = 0; i < uSteps; i++) {
        vec2 there = place(pixel, high);
        float height = look(uHeight, there).r;
        // The land cannot be higher than this, and there is none far from the coasts: that saves nine of ten looks.
        if ((height * 1.6 + .011) * tall >= high && look(uShelf, there).r > 0.) {
            float ground = relief(there, height) * smoothstep(.5, .72, land(there)) * tall;
            if (ground >= high) {
                at = place(pixel, high + stride * .4);
                top = ground / tall;
                break;
            }
        }
        high -= stride;
    }
    // From very high the lower edge would show the ice of the south as a white bar.
    bool isSouth = uScale < 1200. && at.y > .705;
    float isLand = isSouth ? 0. : land(at), sinLat = tanh((1. - 2. * at.y) * PI), polar = abs(sinLat);
    float ragged = grain(at, 60., .2) * .05 + grain(at, 240., .7) * .03;
    float material, shade = 0., lamps = 0.;
    if (isLand > .5) {
        float next = 1.3 / uScale;
        float here = relief(at), east = relief(at + vec2(next, 0.)), south = relief(at + vec2(0., next));
        top = max(top, here * smoothstep(.5, .72, isLand));
        // Light comes from the upper left.
        shade = clamp(((here - east) * .8 + (here - south) * .9) * min(uScale / 900., 2.4) * 34., -3., 3.4);
        float wet = look(uGreen, at).r + (grain(at, 300., .5) - .5) * .16 * seen(300.) + (grain(at, 1200., .9) - .5) * .12 * seen(1200.);
        float cold = polar + here * .34 + ragged, snowLine = .74 - .5 * smoothstep(.55, .95, polar) + ragged * .8;
        if (cold > 1.05 || polar > .972 + ragged * .2) material = 13.;
        else if (here > snowLine && shade > -1.2) material = 13.;
        else if (here > .33) material = 12.;
        else if (cold > .97) material = 11.;
        else if (polar + ragged * 1.6 > .86) material = wet > .42 ? 10. : 11.;
        else if (wet < .2) material = 5.;
        else if (wet < .36) material = 6.;
        else if (wet < .56) material = 7.;
        else if (polar < .3 && wet > .68) material = 9.;
        else material = 8.;
        // The lamps of the cities stand in a net on the map that is about as fine as the pixels.
        float mesh = exp2(floor(log2(uScale / 1.05)));
        vec2 knot = floor(at * mesh);
        float chance = fract(sin(dot(knot, vec2(12.9898, 78.233))) * 43758.5453), city = look(uLights, (knot + .5) / mesh).r;
        float near = smoothstep(1500., 4200., uScale), bright = pow(city, 2.4) * mix(.3, .1, near), dim = city * mix(.52, .24, near);
        lamps = chance < bright ? .5 + .5 * city * fract(chance * 91.7) : city > .22 && chance < dim ? .3 + .12 * city : 0.;
    }
    else {
        float shelf = look(uShelf, at).r + (grain(at, 260., .3) - .5) * .06;
        float ridge = look(uFloor, at).r + (grain(at, 200., .4) - .5) * .3 * seen(200.) + (grain(at, 800., .8) - .5) * .16 * seen(800.);
        material = shelf > .3 ? 3. : shelf > .1 ? 2. : ridge > .52 ? 1. : 0.;
        shade = material < 2. && ridge > .74 ? 1. : 0.;
        if (sinLat > .962 + (grain(at, 90., .1) - .5) * .05 + (grain(at, 360., .5) - .5) * .022 || !isSouth && sinLat < -.93 - ragged) {
            material = 14.;
            shade = floor(grain(at, 180., .8) * 3.) - 1.;
        }
        top = 0.;
    }
    color = vec4((material * 16. + clamp(floor(shade + 8.5), 0., 15.)) / 255., lamps, clamp(top, 0., 1.), 1.);
}`;
export const TIDY = `${COMMON}
uniform sampler2D uBase;
vec4 pixel(ivec2 at) {
    return texelFetch(uBase, clamp(at, ivec2(0), ivec2(uSize) - 1), 0);
}
float materialOf(vec4 c) {
    return floor(c.r * 255. / 16. + .001);
}
float shadeOf(vec4 c) {
    return floor(mod(c.r * 255. + .5, 16.));
}
bool isSea(float material) {
    return material < 4. || material == 14.;
}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    vec4 c = pixel(at), left = pixel(at + ivec2(-1, 0)), right = pixel(at + ivec2(1, 0)), up = pixel(at + ivec2(0, 1)), down = pixel(at + ivec2(0, -1));
    float material = materialOf(c), mLeft = materialOf(left), mRight = materialOf(right), mUp = materialOf(up), mDown = materialOf(down);
    // A pixel without a neighbour of its kind takes over what lies around it.
    if (material != mLeft && material != mRight && material != mUp && material != mDown) {
        vec4 other = mLeft == mRight ? left : up;
        c.r = other.r;
        c.b = other.b;
        material = materialOf(c);
    }
    float shade = shadeOf(c), sLeft = shadeOf(left), sRight = shadeOf(right), sUp = shadeOf(up), sDown = shadeOf(down);
    if (shade != sLeft && shade != sRight && shade != sUp && shade != sDown) shade = floor((sLeft + sRight + sUp + sDown) / 4. + .5);
    // The line of the coast, but not in front of high shores and snow.
    if (!isSea(material) && c.b < .3 && material < 13. && (isSea(mLeft) || isSea(mRight) || isSea(mDown) || isSea(mUp))) {
        material = 4.;
        shade = isSea(mDown) || isSea(mRight) ? 6. : 8.;
    }
    color = vec4((material * 16. + shade) / 255., c.g, c.b, 1.);
}`;
export const LIGHT = `${COMMON}
uniform sampler2D uBase, uPaint, uNoise, uNations, uFormer;
uniform vec3 uSun;
uniform vec4 uLamp;
uniform float uTime, uDim, uLampOn, uClouds, uShade, uGrid, uNationsOn, uFormerOn;
const vec3 ALLIED = vec3(.36, .63, .98), SOVIET = vec3(.98, .36, .26), NEUTRAL = vec3(.56, .64, .75);
vec3 paint(float material, float light) {
    return texelFetch(uPaint, ivec2(clamp(floor(light), 0., 15.), material), 0).rgb;
}
// Clouds are drawn out from west to east and drift that way; the small ones change on their way.
float cloud(vec2 at) {
    vec2 q = at + vec2(uTime * .00042, 0.);
    return look(uNoise, q * vec2(26., 40.) / 256.).r * .5
        + look(uNoise, q * vec2(58., 92.) / 256. + .3).r * .28
        + look(uNoise, q * vec2(130., 210.) / 256. + .6).r * .15
        + look(uNoise, q * vec2(300., 470.) / 256. + vec2(uTime * .00002, .2)).r * .07;
}
// Countries that shine: red for the allies, green for the soviets, both for all others.
float most(vec2 sides) {
    return max(sides.r, sides.g);
}
vec3 shine(sampler2D nations, vec2 at, vec3 under, float material, float light, float shade, float strength) {
    vec2 sides = look(nations, at).rg;
    if (most(sides) <= .5) return under;
    vec2 next = vec2(1.6 / uScale, 0.);
    float edge = min(min(most(look(nations, at + next).rg), most(look(nations, at - next).rg)), min(most(look(nations, at + next.yx).rg), most(look(nations, at - next.yx).rg)));
    vec3 tint = min(sides.r, sides.g) > .5 ? NEUTRAL : sides.r > sides.g ? ALLIED : SOVIET, lit = paint(material, clamp(light + 3. + shade * .7, 0., 13.) + .5);
    return mix(under, edge < .5 ? mix(tint, vec3(1.), .4) : mix(tint * (.16 + dot(lit, vec3(.3, .55, .15)) * 1.5), lit, .3), strength);
}
void main() {
    vec2 pixel = gl_FragCoord.xy;
    vec4 base = texelFetch(uBase, ivec2(pixel), 0);
    float code = floor(base.r * 255. + .5), material = floor(code / 16.), shade = code - material * 16. - 8.;
    vec2 at = place(pixel, base.b * uTall / uScale);
    float north = (1. - 2. * at.y) * PI, east = (at.x - .5) * 2. * PI, cosLat = 1. / cosh(north);
    float ragged = look(uNoise, at * 3.).r - .5;
    // Day, the dark stripe behind the foot of the page, the dark side behind words.
    float day = smoothstep(-.17, .3, dot(vec3(cosLat * cos(east), cosLat * sin(east), tanh(north)), uSun) + ragged * .03);
    float foot = 1. - smoothstep(.07, .2, pixel.y / uSize.y + ragged * .02), side = uShade * (1. - smoothstep(.06, .62, pixel.x / uSize.x + ragged * .14));
    float light = mix(2.6, 10.6, day);
    light = mix(light, min(light, 3.1), uDim) - side * 2.4;
    float away = length((pixel - uLamp.xy) / vec2(1., .74)) / uLamp.z, pool = uLampOn * exp(-away * away * 1.7);
    light = mix(light + pool * uLamp.w, min(light + pool * uLamp.w, 1.8), foot);
    float bright = clamp((light - 2.) / 8., 0., 1.);
    // Shadows of the clouds, then the relief: at night it is flatter.
    vec2 sky = place(pixel, 11. / uScale);
    float cover = cloud(sky), limit = 1. - uClouds;
    if (bright > 0. && cloud(at + vec2(-6., -7.) / uScale) > limit + .02) light -= 1.6 * bright;
    bright *= 1. - foot;
    light += shade * mix(.5, 1., bright);
    if (material < 3. && uGrid > 0.) {
        vec2 right = place(pixel + vec2(1., 0.), 0.), up = place(pixel + vec2(0., 1.), 0.);
        float lat = degrees(atan(sinh(north))), latUp = degrees(atan(sinh((1. - 2. * up.y) * PI)));
        if (floor(at.x * 24.) != floor(right.x * 24.) || floor(lat / 15.) != floor(latUp / 15.)) light += uGrid;
    }
    // A few glints on the water.
    if (material < 4. && bright > .25) {
        vec2 spot = floor(vec2(pixel.x / 3., pixel.y));
        float beat = floor(uTime * .8 + fract(sin(spot.x * 7.1 + spot.y * 3.7) * 91.));
        if (fract(sin(dot(spot + beat, vec2(12.99, 78.23))) * 43758.5) > .9925) light += 2.;
    }
    vec3 o = paint(material, clamp(light, 0., 15.) + .5);
    // Under the lamp the colours go straight from night to day in eight steps, without the violet of dusk, and a little warmer.
    if (pool > .02) {
        float t = floor(clamp((light - 2.6) / 7.4, 0., 1.) * 8. + .5) / 8.;
        vec3 lamp = mix(paint(material, 2.5), paint(material, clamp(10.5 + shade * .6, 7., 14.5)), t) * mix(vec3(1.), vec3(1.14, 1.02, .8), t);
        o = mix(o, lamp, smoothstep(.02, .1, pool));
    }
    if (uNationsOn > .01 || uFormerOn > .01) {
        // The outlines are bent like the coasts.
        vec2 bent = at + (vec2(look(uNoise, at * 3.).r, look(uNoise, at * 3. + .4).r) - .5) * .0016;
        if (uFormerOn > .01) o = shine(uFormer, bent, o, material, light, shade, uFormerOn);
        if (uNationsOn > .01) o = shine(uNations, bent, o, material, light, shade, uNationsOn);
    }
    float night = 1. - smoothstep(4., 8.4, light - shade * .6);
    if (base.g > .1 && night > .05) {
        float glow = base.g * night * (cover > limit ? .45 : 1.) * mix(1., .62, uDim) * (1. - .62 * clamp(side * 1.6, 0., 1.)) * (1. - foot);
        o = glow > .78 ? vec3(1., .9, .62) : glow > .56 ? vec3(1., .72, .33) : glow > .4 ? vec3(.82, .47, .17) : mix(o, vec3(.55, .29, .13), glow * 1.6);
    }
    if (cover > limit) {
        float thick = (cover - limit) / .11, behind = cloud(sky + vec2(4., 5.) / uScale), above = mix(2.4, 11., day);
        above = mix(above, min(above, 3.), uDim) + pool * 3. + clamp((cover - behind) * 46., -2.2, 2.);
        vec3 white = paint(15., clamp(mix(above - side * 1.6, 1.4, foot), 0., 14.) + .5);
        float part = thick > .3 ? 1. : thick > .12 ? .62 : .3;
        o = mix(o, white, part * mix(.42, .9, bright) * (1. - .85 * min(1., pool * 2.4)));
    }
    color = vec4(o, 1.);
}`;
