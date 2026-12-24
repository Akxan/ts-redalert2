import { ChannelType } from "@/engine/sound/ChannelType";
import { SoundKey } from "@/engine/sound/SoundKey";
import { GameStatus } from "@/game/Game";
import { controlLessons, Lesson } from "@/gui/screen/game/ControlLessons";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { AwayWatch } from "./AwayWatch";
import { currentPace, MatchPace, PauseReason } from "./MatchPace";
interface PaceParts {
    game: any;
    turns: any;
    worldInteraction: {
        registerKeyCommand(type: KeyCommandType, command: () => void): any;
    };
    renderer: {
        onFrame: {
            subscribe(listener: () => void): void;
            unsubscribe(listener: () => void): void;
        };
    };
    mixer: {
        setMuted(channel: ChannelType, isMuted: boolean): void;
    };
    sound: {
        play(key: SoundKey, channel: ChannelType): unknown;
    };
}
/** Sounds of the battlefield. The answers of the units come through another channel during a pause. */
const WORLD_CHANNELS = [ChannelType.Effect, ChannelType.Ambient];
const paceKeys = [KeyCommandType.TogglePause, KeyCommandType.SlowDown, KeyCommandType.SpeedUp] as const;
/** Lets the player decide about the pace of a match without other people, and holds it while nobody looks. */
export class PaceControl {
    readonly pace: MatchPace;
    private readonly awayWatch: AwayWatch;
    constructor(private readonly parts: PaceParts, page: Window = window) {
        const pace = this.pace = new MatchPace(parts.game, parts.turns);
        this.awayWatch = new AwayWatch(page, {
            onLeave: () => pace.setPaused(PauseReason.Away, true),
            onReturn: () => pace.setPaused(PauseReason.Away, false),
        }, () => !pace.isPausedBy(PauseReason.Menu) && parts.game.status !== GameStatus.Ended);
    }
    init(): void {
        const { pace, parts: { worldInteraction, renderer } } = this;
        currentPace.value = pace;
        pace.onPause.subscribe(this.setSilent);
        renderer.onFrame.subscribe(this.handleFrame);
        const commands = [() => this.togglePause(), () => this.changeSpeed(-1), () => this.changeSpeed(1)];
        paceKeys.forEach((type, i) => worldInteraction.registerKeyCommand(type, commands[i]));
        // The match begins right after this. Whoever has gone to another tab while it was loading finds it waiting.
        this.awayWatch.init();
    }
    dispose(): void {
        const { pace, parts: { renderer } } = this;
        this.awayWatch.dispose();
        renderer.onFrame.unsubscribe(this.handleFrame);
        pace.onPause.unsubscribe(this.setSilent);
        pace.dispose();
        this.setSilent(false);
        if (currentPace.value === pace) {
            currentPace.value = undefined;
        }
    }
    private readonly handleFrame = (): void => this.pace.update();
    private readonly setSilent = (isSilent: boolean): void => WORLD_CHANNELS.forEach((channel) => this.parts.mixer.setMuted(channel, isSilent));
    private togglePause(): void {
        this.pace.setPaused(PauseReason.Key, !this.pace.isPausedBy(PauseReason.Key));
        this.parts.sound.play(SoundKey.GenericClick, ChannelType.Ui);
        controlLessons.learn(Lesson.Pause);
    }
    private changeSpeed(by: number): void {
        this.parts.sound.play(this.pace.changeStep(by) ? SoundKey.GenericClick : SoundKey.ScoldSound, ChannelType.Ui);
        controlLessons.learn(Lesson.Speed);
    }
}
/** Nobody can stop the clock of the others. */
export function refusePaceKeys(worldInteraction: PaceParts["worldInteraction"], refuse: () => void): void {
    paceKeys.forEach((type) => worldInteraction.registerKeyCommand(type, refuse));
}
