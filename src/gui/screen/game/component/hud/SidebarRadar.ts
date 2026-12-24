import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { RadarEventType } from "@/game/rules/general/RadarRules";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { RadarNoise } from "@/gui/screen/game/component/hud/radar/RadarNoise";
import { SidebarRadarAnimationRunner } from "@/gui/screen/game/component/hud/SidebarRadarAnimRunner";
type SidebarRadarProps = UiComponentProps & {
    x?: number;
    y?: number;
    zIndex?: number;
    image: any;
    palette: any;
    sidebarModel?: {
        radarEnabled?: boolean;
    };
};
enum RadarPhase {
    Closed,
    Opening,
    TuningIn,
    Open,
    LosingSignal,
    Closing
}
const SCREEN_LEFT = 13;
const SCREEN_RIGHT = 15;
const TUNE_IN_DURATION = 330;
const SIGNAL_LOSS_DURATION = 390;
const GRID_SIZE = 10;
export class SidebarRadar extends HudPart<SidebarRadarProps> {
    visible: boolean = true;
    private cover!: any;
    private minimapContainer!: any;
    private minimap?: any;
    private coverOpen?: boolean;
    private phase = RadarPhase.Closed;
    private declare noise: RadarNoise;
    private declare background: CanvasLayer;
    createUiObject() {
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(this.props.x || 0, this.props.y || 0);
        const { width, height } = this.getMinimapAvailSpace();
        this.noise = new RadarNoise(width, height, getActiveHudTheme());
        this.background = this.createBackground(width, height);
        return obj;
    }
    defineChildren() {
        const zIndex = this.props.zIndex ?? 0;
        return jsx("fragment", null, jsx("sprite", {
            image: this.props.image,
            palette: this.props.palette,
            zIndex,
            ref: (e: any) => (this.cover = e),
            animationRunner: new SidebarRadarAnimationRunner(this.props.image),
        }), jsx("container", {
            ref: (e: any) => (this.minimapContainer = e),
            hidden: true,
            x: SCREEN_LEFT,
        }, jsx("mesh", { zIndex }, this.background.mesh)), jsx("mesh", {
            x: SCREEN_LEFT,
            zIndex: zIndex + 2,
        }, this.noise.layer.mesh));
    }
    protected animate(now: number): void {
        this.getUiObject().get3DObject().visible = this.visible;
        const radarEnabled = this.props.sidebarModel?.radarEnabled ?? true;
        if (radarEnabled !== this.coverOpen) {
            if (this.coverOpen === undefined) {
                this.switchInstantly(radarEnabled);
            }
            else if (radarEnabled) {
                this.cover.getAnimationRunner().radarOn();
                this.phase = RadarPhase.Opening;
            }
            else {
                this.loseSignal(now);
            }
            this.coverOpen = radarEnabled;
        }
        this.updatePhase(now);
    }
    protected decorate(now: number): void {
        this.noise.update(now);
    }
    protected clearDecoration(): void {
        this.noise.layer.mesh.visible = false;
    }
    private switchInstantly(open: boolean): void {
        const runner = this.cover.getAnimationRunner();
        if (open) {
            runner.radarOn(true);
        }
        else {
            runner.radarOff(true);
        }
        this.minimapContainer.setVisible(open);
        this.phase = open ? RadarPhase.Open : RadarPhase.Closed;
    }
    private loseSignal(now: number): void {
        this.minimapContainer.setVisible(false);
        this.phase = RadarPhase.LosingSignal;
        if (isUiMotionOn()) {
            this.noise.play(now, SIGNAL_LOSS_DURATION);
        }
    }
    private updatePhase(now: number): void {
        const runner = this.cover.getAnimationRunner();
        switch (this.phase) {
            case RadarPhase.Opening:
                if (runner.isStopped()) {
                    this.phase = RadarPhase.TuningIn;
                    if (isUiMotionOn()) {
                        this.noise.play(now, TUNE_IN_DURATION);
                    }
                }
                break;
            case RadarPhase.TuningIn:
                if (!this.noise.isPlaying(now)) {
                    this.phase = RadarPhase.Open;
                    this.minimap?.playReveal?.();
                    this.minimapContainer.setVisible(true);
                }
                break;
            case RadarPhase.LosingSignal:
                if (!this.noise.isPlaying(now)) {
                    this.phase = RadarPhase.Closing;
                    runner.radarOff();
                }
                break;
            case RadarPhase.Closing:
                if (runner.isStopped()) {
                    this.phase = RadarPhase.Closed;
                }
                break;
        }
    }
    /** Dark tube with a measuring grid. It shows beside the map when the map does not fill the screen. */
    private createBackground(width: number, height: number): CanvasLayer {
        const theme = getActiveHudTheme();
        const layer = new CanvasLayer(width, height);
        const { ctx } = layer;
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = theme.accent[1];
        for (let y = GRID_SIZE / 2; y < height; y += GRID_SIZE) {
            for (let x = 0; x < width; x += 4) {
                ctx.fillRect(x, y, 2, 1);
            }
        }
        for (let x = GRID_SIZE / 2; x < width; x += GRID_SIZE) {
            for (let y = 0; y < height; y += 4) {
                ctx.fillRect(x, y, 1, 2);
            }
        }
        layer.commit();
        return layer;
    }
    ping(type: RadarEventType, tile: any): void {
        this.minimap?.ping(type, tile);
    }
    setMinimap(minimap: any) {
        if (this.minimap) {
            this.minimapContainer.remove(this.minimap);
        }
        this.minimap = minimap;
        if (minimap) {
            minimap.setFitSize(this.getMinimapAvailSpace());
            this.minimapContainer.add(minimap);
            minimap.setZIndex((this.props.zIndex || 0) + 1);
        }
    }
    getMinimapAvailSpace() {
        return {
            width: this.props.image.width - SCREEN_LEFT - SCREEN_RIGHT,
            height: this.props.image.height,
        };
    }
    hide() {
        this.visible = false;
    }
    show() {
        this.visible = true;
    }
    onDispose(): void {
        this.noise.dispose();
        this.background.dispose();
    }
}
