import { Vector4 } from "three";
/** The shader looks at this many rushes at most, the strongest ones close to the middle of the view. */
export const MOST_RUSHES = 8;
/** More of them are not even kept. */
const MOST_KEPT = 48;
/** Seconds until the wash of a rotor has built up, and until it has died down. */
const BUILD_SECONDS = 0.5;
const CALM_SECONDS = 1.1;
/** Seconds without a word from its rotor after which a wash dies down. */
const SILENCE = 0.12;
/** World units per second at which the blast of an explosion runs over the ground in the beginning, and its reach in radii of the crater. */
const BLAST_SPEED = 2600;
const BLAST_REACH = 7;
/** World units away from the middle of the view that make a rush count half. */
const FAR = 3000;
interface Rush {
    x: number;
    z: number;
    /** Reach of a wash, or the radius of the ring of a blast. */
    radius: number;
    strength: number;
    goal: number;
    /** Seconds since the last word from a rotor. A blast has none. */
    silence: number;
    /** Where a blast ends. */
    reach: number;
}
/**
 * Air that rushes over the ground: the turning waves below a rotor and the ring that an explosion sends out. The land of
 * the 3D view bends its grass and ruffles its pools with it.
 */
export class LandAir {
    /** Nobody asks for it in the classic view. */
    isUsed = false;
    readonly uniforms = {
        /** Place on the ground, radius, strength 0..1. The ring of a blast has a negative strength, what pulls a negative radius. */
        uRushes: { value: Array.from({ length: MOST_RUSHES }, () => new Vector4()) },
        uRushCount: { value: 0 },
    };
    private readonly washes = new Map<object, Rush>();
    private readonly blasts: Rush[] = [];
    private readonly chosen: Rush[] = [];
    /**
     * Call it in every frame in which the rotor blows.
     * @param source Who makes the wind
     * @param radius World units on the ground up to which it is felt
     * @param strength 0 to 1
     */
    wash(source: object, x: number, z: number, radius: number, strength: number): void {
        const { washes } = this, known = washes.get(source);
        if (known) {
            Object.assign(known, { x, z, radius, goal: strength, silence: 0 });
        }
        else if (this.isUsed && washes.size < MOST_KEPT) {
            washes.set(source, { x, z, radius, strength: 0, goal: strength, silence: 0, reach: 0 });
        }
    }
    /** The same for something that pulls everything towards itself, such as a magnet. */
    pull(source: object, x: number, z: number, radius: number, strength: number): void {
        this.wash(source, x, z, -radius, strength);
    }
    /** @param radius Of the hole that the explosion makes, in world units */
    blast(x: number, z: number, radius: number): void {
        if (this.isUsed && this.blasts.length < MOST_KEPT) {
            this.blasts.push({ x, z, radius: radius * 0.5, strength: Math.min(1, 0.35 + radius / 160), goal: 0, silence: 0, reach: radius * BLAST_REACH });
        }
    }
    /** @param dt Seconds, @param x Middle of the view on the ground */
    update(dt: number, x: number, z: number): void {
        const { washes, blasts, chosen, uniforms: { uRushes, uRushCount } } = this;
        chosen.length = 0;
        for (const [source, rush] of washes) {
            rush.silence += dt;
            const goal = rush.silence > SILENCE ? 0 : rush.goal;
            rush.strength += (goal - rush.strength) * (1 - Math.exp(-dt / (goal > rush.strength ? BUILD_SECONDS : CALM_SECONDS)));
            if (rush.strength > 0.01) {
                chosen.push(rush);
            }
            else if (!goal) {
                washes.delete(source);
            }
        }
        for (let i = blasts.length - 1; i >= 0; i--) {
            const blast = blasts[i], share = blast.radius / blast.reach;
            // The further it has come the slower and the weaker it gets.
            blast.radius += BLAST_SPEED * (1 - 0.8 * share) * dt;
            if (blast.radius >= blast.reach) {
                blasts.splice(i, 1);
            }
            else {
                chosen.push(blast);
            }
        }
        if (chosen.length > MOST_RUSHES) {
            const rate = (rush: Rush) => rush.strength / (1 + (Math.hypot(rush.x - x, rush.z - z) / FAR) ** 2);
            chosen.sort((a, b) => rate(b) - rate(a));
        }
        uRushCount.value = Math.min(MOST_RUSHES, chosen.length);
        for (let i = 0; i < uRushCount.value; i++) {
            const rush = chosen[i], isBlast = rush.reach > 0;
            uRushes.value[i].set(rush.x, rush.z, rush.radius, isBlast ? -rush.strength * (1 - rush.radius / rush.reach) : rush.strength);
        }
    }
    clear(): void {
        this.washes.clear();
        this.blasts.length = this.chosen.length = this.uniforms.uRushCount.value = 0;
    }
}
export const landAir = new LandAir();
/** GLSL: `rushAt(p)`, the direction in which the air rushes over the ground there, as long as it is strong, 0..1. */
export const LAND_AIR = `
uniform vec4 uRushes[${MOST_RUSHES}];
uniform int uRushCount;
vec2 rushAt(vec2 p) {
    vec2 sum = vec2(0.0);
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        vec4 rush = uRushes[i];
        vec2 way = p - rush.xy;
        float far = length(way);
        vec2 outward = way / max(far, 1.0);
        if (rush.w < 0.0) {
            // The front of a blast throws everything outwards, behind it the air is sucked back a little.
            float behind = (rush.z - far) / (46.0 + 0.22 * rush.z);
            sum += outward * (behind > -0.35 && behind < 2.4 ? smoothstep(-0.35, 0.1, behind) * (1.0 - smoothstep(0.2, 1.0, behind)) - 0.22 * smoothstep(0.7, 1.3, behind) * (1.0 - smoothstep(1.4, 2.4, behind)) : 0.0) * -rush.w;
            continue;
        }
        if (rush.z < 0.0) {
            float near = max(0.0, 1.0 + far / rush.z);
            sum += (vec2(-outward.y, outward.x) * 0.55 - outward * (0.8 + 0.2 * sin(far * 0.03 + uTime * 21.0))) * rush.w * smoothstep(0.0, 0.35, near) * smoothstep(0.0, 60.0, far);
            continue;
        }
        if (far > rush.z) {
            continue;
        }
        // Below a rotor the air comes down, turns with the blades and runs outwards in waves.
        float share = far / rush.z;
        float ragged = noiseAt(p + rush.xy, 1900.0).r * 5.0;
        float wave = sin(far * 0.034 - uTime * 12.5 + atan(way.y, way.x) * 3.0 + ragged);
        float strong = rush.w * smoothstep(0.0, 0.12, share) * min(1.0, 2.3 * (1.0 - share) * (1.0 - share));
        sum += (outward * (0.58 + 0.42 * wave) + vec2(-outward.y, outward.x) * (0.34 - 0.2 * wave)) * strong;
    }
    float most = length(sum);
    return most > 0.95 ? sum * (0.95 / most) : sum;
}`;
