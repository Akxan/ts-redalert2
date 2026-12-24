import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher, type IEvent } from '@/util/event';
import { AdaptiveQualityController, type FrameTiming } from './AdaptiveQualityController';
import { EffectsQuality, getCarefulProfile, getQualityProfile, type QualityProfile, type QualityTier } from './VisualQuality';
/** Another level because of what the machine can do, and not because of the player. */
export interface QualityStep {
    readonly from: QualityTier;
    readonly to: QualityTier;
}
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
    describe(): { tier: string; load: number; isAuto: boolean; isCapped: boolean; isCareful: boolean } {
        return {
            tier: EffectsQuality[this.profile.value.tier],
            load: this.load,
            isAuto: this.isAuto,
            isCapped: this.controller.isCapped,
            isCareful: this.isCareful,
        };
    }
    /** Animation loops call this when they start, so loading does not count as slow drawing. */
    restart(): void {
        this.controller.restart();
    }
    /** Fed once per drawn frame. Levels go up only while a match is played: an idle menu proves nothing. */
    recordFrame(timing: FrameTiming, playing: boolean): void {
        this.controller.addFrame(timing, playing);
        const from = this.profile.value.tier, to = this.controller.tier;
        if (to === from) {
            return;
        }
        this.deviceTier = this.controller.tier;
        this.deviceFailures = this.controller.failedTries;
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
        this.showTier();
    }
    private showTier(): void {
        const { tier } = this.controller;
        this.profile.value = this.isCareful ? getCarefulProfile(tier) : getQualityProfile(tier);
    }
    private createController(): AdaptiveQualityController {
        const { setting, deviceTier, carefulTier } = this;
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
