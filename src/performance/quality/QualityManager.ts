import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher, type IEvent } from '@/util/event';
import { AdaptiveQualityController, USUAL_GOAL, type FrameTiming, type PictureRoom } from './AdaptiveQualityController';
import { EffectsQuality, FrameLimit, getCarefulProfile, getQualityProfile, type QualityProfile, type QualityTier } from './VisualQuality';
/** Another level because of what the machine can do, and not because of the player. */
export interface QualityStep {
    readonly from: QualityTier;
    readonly to: QualityTier;
}
/** What the player says about the number of pictures. */
export interface PaceSettings {
    readonly frameLimit: BoxedVar<FrameLimit>;
    readonly performanceFirst: BoxedVar<boolean>;
}
/** Milliseconds between two pictures at 120 a second. More of them are not worth the heat. */
const FAST_GOAL = 1000 / 120;
const LIMITS: Record<FrameLimit, number> = {
    [FrameLimit.Auto]: FAST_GOAL, [FrameLimit.Fps30]: 1000 / 30, [FrameLimit.Fps60]: USUAL_GOAL, [FrameLimit.Fps120]: FAST_GOAL, [FrameLimit.None]: 0,
};
/** Where frames come first no picture is richer than this. */
const HIGHEST_SWIFT_TIER = EffectsQuality.Medium;
/**
 * Single source of truth for how much visual work the device can take.
 * `profile` changes rarely (setting changed, device too slow); `load` moves smoothly and scales spawn counts.
 */
export class QualityManager {
    readonly profile: BoxedVar<QualityProfile>;
    private controller: AdaptiveQualityController;
    private setting: EffectsQuality = EffectsQuality.Auto;
    private boundSetting?: BoxedVar<EffectsQuality>;
    /** How often this machine was too slow for the level above the device level. */
    private deviceFailures = 0;
    /** The highest level that Auto may use since the graphics card has given up. */
    private carefulTier?: QualityTier;
    private pace?: PaceSettings;
    /** Milliseconds between two pictures of the screen, as far as anybody knows. */
    private screenGap = USUAL_GOAL;
    /** The next level, for which the graphics card is still getting ready. */
    private pending?: QualityProfile;
    /**
     * Whoever draws has the graphics card get ready for another level, while the last one is still shown.
     * @returns when that is done, undefined if nobody has to wait for it. `show` and `hide` put the new level on and off for a moment
     */
    prepare?: (show: () => void, hide: () => void) => Promise<void> | undefined;
    private readonly steps = new EventDispatcher<QualityManager, QualityStep>();
    constructor(private deviceTier: QualityTier = EffectsQuality.High) {
        this.profile = new BoxedVar(getQualityProfile(deviceTier));
        this.controller = this.createController();
    }
    /** 0.35..1. Multiply the number of things you are about to spawn by this. */
    get load(): number {
        return this.controller.load;
    }
    get onStep(): IEvent<QualityManager, QualityStep> {
        return this.steps.asEvent();
    }
    /** Frames count more than anything else: one level less than this machine could show, and as many pictures as the screen can. */
    get isSwift(): boolean {
        return !!this.pace?.performanceFirst.value;
    }
    /** Milliseconds between two pictures of a match, 0 for as many as the screen shows. */
    get frameGoal(): number {
        return this.controller.isHalved ? 2 * USUAL_GOAL : LIMITS[this.pace?.frameLimit.value ?? FrameLimit.Auto];
    }
    /** Milliseconds that a picture of the match may take. A limit that saves power does not leave more time for finer pictures. */
    get frameBudget(): number {
        return this.controller.isHalved ? 2 * USUAL_GOAL : Math.min(USUAL_GOAL, this.frameGoal || USUAL_GOAL);
    }
    /** False while the player has pinned a level; only `load` adapts then. */
    get isAuto(): boolean {
        return this.setting === EffectsQuality.Auto;
    }
    /** True since the graphics card has given up, until the player chooses a level. */
    get isCareful(): boolean {
        return this.carefulTier !== undefined;
    }
    /** Tries of the next level that failed in Auto. */
    get failedTries(): number {
        return this.controller.failedTries;
    }
    setDeviceTier(tier: QualityTier, failedTries = 0): void {
        this.deviceTier = tier;
        this.deviceFailures = failedTries;
        this.applySetting();
    }
    bind(setting: BoxedVar<EffectsQuality>): void {
        this.boundSetting?.onChange.unsubscribe(this.handleSettingChange);
        this.boundSetting = setting;
        setting.onChange.subscribe(this.handleSettingChange);
        this.setting = setting.value;
        this.applySetting();
    }
    bindPace(pace: PaceSettings): void {
        this.releasePace();
        this.pace = pace;
        pace.frameLimit.onChange.subscribe(this.aim);
        pace.performanceFirst.onChange.subscribe(this.handleSwiftChange);
        this.applySetting();
    }
    private releasePace(): void {
        this.pace?.frameLimit.onChange.unsubscribe(this.aim);
        this.pace?.performanceFirst.onChange.unsubscribe(this.handleSwiftChange);
    }
    /** What the drawing of the battlefield says about itself, undefined where nothing is drawn that could give way. */
    setRoom(room: PictureRoom | undefined): void {
        this.controller.room = room;
    }
    /** @param gap Milliseconds between two pictures of the screen */
    setScreenGap(gap: number): void {
        if (Math.abs(gap - this.screenGap) > 0.1 * this.screenGap) {
            this.screenGap = gap;
            this.aim();
        }
    }
    private readonly aim = (): void => {
        const limit = this.pace?.frameLimit.value ?? FrameLimit.Auto, wanted = LIMITS[limit];
        // A level falls for the sake of 60 pictures a second. Only who wants frames above all gives up more for the 120 of his screen.
        const goal = Math.max(wanted, this.isSwift ? Math.max(FAST_GOAL, this.screenGap) : USUAL_GOAL);
        this.controller.aim(goal, limit !== FrameLimit.None && goal < 2 * USUAL_GOAL - 1);
    };
    private readonly handleSwiftChange = (): void => this.applySetting();
    /**
     * The graphics card has given up: from now on it gets one level less to do than now. That holds until the player
     * chooses a level again, and is not remembered for the next start of the page.
     */
    beCareful(): void {
        const tier = this.carefulTier = Math.max(EffectsQuality.Minimal, this.profile.value.tier - 1) as QualityTier;
        if (!this.isAuto) {
            this.setting = tier;
            if (this.boundSetting) {
                // The options show what there is to see.
                this.boundSetting.value = tier;
            }
        }
        this.applySetting();
        this.restart();
    }
    /** Plain values for the debug console and for measurements. */
    describe(): { tier: string; load: number; isAuto: boolean; isCapped: boolean; isCareful: boolean; isSwift: boolean; isHalved: boolean } {
        return {
            tier: EffectsQuality[this.profile.value.tier],
            load: this.load,
            isAuto: this.isAuto,
            isCapped: this.controller.isCapped,
            isCareful: this.isCareful,
            isSwift: this.isSwift,
            isHalved: this.controller.isHalved,
        };
    }
    /** Animation loops call this when they start, so loading does not count as slow drawing. */
    restart(): void {
        this.controller.restart();
    }
    /** Fed once per drawn frame. Levels go up only while a match is played: an idle menu proves nothing. */
    recordFrame(timing: FrameTiming, playing: boolean): void {
        // What is measured now says nothing about the level that comes.
        if (this.pending) {
            return;
        }
        this.controller.addFrame(timing, playing);
        const from = this.profile.value.tier, to = this.controller.tier;
        if (to === from) {
            return;
        }
        // The level below the one of the machine says nothing about the machine.
        if (!this.isSwift) {
            this.deviceTier = this.controller.tier;
            this.deviceFailures = this.controller.failedTries;
        }
        try {
            this.showTier();
        }
        catch (error) {
            // A listener that cannot switch must not end the match.
            console.error('Failed to apply the new quality level', error);
        }
        this.steps.dispatch(this, { from, to });
    }
    private readonly handleSettingChange = (value: EffectsQuality): void => {
        // Otherwise it is the change of `beCareful`.
        if (value !== this.setting) {
            this.setting = value;
            this.carefulTier = undefined;
            this.applySetting();
        }
    };
    private applySetting(): void {
        this.controller = this.createController();
        this.aim();
        this.showTier();
    }
    private showTier(): void {
        const { controller: { tier }, isCareful, profile } = this, last = profile.value, next = isCareful ? getCarefulProfile(tier) : getQualityProfile(tier);
        this.pending = undefined;
        let ready: Promise<void> | undefined;
        try {
            ready = next === last || isCareful ? undefined : this.prepare?.(() => (profile.value = next), () => (profile.value = last));
        }
        catch (error) {
            console.error('The graphics card could not get ready for the new quality level', error);
        }
        if (!ready) {
            profile.value = next;
            return;
        }
        this.pending = next;
        void ready.then(() => {
            if (this.pending === next) {
                this.pending = undefined;
                profile.value = next;
                this.controller.begin();
            }
        });
    }
    private createController(): AdaptiveQualityController {
        const { setting, deviceTier, carefulTier } = this;
        if (this.isSwift) {
            const highest = Math.min(HIGHEST_SWIFT_TIER, Math.max(EffectsQuality.Minimal, Math.min(setting || deviceTier, carefulTier ?? deviceTier) - 1)) as QualityTier;
            return new AdaptiveQualityController(highest, true, 0, highest);
        }
        if (setting !== EffectsQuality.Auto) {
            return new AdaptiveQualityController(setting, false);
        }
        return carefulTier === undefined
            ? new AdaptiveQualityController(deviceTier, true, this.deviceFailures)
            : new AdaptiveQualityController(Math.min(deviceTier, carefulTier) as QualityTier, true, this.deviceFailures, carefulTier);
    }
}
let instance: QualityManager | undefined;
export function getVisualQuality(): QualityManager {
    return (instance ??= new QualityManager());
}
