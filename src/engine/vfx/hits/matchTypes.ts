import type { MatchObject as CombatObject } from "../combat/matchTypes";
import type { MatchObject as WreckObject } from "../wreck/match/matchTypes";
import type { BuildStatus } from "@/game/gameobject/Building";
import type { StanceType } from "@/game/gameobject/infantry/StanceType";
import type { ZoneType } from "@/game/gameobject/unit/ZoneType";
/** What the effects of hits read from whoever is hit. */
export type HitTarget = CombatObject & WreckObject & {
    readonly id?: number;
    readonly tile?: unknown;
    readonly isMoving?: boolean;
    readonly isFiring?: boolean;
    readonly stance?: StanceType;
    readonly zone?: ZoneType;
    readonly warpedOutTrait?: { isActive(): boolean };
    readonly wallTrait?: { readonly wallType: number };
    readonly buildStatus?: BuildStatus;
    readonly poweredTrait?: { isPoweredOn?(): boolean };
    /** Overlays know it. */
    isBridge?(): boolean;
    /** Only oil wells earn money by themselves. */
    readonly rules?: { readonly produceCashAmount?: number };
};
