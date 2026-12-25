import type { Figure } from './Figure';
/**
 * GLSL: what radiation does to whoever stands in it. Flesh dissolves in holes with a glowing edge, leaves turn brown and fall, skin
 * glows, and on a hull lies fallout that runs down its sides.
 * `sick` in both of them: 0..7 how much of the poison is on it, + 8 its flesh withers, or it is nothing but bones, or + 16 its leaves do,
 * or STILL: it never moves, and has as much of the poison on it as there is around it. More than that are bones without any flesh,
 * up to TURNING: the bite of the dead spreads in him, how far says the byte of the rust.
 */
const STILL = 24, TURNING = 31;
/** `sick` of a figure as a share of 64: it travels to the shader behind the point of another number. */
export function packSickness({ taint, isWithering, isPlant, isBone, isTurning }: Figure): number {
    if (isTurning) {
        return TURNING / 64;
    }
    const share = Math.round(Math.min(1, taint) * 7);
    return (taint < 0 ? STILL : isWithering && isBone ? STILL + Math.min(TURNING - STILL - 1, Math.max(1, share)) : share + (isWithering ? isPlant ? 16 : 8 : 0)) / 64;
}
/** For the picture and for the shadow. Expects `body(p)`. */
export const WITHERING = `
const uint STILL = ${STILL}u, TURNING = ${TURNING}u;
/** Kind of material of a colour, or what the part is made of. */
int kindOf(int index, uint made) {
    return int((made & 7u) == 0u ? uint(texelFetch(uPalette, ivec2(index, 1), 0).b * 255.0 + 0.5) & 7u : made & 7u);
}
/** @param share that has withered, 0..1 @return less than 0 where nothing is left, 1 where nothing is lost yet */
float remaining(vec3 p, uint sick, float share, int kind) {
    bool isPlant = sick >> 3 == 2u;
    // It only changes its colour at first. Wood stays, and rocks among the plants.
    float gone = (share - (isPlant ? 0.45 : 0.3)) / (isPlant ? 0.55 : 0.7);
    if (gone <= 0.0 || kind == 3 || (isPlant && kind != 4)) {
        return 1.0;
    }
    float size = isPlant ? 2.1 : 0.8;
    float weak = clamp((body(p / (17.0 * size)) * 0.62 + body(p / (6.0 * size) + 9.0) * 0.38 - 0.5) * 1.45 + 0.5, 0.02, 1.0);
    return 1.0 - weak - gone;
}`;
/** For the picture. Expects the painter of the weather, WITHERING, `poisonColor` and the place in the world in vGround. */
export const SICKNESS = `
uniform sampler2D uPoison;
uniform vec2 uPoisonScale;
/** The bite of the dead: skin turns pale, veins turn black and grow, and dark blood soaks the clothes. @param share 0..1 */
void turn(inout Weathered seen, bool isSkin, float share, vec3 own) {
    float bright = dot(seen.color, vec3(0.3, 0.59, 0.11)), early = smoothstep(0.0, 0.45, share);
    if (isSkin) {
        float vein = smoothstep(0.05 + 0.11 * share, 0.01, abs(lumps(own / 7.0 + 2.0) - 0.5)), bruise = smoothstep(0.62, 0.9, lumps(own / 10.0 + 5.0) + 0.3 * share);
        seen.color = mix(seen.color, vec3(0.62, 0.66, 0.55) * (0.3 + 1.0 * bright), 0.85 * early);
        seen.color = mix(seen.color, vec3(0.27, 0.2, 0.28) * (0.6 + 0.6 * bright), 0.6 * bruise * share);
        seen.color = mix(seen.color, vec3(0.07, 0.035, 0.08), 0.9 * vein * smoothstep(0.05, 0.6, share));
        return;
    }
    // Whoever still stands keeps the colour of his side, only a body is soaked all over.
    float edge = 0.84 - 0.36 * share - 0.04 * smoothstep(0.7, 1.0, share), soaked = smoothstep(edge, edge + 0.08, lumps(own / 10.0 + 11.0) * 0.7 + lumps(own / 3.6 + 3.0) * 0.45);
    seen.color = mix(mix(seen.color, vec3(bright) * vec3(0.92, 0.95, 0.86), 0.6 * share), vec3(0.15, 0.035, 0.04) * (0.5 + 1.1 * bright), 0.88 * soaked);
    seen.gloss = mix(seen.gloss, 0.5, soaked * (1.0 - share));
}
/** @param left see \`remaining\` */
void sicken(inout Weathered seen, vec3 normal, int kind, uint sick, float share, float left, vec3 own) {
    float taint = float(sick & 7u) / 7.0, bright = dot(seen.color, vec3(0.3, 0.59, 0.11));
    if (sick == STILL) {
        taint = textureLod(uPoison, vGround / 256.0 * uPoisonScale, 0.0).r;
        if (taint <= 0.0) {
            return;
        }
        // It goes on from one part of a wall or a bridge to the next, thins out with a ragged border, and most of it lies low.
        own = vec3(mod(vGround, 8192.0), vPlace.w).xzy;
        taint = min(1.0, taint * (0.3 + 1.2 * lumps(own / 95.0))) * (1.0 - 0.45 * smoothstep(70.0, 280.0, vPlace.w));
    }
    bool isBone = sick > STILL;
    if (share > 0.0) {
        bool isPlant = sick >> 3 == 2u;
        float size = isPlant ? 3.2 : 1.0, spots = lumps(own / (13.0 * size)) * 0.6 + lumps(own / (4.5 * size) + 7.0) * 0.4;
        float stage = share * 2.7 - spots * 1.1;
        if (isPlant && kind == 4) {
            // Pale, brown as rust, black.
            vec3 dry = mix(vec3(0.86, 0.74, 0.32), vec3(0.78, 0.37, 0.15), smoothstep(0.15, 0.7, stage)) * (0.35 + 0.95 * bright);
            seen.color = mix(mix(seen.color, dry, smoothstep(0.0, 0.3, stage)), vec3(0.11, 0.08, 0.1) + 0.12 * bright, smoothstep(1.0, 1.9, stage));
        }
        else if (isPlant && kind == 3) {
            seen.color = mix(seen.color, vec3(0.10, 0.085, 0.11) + 0.3 * bright, 0.85 * share);
        }
        else if (!isPlant && !isBone) {
            // Raw flesh that turns black, and burns away where it is thin.
            vec3 raw = mix(vec3(0.46, 0.11, 0.09), vec3(0.19, 0.05, 0.07), smoothstep(0.35, 0.75, spots)) * (0.6 + 0.7 * bright);
            seen.color = mix(mix(seen.color, raw, smoothstep(0.0, 0.35, stage)), vec3(0.07, 0.04, 0.06), smoothstep(0.7, 1.5, stage));
            seen.gloss = mix(seen.gloss, 0.6, smoothstep(0.0, 0.35, stage));
        }
        float rim = smoothstep(isPlant ? 0.05 : 0.13, 0.0, left) * (isPlant ? taint : 1.0);
        if (rim > 0.0) {
            seen.color = mix(seen.color, poisonColor(0.45 + 0.5 * rim), rim);
            seen.glow = max(seen.glow, rim);
        }
    }
    if (taint <= 0.0) {
        return;
    }
    float shine;
    if (sick != STILL && (kind == 4 || kind == 0 || (sick & 8u) != 0u)) {
        // It shines through the skin along the veins and in blotches. Bones do it all over.
        float vein = smoothstep(0.17, 0.0, abs(lumps(own / 6.0 + 2.0) - 0.5)), blotch = smoothstep(0.5, 0.85, lumps(own / 9.0 + 5.0));
        shine = taint * (0.08 + 0.42 * max(0.8 * vein, blotch));
        if (isBone) {
            // Nothing but bones: stained and eaten away, dark in their hollows, and there the poison still glows.
            float pits = lumps(own / 3.2 + 3.0), worn = clamp(0.62 * min(bright, 0.8) + 0.42 - 0.72 * pits - 0.18 * lumps(own / 11.0), 0.0, 1.0);
            seen.color = mix(vec3(0.09, 0.06, 0.07), vec3(0.70, 0.62, 0.40), smoothstep(0.08, 0.55, worn));
            shine = taint * (0.05 + 0.8 * smoothstep(0.6, 0.8, pits) + 0.3 * vein);
        }
        else {
            seen.color = mix(seen.color, vec3(0.5, 0.52, 0.36) * (0.4 + 0.9 * bright), 0.35 * taint);
        }
    }
    else {
        // Fallout like damp flour on all that looks up, runs of it on the sides, and it only shines where it is wet.
        float lies = clamp(normal.y * 1.5 - 0.1, 0.0, 1.0), run = lumps(vec3(own.x / 3.4, own.y / 46.0, own.z / 3.4) + 11.0) * (1.0 - lies);
        float crust = smoothstep(0.0, 0.2, taint * (0.16 + 0.38 * lies + 0.42 * run) - lumps(own / 19.0) * 0.27 - lumps(own / 6.0) * 0.16);
        seen.color = mix(seen.color, vec3(0.52, 0.49, 0.3) * (0.45 + 0.75 * bright), 0.8 * crust);
        seen.gloss *= 1.0 - 0.8 * crust;
        shine = taint * 2.6 * crust * (1.0 - crust);
    }
    seen.color = mix(seen.color, poisonColor(0.4 + 0.5 * shine), shine);
    seen.glow = max(seen.glow, shine);
}`;
