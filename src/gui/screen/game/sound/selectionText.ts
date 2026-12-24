import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { QueryType, SelectionUpdate } from '../worldInteraction/UnitSelectionHandler';
const textByVeteranLevel: Record<number, string> = {
    [VeteranLevel.None]: 'TS:SelectedRookies',
    [VeteranLevel.Veteran]: 'TS:SelectedVeterans',
    [VeteranLevel.Elite]: 'TS:SelectedElites',
};
const textByHealthLevel: Record<number, string> = {
    [HealthLevel.Green]: 'TS:SelectedHealthy',
    [HealthLevel.Yellow]: 'TS:SelectedDamaged',
    [HealthLevel.Red]: 'TS:SelectedCritical',
};
/** Name of the text for a key that selects units by type, rank or health. None if there was nothing to choose from. */
export function getSelectionText({ queryType, veteranLevel, healthLevel }: SelectionUpdate): string | undefined {
    switch (queryType) {
        case QueryType.OnScreen:
            return 'TS:SelectedOnScreen';
        case QueryType.OnMap:
            return 'TS:SelectedOnMap';
        case QueryType.Veteran:
            return textByVeteranLevel[veteranLevel!];
        case QueryType.Health:
            return textByHealthLevel[healthLevel!];
        default:
            return undefined;
    }
}
