import type { Vector3, Vector3Like } from 'three';
import type { LoadedModel } from '../model/ModelLibrary';
import type { Pose } from '../model/Pose';
/** What people have done to a house: doors that they open, windows that they have broken, and who stands there. */
export interface Outfit {
    /** Shown in place of the model of the house. It has the same parts, and maybe more behind them. */
    readonly model: LoadedModel;
    /** Counts up whenever one of its parts has moved. */
    readonly version: number;
    /** Nobody lights a lamp in there. */
    readonly isDark: boolean;
    /** Moves these parts, everything else is where the house has it. */
    pose(pose: Pose): void;
    /** Where a shot at somebody leaves the house. Undefined if that is up to its windows. */
    findMuzzle(target: Readonly<Vector3Like>): Vector3 | undefined;
}
