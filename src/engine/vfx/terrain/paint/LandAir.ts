import { Vector4 } from "three";
import { FRONT_SHADER } from "../../air/front";
import { getGroundShare, getOutflow, getWashEnd, OUTFLOW_SHADER, WAVE_LENGTH, WAVE_RATE } from "../../air/rotor";
/** The shader looks at this many rushes at most, the strongest ones close to the middle of the view. */
export const MOST_RUSHES = 8;
/** More of them are not even kept. */
const MOST_KEPT = 96;
/** Magnets at once, seconds until their pull has built up and until it has died down, and without a word from one after which it does. */
const MOST_MAGNETS = 2;
const BUILD_SECONDS = 0.5;
const CALM_SECONDS = 1.1;
const SILENCE = 0.12;
/** World units per second right there below a strong rotor: a storm, 32 m/s. Rushes of strength 1 are as fast. */
export const STORM = 1650;
/** It turns with the blades by this share of its way. */
const SWIRL = 0.25;
/** World units away from the middle of the view that make a rush count half. */
const FAR = 3000;
/** Blades of a usual helicopter, for who does not know their length. */
const USUAL_BLADES = 185;
/** Speed of the air in world units per second. */
export interface Flow {
    x: number;
    /** Upwards. */
    y: number;
    z: number;
}
/** A rotor that blows, or whatever else holds something up in the air. */
export interface Blower {
    x: number;
    /** Height of its blades, and of the ground below. */
    y: number;
    floor: number;
    z: number;
    /** Length of a blade in world units. */
    radius: number;
    /** 0 to 1, how hard it works. */
    power: number;
    /** World units per second at which the air has to go through the blades to hold the machine up, see `getDiscSpeed`. Usually that of a Black Hawk. */
    speed?: number;
}
/** What `AirField` knows about a rotor or an explosion. */
export interface RushSource {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly floor: number;
    readonly radius: number;
    readonly lagX: number;
    readonly lagZ: number;
    readonly reach: number;
    readonly column: number;
    readonly rush: number;
    readonly front: number;
    readonly speed: number;
    readonly strength: number;
    /** What its machine asks of it, 0 to 1. */
    readonly power: number;
    readonly pull: number;
    readonly key?: object;
}
/** Something that pulls, see `LandAir.pull`. */
interface Magnet {
    x: number;
    z: number;
    radius: number;
    strength: number;
    goal: number;
    /** Seconds since its last word. */
    silence: number;
}
interface Rush {
    source?: RushSource;
    isBlast: boolean;
    /** How much it counts from here. */
    rank: number;
}
/** What has moved the air, see `AirField`. */
interface Field {
    readonly hasWash: boolean;
    readonly time: number;
    wash(source: object, blower: Readonly<Blower>): void;
    sourcesAt(x: number, y: number, z: number, flow: Flow): boolean;
    forEachWash(visit: (wash: RushSource) => void): void;
}
/** Share of its force that arrives on the ground. @param height Of the rotor above it, @param radius Of its blades, both in world units */
export function getGroundForce(height: number, radius = USUAL_BLADES): number {
    return getGroundShare(height, radius);
}
/** World units on the ground up to which a rotor is felt. */
export function getWashReach(radius: number, _height = 0): number {
    return getWashEnd(radius);
}
/** Speed of the air on the ground, 1 = where it is strongest. The shader computes the same. @param share Of the reach */
export const getRing = getOutflow;
/**
 * The air over the ground as the shaders of land and water see it: what rotors press down and what runs away from there, and the rings
 * that explosions send out. `AirField` says in every frame which ones there are, and it also answers all questions about them.
 */
export class LandAir {
    /** Nobody draws it in the classic view. */
    isUsed = false;
    readonly uniforms = {
        /** Place on the ground, radius, strength 0..1. The ring of a blast has a negative strength, what pulls a negative radius. */
        uRushes: { value: Array.from({ length: MOST_RUSHES }, () => new Vector4()) },
        /** Where that comes from: the blades of a rotor or the middle of an explosion, and the height of the ground below. */
        uRushOrigins: { value: Array.from({ length: MOST_RUSHES }, () => new Vector4()) },
        /** Length of the blades or radius of the fireball, speed of the air on its way down, its speed along the ground or in the front, and how much longer a blast pulls back. */
        uRushForces: { value: Array.from({ length: MOST_RUSHES }, () => new Vector4()) },
        uRushCount: { value: 0 },
        /** Seconds, the clock of the gusts in a wash. */
        uRushTime: { value: 0 },
    };
    private readonly magnets = new Map<object, Magnet>();
    private readonly rushes: Rush[] = Array.from({ length: MOST_KEPT }, () => ({ isBlast: false, rank: 0 }));
    private count = 0;
    private field?: Field;
    connect(field: Field): void {
        this.field = field;
    }
    /** Whether any rotor blows. */
    get isBlowing(): boolean {
        return !!this.field?.hasWash;
    }
    /** The same as `airField.wash`. */
    wash(source: object, blower: Readonly<Blower>): void {
        this.field?.wash(source, blower);
    }
    /** A new frame: what blew in the last one is told again or gone. */
    begin(): void {
        this.count = 0;
    }
    /** Something that runs over the ground right now. */
    add(source: RushSource, isBlast: boolean): void {
        if (this.isUsed && this.count < MOST_KEPT) {
            const rush = this.rushes[this.count++];
            rush.source = source;
            rush.isBlast = isBlast;
        }
    }
    /** Something that pulls everything towards itself without moving the air, such as a magnet. Call it in every frame in which it does. */
    pull(source: object, x: number, z: number, radius: number, strength: number): void {
        let magnet = this.magnets.get(source);
        if (!magnet) {
            if (!this.isUsed) {
                return;
            }
            this.magnets.set(source, (magnet = { x, z, radius, strength: 0, goal: 0, silence: 0 }));
        }
        magnet.x = x;
        magnet.z = z;
        magnet.radius = radius;
        magnet.goal = strength;
        magnet.silence = 0;
    }
    /** Chooses what the shaders get to know. @param dt Seconds, @param x Middle of the view on the ground */
    update(dt: number, x: number, z: number): void {
        const { rushes, uniforms: { uRushes, uRushOrigins, uRushForces, uRushCount, uRushTime } } = this;
        const first = this.magnets.size ? this.tellMagnets(dt) : 0, room = MOST_RUSHES - first, count = Math.min(room, this.count);
        for (let i = 0; i < this.count; i++) {
            const rush = rushes[i], source = rush.source!;
            const strength = rush.isBlast ? source.strength : Math.min(1, Math.max(source.rush, 0.3 * source.column) / STORM);
            rush.rank = strength / (1 + (Math.hypot(source.x - x, source.z - z) / FAR) ** 2);
        }
        for (let i = 0; i < count; i++) {
            let best = i;
            for (let other = i + 1; this.count > room && other < this.count; other++) {
                best = rushes[other].rank > rushes[best].rank ? other : best;
            }
            const rush = rushes[best], source = rush.source!, place = first + i;
            rushes[best] = rushes[i];
            rushes[i] = rush;
            const { radius, strength, column, front, pull } = source;
            uRushOrigins.value[place].set(source.x, source.y, source.z, rush.isBlast ? source.y : source.floor);
            if (rush.isBlast) {
                uRushes.value[place].set(source.x, source.z, front, -strength);
                uRushForces.value[place].set(radius, 0, source.speed * strength, pull);
            }
            else {
                uRushes.value[place].set(source.x + source.lagX, source.z + source.lagZ, source.reach, Math.min(1, source.rush / STORM));
                uRushForces.value[place].set(radius, column, source.rush, 1);
            }
        }
        uRushCount.value = first + count;
        uRushTime.value = (this.field?.time ?? 0) % 256;
    }
    /** Adds what rotors, explosions, jets, trails and fires do at a place. @returns False where none of them is felt */
    blow(x: number, y: number, z: number, flow: Flow): boolean {
        return !!this.field?.sourcesAt(x, y, z, flow);
    }
    /** The same for something that only the wind along the ground moves. */
    blowAlong(x: number, y: number, z: number, wind: { x: number; z: number }): void {
        flow.x = flow.y = flow.z = 0;
        if (this.blow(x, y, z, flow)) {
            wind.x += flow.x;
            wind.z += flow.z;
        }
    }
    /** Calls back for every rotor whose wind reaches the ground. */
    forEach(visit: (x: number, z: number, reach: number, strength: number) => void): void {
        this.field?.forEachWash(({ x, z, lagX, lagZ, reach, rush }) => {
            if (rush > STORM * 0.01) {
                visit(x + lagX, z + lagZ, reach, Math.min(1, rush / STORM));
            }
        });
    }
    /** Calls back for every rotor that turns, with the share of its force that it has right now. */
    forEachBlower(visit: (blower: Readonly<Blower>, power: number, source: object) => void): void {
        this.field?.forEachWash((wash) => visit(wash, wash.strength, wash.key ?? wash));
    }
    clear(): void {
        this.magnets.clear();
        this.count = this.uniforms.uRushCount.value = 0;
    }
    /** Magnets take the first places, there is hardly ever more than one. @returns How many places */
    private tellMagnets(dt: number): number {
        const { magnets, uniforms: { uRushes, uRushOrigins, uRushForces } } = this;
        let count = 0;
        for (const [source, magnet] of magnets) {
            magnet.silence += dt;
            const goal = magnet.silence > SILENCE ? 0 : magnet.goal;
            magnet.strength += (goal - magnet.strength) * (1 - Math.exp(-dt / (goal > magnet.strength ? BUILD_SECONDS : CALM_SECONDS)));
            if (!goal && magnet.strength < 0.01) {
                magnets.delete(source);
            }
            else if (count < MOST_MAGNETS) {
                // Without a force of its own it is no wind for what floats in the air.
                uRushes.value[count].set(magnet.x, magnet.z, -magnet.radius, magnet.strength);
                uRushOrigins.value[count].set(magnet.x, 0, magnet.z, 0);
                uRushForces.value[count++].set(1, 0, 0, 1);
            }
        }
        return count;
    }
}
const flow: Flow = { x: 0, y: 0, z: 0 };
export const landAir = new LandAir();
/**
 * GLSL: `rushAt(p)`, the direction in which the air rushes over the ground there, as long as it is strong, 0..1. It sets
 * `rushWave`, -1..1: where a wave of it passes and where it lets go, `rushVeil`, 0..1: streams that carry something along,
 * and `rushRipple`, -1..1: the small waves that it drives over water. Expects `uNoise`.
 */
export const LAND_AIR = `
uniform vec4 uRushes[${MOST_RUSHES}];
uniform vec4 uRushForces[${MOST_RUSHES}];
uniform int uRushCount;
uniform float uRushTime;
float rushWave = 0.0;
float rushVeil = 0.0;
float rushRipple = 0.0;${OUTFLOW_SHADER}${FRONT_SHADER}
vec2 rushAt(vec2 p) {
    vec2 sum = vec2(0.0);
    rushWave = rushVeil = rushRipple = 0.0;
    for (int i = 0; i < uRushCount && i < ${MOST_RUSHES}; i++) {
        vec4 rush = uRushes[i];
        vec2 way = p - rush.xy;
        float far = length(way);
        vec2 outward = way / max(far, 1.0);
        if (rush.w < 0.0) {
            // The front of a blast throws everything outwards, behind it the air is sucked back a little.
            float push = frontPush(far, rush.z, uRushForces[i].w);
            sum -= outward * push * rush.w;
            if (push > 0.02) {
                // It tears a thin sheet of dust along, much further than it can throw up clouds.
                float torn = textureLod(uNoise, vec2(atan(way.y, way.x) * 0.95492966, far / 1100.0), 0.0).b;
                rushVeil = max(rushVeil, sqrt(-rush.w) * push * smoothstep(0.2, 0.75, torn + 0.45 * push - 0.1));
            }
            continue;
        }
        if (rush.z < 0.0) {
            // A magnet draws everything to itself, and waves run in to it.
            float near = max(0.0, 1.0 + far / rush.z), pull = rush.w * smoothstep(0.0, 0.35, near) * smoothstep(0.0, 60.0, far);
            float wave = sin(6.2831853 * (far / 210.0 + uRushTime * 3.25));
            rushWave += wave * pull;
            sum += (vec2(-outward.y, outward.x) * 0.55 - outward * (0.8 + 0.2 * wave)) * pull;
            continue;
        }
        if (far > rush.z) {
            continue;
        }
        // Streams side by side that bend with the blades and run outwards, some faster than others. The noise closes around the middle.
        float share = far / rush.z;
        float turn = atan(way.y, way.x) * 0.15915494 + far * 0.00012;
        vec4 broad = textureLod(uNoise, vec2(turn * 2.0, far / 5200.0 - uRushTime * 0.125), 0.0);
        vec4 fine = textureLod(uNoise, vec2(turn * 5.0 + 0.37, far / 2600.0 - uRushTime * 0.25), 0.0);
        // It comes down in the middle, is strongest just outside of the blades and fades out, further in one direction than in the other.
        float ragged = clamp(share * mix(1.0, 0.8 + 0.4 * broad.g, smoothstep(0.15, 0.4, share)), 0.0, 1.0);
        float strong = rush.w * outflowAt(ragged);
        // Rings run through them, torn by the streams: a short bright crest and a longer trough.
        float ring = 0.5 + 0.5 * sin(6.2831853 * (far / ${WAVE_LENGTH}.0 - uRushTime * ${WAVE_RATE} + broad.r * 2.6 + fine.r * 0.7));
        float wave = clamp(ring * ring * 1.3 - 0.45 + (fine.g - 0.5) * 1.1, -1.0, 1.0);
        rushWave += wave * strong;
        rushRipple += strong * sin(6.2831853 * (far / 47.0 - uRushTime * 4.0 + fine.g * 2.4)) * (0.5 + 0.5 * wave);
        rushVeil = max(rushVeil, strong * smoothstep(0.42, 0.78, fine.b * 0.6 + broad.b * 0.4 + 0.16 * wave));
        sum += (outward * (0.6 + 0.4 * wave) + vec2(-outward.y, outward.x) * (${SWIRL.toFixed(2)} - 0.16 * wave + (fine.a - 0.5) * 0.5)) * strong;
    }
    float most = length(sum);
    return most > 0.95 ? sum * (0.95 / most) : sum;
}`;
