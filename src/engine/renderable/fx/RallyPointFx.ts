import type * as THREE from 'three';
import { LineMark, PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { LineEffect } from './LineEffect';
const TARGET_RADIUS = 4;
/** Way from a factory to its rally point: pixel dashes that march towards the target. */
export class RallyPointFx extends LineEffect {
    public needsUpdate: boolean = true;
    public visible: boolean = true;
    constructor(public sourcePos: THREE.Vector3, public targetPos: THREE.Vector3, public color: THREE.Color, private readonly renderOrder?: number) {
        super('fx_rallypoint');
    }
    protected createLines(): PixelLines {
        return new PixelLines(2, { renderOrder: this.renderOrder, depthTest: this.renderOrder === undefined, trimEnd: 2 * TARGET_RADIUS + 4 });
    }
    protected animate(lines: PixelLines, now: number): void {
        if (this.needsUpdate) {
            this.needsUpdate = false;
            lines.begin();
            lines.addLine(this.sourcePos, this.targetPos, this.color);
            lines.addMark(this.targetPos, LineMark.Diamond, TARGET_RADIUS, this.color);
            lines.end();
        }
        lines.mesh.visible = this.visible;
        if (this.visible) {
            lines.animate(now, isUiMotionOn());
        }
    }
}
