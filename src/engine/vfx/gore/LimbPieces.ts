import { findPersonScale } from "@/engine/view3d/things/proportions";
import { LoosePiece } from "../core/pieces/LoosePiece";
import { measureShape } from "../core/pieces/PieceShape";
import type { VfxContext } from "../core/VfxContext";
import type { Fallen } from "../core/WeatherCover";
import { cutPerson, type BodyPart } from "./cutPerson";
import { Limb } from "./figureCutter";
/** What is torn off for a limb, one of these. */
const PARTS: Record<Limb, readonly BodyPart[]> = {
    [Limb.Head]: ["head"], [Limb.LeftArm]: ["armL", "armL", "foreL"], [Limb.RightArm]: ["armR", "armR", "foreR"],
    [Limb.LeftLeg]: ["legL", "legL", "shinL"], [Limb.RightLeg]: ["legR", "legR", "shinR"], [Limb.Torso]: ["torso"],
};
/** A trunk that flies alone has something left on it now and then. */
const TRUNKS: readonly BodyPart[] = ["torso", "upper", "lower"];
/** What the fire leaves of anybody. Few are that far gone, on the others the uniform can still be told. */
const BURNT = "CHARRED";
const BURNT_SHARE = 0.3;
/** Soot on top of their own colours. Those of the burnt are as dark as coal without it. */
const SOOT = { own: [0.35, 0.72], burnt: [0, 0.2] } as const;
/** Name of the pictures that were cut out of those of a soldier. */
const PICTURE = /^gore:(.+):limbs/;
/** What the weather and the ground have left on somebody. His limbs take it along. */
export type Worn = Readonly<Fallen> & { readonly mud: number };
/** Limbs of the 3D view, cut out of the model of whoever lost them. */
export class LimbPieces {
    constructor(private readonly ctx: VfxContext) { }
    /** False in the classic view. */
    get isShown(): boolean {
        return this.ctx.models.isShown;
    }
    /** Cuts somebody while there is time. */
    prepare(name: string): void {
        const model = this.ctx.models.get(name.toUpperCase()), pieces = model && cutPerson(model);
        Object.values(PARTS).flat().forEach((part) => pieces?.def.states?.[part] && measureShape(pieces, part));
    }
    /**
     * @param name Of the image of a person or an animal
     * @param owner Colour of the player, 0xRRGGBB
     * @param isAlone Nothing else of him flies around
     * @param worn Clean if left out
     * @returns Undefined in the classic view and for those who have no model
     */
    make(name: string, limb: Limb, owner: number | undefined, isBurnt = false, isAlone = false, worn?: Worn): LoosePiece | undefined {
        return this.makePart(name, this.ctx.random.pick(limb === Limb.Torso && isAlone ? TRUNKS : PARTS[limb]), owner, isBurnt, worn);
    }
    /** The same for the pictures of a soldier, which know his name. @param row Of the palette */
    makeFor({ name }: { name: string }, row: number, limb: Limb, isHot: boolean, isAlone: boolean, worn?: Worn): LoosePiece | undefined {
        const person = PICTURE.exec(name)?.[1], owner = this.ctx.palette.ownerOf(row);
        // Colours of nobody are those of soot.
        return person ? this.make(person, limb, owner, isHot || owner === undefined, isAlone, worn) : undefined;
    }
    makePart(name: string, part: BodyPart, owner: number | undefined, isBurnt = false, worn?: Worn): LoosePiece | undefined {
        const { models, random } = this.ctx;
        if (!models.isShown) {
            return undefined;
        }
        const own = models.get(name.toUpperCase());
        const model = own && isBurnt && random.chance(BURNT_SHARE) ? models.get(BURNT) ?? own : own;
        if (!model) {
            return undefined;
        }
        const pieces = cutPerson(model), [least, most] = model === own ? SOOT.own : SOOT.burnt;
        return pieces.def.states?.[part] && LoosePiece.create(models, {
            model: pieces, state: part, size: findPersonScale(model), rust: 0, soot: isBurnt ? random.range(least, most) : 0, isExact: true,
            mud: worn?.mud, cover: worn && worn.snow >= 0 ? worn : undefined,
        }, random, owner) || undefined;
    }
}
