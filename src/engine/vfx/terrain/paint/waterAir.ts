import { FRONT_GROWTH, FRONT_LENGTH, FRONT_SHADER } from "../../air/front";
import { OUTFLOW_SHADER } from "../../air/rotor";
import { GUST_FRONTS } from "../../weather/GustFront";
import { MOST_RUSHES, STORM } from "./LandAir";
/** Radius of the wall of a tornado as a share of its reach, see `AirField`. */
const WALL = 0.22;
/** Speed of the air that begins to tear water off the waves, 9 m/s, and of air in which it flies as thick as it can, 24 m/s, both as shares of a storm. */
const TEARS = [460 / STORM, 1230 / STORM] as const;
/** How far the front of an explosion has gone past a place, in lengths of its push. Behind that it sucks the air back, for longer the greater it was. */
const BEHIND = `
float behindOf(float front, float far, float pull) {
    float behind = (front - far) / (${FRONT_LENGTH.toFixed(1)} + ${FRONT_GROWTH} * front);
    return behind > 1.0 ? 1.0 + (behind - 1.0) / max(pull, 0.1) : behind;
}`;
/** Waves of the wash: how long they are in the middle, how much longer they get on their way, and how many pass per second. */
const WAVE = { length: 26, growth: 0.055, rate: 3.25 } as const;
/**
 * GLSL: how much open water the wind has crossed up to a point, 0 in the lee of a bank .. 1 where the waves are as high as they get.
 * Meant for the corners of a mesh. Expects `uShore`, `uField` and `uWind`.
 */
export const WATER_FETCH = `
float fetchAt(vec2 p) {
    float gone = 0.0;
    float open = 0.0;
    for (int i = 0; i < 7; i++) {
        float shore = textureLod(uShore, (p - uWind.xy * gone - uField.xy) / uField.zw, 0.0).r;
        // A corner that lies on land counts the water in front of it.
        if (shore <= 0.0 && open > 0.0) {
            break;
        }
        float far = max(abs(shore), 60.0);
        open += shore > 0.0 ? far : 0.0;
        gone += far;
        if (shore <= 0.0 && gone > 700.0) {
            break;
        }
    }
    return smoothstep(60.0, 1700.0, open);
}`;
/**
 * GLSL: what moving air does to the water. `blowWater(p, ripple)` finds it for a point: it adds its small waves to the slope in `ripple`,
 * and `coverWater(water)` lays what the air tears off over the painted water. Expects `LAND_AIR`, `uTime`, `uNoise`,
 * `uWind`, `uPixel3`, `uView` and the painter of the water. `uGale`: how well gusts are seen, and a storm
 * that breaks the crests and draws the foam out into rows, both 0..1. `uWhirl`: middle, reach and strength of a tornado.
 */
export const WATER_AIR = `
uniform sampler2D uGustNoise;
uniform vec2 uGale;
uniform vec4 uWhirl;${BEHIND}
${GUST_FRONTS.replace(/uNoise/g, "uGustNoise")}
/** Small waves that swallow the light of the sky, 0..1, their crests, fine drops that hover above the water, and torn foam. */
float airDark = 0.0;
float airLight = 0.0;
float airVeil = 0.0;
float airFoam = 0.0;
const float TURN = 6.2831853;
/** How far small waves of this length can be told apart on the screen, 0..1. */
float clearOf(vec2 across, float wide) {
    return 1.0 - smoothstep(0.3, 0.62, waterPixelSize(across) / wide);
}
/** Flakes that run along a way while others take their place: nothing is ever stretched. @param share 0..1 of the water that they cover */
float flakesAt(vec2 p, vec2 way, float size, float share, float grain) {
    float beat = uTime * 1.5;
    float age = fract(beat);
    float later = fract(beat + 0.5);
    float one = textureLod(uNoise, (p - way * (age - 0.5)) / size + 0.37 * floor(beat), 0.0).g;
    float two = textureLod(uNoise, (p - way * (later - 0.5)) / size + 0.37 * floor(beat + 0.5) + 0.5, 0.0).g;
    float edge = 0.92 - 0.5 * share;
    vec2 flakes = smoothstep(edge, edge + 0.16, 0.62 * vec2(one, two) + 0.38 * grain);
    return mix(flakes.x, flakes.y, abs(age * 2.0 - 1.0));
}
/** The wash of a rotor: steep little waves run away from it in broken rings, and where it blows hardest it tears the water to spray. */
void washWater(vec2 p, vec4 rush, inout vec3 ripple) {
    vec2 way = p - rush.xy;
    // The wind pushes the whole dish to its lee side.
    way -= uWind.xy * uSea.x * 0.2 * min(length(way), rush.z);
    float far = length(way);
    if (far > rush.z) {
        return;
    }
    vec2 outward = way / max(far, 1.0);
    float turn = atan(way.y, way.x) / TURN + far * 0.00005;
    float share = far / rush.z;
    vec4 broad = textureLod(uNoise, vec2(turn * 2.0, far / 4700.0 - uTime * 0.09375), 0.0);
    float ragged = clamp(share * (0.7 + 0.6 * broad.g), 0.0, 1.0);
    float strong = rush.w * max(0.0, outflowAt(ragged));
    // Water flies where the air is fast enough, and further out where it is carried to. Right below the blades there is a calm eye.
    float band = smoothstep(0.14, 0.29, ragged) * smoothstep(${TEARS[0].toFixed(3)}, ${TEARS[1].toFixed(3)}, max(strong, rush.w * outflowAt(ragged * 0.6) * 0.85));
    float still = 1.0 - min(1.0, strong);
    airDark = max(airDark, 1.0 - still * still * still);
#if WATER_DETAIL > 1
    // Two trains with crests of their own cross each other: no ring closes, and the further out the longer they are.
    vec4 fine = textureLod(uNoise, vec2(turn * 4.0 + 0.37, far / 1500.0 - uTime * 0.25), 0.0);
    float waves = ${(1 / WAVE.growth).toFixed(3)} * log(1.0 + far * ${(WAVE.growth / WAVE.length).toFixed(6)});
    float steep = min(1.0, 1.6 * pow(strong, 0.7)) * clearOf(outward, ${WAVE.length.toFixed(1)} + ${WAVE.growth} * far);
    float crest = cos(TURN * (waves - uTime * ${WAVE.rate} + (broad.r - 0.5) * 1.8 + (fine.g - 0.5) * 0.4)) * (0.1 + 1.5 * fine.r)
        + 0.6 * cos(TURN * (waves * 1.36 - uTime * ${(WAVE.rate * 1.25).toFixed(4)} + (broad.b - 0.5) * 2.0 + 0.3)) * (0.1 + 1.5 * broad.g);
    ripple.xy += outward * crest * steep * 0.075;
    airLight = max(airLight, steep * smoothstep(0.35, 1.25, crest));
    // The ring in which the water flies: crests that break into flakes, carried outwards while they fall apart, in streams side by side.
    float stream = 0.5 * textureLod(uNoise, vec2(turn * 8.0, far / 1700.0 - uTime * 0.4375), 0.0).g
        + 0.5 * textureLod(uNoise, vec2(turn * 23.0, far / 1000.0 - uTime * 0.625), 0.0).g;
    airFoam = max(airFoam, band * flakesAt(p, outward * 168.0, 210.0, band * 0.78, stream + 0.13 * crest));
#else
    float stream = broad.b;
#endif
    // Mist hangs above all of it and further out, where the air slows down and turns up.
    float torn = smoothstep(${TEARS[0].toFixed(3)}, ${TEARS[1].toFixed(3)}, rush.w * 0.85);
    float drift = textureLod(uNoise, vec2(turn * 5.0 + 0.61, far / 2600.0 - uTime * 0.125), 0.0).b;
    float mist = torn * smoothstep(0.17, 0.4, ragged) * (1.0 - smoothstep(0.42, 0.78, share * (0.8 + 0.4 * drift))) * smoothstep(0.15, 0.95, 0.5 * drift + 0.3 * broad.b + 0.2 * stream);
    airVeil = max(airVeil, max(band * (0.2 + 0.8 * smoothstep(0.3, 0.8, stream)), 0.9 * mist));
}
/** The front of an explosion: a dark line where it hits the water, a white skin of fine drops behind it, and then streams that are sucked back. */
void blastWater(vec2 p, vec4 rush, float pull, inout vec3 ripple) {
    vec2 way = p - rush.xy;
    float far = length(way);
    float behind = behindOf(rush.z, far, pull);
    if (behind < -0.5 || behind > 2.6) {
        return;
    }
    vec2 outward = way / max(far, 1.0);
    float turn = atan(way.y, way.x) / TURN;
    vec4 broad = textureLod(uNoise, vec2(turn * 3.0, far / 5200.0), 0.0);
    float strong = -rush.w;
    float skin = smoothstep(-0.12, 0.06, behind) * (1.0 - smoothstep(0.2, 0.95 + 0.6 * broad.g, behind)) * strong;
    float drawn = smoothstep(0.6, 1.2, behind) * (1.0 - smoothstep(1.4, 2.6, behind)) * strong;
    airDark = max(airDark, strong * (smoothstep(-0.5, -0.12, behind) * (1.0 - smoothstep(-0.12, 0.02, behind)) + drawn));
    float stream = textureLod(uNoise, vec2(turn * 29.0, far / 2100.0), 0.0).g;
    airVeil = max(airVeil, skin * (0.7 + 0.5 * stream));
#if WATER_DETAIL > 1
    float grain = 0.5 * stream + 0.5 * textureLod(uNoise, p / 95.0, 0.0).g;
    airFoam = max(airFoam, skin * smoothstep(0.95 - 0.7 * skin, 1.1 - 0.6 * skin, 0.55 * grain + 0.45 * textureLod(uNoise, p / 260.0, 0.0).g + 0.12));
    // What was torn off is drawn back over the water in streaks.
    airFoam = max(airFoam, drawn * flakesAt(p, outward * -120.0, 260.0, 0.7 * drawn, 0.6 * stream + 0.4 * broad.g));
    float steep = clearOf(outward, 40.0) * strong * smoothstep(0.0, 0.3, behind) * (1.0 - smoothstep(1.2, 2.6, behind));
    float crest = cos(TURN * (far / 40.0 - uTime * 2.5 + (broad.r - 0.5) * 3.0)) * (0.3 + 1.2 * broad.b);
    ripple.xy += outward * crest * steep * 0.07;
    airLight = max(airLight, steep * smoothstep(0.4, 1.2, crest) * 0.8);
#endif
}
/** The foot of a tornado: a dark eye, a white wall that turns around it, and arms of foam that wind into it. */
void whirlWater(vec2 p, inout vec3 ripple) {
    vec2 way = p - uWhirl.xy;
    float far = length(way);
    if (far > uWhirl.z) {
        return;
    }
    float share = far / uWhirl.z;
    float wall = far / (uWhirl.z * ${WALL.toFixed(2)});
    // It turns the way in which the angle gets smaller, and draws everything inwards.
    float turn = atan(way.y, way.x) / TURN + 0.3 * log(max(wall, 0.05));
    vec4 broad = textureLod(uNoise, vec2(turn * 2.0 + uTime * 0.75, share * 0.7 + uTime * 0.0625), 0.0);
    float strong = uWhirl.w * (wall < 1.0 ? wall : pow((1.0 - share) / ${(1 - WALL).toFixed(2)}, 1.4));
    float ring = smoothstep(0.35, 0.85, wall + (broad.g - 0.5) * 0.4) * (1.0 - smoothstep(1.0, 2.1, wall + (broad.g - 0.5) * 0.7));
    float arms = smoothstep(0.42, 0.75, broad.r) * strong;
    airDark = max(airDark, min(1.0, strong * 1.4));
    airVeil = max(airVeil, uWhirl.w * ring * (0.5 + 0.5 * broad.b) + 0.5 * arms);
#if WATER_DETAIL > 1
    vec4 fine = textureLod(uNoise, vec2(turn * 9.0 + uTime * 3.375, share * 2.0 + uTime * 0.25), 0.0);
    vec4 thin = textureLod(uNoise, vec2(turn * 21.0 + uTime * 7.875, share * 3.1 + uTime * 0.375), 0.0);
    float full = min(1.0, uWhirl.w * ring * (0.5 + 0.7 * broad.b) + 0.75 * arms);
    airFoam = max(airFoam, full * smoothstep(1.0 - 0.62 * full, 1.16 - 0.56 * full, 0.5 * fine.g + 0.5 * thin.g + 0.1));
    vec2 outward = way / max(far, 1.0);
    float steep = strong * clearOf(outward, 44.0);
    float crest = cos(TURN * (far / 44.0 + turn * 5.0 + uTime * 3.75 + (fine.r - 0.5) * 0.9)) * (0.2 + 1.3 * broad.g);
    ripple.xy += outward * crest * steep * 0.075;
    airLight = max(airLight, steep * smoothstep(0.3, 1.1, crest) * 0.8);
#endif
}
/** Gusts run over the water as dark patches of fine ripples, with a sharp front and torn sides. In a storm they draw foam out into long streaks. */
void gustWater(vec2 p, inout vec3 ripple) {
    vec2 tile = p / 256.0;
    vec2 wind = uGustWay.xy;
    vec2 aside = vec2(-wind.y, wind.x);
    float across = dot(tile, aside);
    float gust = gustAt(tile);
    // One front has many hands: patches of their own that run along with it.
    float hand = textureLod(uGustNoise, vec2((uGustWay.w - dot(tile, wind) + uGustWay.z) / 32.0, across / 12.8), 0.0).r;
    float paw = smoothstep(0.1, 0.5, gust * (0.25 + 1.15 * hand)) * uGale.x * waterOpen;
    waterGust = (paw - 0.25) * uGale.x * 0.6;
    float run = dot(p, wind);
    float side = dot(p, aside);
    airDark = max(airDark, paw * 0.62);
#if WATER_DETAIL > 1
    vec4 fine = textureLod(uNoise, vec2(run / 1900.0 - uTime * 0.125, side / 1100.0), 0.0);
    if (paw > 0.03) {
        // Short crests: two trains that cross at a flat angle.
        float crest = cos(TURN * ((run * 0.93 + side * 0.37) / 37.0 - uTime * 3.5 + (fine.g - 0.5) * 1.1)) * (0.1 + 1.4 * fine.b)
            + cos(TURN * ((run * 0.9 - side * 0.44) / 29.0 - uTime * 4.25 + (fine.r - 0.5) * 1.1)) * (0.1 + 1.4 * fine.r);
        float steep = paw * clearOf(wind, 33.0);
        ripple.xy += wind * crest * steep * 0.035;
        airLight = max(airLight, steep * smoothstep(0.55, 1.6, crest) * (0.7 - 0.5 * uGale.y));
    }
    if (uGale.y > 0.0) {
        float storm = uGale.y * waterOpen;
        vec4 torn = textureLod(uNoise, vec2(run / 1500.0 - uTime * 0.03125, side / 420.0), 0.0);
        // The sea that the wind has raised: short steep waves run with it. Where a group of them passes they break, steep in front, with torn foam behind.
        vec4 wide = textureLod(uNoise, vec2(run / 9000.0, side / 5200.0), 0.0);
        vec4 group = textureLod(uNoise, vec2(run / 3700.0 - uTime * 0.03125, side / 2300.0), 0.0);
        float first = (run * 0.966 + side * 0.259) / 236.0 - uTime * 0.84375 + wide.r * 1.9 + (group.b - 0.5) * 0.3;
        float second = (run * 0.954 - side * 0.3) / 163.0 - uTime * 1.03125 + wide.g * 2.2;
        ripple.xy += wind * (cos(TURN * first) + 0.7 * cos(TURN * second)) * storm * 0.034;
        float behind = (0.5 - fract(first + 0.25)) * 236.0;
        behind += behind < -50.0 ? 236.0 : 0.0;
        float power = smoothstep(0.86 - 0.42 * storm - 0.14 * paw, 1.0 - 0.2 * storm, group.r) * storm;
        float grain = textureLod(uNoise, (p - wind * uTime * 40.0) / 170.0, 0.0).g;
        float lace = 0.5 * torn.g + 0.25 * fine.g + 0.25 * grain;
        // Behind the roller lies a web of bubbles that opens more and more.
        float tail = clamp(behind / (70.0 + 150.0 * group.g), 0.0, 1.0);
        float web = mix(lace, 0.6 * grain + 0.4 * torn.g, clearOf(wind, 24.0));
        airFoam = max(airFoam, power * smoothstep(-8.0, -1.0, behind) * max(smoothstep(17.0, 4.0, behind + 16.0 * (lace - 0.5)),
            (0.9 - 0.5 * tail) * smoothstep(0.38 + 0.32 * tail, 0.5 + 0.32 * tail, web + 0.08 * power)));
        // Foam lies in rows along the wind, and drops blown off the crests fly over the water with every gust.
        vec4 rows = textureLod(uNoise, vec2(run / 13000.0 - uTime * 0.00390625, side / 2100.0), 0.0);
        float row = 1.0 - smoothstep(0.0, 0.05 + 0.09 * torn.g, abs(rows.g - 0.5));
        airFoam = max(airFoam, storm * row * smoothstep(0.4, 0.62, lace) * 0.7);
        vec4 blown = textureLod(uNoise, vec2(run / 2600.0 - uTime * 0.5, side / 700.0), 0.0);
        airVeil = max(airVeil, storm * paw * smoothstep(0.4, 0.9, 0.7 * blown.r + 0.3 * blown.g));
    }
#endif
}
/** @param open See fetchAt */
void blowWater(vec2 p, float open, inout vec3 ripple) {
    airDark = airLight = airVeil = airFoam = waterGust = 0.0;
    // A sea that is rough lies calm behind the land and has its highest waves in front of the bank to which the wind blows.
    waterOpen = mix(1.0, 0.22 + 0.93 * open, min(1.0, uSea.x * 3.0));
    if (uGale.x > 0.0) {
        gustWater(p, ripple);
    }
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        if (uRushes[i].w > 0.0) {
            washWater(p, uRushes[i], ripple);
        }
        else {
            blastWater(p, uRushes[i], uRushForces[i].w, ripple);
        }
    }
    if (uWhirl.w > 0.0) {
        whirlWater(p, ripple);
    }
}
void coverWater(inout Water water) {
    if (airDark + airVeil + airFoam <= 0.0) {
        return;
    }
    water.color *= 1.0 - airDark * vec3(0.50, 0.42, 0.31) * (1.0 - water.foam);
    water.color = mix(water.color, vec3(0.38, 0.62, 0.70), airLight * 0.6);
    water.color = mix(water.color, vec3(0.72, 0.83, 0.87), min(1.0, airVeil) * 0.5);
    water.color = mix(water.color, WATER_FOAM, min(1.0, airFoam));
    water.foam = max(water.foam, min(1.0, airFoam));
    water.gloss *= 1.0 - min(1.0, max(airFoam, 0.7 * airVeil));
}`;
/**
 * GLSL for the field of `Ripples`: `airPush(p)`, what the same air leaves behind on the water, height of the waves and foam. They run on and
 * drift for some seconds when a rotor has flown away or a front has passed.
 */
export const AIR_PUSH = `
uniform vec4 uRushes[${MOST_RUSHES}];
uniform vec4 uRushForces[${MOST_RUSHES}];
uniform int uRushCount;
uniform vec4 uWhirl;
uniform highp sampler2D uNoise;
uniform float uTime;${OUTFLOW_SHADER}${FRONT_SHADER}${BEHIND}
vec2 airPush(vec2 p) {
    vec2 push = vec2(0.0);
    vec4 grain = textureLod(uNoise, p / 1400.0 + vec2(uTime * 0.1875, -uTime * 0.125), 0.0);
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        vec4 rush = uRushes[i];
        float far = distance(p, rush.xy);
        if (rush.w < 0.0) {
            // The front presses the water down, and what is sucked back lifts it again. The spray that was torn off falls down behind it.
            float behind = behindOf(rush.z, far, uRushForces[i].w);
            float after = smoothstep(-0.1, 0.15, behind);
            float great = smoothstep(300.0, 1300.0, uRushForces[i].x);
            push.x += 1.15 * frontPush(far, rush.z, uRushForces[i].w) * rush.w - (grain.a - 0.5) * after * (1.0 - smoothstep(1.2, 2.6, behind)) * rush.w * (0.5 + great);
            push.y = max(push.y, after * (1.0 - smoothstep(0.4, 1.5, behind)) * -rush.w * (0.2 + 0.25 * great + 0.55 * grain.g));
            continue;
        }
        if (far > rush.z) {
            continue;
        }
        float share = far / rush.z;
        float strong = rush.w * max(0.0, outflowAt(share));
        // Rings as fast as the waves themselves: they add up on their way out, and go on where the wash ends.
        push.x += pow(strong, 0.7) * (0.2 * sin(6.2831853 * (far / 96.0 - uTime * 1.71875) + grain.r * 7.0) + 0.5 * (grain.a - 0.5));
        push.y = max(push.y, 0.55 * smoothstep(0.14, 0.27, share) * smoothstep(${TEARS[0].toFixed(3)}, ${TEARS[1].toFixed(3)}, strong * 1.1) * smoothstep(0.3, 0.75, grain.g));
    }
    float far = distance(p, uWhirl.xy) / max(uWhirl.z * ${WALL.toFixed(2)}, 1.0);
    if (uWhirl.w > 0.0 && far < 2.6) {
        push.x += uWhirl.w * (0.9 * exp(-far * far * 1.6) + 0.7 * (grain.a - 0.5));
        push.y = max(push.y, uWhirl.w * smoothstep(0.4, 1.1, far) * (1.0 - smoothstep(1.2, 2.6, far)) * (0.1 + 0.6 * grain.g));
    }
    return push;
}`;
