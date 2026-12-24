import { ChannelType } from '@/engine/sound/ChannelType';
import { currentPace } from '@/gui/screen/game/pace/MatchPace';
import { SoundKey } from '@/engine/sound/SoundKey';
import { OrderFeedbackType } from '@/game/order/OrderFeedbackType';
import { OrderType } from '@/game/order/OrderType';
/** Milliseconds between two answers of the same kind and between two cries of wounded units. */
const ANSWER_GAP = 250;
const CRY_GAP = 7000;
const voiceByFeedback = new Map<OrderFeedbackType, (rules: any) => string | undefined>([
    [OrderFeedbackType.Move, (rules) => rules.voiceMove],
    [OrderFeedbackType.Attack, (rules) => rules.voiceAttack],
    [OrderFeedbackType.SpecialAttack, (rules) => rules.voiceSpecialAttack || rules.voiceAttack],
    [OrderFeedbackType.Capture, (rules) => rules.voiceCapture || rules.voiceSpecialAttack || rules.voiceMove],
    [OrderFeedbackType.Enter, (rules) => rules.voiceEnter || rules.voiceMove],
]);
/** Commands from the keyboard and the command bar get a sound of their own instead of an answer. */
const soundByCommand = new Map([
    [OrderType.Stop, SoundKey.StopSound],
    [OrderType.Guard, SoundKey.GuardSound],
    [OrderType.Scatter, SoundKey.ScatterSound],
    [OrderType.DeploySelected, SoundKey.DeploySound],
]);
type AnswerKind = 'selection' | 'order';
/** What the units of the local player say. One speaks for the whole group, and a new answer cuts the last one. */
export class UnitVoices {
    private answer?: {
        stop(): void;
    };
    private lastKind?: AnswerKind;
    private lastTime = 0;
    private lastCryTime = 0;
    constructor(private sound: any, private worldSound: any, private player: any) { }
    answerSelection(units: any[]): void {
        const speakers = units.filter((unit) => unit.owner === this.player && unit.rules.voiceSelect);
        if (speakers.length) {
            const leader = speakers.reduce((a, b) => (b.rules.leadershipRating > a.rules.leadershipRating ? b : a));
            this.say(leader.rules.voiceSelect, 'selection');
        }
    }
    answerOrder(unit: any, orderType: OrderType, feedbackType: OrderFeedbackType): void {
        if (!unit) {
            return;
        }
        const commandSound = soundByCommand.get(orderType);
        if (commandSound !== undefined) {
            this.sound.play(commandSound, ChannelType.Ui);
        }
        else {
            this.say(voiceByFeedback.get(feedbackType)?.(unit.rules), 'order');
        }
    }
    /** Wounded units of the player call for help from where they are. */
    cry({ target, attacker, currentHealth }: any): void {
        const now = Date.now();
        if (target.owner === this.player && target.rules.voiceFeedback && currentHealth > 0 &&
            attacker?.player !== this.player && now - this.lastCryTime >= CRY_GAP &&
            this.worldSound.playEffect(target.rules.voiceFeedback, target, target.owner)) {
            this.lastCryTime = now;
        }
    }
    private say(sound: string | undefined, kind: AnswerKind): void {
        const now = Date.now();
        if (sound && (kind !== this.lastKind || now - this.lastTime >= ANSWER_GAP)) {
            this.answer?.stop();
            // Nothing is heard of the battlefield during a pause, but the units still listen.
            this.answer = this.sound.play(sound, currentPace.value?.isPaused ? ChannelType.Voice : ChannelType.Effect);
            this.lastKind = kind;
            this.lastTime = now;
        }
    }
}
