import * as THREE from 'three';
import { LineMark, PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { LineEffect } from './LineEffect';
const whiteColor = new THREE.Color(0xffffff);
const PULSE_TIME = 1000;
const PULSE_STEPS = [0, 0.35, 0.7, 1, 0.7, 0.35];
/** Attack plan seen by a psychic sensor: dashes from the attacker to its target that flash towards white. */
export class DetectionLineFx extends LineEffect {
    public needsUpdate: boolean = true;
    private pulseStep = 0;
    private readonly currentColor = new THREE.Color();
    constructor(_camera: unknown, public sourcePos: THREE.Vector3, public targetPos: THREE.Vector3, public color: THREE.Color, private readonly renderOrder: number) {
        super('fx_detectionline');
    }
    protected createLines(): PixelLines {
        return new PixelLines(3, { renderOrder: this.renderOrder, dash: 4, gap: 6, trimStart: 6, trimEnd: 10 });
    }
    protected animate(lines: PixelLines, now: number): void {
        const isMoving = isUiMotionOn();
        const pulseStep = isMoving ? Math.floor(((now % PULSE_TIME) / PULSE_TIME) * PULSE_STEPS.length) : 0;
        if (this.needsUpdate || pulseStep !== this.pulseStep) {
            this.needsUpdate = false;
            this.pulseStep = pulseStep;
            const color = this.currentColor.copy(this.color).lerp(whiteColor, PULSE_STEPS[pulseStep]);
            lines.begin();
            lines.addLine(this.sourcePos, this.targetPos, color);
            lines.addMark(this.sourcePos, LineMark.Dot, 1, color);
            lines.addMark(this.targetPos, LineMark.Brackets, 4, color);
            lines.end();
        }
        lines.animate(now, isMoving);
    }
}
