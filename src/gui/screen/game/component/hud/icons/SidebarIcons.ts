import type { BoxedVar } from "@/util/BoxedVar";
import { getOutputScale } from "@/engine/gfx/OutputScale";
import { HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import atlas from "./iconAtlas.json";
/** The atlas has four times the size of the build icons of the game. */
const ATLAS_SCALE = 4;
const { version, width, height, columns, gutter, icon, names } = atlas;
const indexes = new Map(names.map((name, index) => [name, index]));
export interface SidebarIcon {
    /** Place in the atlas. */
    index: number;
    veteran: boolean;
}
/** Our picture for a build icon of the game, for example "gtnkicon" or "gtnkuico" for the veteran. */
export function findSidebarIcon(cameo: string): SidebarIcon | undefined {
    const name = cameo.toLowerCase();
    const index = indexes.get(name) ?? indexes.get(name.replace(/(?:icon|u?ico)$/, ""));
    return index === undefined ? undefined : { index, veteran: name.endsWith("uico") };
}
/** The big pictures for the build list. They are loaded when a match needs them, in the size of the screen. */
export class SidebarIcons {
    private option?: BoxedVar<boolean>;
    private hasMod = false;
    private sheet?: ImageBitmap;
    private sheetScale = 0;
    private _revision = 0;
    /** `option` undefined means switched on. A mod may use the names of the game for other things, so it keeps its own icons. */
    configure(option: BoxedVar<boolean> | undefined, hasMod: boolean): void {
        this.option?.onChange.unsubscribe(this.handleOptionChange);
        this.option = option;
        this.hasMod = hasMod;
        option?.onChange.subscribe(this.handleOptionChange);
        this.request();
    }
    get enabled(): boolean {
        return !this.hasMod && (this.option?.value ?? true);
    }
    /** Changes whenever `find` may give another answer for the same name. */
    get revision(): number {
        return this._revision;
    }
    /** Undefined as long as the picture of the game has to be shown. */
    find(cameo: string): SidebarIcon | undefined {
        return this.enabled && this.sheet ? findSidebarIcon(cameo) : undefined;
    }
    draw(ctx: CanvasRenderingContext2D, { index }: SidebarIcon, targetWidth: number, targetHeight: number): void {
        const { sheet } = this;
        if (!sheet) {
            return;
        }
        const scale = sheet.width / width;
        const x = (index % columns) * (icon.width + 2 * gutter) + gutter;
        const y = Math.floor(index / columns) * (icon.height + 2 * gutter) + gutter;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(sheet, x * scale, y * scale, icon.width * scale, icon.height * scale, 0, 0, targetWidth, targetHeight);
    }
    private handleOptionChange = (): void => {
        this._revision++;
        this.request();
    };
    private request(): void {
        const scale = getOutputScale();
        if (!this.enabled || this.sheetScale === scale) {
            return;
        }
        this.sheetScale = scale;
        this.load(scale).catch((error) => {
            this.sheetScale = 0;
            reportFailure("Sidebar icons", error);
        });
    }
    private async load(scale: number): Promise<void> {
        const [response] = await Promise.all([
            fetch(`/res/icons/cameos.webp?${version}`),
            // The names are painted only once, so the lettering has to be there as well.
            document.fonts?.load(`700 10px ${HUD_FONT}`).catch(() => undefined),
        ]);
        if (!response.ok) {
            throw new Error(`${response.status} ${response.statusText}`);
        }
        const sheet = await createImageBitmap(await response.blob(), {
            resizeWidth: (width * scale) / ATLAS_SCALE,
            resizeHeight: (height * scale) / ATLAS_SCALE,
            resizeQuality: "high",
        });
        if (this.sheetScale !== scale) {
            sheet.close();
            return;
        }
        this.sheet?.close();
        this.sheet = sheet;
        this._revision++;
    }
}
const icons = new SidebarIcons();
export function getSidebarIcons(): SidebarIcons {
    return icons;
}
