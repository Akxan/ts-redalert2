import { LoopPlayer } from "@/engine/vfx/sound/LoopPlayer";
import type { SceneEvents } from "../SceneEvents";
import type { SceneSurvey } from "../SceneSurvey";
import { getPan } from "./hearing";
import type { SceneLoop } from "./levels";
import type { SceneTools } from "./SceneTools";
/** Seconds from silence to full loudness. */
const FADE = 2.5;
/** What is softer than this share of its usual loudness is drowned by the rest and only takes up a voice. */
const LEAST = 0.18;
/** Wind of the scene in pixels per second: a breeze, a wind that is heard, a storm. */
const BREEZE = 5;
const WINDY = 16;
const STORM = 34;
/** Crickets fall silent after a blow and come back when it was calm for so many seconds. */
const SHOCK_SECONDS = 7;
const SHOCKING = 1;
const DARK = 0.6;
/** Seconds between two gusts and between two calls of a crow. */
const GUST_PAUSE = [7, 18] as const;
const CALL_PAUSE = [5, 16] as const;
type Name = Extract<SceneLoop,
    "front" | "searchlight" | "rainSoft" | "rainSteady" | "rainStorm" | "rainRoof" | "windSoft" | "windStrong" | "windSnow" | "sandStorm" | "river" | "crickets" | "fireSmall" | "fireBig">;
const NAMES: readonly Name[] = [
    "front", "searchlight", "rainSoft", "rainSteady", "rainStorm", "rainRoof", "windSoft", "windStrong", "windSnow", "sandStorm", "river", "crickets", "fireSmall", "fireBig",
];
/** What is there all the time: the rumble of the far front, weather, water, fires and animals. */
export class Carpet {
    private loops: Record<Name, LoopPlayer<SceneLoop>>;
    private wanted = Object.fromEntries(NAMES.map((name) => [name, 0])) as Record<Name, number>;
    private calm = SHOCK_SECONDS;
    private nextGust: number;
    private nextCall: number;
    constructor(private tools: SceneTools) {
        this.loops = Object.fromEntries(NAMES.map((name) => [name, new LoopPlayer<SceneLoop>(name, tools, tools.book)])) as Record<Name, LoopPlayer<SceneLoop>>;
        this.nextGust = tools.random.range(...GUST_PAUSE);
        this.nextCall = tools.random.range(...CALL_PAUSE);
    }
    get playing(): number {
        return NAMES.reduce((sum, name) => sum + Number(this.loops[name].isPlaying), 0);
    }
    hear(events: SceneEvents): void {
        for (let i = 0; i < events.length; i++) {
            const { kind, distance, strength } = events.at(i);
            if (kind === "wreck" || (kind === "blast" && strength > SHOCKING && distance < 1)) {
                this.calm = 0;
            }
        }
    }
    update(seconds: number, survey: SceneSurvey): void {
        this.calm += seconds;
        this.listen(survey);
        for (const name of NAMES) {
            const pan = name === "fireBig" ? survey.fireNearColumn : name === "fireSmall" ? survey.fireFarColumn : 0;
            this.loops[name].update(seconds, this.wanted[name] < LEAST ? 0 : this.wanted[name], FADE, getPan(pan));
        }
        this.callOut(seconds, survey);
    }
    stop(): void {
        NAMES.forEach((name) => this.loops[name].stop());
    }
    private listen({ rain, snowfall, dust, storm, wind, darkness, river, searchlights, fireNear, fireFar }: SceneSurvey): void {
        const { wanted } = this;
        const speed = Math.abs(wind);
        const strong = ramp(speed, WINDY, STORM) * (1 - dust);
        wanted.front = 1 - 0.5 * storm;
        wanted.searchlight = searchlights;
        // One rain gives way to the next, and together they stay equally loud.
        const steady = ramp(rain, 0.3, 0.65);
        const pouring = ramp(rain, 0.75, 1);
        wanted.rainSoft = ramp(rain, 0, 0.2) * Math.cos((steady * Math.PI) / 2);
        wanted.rainSteady = Math.sin((steady * Math.PI) / 2) * Math.cos((pouring * Math.PI) / 2);
        wanted.rainStorm = Math.sin((pouring * Math.PI) / 2);
        wanted.rainRoof = rain;
        wanted.windSoft = ramp(speed, 0, BREEZE + 4) * (1 - strong) * (1 - snowfall) * (1 - dust);
        wanted.windStrong = strong;
        wanted.windSnow = snowfall;
        wanted.sandStorm = dust;
        wanted.river = river ? 1 - rain : 0;
        const isCalm = darkness > DARK && speed < WINDY && rain + snowfall + dust < 0.05;
        wanted.crickets = isCalm ? ramp(this.calm, SHOCK_SECONDS, 2 * SHOCK_SECONDS) : 0;
        // Many fires are not much louder than some, and rain drowns them.
        wanted.fireBig = 1.3 * (1 - Math.exp(-fireNear)) * (1 - 0.5 * rain);
        wanted.fireSmall = 0.8 * (1 - Math.exp(-0.5 * fireFar)) * (1 - rain);
    }
    private callOut(seconds: number, { wind, storm, dust, crows, crowColumn }: SceneSurvey): void {
        const { voices, random } = this.tools;
        const speed = Math.abs(wind);
        if ((this.nextGust -= seconds) <= 0) {
            this.nextGust = random.range(...GUST_PAUSE) / (1 + storm + dust);
            if (speed > 2 * BREEZE) {
                const side = random.sign() * 0.5;
                // They go with the wind.
                voices.request(speed > WINDY ? "gustStrong" : "gustSoft", random.range(0.6, 1), -Math.sign(wind) * Math.abs(side), { panTo: Math.sign(wind) * Math.abs(side) });
            }
        }
        if ((this.nextCall -= seconds) <= 0) {
            this.nextCall = random.range(...CALL_PAUSE);
            if (crows > 0) {
                voices.request("crow", random.range(0.6, 1), getPan(crowColumn + random.spread(0.2)));
            }
        }
    }
}
/** 0 below `from`, 1 above `to`, smooth in between. */
function ramp(value: number, from: number, to: number): number {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
}
