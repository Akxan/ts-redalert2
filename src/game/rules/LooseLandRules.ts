import { SpeedType } from '@/game/type/SpeedType';
import { LandType } from '@/game/type/LandType';
import { LandRules } from './LandRules';
type LooseLand = LandType.Rubble | LandType.Gravel;
/** Share of the usual speed on ground that broke down in the match. No wheels on coarse stones, no ships on either. */
const SPEEDS: Record<LooseLand, Partial<Record<SpeedType, number>>> = {
    [LandType.Rubble]: { [SpeedType.Foot]: 0.6, [SpeedType.Track]: 0.45, [SpeedType.Hover]: 0.5, [SpeedType.Amphibious]: 0.5, [SpeedType.Winged]: 1 },
    [LandType.Gravel]: {
        [SpeedType.Foot]: 0.9, [SpeedType.Track]: 0.8, [SpeedType.Wheel]: 0.65, [SpeedType.Hover]: 0.75, [SpeedType.Amphibious]: 0.75, [SpeedType.Winged]: 1,
    },
};
export function isLooseLand(landType: LandType): landType is LooseLand {
    return landType === LandType.Rubble || landType === LandType.Gravel;
}
/**
 * The original rules know no loose ground. A section [Rubble] or [Gravel] can change single values. Unlike on all other
 * ground soldiers are slowed as well.
 */
export class LooseLandRules extends LandRules {
    constructor(private readonly landType: LooseLand, private readonly ini: any) {
        super();
        this.readIni(ini);
    }
    getSpeedModifier(speedType: SpeedType): number {
        const key = SpeedType[speedType];
        return this.ini.has?.(key) ? this.ini.getNumber(key) : SPEEDS[this.landType][speedType] ?? 0;
    }
}
