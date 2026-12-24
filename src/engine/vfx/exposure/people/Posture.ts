import { SequenceType } from "@/game/art/SequenceType";
/** Pictures per second of lying down and getting up. */
const FRAMES_PER_SECOND = 14;
interface Sequence {
    startFrame: number;
    frameCount: number;
    facingMult: number;
}
/** Shows somebody on the ground with the pictures the game has for it. */
export class Posture {
    private isDown = false;
    private clock = 0;
    /** @param drawn Entity of a soldier in the scene */
    constructor(private readonly drawn: any) { }
    /** Whether anything but the picture of the match is shown. */
    get isActive(): boolean {
        return this.isDown || this.clock > 0;
    }
    get canLie(): boolean {
        const { sequences } = this;
        return !!sequences?.has(SequenceType.Down) && sequences.has(SequenceType.Prone) && sequences.has(SequenceType.Up);
    }
    /** @param lie Whether he should be on the ground */
    step(dt: number, lie: boolean): void {
        if (lie !== this.isDown) {
            this.isDown = lie;
            this.clock = this.getSeconds(lie ? SequenceType.Down : SequenceType.Up);
        }
        else {
            this.clock = Math.max(0, this.clock - dt);
        }
        this.drawn.poseFrame = this.findFrame();
    }
    /** Shows the picture of the match again. */
    release(): void {
        this.isDown = false;
        this.clock = 0;
        this.drawn.poseFrame = undefined;
    }
    private get sequences(): ReadonlyMap<SequenceType, Sequence> | undefined {
        return this.drawn.objectArt?.sequences;
    }
    private getSeconds(type: SequenceType): number {
        return (this.sequences?.get(type)?.frameCount ?? 0) / FRAMES_PER_SECOND;
    }
    private findFrame(): number | undefined {
        const { drawn, clock, isDown } = this;
        const sequence = this.sequences?.get(clock === 0 ? SequenceType.Prone : isDown ? SequenceType.Down : SequenceType.Up);
        if (!sequence || !this.isActive) {
            return undefined;
        }
        const passed = clock === 0 ? 0 : Math.floor(sequence.frameCount - clock * FRAMES_PER_SECOND);
        const facing = drawn.computeFacingNumber(drawn.computedDirection ?? 0);
        return sequence.startFrame + sequence.facingMult * facing + Math.min(sequence.frameCount - 1, Math.max(0, passed));
    }
}
