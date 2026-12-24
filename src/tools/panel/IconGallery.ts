import type { Palette } from '@/data/Palette';
import type { ShpFile } from '@/data/ShpFile';
import { ImageUtils } from '@/engine/gfx/ImageUtils';
import { findSidebarIcon, getSidebarIcons } from '@/gui/screen/game/component/hud/icons/SidebarIcons';
import { element, type Text } from '@/tools/models/elements';
import type { CatalogEntry, CatalogGroup } from './iconCatalog';
/** Twice the size of an icon in the panel: on a screen with two pixels per pixel of the page that is every pixel we have. */
const WIDTH = 120, HEIGHT = 96;
/** Where the build icons of the game come from. */
export interface ClassicIcons {
    find(cameo: string): ShpFile | undefined;
    palette: Palette;
}
interface Tile {
    cameo: string;
    canvas: HTMLCanvasElement;
}
/** All icons of the panel, large enough to see what is in them. */
export class IconGallery {
    readonly element = element('section', 'panel-gallery');
    private readonly tiles: Tile[] = [];
    private painted = '';
    constructor(private readonly text: Text, private readonly classic: ClassicIcons, private readonly onPick: (entry: CatalogEntry) => void) { }
    fill(groups: readonly CatalogGroup[]): void {
        this.tiles.length = 0;
        this.painted = '';
        this.element.replaceChildren(...groups.map(({ title, entries }) => element('div', 'panel-group',
            element('h3', '', this.text(title), element('small', '', String(entries.length))),
            element('div', 'panel-icons', ...entries.map((entry) => this.createTile(entry))))));
        this.element.scrollTop = 0;
    }
    /** Paints the icons again if there are others now, or if the screen has got more pixels. */
    update(outputScale: number): void {
        const icons = getSidebarIcons(), key = `${icons.revision} ${icons.enabled} ${outputScale}`;
        if (key === this.painted) {
            return;
        }
        this.painted = key;
        for (const { cameo, canvas } of this.tiles) {
            canvas.width = Math.round(WIDTH * outputScale);
            canvas.height = Math.round(HEIGHT * outputScale);
            const ctx = canvas.getContext('2d')!, icon = icons.find(cameo);
            if (icon) {
                icons.draw(ctx, icon, canvas.width, canvas.height);
            }
            else {
                this.paintClassic(ctx, cameo);
            }
        }
    }
    private createTile(entry: CatalogEntry): HTMLElement {
        const canvas = element('canvas');
        const tile = element('button', 'panel-icon', canvas, ...entry.cost ? [element('small', '', `$${entry.cost}`)] : [], element('b', '', entry.name));
        tile.type = 'button';
        tile.title = entry.name;
        tile.disabled = !entry.rules;
        tile.addEventListener('click', () => this.onPick(entry));
        this.tiles.push({ cameo: entry.cameo, canvas });
        return tile;
    }
    /** The icon of the game, with all its large pixels. */
    private paintClassic(ctx: CanvasRenderingContext2D, cameo: string): void {
        const image = this.classic.find(cameo);
        if (!image || !findSidebarIcon(cameo)) {
            return;
        }
        const picture = ImageUtils.convertShpToCanvas(image, this.classic.palette);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(picture, 0, 0, image.width, image.height, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
}
