import type { VoiceOptions } from "@/engine/vfx/sound/VoicePool";
import type { SceneEvent, SceneEvents } from "../SceneEvents";
import { getDelay, getLoudness, getPan, getTone } from "./hearing";
import { SCENE_BOOK, type SceneSingle } from "./levels";
import type { SceneTools } from "./SceneTools";
/** Up to here something is recorded from close by, and from here on from far away. */
const NEAR = 0.3;
const FAR = 0.8;
/** `strength` from which a hit is that of a howitzer, and from which a wall comes down behind it. */
const BIG_HIT = 1.15;
const COLLAPSE = 1;
/** Rounds in the shortest burst that is recorded. */
const FIRST_BURST = 6;
const BURSTS = 10;
const RIFLE_BURSTS = 6;
/** Shells in each of the recordings. */
const FLAK_SHELLS = [6, 8, 11, 14];
/** A pass begins on one side and ends on the other. Seconds from there to there. */
const PASS_SECONDS = 3;
/** The guns of the viewer: seconds after the order at which each of them fires. */
const BATTERY = [0, 0.21, 0.37, 0.66];
/** Seconds between a flash of lightning and its thunder: at the ruins, at the horizon, and by how much that varies. */
const THUNDER_NEAR = 0.7;
const THUNDER_FAR = 2.6;
const THUNDER_SPREAD = 1.2;
const LOUD_FLASH = 0.7;
/** Near blows, which the ear only takes in full when it had some rest: one after another they get softer by so many dB, for so many seconds. */
const BLOWS: ReadonlySet<SceneSingle> = new Set<SceneSingle>(["howitzerNear", "tankGunNear", "blastNear", "burstNear", "wreckNear", "rocketSalvo"]);
const NUMBING = 3;
const MOST_NUMB = 6;
const RECOVERY = 6;
/** Seconds after a fire mission of the viewer in which big hits are heard in full: he is waiting for his own. */
const ATTENTION = 4;
interface Pending extends VoiceOptions {
    name: SceneSingle;
    column: number;
    loudness: number;
    seconds: number;
}
/** Turns what happens in the scene into the right recording for its distance, late and dull as far sounds are. */
export class Incidents {
    /** What happened and is not heard yet. */
    private pending: Pending[] = [];
    /** Blows that still ring in the ears. */
    private ringing = 0;
    private attention = 0;
    constructor(private tools: Pick<SceneTools, "voices" | "random" | "book">) { }
    hear(events: SceneEvents): void {
        for (let i = 0; i < events.length; i++) {
            this.react(events.at(i));
        }
    }
    update(seconds: number): void {
        this.ringing *= Math.exp(-seconds / RECOVERY);
        this.attention -= seconds;
        for (const entry of this.pending) {
            entry.seconds -= seconds;
            if (entry.seconds <= 0) {
                this.tools.voices.request(entry.name, entry.loudness, getPan(entry.column), entry);
            }
        }
        this.pending = this.pending.filter((entry) => entry.seconds > 0);
    }
    clear(): void {
        this.pending.length = 0;
    }
    private react(event: SceneEvent): void {
        const { random, voices } = this.tools;
        const { kind, column, distance, strength } = event;
        const isNear = distance < NEAR;
        const isFar = distance > FAR;
        switch (kind) {
            case "rifle":
                return isNear ? this.burst("rifle", event, clampTake(strength - 1, RIFLE_BURSTS)) : this.play("rifleFar", event);
            case "machineGun":
                return this.burst("machineGun", event, clampTake(strength - FIRST_BURST, BURSTS));
            case "chainGun":
                return strength > 1 ? this.burst("machineGun", event, 0, 1.1) : this.burst("rifle", event, 0, 0.85);
            case "flak":
                return this.burst("flakGun", event, FLAK_SHELLS.findIndex((shells, i) => shells >= strength || i === FLAK_SHELLS.length - 1));
            case "flakBurst":
                return this.play("flakBurst", event, random.range(0.6, 1.1));
            case "tankGun":
                return this.play(isNear ? "tankGunNear" : isFar ? "gunFar" : "tankGunMid", event, 0.6 + 0.4 * strength, { pitch: 1.24 - 0.24 * strength });
            case "howitzer":
                return this.play(isNear ? "howitzerNear" : "gunFar", event);
            case "farGun":
                return this.play("gunFar", event, random.range(0.6, 1.1) * strength);
            case "rocket":
                return this.play("rocket", event);
            case "salvo":
                return this.play("rocketSalvo", event);
            case "incoming":
                return distance > FAR ? undefined : this.play("incoming", event, 1, { pitch: random.range(0.95, 1.1) });
            case "blast":
                return this.explode(event, false);
            case "wreck":
                return this.explode(event, true);
            case "ricochet":
                return isNear ? this.play("ricochet", event) : undefined;
            case "debris":
                return this.play(strength > 0.6 ? "metalHeavy" : random.chance(0.5) ? "metalPlate" : "metalPipe", event, 0.5 + strength);
            case "coilCharge":
            case "coilStrike":
            case "beamCharge":
            case "beamStrike":
                return this.play(kind, event);
            case "lightning":
                return this.thunder(event);
            case "jet":
                return voices.request("jet", 1, getPan(column), { panTo: getPan(-column), panSeconds: PASS_SECONDS });
            case "gunshipFalls":
                return this.play("gunshipFalls", event);
            case "crows":
                return this.play("crowsFlee", event, 0.5 + 0.5 * strength);
            case "battery":
                this.attention = ATTENTION;
                return BATTERY.forEach((seconds, i) => this.later(seconds + random.next() * 0.08, "gunFar", column * (1 - i * 0.12), random.range(1, 1.5), { pitch: random.range(1, 1.15) }));
        }
    }
    /** Our own bursts are sorted by their rounds, those of the game are not. */
    private burst(name: SceneSingle, event: SceneEvent, take: number, pitch?: number): void {
        const isOurs = this.tools.book.singles[name] === SCENE_BOOK.singles[name];
        this.play(name, event, 1, { take: isOurs ? take : undefined, pitch });
    }
    private explode(event: SceneEvent, isWreck: boolean): void {
        const { random } = this.tools;
        const { column, distance, strength } = event;
        const loudness = Math.min(1.2, 0.5 + 0.45 * strength);
        if (distance < NEAR) {
            this.play(isWreck ? "wreckNear" : strength >= BIG_HIT ? "blastNear" : "burstNear", event, loudness);
            if (strength >= BIG_HIT) {
                // What was thrown up comes down again.
                this.later(random.range(0.9, 1.4), "gravelSpill", column, 0.8 * loudness, {});
            }
            return;
        }
        if (distance > FAR) {
            this.play("blastFar", event, loudness);
        }
        else {
            this.play(strength >= BIG_HIT ? "blastMid" : "burstMid", event, loudness);
        }
        if (strength >= COLLAPSE) {
            this.later(getDelay(distance) + random.range(0.4, 0.8), "rubble", column, loudness * getLoudness(distance), { tone: getTone(distance) });
        }
    }
    private thunder({ column, distance, strength }: SceneEvent): void {
        const { random } = this.tools;
        const isFar = distance > FAR;
        const name = isFar ? (random.chance(0.4) ? "thunderMid" : "thunderFar") : strength > LOUD_FLASH ? "thunderNear" : "thunderMid";
        const seconds = (isFar ? THUNDER_FAR : THUNDER_NEAR) + random.next() * THUNDER_SPREAD;
        this.later(seconds, name, column * 0.6, 0.5 + 0.5 * strength, {});
    }
    private play(name: SceneSingle, { column, distance }: SceneEvent, loudness: number = 1, options: VoiceOptions = {}): void {
        const isOrdered = name === "blastNear" && this.attention > 0;
        if (BLOWS.has(name) && !isOrdered) {
            const blow = loudness;
            loudness *= Math.pow(10, -Math.min(MOST_NUMB, NUMBING * this.ringing) / 20);
            this.ringing += blow;
        }
        this.later(getDelay(distance), name, column, loudness * getLoudness(distance), { tone: getTone(distance), ...options });
    }
    /** Takes up a voice only when it is time for it, but the recording is loaded by then. */
    private later(seconds: number, name: SceneSingle, column: number, loudness: number, options: VoiceOptions): void {
        this.tools.voices.prepare(name);
        this.pending.push({ seconds, name, column, loudness, ...options });
    }
}
function clampTake(take: number, count: number): number {
    return Math.max(0, Math.min(count - 1, Math.round(take)));
}
