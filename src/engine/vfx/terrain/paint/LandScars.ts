import { Vector4 } from "three";
import type { GroundZero } from "../../core/GroundZeros";
/** The shader knows this many at most, the latest ones. */
export const MOST_SCARS = 4;
/** Seconds in which the melt loses most of its heat, and how much sooner it does so in heavy rain. */
const COOLING = 27;
const QUENCHING = 1.4;
/** Heat below which nothing glows any more. */
const COLD = 0.02;
/** Seconds after which dust begins to lie on the black glass, and until it is hidden. */
const GLASS_SECONDS = 300;
const DUSTY_SECONDS = 540;
/** Seconds in which the ash comes down, after which it blows away, and until the last of it is gone. Rain washes it off. */
const ASH_FALLS = 24;
const ASH_SECONDS = 260;
const ASH_GONE = 480;
const WASHING = 70;
/** Seconds after which the grass around it straightens up again, and until it stands. */
const FLAT_SECONDS = 90;
const UPRIGHT_SECONDS = 240;
/** Seconds in which one shows up behind the first flash, and in which it makes room for a new one. */
const SHOW_SECONDS = 0.35;
const LEAVE_SECONDS = 3;
interface Scar {
    zero: GroundZero;
    heat: number;
    ash: number;
    shown: number;
    number: number;
}
/**
 * What the strongest explosions leave on the land of the 3D view besides the hole and the soot: a bottom that has melted,
 * ash in streaks that point away from the middle, and grass that lies flat around it.
 */
export class LandScars {
    readonly uniforms = {
        /** Centre, radius of the hole, a number that no other one has. */
        uScars: { value: Array.from({ length: MOST_SCARS }, () => new Vector4()) },
        /** Heat of the melt, glass, ash and lying grass: 0 to 1. */
        uScarStates: { value: Array.from({ length: MOST_SCARS }, () => new Vector4()) },
        uScarCount: { value: 0 },
    };
    private scars: Scar[] = [];
    private count = 0;
    /** @param rain 0 to 1 */
    update(dt: number, zeros: readonly GroundZero[], rain: number): void {
        const { uniforms: { uScars, uScarStates, uScarCount } } = this;
        if (!zeros.length && !this.scars.length) {
            uScarCount.value = 0;
            return;
        }
        const latest = zeros.slice(-MOST_SCARS);
        for (const zero of latest) {
            if (this.scars.length < MOST_SCARS && zero.age < DUSTY_SECONDS && !zero.isOvergrown && !this.scars.some((scar) => scar.zero === zero)) {
                this.scars.push({ zero, heat: Math.exp(-zero.age / COOLING), ash: 0, shown: 0, number: (this.count = (this.count + 0.37) % 1) });
            }
        }
        this.scars = this.scars.filter((scar) => {
            const { age } = scar.zero, isWanted = latest.includes(scar.zero) && !scar.zero.isOvergrown;
            scar.shown = isWanted ? Math.min(1, scar.shown + dt / SHOW_SECONDS) : scar.shown - dt / LEAVE_SECONDS;
            scar.heat *= Math.exp((-dt * (1 + QUENCHING * rain)) / COOLING);
            scar.ash = age < ASH_FALLS ? Math.min(1, scar.ash + dt / ASH_FALLS) : scar.ash * Math.exp((-dt * rain) / WASHING);
            return scar.shown > 0 && age < DUSTY_SECONDS;
        });
        uScarCount.value = this.scars.length;
        this.scars.forEach(({ zero: { x, z, core, age }, heat, ash, shown, number }, i) => {
            uScars.value[i].set(x, z, core, number);
            uScarStates.value[i].set(
                Math.max(0, heat - COLD) * shown, shown * fade(age, GLASS_SECONDS, DUSTY_SECONDS),
                shown * ash * fade(age, ASH_SECONDS, ASH_GONE), shown * fade(age, FLAT_SECONDS, UPRIGHT_SECONDS),
            );
        });
    }
    clear(): void {
        this.scars.length = this.uniforms.uScarCount.value = 0;
    }
}
/** 1 up to a moment, then slowly down to 0 at another one. */
function fade(age: number, from: number, to: number): number {
    const share = Math.max(0, Math.min(1, (to - age) / (to - from)));
    return share * share * (3 - 2 * share);
}
export const landScars = new LandScars();
/** GLSL: `blownDown(p)`, the direction in which a blast has laid the grass there, as long as it lies flat. */
export const SCAR_UNIFORMS = `
uniform vec4 uScars[${MOST_SCARS}];
/** Heat, glass, ash, lying grass. */
uniform vec4 uScarStates[${MOST_SCARS}];
uniform int uScarCount;
vec2 blownDown(vec2 p) {
    vec2 most = vec2(0.0);
    for (int i = 0; i < uScarCount && i < ${MOST_SCARS}; i++) {
        vec2 way = p - uScars[i].xy;
        float far = length(way), share = far / uScars[i].z;
        float laid = share < 4.2 ? uScarStates[i].w * smoothstep(4.2, 2.7, share) : 0.0;
        most = laid > length(most) ? way / max(far, 1.0) * laid : most;
    }
    return most;
}`;
/** GLSL: the melted bottom of a hole and the ash around it. Expects the painter of the land and that of the pits. */
export const SCAR_PAINTER = `
/** Ash that the blast has swept outwards, 0..1: streaks that all point away from the middle, and a thin film between them. */
float ashAt(vec2 p) {
    float most = 0.0;
    for (int i = 0; i < uScarCount && i < ${MOST_SCARS}; i++) {
        vec2 way = p - uScars[i].xy;
        float far = length(way), share = far / uScars[i].z;
        if (share > 4.0 || uScarStates[i].z <= 0.0) {
            continue;
        }
        // The same all along a ray, but ragged at its sides, and the further out the more it falls apart into flecks.
        vec2 ray = way / max(far, 1.0), own = vec2(uScars[i].w, uScars[i].w * 3.7);
        float ragged = noiseAt(p, 900.0).g - 0.5;
        float broad = textureLod(uNoise, ray * 0.17 + own, 0.0).g, thin = textureLod(uNoise, ray * 0.83 + own.yx, 0.0).g;
        float streak = smoothstep(0.56, 0.8, broad * 0.42 + thin * 0.58 + ragged * (0.2 + 0.3 * clamp((share - 1.5) * 0.5, 0.0, 1.0)));
        streak *= smoothstep(0.98, 1.25, share) * smoothstep(4.0, 1.8, share + 1.3 * (0.5 - thin));
        float film = 0.3 * smoothstep(0.15, 0.45, ragged + 0.4 * thin - 0.1) * smoothstep(3.0, 1.4, share);
        most = max(most, max(streak, film) * uScarStates[i].z);
    }
    return most;
}
/** Colour of melted earth: dark red, red, orange, yellow, nearly white. */
vec3 meltColor(float heat) {
    vec3 color = mix(vec3(0.42, 0.02, 0.0), vec3(0.96, 0.17, 0.01), smoothstep(0.06, 0.34, heat));
    color = mix(color, vec3(1.0, 0.56, 0.09), smoothstep(0.34, 0.66, heat));
    return mix(color, vec3(1.0, 0.9, 0.56), smoothstep(0.68, 1.0, heat));
}
/**
 * The bottom of a hole that was too hot for earth. The melt gets a crust that breaks into plates, the cracks between them
 * glow for longest, and in the end it is black glass. Its light falls on the walls.
 * @param steep Rise of the ground there @returns What shines by itself
 */
vec3 paintMelt(vec2 p, float steep, float water, inout vec3 color, inout vec3 normal, inout float gloss) {
    vec3 glow = vec3(0.0);
    for (int i = 0; i < uScarCount && i < ${MOST_SCARS}; i++) {
        float share = length(p - uScars[i].xy) / uScars[i].z;
        vec4 state = uScarStates[i];
        if (share > 1.2 || state.y <= 0.0) {
            continue;
        }
        vec4 flow = noiseAt(p, 2300.0), fine = noiseAt(p + 57.0, 800.0);
        // It has run down from the walls in tongues.
        float edge = 0.6 + (flow.g - 0.5) * 0.5 + (fine.g - 0.5) * 0.16 - 0.1 * smoothstep(0.5, 1.2, steep);
        float melt = smoothstep(-0.02, 0.05, edge - share) * smoothstep(0.0, 0.25, state.y - 0.6 * fine.r * (1.0 - state.y));
        float lit = state.x * smoothstep(1.1, 0.45, share) * (1.0 - melt);
        glow = max(glow, (color + 0.03) * vec3(1.5, 0.5, 0.12) * lit);
        if (melt <= 0.0) {
            continue;
        }
        vec3 plate = plates(p / 52.0 + (flow.rb - 0.5) * 1.6);
        float heat = state.x * clamp(1.32 - 0.62 * share / edge + (flow.b - 0.5) * 0.5, 0.35, 1.3);
        // The hotter it is the wider the gaps are. A crust shows only the last of the heat below it.
        float gap = 1.0 - smoothstep(0.02, 0.07 + 0.3 * heat, plate.x);
        float crust = smoothstep(1.0, 0.45, heat + 0.18 * (plate.z - 0.5)) * (1.0 - gap);
        float shown = heat * mix(1.0 + 0.25 * gap, 0.3 + 0.2 * plate.z, crust);
        vec3 glass = vec3(0.036, 0.038, 0.043) + vec3(0.05, 0.052, 0.055) * fine.b * plate.z;
        glass = mix(glass, vec3(0.2, 0.19, 0.18), 0.6 * (1.0 - smoothstep(0.03, 0.1, plate.x)) * smoothstep(0.35, 0.6, fine.g + 0.2));
        color = mix(color, glass, melt);
        normal = normalize(mix(normal, vec3((plate.z - 0.5) * 0.5, 1.0, (fract(plate.z * 7.31) - 0.5) * 0.5) + vec3(normal.x, 0.0, normal.z) * 0.7, melt));
        gloss = mix(gloss, 0.62 + 0.3 * plate.z, melt * smoothstep(0.02, 0.1, plate.x));
        float shines = melt * smoothstep(0.015, 0.16, shown) * (1.0 - smoothstep(0.1, 0.7, water));
        glow = max(glow, meltColor(shown) * shines);
    }
    return glow;
}`;
