import { AnimationState } from "@/engine/Animation";
import type { Look, PictureFile, ShownPicture } from "./SoldierArt";
/** The parts of an animation of the match that are read. All of it may be missing. */
interface ShownAnimation {
    name?: string;
    palette?: { getColorAsHex(index: number): number };
    objectArt?: { paletteType?: unknown; customPaletteName?: string };
    animationRunner?: { getCurrentFrame(): number };
    getShpFile?(): PictureFile | undefined;
    getAnimProps?(): { start: number; end: number; loopStart?: number } | undefined;
}
/** The same for a soldier as the match draws it. */
export interface ShownSoldier {
    /** Tells the match not to show this death. */
    isDeathTaken?: boolean;
    renderableManager?: unknown;
    deathAnimSequencePlaying?: boolean;
    deathAnimRenderable?: ShownAnimation;
    deadBodyAnimRenderable?: ShownAnimation;
    paradropAnim?: ShownAnimation;
    currentSequenceParams?: { startFrame: number; frameCount: number };
    animRunner?: { animation?: { getState(): AnimationState; getCurrentFrame(): number } };
}
/** An image with less than this share of the pixels of the largest one shows a body that rots away. */
const COMPLETE = 0.85;
const MAX_FRAMES = 60;
const completeFrames = new WeakMap<PictureFile, number>();
/** Watches how the match shows a death, to go on exactly where it ends. It only looks. */
export class DeathAnimation {
    /** @param leavesBody The match lays one of its general corpses afterwards */
    constructor(private soldier: ShownSoldier, private look: Look, private leavesBody: boolean) { }
    /** Whether the match still draws something there. It forgets its manager when it is done, but waits for ever for a missing image. */
    readonly isRunning = (): boolean => {
        const { renderableManager, deadBodyAnimRenderable: body } = this.soldier;
        return !!renderableManager && (!body || !!body.getShpFile?.());
    };
    /** The image that stays, as soon as a copy of it can lie below without being seen. */
    findLastPicture(): ShownPicture | undefined {
        const { deadBodyAnimRenderable: body, deathAnimRenderable, deathAnimSequencePlaying } = this.soldier;
        if (body) {
            return findBody(body);
        }
        const isLastPart = deathAnimSequencePlaying && !deathAnimRenderable && !this.leavesBody;
        return isLastPart ? this.findEndOfSequence() : undefined;
    }
    private findEndOfSequence(): ShownPicture | undefined {
        const { animRunner, currentSequenceParams: sequence } = this.soldier;
        const { file, colors, name } = this.look;
        const animation = animRunner?.animation;
        if (!animation || !sequence || !file || !colors) {
            return undefined;
        }
        const last = sequence.frameCount - 1;
        const isAtEnd = animation.getState() === AnimationState.STOPPED || animation.getCurrentFrame() >= last;
        return isAtEnd ? { name, file, frame: sequence.startFrame + last, colors } : undefined;
    }
}
/** The open parachute above a soldier in the colours of its owner. */
export function findChute({ paradropAnim: chute }: ShownSoldier, owner: number): ShownPicture | undefined {
    const file = chute?.getShpFile?.();
    return chute && file && toPicture(chute, file, chute.getAnimProps?.()?.loopStart ?? 0, owner);
}
function findBody(body: ShownAnimation): ShownPicture | undefined {
    const file = body.getShpFile?.();
    const props = body.getAnimProps?.();
    if (!file || !props) {
        return undefined;
    }
    const frame = findCompleteFrame(file, props.start, props.end);
    return (body.animationRunner?.getCurrentFrame() ?? 0) < frame ? undefined : toPicture(body, file, frame);
}
function toPicture({ name = "picture", palette, objectArt }: ShownAnimation, file: PictureFile, frame: number,
    owner?: number): ShownPicture | undefined {
    const colors = `${objectArt?.paletteType}:${objectArt?.customPaletteName ?? ""}`;
    return palette && { name, file, frame, colors: { name: colors, owner, create: () => palette } };
}
/** Last frame before the body starts to disappear. */
function findCompleteFrame(file: PictureFile, start: number, end: number): number {
    let result = completeFrames.get(file);
    if (result === undefined) {
        const last = Math.min(end, file.numImages - 1, start + MAX_FRAMES);
        const sizes: number[] = [];
        for (let frame = start; frame <= last; frame++) {
            sizes.push(file.getImage(frame).imageData.reduce((sum: number, color) => sum + (color ? 1 : 0), 0));
        }
        const enough = Math.max(...sizes) * COMPLETE;
        result = start;
        sizes.forEach((size, i) => {
            if (size >= enough) {
                result = start + i;
            }
        });
        completeFrames.set(file, result);
    }
    return result;
}
