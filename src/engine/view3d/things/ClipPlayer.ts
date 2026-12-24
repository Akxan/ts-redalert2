import type { Figure } from '../model/Figure';
import type { LoadedModel } from '../model/ModelLibrary';
import type { ClipDef } from '../model/ModelPack';
/** Seconds in which one movement passes over into the next one. */
const PASSING = 0.18;
const PASSING_FAST = 0.07;
/** What a body does that lacks a movement. */
const INSTEAD: Record<string, string> = {
    Guard: 'Ready', Idle1: 'Ready', Idle2: 'Ready', Cheer: 'Ready', Panic: 'Walk', Prone: 'Ready', Down: 'Ready', Up: 'Ready', Crawl: 'Walk',
    FireProne: 'FireUp', FireUp: 'Ready', Deploy: 'Ready', Deployed: 'Ready', DeployedIdle: 'Deployed', DeployedFire: 'FireUp', Undeploy: 'Ready',
    Paradrop: 'Ready', Hover: 'Ready', Fly: 'Hover', FireFly: 'Hover', Tumble: 'Hover', AirDeathStart: 'Tumble', AirDeathFalling: 'Tumble',
    AirDeathFinish: 'Die1', Swim: 'Walk', Tread: 'Swim', WetIdle1: 'Tread', WetIdle2: 'Tread', WetAttack: 'FireUp', WetDie1: 'Die1', WetDie2: 'WetDie1',
    Die1_2: 'Die1', Die1_3: 'Die1', Die2_2: 'Die2', Die2: 'Die1', Die3: 'Die1', Die4: 'Die1', Die5: 'Die1',
};
/** Blows and shots begin at once. */
const SUDDEN = /^(Fire|Wet(Attack|Die)|Die|Deployed(Fire))/;
/** Plays the movements of a body one after the other and lets them flow into each other. */
export class ClipPlayer {
    private model?: LoadedModel;
    private name = '';
    private clip?: ClipDef;
    /** Share of the clip that is done. Counts on when it repeats. */
    private done = 0;
    private driven?: number;
    private age = 0;
    private passing = 0;
    /** @param phase 0..1, so that not all of them breathe at the same time */
    constructor(private readonly phase: number) { }
    /** Has a movement that does not repeat come to its end? */
    get isOver(): boolean {
        return !!this.clip && !this.clip.loop && this.done >= 1 && this.age >= this.passing;
    }
    /** How far a movement that follows the way of the body is with its round, 0 to 1. */
    get stride(): number | undefined {
        return this.clip?.way ? this.done % 1 : undefined;
    }
    /** @param again Begins it from the start, even if it is the one that is playing */
    play(figure: Figure, name: string, again = false): void {
        const { model } = figure;
        if (model !== this.model && model.def.parts === this.model?.def.parts) {
            // Somebody has lost his helmet, that stops nobody.
            this.model = model;
        }
        if (model === this.model && name === this.name && !again) {
            return;
        }
        const clip = findClip(model, name);
        if (clip === this.clip && clip?.loop && model === this.model) {
            this.name = name;
            return;
        }
        if (model === this.model) {
            figure.pose.keep();
            this.passing = SUDDEN.test(name) ? PASSING_FAST : PASSING;
        }
        else {
            this.passing = 0;
        }
        this.model = model;
        this.name = name;
        this.clip = clip;
        this.done = clip?.loop && !clip.way ? this.phase : 0;
        this.age = 0;
    }
    /** Plays a movement that somebody else drives. @param share How far it has come, 0 to 1. Left out if it goes on by itself */
    drive(figure: Figure, name: string, share?: number): void {
        this.play(figure, name);
        this.driven = share;
    }
    /** @param way World units the body has moved, steps are as long as the way */
    step(dt: number, way: number): void {
        const { clip, driven } = this;
        this.age += dt;
        this.driven = undefined;
        if (driven !== undefined) {
            this.done = driven;
        }
        else if (clip) {
            this.done += clip.way ? way / clip.way : dt / clip.seconds;
        }
    }
    /** Puts the body into the pose of this moment. */
    apply({ pose }: Figure): void {
        const { clip } = this;
        if (clip) {
            const count = clip.frames.length;
            pose.playClip(clip, clip.loop ? this.done * count : Math.min(1, this.done) * (count - 1));
            if (this.age < this.passing) {
                const share = this.age / this.passing;
                pose.blend(share * share * (3 - 2 * share));
            }
        }
    }
}
function findClip(model: LoadedModel, name: string): ClipDef | undefined {
    for (let wanted: string | undefined = name, i = 0; wanted && i < 5; wanted = INSTEAD[wanted], i++) {
        const clip = model.clip(wanted);
        if (clip) {
            return clip;
        }
    }
    return model.clip('Ready') ?? model.clip('Fly') ?? model.clip('Swim');
}
