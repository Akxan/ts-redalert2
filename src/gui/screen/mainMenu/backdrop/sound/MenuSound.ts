import type { OriginalSounds } from "@/engine/sound/OriginalSounds";
import { VfxRandom } from "@/engine/vfx/core/VfxRandom";
import { VERSION as MATCH_VERSION } from "@/engine/vfx/sound/recordings";
import { downloadFrom, SoundBank } from "@/engine/vfx/sound/SoundBank";
import { SoundDesk, type AudioOutput } from "@/engine/vfx/sound/SoundDesk";
import { VoicePool } from "@/engine/vfx/sound/VoicePool";
import { getVisualQuality } from "@/performance/quality/QualityManager";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { SceneListener } from "../BackdropPlayer";
import type { BattlefieldScene } from "../BattlefieldScene";
import { Carpet } from "./Carpet";
import { Engines } from "./Engines";
import { Incidents } from "./Incidents";
import { SCENE_BOOK, type SceneSingle } from "./levels";
import { Originals } from "./Originals";
import { VERSION } from "./recordings";
import { SceneOutput } from "./SceneOutput";
/** Everything that sounds at the same time, and what is kept free for single sounds. */
const MOST_VOICES = 14;
const LEAST_SINGLES = 5;
/** Only what covers another sound may cut it off. */
const DOMINANCE = 3;
/** Seconds in which the scene comes and goes with its page. */
const FADE = 1;
/** Megabytes of decoded sounds, for weak and for usual devices. */
const ROOM_WEAK = 32;
const ROOM = 96;
/** What will be heard within the first seconds. */
const LIKELY: readonly SceneSingle[] = ["machineGun", "rifle", "blastNear", "burstNear", "howitzerNear", "tankGunNear", "gunFar", "blastFar", "incoming", "rifleFar"];
function createBank(originals?: Originals): SoundBank {
    const [own, shared] = [downloadFrom("/res/sound/", VERSION), downloadFrom("/res/sound/", MATCH_VERSION)];
    return new SoundBank((file) => (originals?.has(file) ? originals.read(file) : (file.startsWith("menu/") ? own : shared)(file)));
}
/** @param sounds What the player has himself, undefined for nothing */
export function createMenuSound(audio: AudioOutput, sounds?: OriginalSounds): MenuSound {
    return new MenuSound(audio, sounds && new Originals(sounds));
}
/** The sounds of the battlefield behind the main menu. */
export class MenuSound implements SceneListener {
    private readonly output: SceneOutput;
    private readonly desk: SoundDesk;
    private readonly voices: VoicePool<SceneSingle>;
    private readonly incidents: Incidents;
    private readonly carpet: Carpet;
    private readonly engines: Engines;
    private isAudible = false;
    private isPrepared = false;
    private silencer = 0;
    constructor(audio: AudioOutput, originals?: Originals, bank: SoundBank = createBank(originals), random: VfxRandom = new VfxRandom()) {
        const book = originals?.book ?? SCENE_BOOK;
        this.output = new SceneOutput(audio);
        this.desk = new SoundDesk(this.output);
        this.voices = new VoicePool(this.desk, bank, random, book);
        this.voices.dominance = DOMINANCE;
        const tools = { desk: this.desk, bank, random, voices: this.voices, book };
        this.incidents = new Incidents(tools);
        this.carpet = new Carpet(tools);
        this.engines = new Engines(tools);
        bank.isMono = getVisualQuality().profile.value.tier <= EffectsQuality.Low;
        bank.room = (bank.isMono ? ROOM_WEAK : ROOM) * 1e6;
    }
    /** Fades in or out. Silence costs nothing: a second later nothing plays any more. */
    setAudible(isAudible: boolean): void {
        if (isAudible === this.isAudible) {
            return;
        }
        this.isAudible = isAudible;
        clearTimeout(this.silencer);
        this.output.fade(isAudible ? 1 : 0, FADE);
        if (!isAudible) {
            this.silencer = setTimeout(this.stop, FADE * 1000) as unknown as number;
        }
    }
    /** @param seconds Time since the last call */
    hear(scene: BattlefieldScene, seconds: number): void {
        const { desk, voices, incidents, carpet, engines } = this;
        desk.update(seconds, true);
        if (!desk.context || !this.isAudible) {
            return;
        }
        this.prepare();
        const survey = scene.survey();
        carpet.hear(scene.events);
        carpet.update(seconds, survey);
        engines.update(seconds, survey);
        incidents.hear(scene.events);
        incidents.update(seconds);
        voices.limit = Math.max(LEAST_SINGLES, MOST_VOICES - carpet.playing - engines.playing);
        voices.update(seconds);
    }
    dispose(): void {
        this.setAudible(false);
        setTimeout(() => {
            this.stop();
            this.desk.dispose();
            this.output.dispose();
        }, FADE * 1000);
    }
    private prepare(): void {
        if (!this.isPrepared) {
            this.isPrepared = true;
            LIKELY.forEach((name) => this.voices.prepare(name));
        }
    }
    private readonly stop = (): void => {
        this.incidents.clear();
        this.voices.stop();
        this.carpet.stop();
        this.engines.stop();
    };
}
