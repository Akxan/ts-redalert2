/** Places along one side of a cell for which the field knows how much lies there: as large as the bite of a miner. */
export const PLACES = 4;
/** World units from one to the next. */
export const PLACE = 256 / PLACES;
/**
 * Channels of a place: built ground (see `LotPicture`), gold, gems, worn earth. The last one is `WORN` around and below the ore,
 * falls off one or two metres beyond it, and is higher where ore has been taken: 1 for earth that is dug bare.
 */
export const PLACE_BYTES = 4;
export const WORN = 0.4;
/** What lies in a field. */
export enum OreKind {
    Gold = 0,
    Gems = 1,
}
/** A stone of the field as it is seen right now. */
export interface SeenStone {
    /** Its highest point in the world. */
    x: number;
    y: number;
    z: number;
    /** Largest width in world units. */
    size: number;
    /** 0 to 1, how much light it throws back: the share of metal in it, 1 for a crystal. */
    shine: number;
    /** Colour of a crystal, see `gemPlaces`. */
    look: number;
}
export interface OreCell {
    readonly rx: number;
    readonly ry: number;
}
/**
 * The ore of the map as one field without cells, for everything that draws it or does something to it. The match counts
 * bails per cell, this tells how that looks: it follows the match slowly and is never more than a picture of it.
 */
export interface OreField {
    /**
     * 0 nothing to 1 the richest place, in world units. Smooth across the borders of cells, with an outline and veins frayed by
     * noise of the world: nowhere may one see a cell.
     * @param kind Without it the richer one of both
     */
    richnessAt(x: number, z: number, kind?: OreKind): number;
    /** 0 untouched to 1 for earth out of which the ore has been taken. Grass grows back there after minutes. */
    bareAt(x: number, z: number): number;
    /** 0 untouched to 1 for ground that is worn around and below the ore, dug or not. */
    wornAt(x: number, z: number): number;
    /** Grows whenever ore of this cell or of its neighbours was taken, thrown out or has grown, until it looks like it. */
    versionAt(rx: number, ry: number): number;
    /**
     * Lets ore look as if it had been taken out here first (scoop of a miner, a shell, a track). How much goes and when is what
     * the match counts: this only tells where. Call it again and again while something digs, it is forgotten after a second.
     * @param reach World units
     * @param share How strongly, 0..1, compared with other places of the cell
     */
    dig(x: number, z: number, reach: number, share: number): void;
    /**
     * Cells whose look has changed since the last call. The first one gets all with ore, and those beside them into which it reaches.
     * @param reader Everybody who follows the field gives an object of his own, or he takes the changes away from others
     */
    takeChanges(reader?: object): readonly OreCell[];
}
