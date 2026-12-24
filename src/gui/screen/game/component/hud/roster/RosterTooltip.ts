import { PixelIcons, type PixelIcon } from "@/engine/gfx/pixel/PixelIcons";
import type { TooltipDetails } from "@/gui/screen/game/worldInteraction/TooltipDetails";
import { getBranchSign } from "./RosterIcons";
import { RosterBranch, type RosterKind } from "./UnitRoster";
const joinTwice = (sign: PixelIcon): PixelIcon => sign.map((row) => row + "." + row);
const PAIRS: Record<RosterBranch, PixelIcon> = {
    [RosterBranch.Infantry]: joinTwice(getBranchSign(RosterBranch.Infantry)),
    [RosterBranch.Vehicle]: joinTwice(getBranchSign(RosterBranch.Vehicle)),
    [RosterBranch.Aircraft]: joinTwice(getBranchSign(RosterBranch.Aircraft)),
    [RosterBranch.Ship]: joinTwice(getBranchSign(RosterBranch.Ship)),
};
interface StringsSource {
    has(key: string): boolean;
    get(key: string, ...args: unknown[]): string;
}
/** What `TooltipHandler` looks for on an object of the interface. */
interface TooltipSource {
    tooltip: string;
    tooltipDetails: () => TooltipDetails;
}
/**
 * Name of the unit, what a click and a double click do, and who is out of reach.
 * @param getBottom Tells where the tooltip has to end to leave all tiles visible
 */
export function describeRosterKind(kind: RosterKind, strings: StringsSource, getBottom: () => number): TooltipSource {
    const { name, rules: { uiName }, branch } = kind, title = strings.has(uiName) ? strings.get(uiName) : name;
    return {
        tooltip: title,
        tooltipDetails: () => {
            const { units, aboard, idle } = kind, details: TooltipDetails = { title, rows: [], bottom: getBottom() };
            if (units.length) {
                details.rows.push({ icon: getBranchSign(branch), text: strings.get("TS:RosterClick"), tone: "plain" });
            }
            if (units.length > 1) {
                details.rows.push({ icon: PAIRS[branch], text: strings.get("TS:RosterDoubleClick", units.length), tone: "plain" });
            }
            if (idle) {
                details.rows.push({ icon: PixelIcons.hourglass, text: strings.get("TS:RosterIdle", idle), tone: "plain" });
            }
            if (aboard) {
                details.rows.push({ icon: PixelIcons.house, text: strings.get("TS:RosterAboard", aboard), tone: "plain" });
            }
            return details;
        },
    };
}
