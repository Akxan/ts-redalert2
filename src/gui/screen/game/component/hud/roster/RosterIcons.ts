import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import { CanvasUtils } from "@/engine/gfx/CanvasUtils";
import { PixelIcons, type PixelIcon } from "@/engine/gfx/pixel/PixelIcons";
import { drawPixelIcon } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { getSidebarIcons } from "@/gui/screen/game/component/hud/icons/SidebarIcons";
import { RosterBranch } from "./UnitRoster";
const { ink, steel } = PixelRamps;
/** For units that nobody can build, civilians for example. They have no icon. */
const SIGNS: Record<RosterBranch, PixelIcon> = {
    [RosterBranch.Infantry]: PixelIcons.soldier,
    [RosterBranch.Vehicle]: PixelIcons.tank,
    [RosterBranch.Aircraft]: PixelIcons.plane,
    [RosterBranch.Ship]: PixelIcons.ship,
};
const NO_CAMEO = "xxicon";
export function getBranchSign(branch: RosterBranch): PixelIcon {
    return SIGNS[branch];
}
/** Build icons of the game, one frame for each. */
export interface CameoSource {
    cameoImages: ShpFile;
    cameoPalette: Palette;
    cameoNameToIdMap: ReadonlyMap<string, number>;
}
/** The picture of a kind: our own icon, else the one of the game, else a sign. */
export class RosterIcons {
    private readonly originals = new Map<number, HTMLCanvasElement>();
    constructor(private readonly cameos: CameoSource) { }
    /** Without a branch it is a building. */
    draw(ctx: CanvasRenderingContext2D, { cameo, branch }: { cameo: string; branch?: RosterBranch }, width: number, height: number): void {
        const icons = getSidebarIcons(), icon = icons.find(cameo);
        const id = this.cameos.cameoNameToIdMap.get(cameo + ".shp");
        if (icon) {
            icons.draw(ctx, icon, width, height);
        }
        else if (id !== undefined && cameo !== NO_CAMEO) {
            this.drawOriginal(ctx, id, width, height);
        }
        else {
            drawSign(ctx, branch === undefined ? PixelIcons.house : SIGNS[branch], width, height);
        }
    }
    private drawOriginal(ctx: CanvasRenderingContext2D, id: number, width: number, height: number): void {
        const { cameoImages, cameoPalette } = this.cameos, frame = cameoImages.getImage(id);
        let picture = this.originals.get(id);
        if (!picture) {
            picture = CanvasUtils.canvasFromIndexedImageData(frame.imageData, frame.width, frame.height, cameoPalette);
            this.originals.set(id, picture);
        }
        const scaleX = width / cameoImages.width, scaleY = height / cameoImages.height;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(picture, frame.x * scaleX, frame.y * scaleY, frame.width * scaleX, frame.height * scaleY);
    }
}
function drawSign(ctx: CanvasRenderingContext2D, sign: PixelIcon, width: number, height: number): void {
    const columns = sign[0].length, rows = sign.length;
    const scale = Math.max(1, Math.floor(Math.min((width * 0.7) / columns, (height * 0.6) / rows)));
    const x = Math.round((width - columns * scale) / 2), y = Math.round((height * 0.42 - (rows * scale) / 2));
    ctx.fillStyle = ink[3];
    ctx.fillRect(0, 0, width, height);
    drawPixelIcon(ctx, sign, x + 1, y + 1, scale, [ink[0]]);
    drawPixelIcon(ctx, sign, x, y, scale, [steel[2], steel[1]]);
}
