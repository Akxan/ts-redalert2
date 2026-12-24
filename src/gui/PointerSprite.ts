import { UiObject } from "./UiObject";
import { ImageUtils } from "../engine/gfx/ImageUtils";
import { onCanvasEmptied } from "../engine/gfx/recovery/onCanvasEmptied";
import { reportFailure } from "../engine/gfx/pixel/reportFailure";
import { HtmlContainer } from "./HtmlContainer";
import * as THREE from "three";
interface Size {
    width: number;
    height: number;
}
interface FrameListener {
    update(now: number): void;
}
export class PointerSprite extends UiObject {
    private images: HTMLCanvasElement;
    private size: Size;
    private frameCount: number;
    private currentFrame: number = 0;
    private animationRunner?: any;
    private targetContext?: CanvasRenderingContext2D;
    private frameListener?: FrameListener;
    static readonly HTML_ZINDEX = 100;
    static fromShpFile(shpFile: any, palette: any): PointerSprite {
        const createImages = (): HTMLCanvasElement => ImageUtils.convertShpToCanvas(shpFile, palette);
        const images = createImages();
        onCanvasEmptied(images, () => images.getContext("2d")!.drawImage(createImages(), 0, 0));
        return new PointerSprite(images, { width: shpFile.width, height: shpFile.height }, shpFile.numImages);
    }
    constructor(images: HTMLCanvasElement, size: Size, frameCount: number) {
        super(new THREE.Object3D(), new HtmlContainer());
        this.images = images;
        this.size = size;
        this.frameCount = frameCount;
    }
    setAnimationRunner(animationRunner: any): void {
        this.animationRunner = animationRunner;
    }
    getAnimationRunner(): any {
        return this.animationRunner;
    }
    update(deltaTime: number): void {
        super.update(deltaTime);
        if (this.animationRunner) {
            this.animationRunner.tick(deltaTime);
            if (this.animationRunner.shouldUpdate()) {
                this.setFrame(this.animationRunner.getCurrentFrame());
            }
        }
        try {
            this.frameListener?.update(deltaTime);
        }
        catch (error) {
            this.frameListener = undefined;
            reportFailure("Click marks", error);
        }
    }
    /** Runs with every frame, even while the sprite is hidden as on touch screens. */
    setFrameListener(listener?: FrameListener): void {
        this.frameListener = listener;
    }
    getSize(): Size {
        return this.size;
    }
    setFrame(frameIndex: number): void {
        if (frameIndex !== this.currentFrame) {
            if (frameIndex < 0 || this.frameCount <= frameIndex) {
                throw new RangeError(`Pointer frame index out of bounds (index=${frameIndex}, length=${this.frameCount})`);
            }
            this.currentFrame = frameIndex;
            this.drawFrame(frameIndex);
        }
    }
    private drawFrame(frameIndex: number): void {
        if (this.targetContext) {
            this.targetContext.clearRect(0, 0, this.size.width, this.size.height);
            this.targetContext.drawImage(this.images, frameIndex * this.size.width, 0, this.size.width, this.size.height, 0, 0, this.size.width, this.size.height);
        }
    }
    getFrame(): number {
        return this.currentFrame;
    }
    getFrameCount(): number {
        return this.frameCount;
    }
    create3DObject(): void {
        super.create3DObject();
        if (!this.targetContext) {
            const canvas = document.createElement("canvas");
            const htmlContainer = this.getHtmlContainer();
            htmlContainer.setTranslateMode(true);
            const element = htmlContainer.getElement();
            element.appendChild(canvas);
            element.style.zIndex = String(PointerSprite.HTML_ZINDEX);
            // It may lie under a free mouse, whose events belong to the battlefield.
            element.style.pointerEvents = "none";
            const context = canvas.getContext("2d", { alpha: true });
            if (!context) {
                throw new Error("Couldn't create pointer canvas context");
            }
            this.targetContext = context;
            const draw = (): void => this.drawFrame(this.currentFrame);
            draw();
            // Nobody knows which of the two comes back first.
            onCanvasEmptied(this.images, draw);
            onCanvasEmptied(canvas, draw);
        }
    }
    destroy(): void {
        super.destroy();
    }
}
