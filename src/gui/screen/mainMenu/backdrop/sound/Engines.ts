import { LoopPlayer } from "@/engine/vfx/sound/LoopPlayer";
import type { MachineKind, SceneMachine, SceneSurvey } from "../SceneSurvey";
import { getLoudness, getPan, getPresence } from "./hearing";
import type { SceneLoop } from "./levels";
import type { SceneTools } from "./SceneTools";
/** Seconds from silence to full loudness. */
const FADE = 0.8;
/** Machines quieter than this are left out. */
const LEAST = 0.2;
/** Another machine must be louder by this factor before the ears turn to it. */
const LOYALTY = 1.5;
/** Vehicles further back are heard less than distance alone explains: the near ones drown them. */
const DROWNED = 2;
/** Columns per second of a tank at its usual pace. */
const PACE = 0.05;
/** Slower than this share of it a tank stands. */
const STILL = 0.2;
/** Seconds between two squeals of a track. */
const SQUEAL_PAUSE = [3, 9] as const;
/** Pitch gained while something comes and lost while it leaves, for a plane that crosses the picture in two seconds. */
const DOPPLER = 0.05;
/** Time constant in seconds with which the ear follows from one plane to another. */
const TURN = 0.4;
const HEAVY_PITCH = 0.88;
const WHEELS = "truck";
type AirSound = Extract<SceneLoop, "gunship" | "propellers" | "airship">;
const AIR_SOUNDS: Partial<Record<MachineKind, AirSound>> = { gunship: "gunship", transport: "propellers", patrol: "propellers", airship: "airship" };
function getGroundPresence({ column, distance }: SceneMachine): number {
    return getPresence(column) * Math.pow(getLoudness(distance), DROWNED);
}
/** The place of one vehicle in the ears of the viewer: engine, tracks and squeals. */
class Cabin {
    /** The machine that is heard, undefined for nobody. */
    id?: number;
    private idles: LoopPlayer<SceneLoop>;
    private drives: LoopPlayer<SceneLoop>;
    private wheels: LoopPlayer<SceneLoop>;
    private nextSqueal: number;
    constructor(driving: SceneLoop, private tools: SceneTools) {
        const create = (name: SceneLoop) => new LoopPlayer<SceneLoop>(name, tools, tools.book);
        [this.idles, this.drives, this.wheels] = [create("tankIdles"), create(driving), create("truckDrives")];
        this.nextSqueal = tools.random.range(...SQUEAL_PAUSE);
    }
    get playing(): number {
        return Number(this.idles.isPlaying) + Number(this.drives.isPlaying) + Number(this.wheels.isPlaying);
    }
    /** @param machine What should be heard. A new one has to wait until the last one is silent. */
    follow(seconds: number, machine: SceneMachine | undefined): void {
        if (machine?.id !== this.id && !this.playing) {
            this.id = machine?.id;
        }
        const heard = machine && machine.id === this.id ? machine : undefined;
        const presence = heard ? getGroundPresence(heard) : 0;
        const pan = heard ? getPan(heard.column) : undefined;
        const pace = heard ? Math.min(1.2, Math.abs(heard.speed) / PACE) : 0;
        const pitch = (heard?.kind === "heavyTank" ? HEAVY_PITCH : 1) * (0.9 + 0.12 * pace);
        const isTruck = heard?.kind === WHEELS;
        const moves = pace > STILL;
        const effort = presence * (0.6 + 0.4 * Math.min(1, pace));
        this.wheels.update(seconds, isTruck ? effort : 0, FADE, pan, pitch);
        this.drives.update(seconds, !isTruck && moves ? effort : 0, FADE, pan, pitch);
        this.idles.update(seconds, isTruck || moves ? 0 : presence, FADE, pan, pitch);
        if (!isTruck && moves && (this.nextSqueal -= seconds) <= 0) {
            const { voices, random } = this.tools;
            this.nextSqueal = random.range(...SQUEAL_PAUSE);
            voices.request("trackSqueal", presence * random.range(0.6, 1), pan!, { pitch });
        }
    }
    stop(): void {
        [this.idles, this.drives, this.wheels].forEach((loop) => loop.stop());
        this.id = undefined;
    }
}
interface Choir {
    loop: LoopPlayer<SceneLoop>;
    presence: number;
    column: number;
    speed: number;
    pan: number;
}
/** Tanks and trucks that drive by, and planes that come, pass and leave. */
export class Engines {
    private cabins: readonly Cabin[];
    private choirs: Record<AirSound, Choir>;
    constructor(tools: SceneTools) {
        this.cabins = [new Cabin("tankDrives", tools), new Cabin("tankDrivesToo", tools)];
        const create = (name: AirSound): Choir => ({ loop: new LoopPlayer<SceneLoop>(name, tools, tools.book), presence: 0, column: 0, speed: 0, pan: 0 });
        this.choirs = { gunship: create("gunship"), propellers: create("propellers"), airship: create("airship") };
    }
    get playing(): number {
        return this.cabins.reduce((sum, { playing }) => sum + playing, 0) + Object.values(this.choirs).reduce((sum, { loop }) => sum + Number(loop.isPlaying), 0);
    }
    update(seconds: number, survey: SceneSurvey): void {
        this.cabins.forEach((cabin, i) => cabin.follow(seconds, this.choose(survey, cabin, this.cabins[1 - i])));
        this.listenToTheSky(seconds, survey);
    }
    stop(): void {
        this.cabins.forEach((cabin) => cabin.stop());
        Object.values(this.choirs).forEach(({ loop }) => loop.stop());
    }
    /** The loudest vehicle that the other cabin does not have. */
    private choose(survey: SceneSurvey, cabin: Cabin, other: Cabin): SceneMachine | undefined {
        let chosen: SceneMachine | undefined;
        let most = LEAST;
        for (let i = 0; i < survey.machineCount; i++) {
            const machine = survey.machineAt(i);
            if (machine.kind in AIR_SOUNDS || machine.id === other.id) {
                continue;
            }
            const presence = getGroundPresence(machine) * (machine.id === cabin.id ? LOYALTY : 1);
            if (presence > most) {
                most = presence;
                chosen = machine;
            }
        }
        return chosen;
    }
    /** Planes of a kind sound like one, that of the loudest of them. */
    private listenToTheSky(seconds: number, survey: SceneSurvey): void {
        const choirs = Object.values(this.choirs);
        choirs.forEach((choir) => choir.presence = 0);
        for (let i = 0; i < survey.machineCount; i++) {
            const { kind, column, distance, speed } = survey.machineAt(i);
            const name = AIR_SOUNDS[kind];
            const presence = (getPresence(column) * getLoudness(distance)) / (1 + column * column);
            if (name && presence > this.choirs[name].presence) {
                Object.assign(this.choirs[name], { presence, column, speed });
            }
        }
        for (const choir of choirs) {
            const { loop, presence, column, speed } = choir;
            choir.pan += (getPan(column) - choir.pan) * (loop.isPlaying ? 1 - Math.exp(-seconds / TURN) : 1);
            const leaving = Math.max(-1, Math.min(1, speed * column));
            loop.update(seconds, presence, FADE, choir.pan, 1 - DOPPLER * leaving);
        }
    }
}
