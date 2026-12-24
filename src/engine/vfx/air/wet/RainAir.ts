import { Vector2, Vector4 } from "three";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { STORM } from "../../terrain/paint/LandAir";
import type { AirSource } from "../AirField";
import { AIR_SHADER, airShade } from "../airShader";
/** Rotors and explosions that the falling rain knows at once. */
const MOST_BLOWERS = 6;
const MOST_GAPS = 8;
/** Fireballs smaller than this leave no gap in the rain that anybody would see. World units. */
const SMALLEST = 50;
/** Share of the reach of an explosion in which it sweeps the drops out of the air, how much flatter than wide that is, and world units per second of the front. */
const SWEPT = 0.8;
const FLATTER = 0.62;
const PACE = 1900;
/** Seconds without rain behind the front, and until it has come down again, for the smallest and the biggest ones. */
const OPEN = [0.3, 1.5] as const;
const CLOSING = [0.55, 2.2] as const;
const BIG = 1800;
/** A rotor leaves this share of the drops that would fall through its circle: the blades throw the others off. */
const LET_THROUGH = 0.45;
/** Seconds that a drop runs over the ground in the wash of a rotor until it is spent. */
const SKIM = 0.36;
/** World units above the ground at which a drop feels its wind, the wind there over an open meadow in steps of `uAirStep`, and the strongest one compared with it. */
const DROP_HEIGHT = 400;
const USUAL_WIND = 53.3;
const MOST_WIND = 2.4;
/** An explosion that has swept the rain out of the air. */
interface Gap {
    /** As long as its front runs. The air field uses the same object again for another one later. */
    blast?: Readonly<AirSource>;
    x: number;
    y: number;
    z: number;
    reach: number;
    front: number;
    /** 0 = the front runs, then up to 1 while the rain comes back. */
    closing: number;
    open: number;
    age: number;
}
/** What rotors, explosions and a tornado do to drops that fall. The shader of the rain bends their ways with it, all on the graphics card. */
export class RainAir {
    readonly uniforms = {
        uStirred: { value: 0 },
        /** Place, height of the blades and their length; height of the ground, force there, its reach and how fast they turn; where their air arrives. */
        uBlowers: { value: Array.from({ length: MOST_BLOWERS }, () => new Vector4()) },
        uBlowerWork: { value: Array.from({ length: MOST_BLOWERS }, () => new Vector4()) },
        uBlowerFeet: { value: Array.from({ length: MOST_BLOWERS }, () => new Vector2()) },
        uBlowerCount: { value: 0 },
        /** Place and reach, how far the front has come and how much of the gap has closed again. */
        uGaps: { value: Array.from({ length: MOST_GAPS }, () => new Vector4()) },
        uGapWork: { value: Array.from({ length: MOST_GAPS }, () => new Vector4()) },
        uGapCount: { value: 0 },
        /** Middle on the ground, radius and strength of a tornado. */
        uTwister: { value: new Vector4() },
        ...airShade.use(),
    };
    private readonly gaps: Gap[] = [];
    private ctx?: VfxContext;
    /** @param rain 0 to 1, or whatever else falls */
    update(dt: number, ctx: VfxContext, rain: number): void {
        const { uniforms: { uStirred, uBlowerCount, uGaps, uGapWork, uGapCount, uTwister }, gaps } = this;
        this.ctx = ctx;
        uBlowerCount.value = uGapCount.value = 0;
        const { whirl } = ctx.weather;
        if (!viewFrame.isSolid || rain <= 0) {
            gaps.length = uTwister.value.w = uStirred.value = 0;
            return;
        }
        ctx.air.forEachWash(this.addBlower);
        ctx.air.forEachBlast(this.addBlast);
        for (let i = gaps.length - 1; i >= 0; i--) {
            const gap = gaps[i], { blast } = gap, size = Math.min(1, gap.reach / BIG);
            if (blast && blast.x === gap.x && blast.z === gap.z) {
                gap.front = Math.max(gap.front, Math.min(gap.reach, blast.front));
            }
            gap.age += dt;
            if (gap.front >= gap.reach * 0.98 || gap.age > 4) {
                gap.blast = undefined;
                gap.open -= dt;
                gap.closing = gap.open > 0 ? 0 : gap.closing + dt / (CLOSING[0] + (CLOSING[1] - CLOSING[0]) * size);
            }
            if (gap.closing >= 1) {
                gaps.splice(i, 1);
            }
        }
        for (const gap of gaps) {
            if (uGapCount.value < MOST_GAPS) {
                uGaps.value[uGapCount.value].set(gap.x, gap.y, gap.z, gap.reach);
                uGapWork.value[uGapCount.value++].set(gap.front, gap.closing, 0, 0);
            }
        }
        uTwister.value.set(whirl?.x ?? 0, whirl?.z ?? 0, whirl?.radius ?? 1, whirl?.strength ?? 0);
        uStirred.value = uBlowerCount.value || uGapCount.value || whirl ? 1 : 0;
    }
    clear(): void {
        this.gaps.length = this.uniforms.uStirred.value = 0;
        this.ctx = undefined;
    }
    private readonly addBlower = ({ x, y, z, floor, radius, lagX, lagZ, reach, rush, strength }: Readonly<AirSource>): void => {
        const { uBlowers, uBlowerWork, uBlowerFeet, uBlowerCount } = this.uniforms, at = uBlowerCount.value;
        if (strength > 0.05 && at < MOST_BLOWERS && this.ctx!.view.contains(x, floor, z, 160)) {
            uBlowers.value[at].set(x, y, z, radius);
            uBlowerWork.value[at].set(floor, Math.min(1, rush / STORM), reach, strength);
            uBlowerFeet.value[at].set(x + lagX, z + lagZ);
            uBlowerCount.value++;
        }
    };
    private readonly addBlast = (blast: Readonly<AirSource>): void => {
        const { x, y, z, radius, reach, front } = blast, swept = reach * SWEPT;
        // Each of them once: when its front is through, its gap goes on without it.
        if (radius >= SMALLEST && front < swept / 2 && this.gaps.length < MOST_GAPS * 2 && !this.gaps.some((gap) => gap.blast === blast) && this.ctx!.view.contains(x, y, z, reach / 8)) {
            this.gaps.push({ blast, x, y, z, reach: swept, front, closing: 0, open: OPEN[0] + (OPEN[1] - OPEN[0]) * Math.min(1, swept / BIG), age: 0 });
        }
    };
}
export const rainAir = new RainAir();
/**
 * GLSL for the vertex shader of whatever falls, after `MAP_PLACES`. `carryDrop(at, left, ago, chance, shown)` takes a drop from where it
 * would be in still air to where it is, `skimAt(place)` is the way over the ground on which a rotor drives it when it has landed.
 * Places are world units (x, up, z).
 */
export const RAIN_AIR = `
uniform float uStirred;
uniform vec4 uBlowers[${MOST_BLOWERS}];
uniform vec4 uBlowerWork[${MOST_BLOWERS}];
uniform vec2 uBlowerFeet[${MOST_BLOWERS}];
uniform int uBlowerCount;
uniform vec4 uGaps[${MOST_GAPS}];
uniform vec4 uGapWork[${MOST_GAPS}];
uniform int uGapCount;
uniform vec4 uTwister;${AIR_SHADER}
const float SKIM_SECONDS = ${SKIM.toFixed(3)};
/** The wind that a drop falls through compared with that of the open land: less in the lee of houses and woods, more in a gust and on a hill. */
float windShare(vec2 place) {
    return uAirStep > 0.0 ? min(${MOST_WIND}, length(windOver(place, ${DROP_HEIGHT}.0)) / (uAirStep * ${USUAL_WIND})) : 1.0;
}
/** From map pixels on the plane of height 0 and a height in pixels to a place in the world, and back to where it is seen. */
vec3 toWorld(vec2 at, float height) {
    return vec3(toTile(at) * 256.0, height * ${PIXEL_RISE.toFixed(5)}).xzy;
}
vec2 toSeen(vec3 place) {
    return lift(fromTile(place.xz / 256.0), place.y / ${PIXEL_RISE.toFixed(5)});
}
/** Speed of the air on the ground around all rotors, world units per second. */
vec2 skimAt(vec2 place) {
    vec2 sum = vec2(0.0);
    for (int i = 0; i < uBlowerCount && i < ${MOST_BLOWERS}; i++) {
        vec4 work = uBlowerWork[i];
        vec2 way = place - uBlowerFeet[i];
        float far = max(length(way), 1.0);
        if (far < work.z) {
            sum += (way + vec2(-way.y, way.x) * 0.25) / far * (${STORM}.0 * work.y * outflowAt(far / work.z));
        }
    }
    return sum;
}
/**
 * @param at Where it would be in still air @param left Seconds until it lands @param ago Seconds before now @param chance Its random numbers
 * @param shown Is multiplied by how much of it is left, 0 = nothing
 */
vec3 carryDrop(vec3 at, float left, float ago, vec3 chance, inout float shown) {
    for (int i = 0; i < uBlowerCount && i < ${MOST_BLOWERS}; i++) {
        vec4 blower = uBlowers[i], work = uBlowerWork[i];
        float below = blower.y - at.y, high = max(0.0, at.y - work.x);
        // The further down, the closer to the place where its air arrives.
        vec2 way = at.xz - mix(blower.xz, uBlowerFeet[i], clamp(below / max(1.0, blower.y - work.x), 0.0, 1.0));
        float far = max(length(way), 1.0);
        if (far > work.z) {
            continue;
        }
        // Below the blades the column takes it along, near the ground it bends outwards. Few get through between the blades.
        float column = smoothstep(-0.1, 0.3, below / blower.w) * work.w;
        shown *= far < blower.w * 1.05 && chance.y > ${LET_THROUGH} ? 1.0 - column : 1.0;
        float out2 = column * exp(-high / (0.55 * blower.w)) * smoothstep(1.0, 0.45, far / work.z);
        at.xz += (way + vec2(-way.y, way.x) * 0.3) / far * (out2 * blower.w * (0.45 + 0.5 * chance.x));
        // What falls past the tips is thrown aside by the air around them.
        float edge = smoothstep(0.45, 0.0, abs(far / blower.w - 1.15)) * smoothstep(-0.5, 0.0, below / blower.w);
        at.xz += way / far * (edge * work.w * blower.w * 0.16);
    }
    for (int i = 0; i < uGapCount && i < ${MOST_GAPS}; i++) {
        vec4 gap = uGaps[i], work = uGapWork[i];
        vec3 way = at - gap.xyz;
        way.y *= ${FLATTER};
        float far = max(length(way), 1.0), behind = work.x - ago * ${PACE}.0 - far, wide = 70.0 + 0.24 * work.x;
        if (behind > 0.0) {
            // The front takes it along, faster than it can follow, and then there is no rain until new drops have come down from above.
            float left2 = 1.0 - smoothstep(0.35, 1.0, behind / wide + 0.3 * (chance.x - 0.5));
            float roof = gap.w * (1.15 - 1.3 * work.y) + (chance.z - 0.5) * 0.3 * gap.w;
            float back = work.y > 0.0 ? smoothstep(-0.05, 0.05, (max(way.y, 0.0) + 0.45 * length(way.xz) * work.y - roof) / gap.w) : 0.0;
            // In the front itself they stand close together.
            shown *= max(1.6 * left2, back);
            at += way / far * (left2 * min(behind, wide) * 0.8);
        }
    }
    if (uTwister.w > 0.0) {
        vec2 way = at.xz - uTwister.xy;
        float far = length(way), share = far / (uTwister.z * 1.5);
        if (share < 1.0) {
            // It turns around the funnel while it falls, faster and faster the closer it comes.
            float turn = -uTwister.w * min(9.0, 2600.0 * (1.0 - share) / max(far, 120.0)) * left * 1.6;
            at.xz = uTwister.xy + mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * way * (1.0 + 0.5 * left * (1.0 - share));
            shown *= smoothstep(0.04, 0.16, share);
        }
    }
    return at;
}`;
