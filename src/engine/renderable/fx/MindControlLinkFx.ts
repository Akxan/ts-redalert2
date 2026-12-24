import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { LineStyle, PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { LineEffect } from './LineEffect';
const whiteColor = new THREE.Color(0xffffff);
const SEGMENTS_PER_TILE = 3;
const MIN_SEGMENTS = 8;
const MAX_SEGMENTS = 64;
const STEP_TIME = 50;
/** Share of white in the light that runs along the arc, from its head to its tail. */
const PULSE = [1, 0.8, 0.6, 0.35];
/** Segments from one light to the next. */
const PULSE_DISTANCE = 14;
/** Link between a mind controller and its victim: an arc with lights that run towards the victim. */
export class MindControlLinkFx extends LineEffect {
    private needsUpdate = true;
    private step?: number;
    private readonly pulseColors: THREE.Color[];
    private readonly points: THREE.Vector3[] = [];
    constructor(private sourcePos: THREE.Vector3, private targetPos: THREE.Vector3, private readonly color: THREE.Color, private readonly heightTiles: number) {
        super('fx_mclink');
        this.pulseColors = PULSE.map((share) => color.clone().lerp(whiteColor, share));
    }
    protected createLines(): PixelLines {
        return new PixelLines(2 * MIN_SEGMENTS, { renderOrder: 1000000, depthTest: true });
    }
    updateEndpoints(sourcePos: THREE.Vector3, targetPos: THREE.Vector3): void {
        this.needsUpdate ||= !sourcePos.equals(this.sourcePos) || !targetPos.equals(this.targetPos);
        this.sourcePos = sourcePos;
        this.targetPos = targetPos;
    }
    protected animate(lines: PixelLines, now: number): void {
        const step = isUiMotionOn() ? Math.floor(now / STEP_TIME) % PULSE_DISTANCE : undefined;
        if (!this.needsUpdate && step === this.step) {
            return;
        }
        this.needsUpdate = false;
        this.step = step;
        const { points } = this;
        const count = this.updatePoints();
        lines.begin();
        for (let i = 0; i < count; i++) {
            lines.addLine(points[i], points[i + 1], this.color, LineStyle.Rim);
        }
        for (let i = 0; i < count; i++) {
            lines.addLine(points[i], points[i + 1], this.getColor(i), LineStyle.Core);
        }
        lines.end();
    }
    private getColor(segment: number): THREE.Color {
        const distance = this.step === undefined ? PULSE.length : (this.step - (segment % PULSE_DISTANCE) + PULSE_DISTANCE) % PULSE_DISTANCE;
        return this.pulseColors[distance] ?? this.color;
    }
    private updatePoints(): number {
        const { sourcePos, targetPos, points } = this;
        const tiles = sourcePos.distanceTo(targetPos) / Coords.LEPTONS_PER_TILE;
        const count = Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, Math.round(tiles * SEGMENTS_PER_TILE)));
        for (let i = 0; i <= count; i++) {
            const point = (points[i] ??= new THREE.Vector3());
            point.lerpVectors(sourcePos, targetPos, i / count);
            point.y += Coords.LEPTONS_PER_TILE / 4 + this.heightTiles * Coords.LEPTONS_PER_TILE * Math.sin((i / count) * Math.PI);
        }
        return count;
    }
    removeAndDispose(): void {
        this.remove();
        this.dispose();
    }
}
