import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { IndexedBitmap } from "@/data/Bitmap";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { clamp } from "@/util/math";
import { TextureUtils } from "@/engine/gfx/TextureUtils";
import { HighlightAnimRunner } from "@/engine/renderable/entity/HighlightAnimRunner";
import { BoxedVar } from "@/util/BoxedVar";
import { PaletteBasicMaterial } from "@/engine/gfx/material/PaletteBasicMaterial";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { drawPixelIcon } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import type { TooltipDetails } from "@/gui/screen/game/worldInteraction/TooltipDetails";
type SidebarPowerModel = {
    powerDrained: number;
    powerGenerated: number;
};
type SidebarPowerProps = UiComponentProps & {
    x?: number;
    y?: number;
    zIndex?: number;
    height: number;
    powerImg: any;
    palette: any;
    strings: any;
    sidebarModel: SidebarPowerModel;
};
type PipCount = {
    red: number;
    yellow: number;
    green: number;
};
enum PipType {
    None = 0,
    Green = 1,
    Yellow = 2,
    Red = 3,
    Highlight = 4
}
const PIP_INTERVAL = 50;
/** With every step the bar covers this part of the way that is left, at least one pip. */
const PIP_SHARE = 1 / 8;
const HIGHLIGHT_BLINKS = 6;
const WARNING_INTERVAL = 400;
const WARNING_SCALE = 2;
const { ink, steel, amber, red } = PixelRamps;
function pipCountEquals(a: PipCount, b: PipCount): boolean {
    return a.green === b.green && a.yellow === b.yellow && a.red === b.red;
}
/** Moves the bar one pip towards its target. A growing part takes its pips from the part above it. */
export function stepPipCount(current: PipCount, target: PipCount): void {
    const red = Math.sign(target.red - current.red);
    const yellow = Math.sign(target.yellow - current.yellow);
    const green = Math.sign(target.green - current.green);
    if (red) {
        if (red > 0) {
            if (current.yellow > red) {
                current.yellow = Math.max(0, current.yellow - red);
            }
            else {
                current.green = Math.max(0, current.green - red);
            }
        }
    }
    else {
        if (!yellow) {
            current.green += green;
        }
        else if (yellow > 0) {
            current.green = Math.max(0, current.green - yellow);
        }
        current.yellow += yellow;
    }
    current.red += red;
}
/** Pips to move in one step: a tall bar fills up as quickly as a short one and settles pip by pip. */
export function countPipSteps(current: PipCount, target: PipCount): number {
    const distance = Math.abs(target.red - current.red) + Math.abs(target.yellow - current.yellow) + Math.abs(target.green - current.green);
    return Math.ceil(distance * PIP_SHARE);
}
export class SidebarPower extends HudPart<SidebarPowerProps> {
    visible: boolean = true;
    private pipHighlightAnimRunner = new HighlightAnimRunner(new BoxedVar(1), 1, 2, 15);
    private declare pips: IndexedBitmap[];
    private declare textureBitmap: IndexedBitmap;
    private declare texture: THREE.DataTexture;
    private declare mesh: THREE.Mesh;
    private declare markers: CanvasLayer;
    private declare warning: CanvasLayer;
    private meshEvtTarget: any;
    private pipCount?: PipCount;
    private targetPipCount: PipCount = { red: 1, yellow: 0, green: 0 };
    private barHeight = 0;
    private lastPipUpdate = 0;
    private lastPowerDrained?: number;
    private lastPowerGenerated?: number;
    createUiObject(): UiObject {
        const { x = 0, y = 0, height, powerImg } = this.props;
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(x, y);
        this.pips = this.createPips(powerImg);
        this.textureBitmap = new IndexedBitmap(powerImg.width, height);
        this.texture = this.createDataTexture(this.textureBitmap.data, powerImg.width, height);
        this.mesh = this.createMesh(powerImg.width, height);
        this.markers = new CanvasLayer(powerImg.width, height);
        const { bolt } = PixelIcons;
        this.warning = new CanvasLayer(bolt[0].length * WARNING_SCALE + 2, bolt.length * WARNING_SCALE + 2);
        drawPixelIcon(this.warning.ctx, bolt, 2, 2, WARNING_SCALE, [ink[0]]);
        drawPixelIcon(this.warning.ctx, bolt, 0, 0, WARNING_SCALE, [amber[3]]);
        this.warning.commit();
        return obj;
    }
    createPips(powerImg: any): IndexedBitmap[] {
        const arr: IndexedBitmap[] = [];
        if (!powerImg || typeof powerImg.numImages !== "number")
            return arr;
        for (let i = 0; i < powerImg.numImages; i++) {
            const img = powerImg.getImage(i);
            if (!img)
                continue;
            arr.push(new IndexedBitmap(img.width, img.height, img.imageData));
        }
        return arr;
    }
    createDataTexture(data: Uint8Array, width: number, height: number): THREE.DataTexture {
        const tex = new THREE.DataTexture(data, width, height, THREE.RedFormat);
        tex.needsUpdate = true;
        tex.minFilter = THREE.NearestFilter;
        tex.magFilter = THREE.NearestFilter;
        tex.unpackAlignment = 1;
        tex.colorSpace = THREE.NoColorSpace;
        return tex;
    }
    createMesh(width: number, height: number): THREE.Mesh {
        const geometry = SpriteUtils.createRectGeometry(width, height);
        SpriteUtils.addRectUvs(geometry, { x: 0, y: 0, width, height }, { width, height });
        geometry.translate(width / 2, height / 2, 0);
        const material = new PaletteBasicMaterial({
            map: this.texture,
            palette: TextureUtils.textureFromPalette(this.props.palette),
            side: THREE.DoubleSide,
            useRedIndex: true,
        } as any);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        return mesh;
    }
    defineChildren() {
        const zIndex = this.props.zIndex ?? 0;
        return jsx("fragment", null, jsx("mesh", {
            zIndex,
            ref: (e: any) => (this.meshEvtTarget = e),
            onClick: () => { },
        }, this.mesh), jsx("mesh", { zIndex: zIndex + 1 }, this.markers.mesh), jsx("mesh", {
            zIndex: zIndex + 2,
            x: Math.floor((this.props.powerImg.width - this.warning.width) / 2) + 1,
            y: 4,
        }, this.warning.mesh));
    }
    protected animate(now: number): void {
        this.getUiObject().get3DObject().visible = this.visible;
        const { powerDrained, powerGenerated } = this.props.sidebarModel;
        if (this.lastPowerDrained !== powerDrained || this.lastPowerGenerated !== powerGenerated) {
            this.lastPowerDrained = powerDrained;
            this.lastPowerGenerated = powerGenerated;
            this.updateTarget(powerGenerated, powerDrained);
        }
        const motion = isUiMotionOn();
        this.updatePips(now, motion);
        this.warning.mesh.visible = powerDrained > powerGenerated && (!motion || Math.floor(now / WARNING_INTERVAL) % 2 === 0);
    }
    private updateTarget(generated: number, drained: number): void {
        const total = Math.max(generated, drained);
        const pipHeight = this.pips.length ? this.pips[0].height + 1 : 1;
        const redPart = total ? Math.min(1, drained / total) : 1;
        const yellowPart = total ? Math.min(1, clamp(generated - drained, 0, 100) / total) : 0;
        const height = total ? this.computeHeightFromPowerLevel(Math.max(100, total)) : 1;
        this.targetPipCount = {
            green: Math.floor(((1 - redPart - yellowPart) * height) / pipHeight),
            yellow: Math.floor((yellowPart * height) / pipHeight),
            red: total ? Math.floor((redPart * height) / pipHeight) : 1,
        };
        const { red: redPips, yellow, green } = this.targetPipCount;
        this.barHeight = (redPips + yellow + green) * pipHeight;
        this.pipHighlightAnimRunner.animation.stop();
        if (this.pipCount && pipCountEquals(this.pipCount, this.targetPipCount)) {
            this.pipHighlightAnimRunner.animate(HIGHLIGHT_BLINKS);
        }
        this.meshEvtTarget.setTooltip(this.props.strings.get("TXT_POWER_DRAIN", generated, drained));
        this.meshEvtTarget.get3DObject().userData.tooltipDetails = () => this.describe(generated, drained);
        this.paintMarkers(generated, drained);
    }
    private describe(generated: number, drained: number): TooltipDetails {
        const balance = generated - drained;
        return {
            title: this.props.strings.get("TXT_POWER_DRAIN", generated, drained),
            rows: [{ icon: PixelIcons.bolt, text: balance > 0 ? "+" + balance : String(balance), tone: balance < 0 ? "bad" : "good" }],
        };
    }
    private updatePips(now: number, motion: boolean): void {
        const target = this.targetPipCount;
        if (!this.pipCount) {
            this.pipCount = { red: 1, yellow: 0, green: 0 };
            this.lastPipUpdate = now;
            this.updateTexture(this.pipCount, true);
        }
        else if (!pipCountEquals(this.pipCount, target)) {
            if (!motion) {
                Object.assign(this.pipCount, target);
                this.updateTexture(this.pipCount, false);
            }
            else if (now - this.lastPipUpdate >= PIP_INTERVAL) {
                this.lastPipUpdate = now;
                for (let steps = countPipSteps(this.pipCount, target); steps > 0; steps--) {
                    stepPipCount(this.pipCount, target);
                }
                this.updateTexture(this.pipCount, true);
                if (pipCountEquals(this.pipCount, target)) {
                    this.pipHighlightAnimRunner.animate(HIGHLIGHT_BLINKS);
                }
            }
        }
        else if (this.pipHighlightAnimRunner.shouldUpdate()) {
            const previous = !!this.pipHighlightAnimRunner.getValue();
            this.pipHighlightAnimRunner.tick(now);
            const highlight = !!this.pipHighlightAnimRunner.getValue();
            if (highlight !== previous) {
                this.updateTexture(this.pipCount, highlight);
            }
        }
    }
    computeHeightFromPowerLevel(power: number): number {
        return (clamp((Math.log10((power / 100 + 5) / 5e7) / (power / 100 + 3) + 2) / 2, 0, 1) * this.props.height);
    }
    updateTexture(pipCount: PipCount, highlight: boolean) {
        if (!this.pips.length) {
            return;
        }
        const pipHeight = this.pips[0].height;
        const bottom = this.props.height - pipHeight;
        for (let y = bottom; y > -pipHeight; y -= pipHeight) {
            this.textureBitmap.drawIndexedImage(this.pips[PipType.None], 0, y);
        }
        const total = pipCount.red + pipCount.yellow + pipCount.green;
        for (let i = 0; i < total; i++) {
            let type = PipType.Green;
            if (highlight && i === total - 1) {
                type = PipType.Highlight;
            }
            else if (i < pipCount.red) {
                type = PipType.Red;
            }
            else if (i < pipCount.red + pipCount.yellow) {
                type = PipType.Yellow;
            }
            this.textureBitmap.drawIndexedImage(this.pips[type], 0, bottom - i * (pipHeight + 1));
        }
        this.texture.needsUpdate = true;
    }
    /** Marks the drain inside the supply, or the missing supply inside the drain. */
    private paintMarkers(generated: number, drained: number): void {
        const { ctx, width, height } = this.markers;
        const smaller = Math.min(generated, drained);
        const short = drained > generated;
        this.markers.clear();
        this.markers.mesh.visible = smaller > 0;
        if (smaller > 0) {
            const y = Math.round(height - (this.barHeight * smaller) / Math.max(generated, drained));
            ctx.fillStyle = ink[0];
            ctx.fillRect(0, y - 3, width, 4);
            ctx.fillStyle = short ? amber[4] : steel[4];
            ctx.fillRect(0, y - 2, width, 2);
            ctx.fillStyle = short ? red[4] : steel[1];
            ctx.fillRect(3, y - 2, width - 6, 2);
        }
        this.markers.commit();
    }
    hide() {
        this.visible = false;
    }
    show() {
        this.visible = true;
    }
    onDispose() {
        this.mesh.geometry.dispose();
        (this.mesh.material as THREE.Material).dispose();
        this.texture.dispose();
        this.markers.dispose();
        this.warning.dispose();
    }
}
export default SidebarPower;
