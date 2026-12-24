import { clamp } from '../../util/math';
import { BoxedVar } from '../../util/BoxedVar';
export class CameraPan {
    private freeCamera: BoxedVar<boolean>;
    private pan: {
        x: number;
        y: number;
    };
    /** Height of the ground at a place the view has jumped to, until somebody asks for it. */
    private newHeight?: number;
    private panLimits?: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    constructor(freeCamera: BoxedVar<boolean>) {
        this.freeCamera = freeCamera;
        this.pan = { x: 0, y: 0 };
    }
    setPanLimits(limits: {
        x: number;
        y: number;
        width: number;
        height: number;
    }): void {
        this.panLimits = limits;
        this.setPan({ x: this.pan.x, y: this.pan.y });
    }
    getPanLimits(): {
        x: number;
        y: number;
        width: number;
        height: number;
    } {
        return { ...this.panLimits! };
    }
    getPan(): {
        x: number;
        y: number;
    } {
        return { ...this.pan };
    }
    /** @param pan `height` belongs to a certain place of the map, in world units. A view from another side needs it. */
    setPan(pan: {
        x: number;
        y: number;
        height?: number;
    }): void {
        this.newHeight = pan.height ?? this.newHeight;
        if (this.panLimits && !this.freeCamera.value) {
            pan.x = clamp(pan.x, this.panLimits.x, this.panLimits.x + this.panLimits.width);
            pan.y = clamp(pan.y, this.panLimits.y, this.panLimits.y + this.panLimits.height);
        }
        this.pan = { x: pan.x, y: pan.y };
    }
    takeHeight(): number | undefined {
        const { newHeight } = this;
        this.newHeight = undefined;
        return newHeight;
    }
}
