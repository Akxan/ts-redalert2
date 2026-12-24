import type { VfxPalette } from "../../core/VfxPalette";
import { GameShades } from "../cut/GameShades";
import type { ArtSource, ObjectLook, OwnerColor } from "./ArtSource";
/** Rows are few and shared with all other effects. */
const MAX_ROWS = 20;
const SOOT = [28, 25, 22];
const SOOT_SHARE = 0.42;
/** The palettes of the game as far as cut pictures need them. */
export class GamePalettes {
    private rows = new Map<string, number | undefined>();
    private shades = new Map<string, GameShades | undefined>();
    constructor(private palette: VfxPalette, private source: ArtSource) { }
    /** Row with the colours of the owner, undefined if there is none left or the palette is missing. */
    getRow(look: ObjectLook, color?: OwnerColor): number | undefined {
        const owner = look.remapable ? color : undefined;
        const key = `game:${getKey(look)}:${owner?.asHex() ?? ""}`;
        if (!this.rows.has(key) && this.rows.size < MAX_ROWS) {
            const source = this.source.getPalette(look);
            const colored = owner ? source?.clone().remap(owner) : source;
            this.rows.set(key, colored && this.palette.addGamePalette(key, (index) => colored.getColorAsHex(index), color?.asHex()));
        }
        return this.rows.get(key);
    }
    /** The colours of a picture for one owner. */
    getColors(look: ObjectLook, color?: OwnerColor): ((index: number) => number) | undefined {
        const source = this.source.getPalette(look);
        const colored = look.remapable && color ? source?.clone().remap(color) : source;
        return colored && ((index) => colored.getColorAsHex(index));
    }
    /** Row for drawn plates in the sooty paint of their owner, -1 stands for their own colours. */
    getPaintRow(color?: OwnerColor): number {
        return color ? this.palette.teamRow(color.asHex(), blacken(color.asHex())) : -1;
    }
    getShades(look: ObjectLook): GameShades | undefined {
        const key = getKey(look);
        if (!this.shades.has(key)) {
            const source = this.source.getPalette(look);
            this.shades.set(key, source && new GameShades((index) => source.getColorAsHex(index)));
        }
        return this.shades.get(key);
    }
}
function blacken(color: number): number {
    return SOOT.reduce((mixed, soot, i) => {
        const channel = (color >> (16 - 8 * i)) & 255;
        return (mixed << 8) | Math.round(channel + (soot - channel) * SOOT_SHARE);
    }, 0);
}
function getKey(look: ObjectLook): string {
    return `${look.paletteType ?? 0}:${look.customPaletteName ?? ""}`;
}
