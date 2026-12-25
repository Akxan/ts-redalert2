import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { cloneConfig, configsAreEqual, configHasTarget } from "@/game/gameobject/task/system/TargetLinesConfig";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LineMark, PixelLines } from "@/engine/gfx/pixel/PixelLines";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { drawSteps, getOrderRoutes, getStepColor } from "@/engine/renderable/entity/orderRoutes";
interface UnitLine {
    /** From the unit to its target. */
    nodes: THREE.Vector3[];
    mark: LineMark;
    lineColor: THREE.Color;
    markColor: THREE.Color;
    isShown?: boolean;
}
const VISIBLE_TIME = 1000;
/** Milliseconds at the end of it in which the lines fade. */
const FADE_TIME = 220;
const TRIM = 10;
/** The marks are steady: the motion that answers a click belongs to the pointer. */
const NORMAL_LOOK = { dash: 8, gap: 8, opacity: 1, outlineOpacity: 0.6, markRadius: 5 };
/** From this number of lines on they get lighter, so a whole army under way stays visible. */
const CROWD_SIZE = 16;
const CROWD_LOOK = { dash: 6, gap: 6, opacity: 0.8, outlineOpacity: 0.15, markRadius: 3 };
const moveColor = new THREE.Color(PixelRamps.green[3]);
const moveMarkColor = new THREE.Color(PixelRamps.green[4]);
const attackColor = new THREE.Color(PixelRamps.red[3]);
const attackMarkColor = new THREE.Color(PixelRamps.red[4]);
/**
 * Shows for a moment where the selected units are going to and what they are going to attack.
 * On request also what they are going to do after that, as long as the player wants to see it.
 */
export class TargetLines {
    /** Somebody else draws the same meanwhile. */
    isSuspended = false;
    private obj?: THREE.Object3D;
    private lines?: PixelLines;
    /** What comes after that. It stays strong even if an army is under way. */
    private routeLines?: PixelLines;
    private readonly unitPaths = new Map<any, any>();
    private readonly unitLines = new Map<any, UnitLine>();
    private selectionHash?: string;
    private showStart?: number;
    private hasFailed = false;
    private areRoutesWanted = false;
    /** They disappear together with the lines, not before. */
    private hasRoutes = false;
    constructor(private currentPlayer: any, private unitSelection: any, _camera: unknown, private debugPaths: any, private enabled: any) { }
    create3DObject(): void {
        if (this.obj) {
            return;
        }
        this.obj = new THREE.Object3D();
        this.obj.name = "target_lines";
        this.obj.matrixAutoUpdate = false;
        this.lines = new PixelLines(32, { renderOrder: 1000000, trimStart: 6, trimEnd: TRIM });
        this.routeLines = new PixelLines(32, { ...NORMAL_LOOK, renderOrder: 1000001, trimStart: TRIM, trimEnd: TRIM });
        this.obj.add(this.lines.mesh, this.routeLines.mesh);
    }
    get3DObject(): THREE.Object3D | undefined {
        return this.obj;
    }
    forceShow(): void {
        this.selectionHash = undefined;
    }
    /** @param isWanted Whether to show everything that the selected units have to do, even if the lines are switched off otherwise */
    showRoutes(isWanted: boolean): void {
        this.areRoutesWanted = isWanted;
    }
    update(now: number): void {
        const isEnabled = (this.enabled.value || this.areRoutesWanted || this.hasRoutes) && !this.isSuspended && !this.hasFailed;
        if (this.obj) {
            this.obj.visible = isEnabled;
        }
        if (!isEnabled) {
            return;
        }
        try {
            this.updatePaths(now);
            if (this.areRoutesWanted) {
                this.hasRoutes = true;
                this.showStart = now;
                this.unitLines.forEach((line) => (line.isShown = true));
            }
            this.draw(now);
        }
        catch (error) {
            this.hasFailed = true;
            reportFailure("Target lines", error);
        }
    }
    private updatePaths(now: number): void {
        const selectionHash = this.unitSelection.getHash();
        if (this.selectionHash === undefined || this.selectionHash !== selectionHash) {
            this.selectionHash = selectionHash;
            this.showStart = undefined;
            this.unitPaths.clear();
            this.unitLines.clear();
            for (const unit of this.unitSelection.getSelectedUnits()) {
                if (this.isRelevant(unit)) {
                    this.updatePath(unit, now, unit.zone === ZoneType.Air);
                }
            }
            return;
        }
        let pathsChanged = false;
        for (const unit of this.unitSelection.getSelectedUnits()) {
            if (!this.isRelevant(unit)) {
                continue;
            }
            const config = unit.unitOrderTrait.targetLinesConfig;
            if (!this.unitPaths.has(unit) || !configsAreEqual(this.unitPaths.get(unit), config) || config?.isRecalc) {
                pathsChanged = true;
                this.updatePath(unit, now, false);
            }
        }
        if (!pathsChanged && this.showStart !== undefined && now - this.showStart >= VISIBLE_TIME) {
            this.hideAllLines();
        }
    }
    private isRelevant(unit: any): boolean {
        return unit.isUnit() && (!this.currentPlayer || unit.owner === this.currentPlayer);
    }
    private updatePath(unit: any, now: number, alwaysShow: boolean): void {
        const config = unit.unitOrderTrait.targetLinesConfig;
        const hasTarget = configHasTarget(config);
        const line = this.createLine(unit, hasTarget ? config : undefined);
        this.unitPaths.set(unit, cloneConfig(config));
        if (!line) {
            this.unitLines.delete(unit);
            return;
        }
        this.unitLines.set(unit, line);
        if (hasTarget || alwaysShow) {
            this.showStart = now;
            line.isShown = true;
        }
    }
    /** Without a target only aircraft have a line, straight down to the ground below them. */
    private createLine(unit: any, config: any): UnitLine | undefined {
        if (!config) {
            return unit.zone === ZoneType.Air
                ? { nodes: [unit.position.worldPosition.clone(), this.getNodePosition({ tile: unit.tile })], mark: LineMark.Dot, lineColor: moveColor, markColor: moveMarkColor }
                : undefined;
        }
        const nodes: THREE.Vector3[] = [unit.position.worldPosition.clone()];
        const { pathNodes } = config;
        if (this.debugPaths.value) {
            for (let i = pathNodes.length - 2; i > 0; i--) {
                nodes.push(this.getNodePosition(pathNodes[i]));
            }
        }
        nodes.push(pathNodes.length ? this.getNodePosition(pathNodes[0]) : config.target.position.worldPosition.clone());
        const isAttack = !!config.isAttack;
        return {
            nodes,
            mark: isAttack ? LineMark.Brackets : LineMark.Diamond,
            lineColor: isAttack ? attackColor : moveColor,
            markColor: isAttack ? attackMarkColor : moveMarkColor,
        };
    }
    private getNodePosition({ tile, onBridge }: any): THREE.Vector3 {
        return Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z + (onBridge?.tileElevation ?? 0));
    }
    private hideAllLines(): void {
        this.showStart = undefined;
        this.unitLines.forEach((line) => (line.isShown = false));
    }
    private draw(now: number): void {
        const { lines, routeLines } = this;
        if (!lines || !routeLines) {
            return;
        }
        if (this.showStart === undefined) {
            this.hasRoutes = false;
        }
        lines.mesh.visible = routeLines.mesh.visible = this.showStart !== undefined;
        if (this.showStart === undefined) {
            return;
        }
        const isMoving = isUiMotionOn();
        const look = this.unitLines.size < CROWD_SIZE ? NORMAL_LOOK : CROWD_LOOK;
        const strength = isMoving ? Math.min(1, Math.max(0, this.showStart + VISIBLE_TIME - now) / FADE_TIME) : 1;
        lines.setLook({ ...look, opacity: look.opacity * strength });
        lines.begin();
        for (const [unit, line] of this.unitLines) {
            if (line.isShown) {
                this.addUnitLine(lines, unit, line, look.markRadius);
            }
        }
        lines.end();
        lines.animate(now, isMoving);
        routeLines.setLook({ ...NORMAL_LOOK, opacity: strength });
        routeLines.begin();
        if (this.hasRoutes) {
            this.addRoutes(routeLines);
        }
        routeLines.end();
        routeLines.animate(now, isMoving);
    }
    private addRoutes(lines: PixelLines): void {
        const steps = getOrderRoutes(this.unitSelection.getSelectedUnits().filter((unit: any) => this.isRelevant(unit)));
        for (const { position, next } of steps) {
            if (next) {
                lines.addLine(position, next.position, getStepColor(next.kind));
            }
        }
        drawSteps(lines, steps, NORMAL_LOOK.markRadius);
    }
    private addUnitLine(lines: PixelLines, unit: any, { nodes, mark, lineColor, markColor }: UnitLine, markRadius: number): void {
        const targetPosition = unit.unitOrderTrait.targetLinesConfig?.target?.position.worldPosition;
        const target = nodes[nodes.length - 1];
        nodes[0].copy(unit.position.worldPosition);
        if (targetPosition) {
            target.copy(targetPosition);
        }
        for (let i = 1; i < nodes.length; i++) {
            lines.addLine(nodes[i - 1], nodes[i], lineColor);
        }
        lines.addMark(nodes[0], LineMark.Dot, 0, lineColor);
        lines.addMark(target, mark, mark === LineMark.Dot ? 1 : markRadius, markColor);
    }
    dispose(): void {
        this.unitPaths.clear();
        this.unitLines.clear();
        this.lines?.dispose();
        this.routeLines?.dispose();
    }
}
