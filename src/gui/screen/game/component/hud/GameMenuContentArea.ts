import * as THREE from "three";
import { jsx } from "@/gui/jsx/jsx";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import { UiObject } from "@/gui/UiObject";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { SpriteUtils } from "@/engine/gfx/SpriteUtils";
import { drawBrackets, isDithered, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { QuadPainter } from "@/engine/gfx/pixel/QuadPainter";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { MenuTooltip } from "@/gui/screen/mainMenu/component/MenuTooltip";
type Size = {
    width: number;
    height: number;
};
type GameMenuContentAreaProps = UiComponentProps & {
    viewport: Size & {
        x: number;
        y: number;
    };
    screenSize: Size;
    images: Map<string, any>;
    innerRef?: any;
    hidden?: boolean;
};
const PATTERN_SIZE = 8;
const PATTERN_CELL = 2;
const MASK_OPACITY = 0.92;
const OPEN_STEPS = 4;
const OPEN_INTERVAL = 35;
const FRAME_MARGIN = 6;
const BRACKET_ARM = 18;
/** The line with the explanations lies on the lower edge of the picture, where no page has anything. */
const HINT_HEIGHT = 18;
const HINT_INSET = 26;
/** Distance of the corner marks from their final place, per opening step. */
const BRACKET_OFFSETS = [20, 10, 4, 0];
/** Backdrop of the in-match menu: dithered dark mask, the game's own background picture and a frame around it. */
export class GameMenuContentArea extends HudPart<GameMenuContentAreaProps> {
    declare private mask: THREE.Mesh;
    declare private maskMaterial: THREE.MeshBasicMaterial;
    declare private frame: QuadPainter;
    private content = { x: 0, y: 0, width: 0, height: 0 };
    private openedAt?: number;
    private shownStep = -1;
    createUiObject({ viewport, hidden }: GameMenuContentAreaProps): UiObject {
        const element = document.createElement("div");
        element.className = "game-menu-content";
        element.dataset.uiSide = getActiveHudTheme().name;
        const container = new HtmlContainer();
        container.setElement(element);
        container.setSize(viewport.width, viewport.height);
        const obj = new UiObject(new THREE.Object3D(), container);
        obj.setPosition(viewport.x, viewport.y);
        obj.setVisible(!hidden);
        this.maskMaterial = this.createMaskMaterial();
        this.mask = this.createMask(viewport);
        this.frame = new QuadPainter(64);
        return obj;
    }
    defineChildren() {
        const { viewport, images, innerRef } = this.props;
        const bkgd = images.get(`bkgd${this.getSizeName()}.shp`);
        const { width, height } = bkgd ?? viewport;
        const x = bkgd ? (viewport.width - width) / 2 : 0;
        const y = bkgd ? (viewport.height - height) / 2 : 0;
        this.content = { x, y, width, height };
        return jsx("fragment", null, jsx("mesh", null, this.mask), jsx("container", { zIndex: 1, x, y, width, height, ref: innerRef }, bkgd && jsx("sprite", { image: bkgd, palette: "uibkgd.pal" })), jsx("mesh", { zIndex: 2 }, this.frame.mesh), jsx(HtmlView, {
            component: MenuTooltip,
            props: { monitorContainer: this.getUiObject().getHtmlContainer() },
            x: x + HINT_INSET,
            y: y + height - HINT_HEIGHT,
            width: width - 2 * HINT_INSET,
            height: HINT_HEIGHT,
        }));
    }
    private getSizeName(): string {
        const { width, height } = this.props.screenSize;
        if (width < 800 || height < 600) {
            return "sm";
        }
        return width < 1024 || height < 768 ? "md" : "lg";
    }
    protected animate(now: number): void {
        if (!this.getUiObject().isVisible()) {
            this.openedAt = undefined;
            return;
        }
        this.openedAt ??= isUiMotionOn() ? now : -Infinity;
        const step = Math.min(OPEN_STEPS - 1, Math.floor((now - this.openedAt) / OPEN_INTERVAL));
        if (step !== this.shownStep) {
            this.shownStep = step;
            this.maskMaterial.opacity = (MASK_OPACITY * (step + 1)) / OPEN_STEPS;
            this.paintFrame(BRACKET_OFFSETS[step]);
        }
    }
    /** Around the picture where there is room for it, else just inside its edge. */
    private paintFrame(bracketOffset: number): void {
        const { frame, content } = this;
        const { viewport } = this.props;
        const { accent } = getActiveHudTheme();
        const margin = Math.min(FRAME_MARGIN, Math.min(content.x, content.y) - 2);
        const inset = margin >= 4 ? -margin : 4;
        const x = Math.round(content.x + inset);
        const y = Math.round(content.y + inset);
        const width = content.width - 2 * inset;
        const height = content.height - 2 * inset;
        frame.setClip(0, 0, viewport.width, viewport.height);
        frame.begin();
        if (inset < 0) {
            strokeNotched(frame, x, y, width, height, 2, accent[2]);
            strokeNotched(frame, x + 2, y + 2, width - 4, height - 4, 2, PixelRamps.ink[0]);
        }
        drawBrackets(frame, x - bracketOffset, y - bracketOffset, width + 2 * bracketOffset, height + 2 * bracketOffset, BRACKET_ARM, 4, accent[4]);
        frame.end();
    }
    private createMaskMaterial(): THREE.MeshBasicMaterial {
        const cells = PATTERN_SIZE / PATTERN_CELL;
        const data = new Uint8Array(cells * cells * 4);
        for (let i = 0; i < cells * cells; i++) {
            data[i * 4 + 3] = isDithered(i % cells, Math.floor(i / cells), 8) ? 232 : 176;
        }
        const pattern = new THREE.DataTexture(data, cells, cells);
        pattern.wrapS = THREE.RepeatWrapping;
        pattern.wrapT = THREE.RepeatWrapping;
        pattern.needsUpdate = true;
        return new THREE.MeshBasicMaterial({ map: pattern, opacity: MASK_OPACITY, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    }
    private createMask({ width, height }: Size): THREE.Mesh {
        const geometry = SpriteUtils.createRectGeometry(width, height);
        SpriteUtils.addRectUvs(geometry, { x: 0, y: 0, width, height }, { width: PATTERN_SIZE, height: PATTERN_SIZE });
        geometry.translate(width / 2, height / 2, 0);
        const mesh = new THREE.Mesh(geometry, this.maskMaterial);
        mesh.frustumCulled = false;
        return mesh;
    }
    onDispose(): void {
        this.mask.geometry.dispose();
        this.maskMaterial.map?.dispose();
        this.maskMaterial.dispose();
        this.frame.dispose();
    }
}
export default GameMenuContentArea;
