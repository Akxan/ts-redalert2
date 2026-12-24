import * as THREE from "three";
import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import { Engine } from "@/engine/Engine";
import { UiObject } from "@/gui/UiObject";
import { UiComponent, type UiComponentProps } from "@/gui/jsx/UiComponent";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { ResultBanner } from "@/gui/screen/game/component/ResultBanner";
import { paintTitlePicture, paintTitleWords, type ResultWords } from "@/gui/screen/game/component/ResultTitle";
export enum GameResultType {
    SpVictory = 0,
    SpDefeat = 1,
    MpVictory = 2,
    MpDefeat = 3
}
export type GameResultPopupProps = UiComponentProps & {
    viewport: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    type: GameResultType;
    /** Takes the place of the title pictures, which speak the language of the game files. */
    words?: ResultWords;
    /** Default: the title pictures of the game files. */
    image?: ShpFile;
    palette?: Palette;
};
export class GameResultPopup extends UiComponent<GameResultPopupProps> {
    declare private banner?: ResultBanner;
    createUiObject() {
        const { viewport } = this.props;
        const container = new HtmlContainer();
        container.setSize(viewport.width, viewport.height);
        this.banner = this.createBanner();
        if (this.banner) {
            container.setElement(this.banner.element);
        }
        const obj = new UiObject(new THREE.Object3D(), container);
        obj.setPosition(viewport.x, viewport.y);
        return obj;
    }
    defineChildren() {
        return [];
    }
    /** Without a banner the match still ends normally, so a failure here only costs the picture. */
    private createBanner(): ResultBanner | undefined {
        const { viewport, type } = this.props;
        const isVictory = type === GameResultType.SpVictory || type === GameResultType.MpVictory;
        try {
            const title = this.paintTitle(isVictory);
            return title && new ResultBanner(viewport, title, isVictory);
        }
        catch (error) {
            console.error("Couldn't show the match result", error);
            return undefined;
        }
    }
    private paintTitle(isVictory: boolean): HTMLCanvasElement | undefined {
        const { words, type } = this.props;
        if (words) {
            return paintTitleWords(words, isVictory);
        }
        const image = this.props.image ?? Engine.getImages().get("grfxtxt.shp");
        const palette = this.props.palette ?? Engine.getPalettes().get("grfxtxt.pal");
        return image && palette && paintTitlePicture(image, palette, type);
    }
    onDispose(): void {
        this.banner?.dispose();
    }
}
