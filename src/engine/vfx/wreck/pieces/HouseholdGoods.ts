import type { BodyType } from "../../core/BodyPool";
import { Animation, GroundRule, ParticleType } from "../../core/ParticlePool";
import { burnt } from "../../core/pieces/LoosePiece";
import type { VfxContext } from "../../core/VfxContext";
import type { HouseSprites } from "../sprites/houseSprites";
import type { DebrisTypes } from "./DebrisTypes";
/** What the things are in the 3D view, in the order of the variants of the sprites. */
const TILES = ["PC_TILE", "PC_TILE_GREY", "PC_TILE_RED", "PC_TILES", "PC_TILES", "PC_TILES"];
const FURNITURE = ["PC_CHAIR", "PC_TABLE", "PC_BED", "PC_CUPBOARD", "PC_SOFA", "PC_STOVE", "PC_CHAIR", "PC_DOOR", "PC_WINDOW", "PC_DOOR", "PC_CRATE", "PC_BARREL"];
const DRUMS = ["PC_DRUM_RED", "PC_DRUM_BLUE", "PC_DRUM_OLIVE", "PC_DRUM_STEEL", "PC_DRUM_BURNT", { model: "PC_DRUM_STEEL", soot: 0.9 }];
/** What falls out of buildings where people lived and worked. */
export class HouseholdGoods {
    readonly tile: BodyType;
    readonly furniture: BodyType;
    readonly burningFurniture: BodyType;
    readonly drum: BodyType;
    /** Sheets that the wind carries away. */
    readonly paper: ParticleType;
    constructor({ palette }: VfxContext, debris: DebrisTypes, sprites: HouseSprites) {
        const master = palette.row("master");
        this.tile = debris.create({ sprite: sprites.tile, palette: master, material: "stone" }, { radius: 20, weight: 0.8, bounce: 0.25, friction: 0.6, models: TILES });
        const furniture = { sprite: sprites.furniture, palette: master, material: "wood" as const };
        const box = { radius: 48, weight: 0.9, bounce: 0.2, floats: true, rest: 5, models: FURNITURE };
        this.furniture = debris.create(furniture, box);
        this.burningFurniture = debris.create({ ...furniture, hot: true }, { ...box, trail: debris.fire, models: burnt(FURNITURE) });
        this.drum = debris.create({ sprite: sprites.drum, palette: master, material: "metal" }, { radius: 40, weight: 1, bounce: 0.42, friction: 0.22, models: DRUMS });
        this.paper = new ParticleType({
            sprite: sprites.paper, palettes: [master], life: [3, 6.5], animation: Animation.Loop, fps: 7, gravity: 150, drag: 2.2, wind: 1.2, jitter: 1100,
            ground: GroundRule.Stop, coverage: [1, 1, 1, 1, 0.3], nearer: 6, priority: 0,
        });
    }
}
