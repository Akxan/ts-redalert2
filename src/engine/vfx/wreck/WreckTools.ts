import type { VfxContext } from "../core/VfxContext";
import type { WreckArt } from "./art/WreckArt";
import type { GroundFires } from "./fire/GroundFires";
import type { DebrisTypes } from "./pieces/DebrisTypes";
import type { FallingSlabs } from "./pieces/FallingSlabs";
import type { FallingTrees } from "./pieces/FallingTrees";
import type { RollingWheels } from "./pieces/RollingWheels";
import type { ThrownTurrets } from "./pieces/ThrownTurrets";
import type { Schedule } from "./Schedule";
import type { PartSprites } from "./sprites/partSprites";
import type { RubbleSprites } from "./sprites/rubbleSprites";
import type { NatureSprites } from "./sprites/natureSprites";
import type { SeaSprites } from "./sprites/seaSprites";
/** What the different kinds of destruction are put together from. */
export interface WreckTools {
    ctx: VfxContext;
    art: WreckArt;
    debris: DebrisTypes;
    slabs: FallingSlabs;
    turrets: ThrownTurrets;
    wheels: RollingWheels;
    trees: FallingTrees;
    fires: GroundFires;
    schedule: Schedule;
    parts: PartSprites;
    rubble: RubbleSprites;
    nature: NatureSprites;
    sea: SeaSprites;
}
/** Nothing flies around for things that blow up farther away from the screen than this, in pixels. */
export const SEEN_MARGIN = 220;
