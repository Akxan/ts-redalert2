import type { SpriteRef } from "../../core/SpriteBank";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { findHeap, findLyingBones, MASTER_INKS } from "../goreSprites";
import type { SoldierArt } from "../SoldierArt";
import { defineDyingSprites, type DyingSprites } from "./dyingSprites";
import type { Figure } from "./FigureArt";
import type { Victim } from "./Victim";
/** Pictures and colours that replace or cover somebody who does not just fall over. */
export class Props {
    private sprites: DyingSprites;
    /** @param melted Bones in a pool of slime */
    constructor(private ctx: VfxContext, private art: SoldierArt, private melted: SpriteRef) {
        this.sprites = defineDyingSprites(ctx.sprites);
    }
    /** Palette row for his picture as if he were burnt. */
    charred({ figure }: Victim): number {
        return this.art.charred(figure);
    }
    slimy({ figure }: Victim): number {
        return this.art.slimy(figure);
    }
    bones({ look, random }: Victim): Figure {
        return { ...this.draw(this.sprites.bones, (look.animal ? 2 : 0) + random.int(0, 1), look.animal ? -6 : -10), glows: true };
    }
    ash({ variety }: Victim, isCold: boolean): Figure {
        return this.draw(this.sprites.ash, (variety % 2) * 2 + (isCold ? 1 : 0), -3, variety);
    }
    /** @param growth 0 to 1 */
    slime({ variety }: Victim, growth: number): Figure {
        const { frames, variants } = this.sprites.slime;
        return this.draw(this.sprites.slime, (variety % variants) * frames + Math.round(growth * (frames - 1)), 0, variety);
    }
    /** Slime with what is left in it: bones that lie as he lay, or a heap where he stood. */
    puddle(victim: Victim): Figure {
        const { look, variety, isUpright, headX, headZ } = victim;
        if (look.animal || !this.ctx.source.settings.gore.value) {
            return this.slime(victim, 1);
        }
        if (isUpright) {
            return this.draw(this.melted, findHeap(variety), 0, variety);
        }
        const right = headX - headZ;
        const image = findLyingBones(Math.atan2(headX + headZ, Math.abs(right)));
        return { ...this.draw(this.melted, image, 0), flags: right < 0 ? SpriteFlag.FlipX : SpriteFlag.None };
    }
    /** Flat on the ground after a tank. */
    crushed({ look, variety }: Victim): Figure {
        const picture = this.art.crushed(look);
        const { variants, frames } = picture.sprite;
        return { ...picture, image: variety % (variants * frames), flags: mirrorSome(variety), dx: 0, dy: 0 };
    }
    /**
     * @param stage 0 = white, 2 = dark red
     * @param height in pixels above the feet
     */
    cut(stage: number, height: number): Figure {
        return { ...this.draw(this.sprites.cut, stage, -height), glows: true };
    }
    hole(stage: number, height: number): Figure {
        return { ...this.draw(this.sprites.hole, stage, -height), glows: true };
    }
    private draw(sprite: SpriteRef, image: number, dy: number, variety: number = 0): Figure {
        return { sprite, image, palette: this.ctx.palette.row("master"), inks: MASTER_INKS, flags: mirrorSome(variety), dx: 0, dy };
    }
}
function mirrorSome(variety: number): number {
    return variety & 4 ? SpriteFlag.FlipX : SpriteFlag.None;
}
