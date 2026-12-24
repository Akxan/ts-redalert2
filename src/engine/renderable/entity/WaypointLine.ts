import * as THREE from 'three';
import { LineMark, LineStyle, PixelLines } from '@/engine/gfx/pixel/PixelLines';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { LineEffect } from '../fx/LineEffect';
interface WaypointVertex {
    enabled: boolean;
    position: THREE.Vector3;
    lineHead?: boolean;
}
interface LinePath {
    color: THREE.ColorRepresentation;
    bgColor: THREE.ColorRepresentation;
    vertices: WaypointVertex[];
    verticesNeedUpdate: boolean;
}
const NODE_RADIUS = 3;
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
        for (const { enabled, lineHead, position } of this.linePath.vertices) {
            if (enabled && lineHead) {
                lines.addMark(position, LineMark.Node, NODE_RADIUS, color);
            }
        }
        lines.end();
    }
    private addSegments(lines: PixelLines, color: THREE.Color, style: LineStyle): void {
        let previous: THREE.Vector3 | undefined;
        for (const { enabled, position } of this.linePath.vertices) {
            if (enabled) {
                if (previous) {
                    lines.addLine(previous, position, color, style);
                }
                previous = position;
            }
        }
    }
}
