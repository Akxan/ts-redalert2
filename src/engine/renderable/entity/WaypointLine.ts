import * as THREE from 'three';
import { LineMark, LineStyle, PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { LineEffect } from '../fx/LineEffect';
import { drawSteps, getStepColor, type RouteStep, type StepKind } from './orderRoutes';
interface WaypointVertex {
    enabled: boolean;
    position: THREE.Vector3;
    lineHead?: boolean;
    /** What to do there and as which step. Has a sign then and a colour of its own. */
    kind?: StepKind;
    number?: number;
}
interface LinePath {
    color: THREE.ColorRepresentation;
    bgColor: THREE.ColorRepresentation;
    vertices: WaypointVertex[];
    verticesNeedUpdate: boolean;
}
const NODE_RADIUS = 3;
const STEP_RADIUS = 5;
/** Route of the planning mode: dashes in the path colour that march over a line in its background colour. */
export class WaypointLine extends LineEffect {
    private lastColor?: THREE.ColorRepresentation;
    private lastBgColor?: THREE.ColorRepresentation;
    private readonly color = new THREE.Color();
    private readonly bgColor = new THREE.Color();
    constructor(private readonly linePath: LinePath, _camera: unknown) {
        super('waypoint_line');
    }
    protected createLines(): PixelLines {
        return new PixelLines(4 * Math.max(1, this.linePath.vertices.length), { renderOrder: 1000002, dash: 8, gap: 8, outlineOpacity: 0.5 });
    }
    protected animate(lines: PixelLines, now: number): void {
        const { linePath } = this;
        if (linePath.verticesNeedUpdate || linePath.color !== this.lastColor || linePath.bgColor !== this.lastBgColor) {
            linePath.verticesNeedUpdate = false;
            this.lastColor = linePath.color;
            this.lastBgColor = linePath.bgColor;
            this.draw(lines, this.color.set(linePath.color), this.bgColor.set(linePath.bgColor));
        }
        lines.animate(now, isUiMotionOn());
    }
    private draw(lines: PixelLines, color: THREE.Color, bgColor: THREE.Color): void {
        lines.begin();
        this.addSegments(lines, bgColor, LineStyle.Solid);
        this.addSegments(lines, color, LineStyle.Dashed);
        const { vertices } = this.linePath;
        for (const { enabled, lineHead, position, number } of vertices) {
            if (enabled && lineHead && !number) {
                lines.addMark(position, LineMark.Node, NODE_RADIUS, color);
            }
        }
        drawSteps(lines, vertices.filter(({ enabled, number }) => enabled && number) as RouteStep[], STEP_RADIUS);
        lines.end();
    }
    private addSegments(lines: PixelLines, color: THREE.Color, style: LineStyle): void {
        let previous: THREE.Vector3 | undefined;
        for (const { enabled, position, kind } of this.linePath.vertices) {
            if (enabled) {
                if (previous) {
                    lines.addLine(previous, position, style === LineStyle.Dashed && kind !== undefined ? getStepColor(kind) : color, style);
                }
                previous = position;
            }
        }
    }
}
