import { GameSpeed } from "@/game/GameSpeed";
import { formatTimeDuration } from "@/util/format";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
import type { TooltipDetails } from "@/gui/screen/game/worldInteraction/TooltipDetails";
const MIN_BUILD_TICKS = 54;
interface BuildableRules {
    uiName: string;
    cost?: number;
    power?: number;
    wall?: boolean;
    buildTimeMultiplier?: number;
    rechargeTime?: number;
}
interface BuildSpeedRules {
    buildSpeed: number;
    multipleFactory: number;
    wallBuildSpeedCoefficient: number;
}
interface BuildSpeedSource {
    buildSpeedModifier: number;
    getQueueTypeForObject(rules: BuildableRules): number;
    getFactoryTypeForQueueType(queueType: number): number;
    getFactoryCount(factoryType: number): number;
}
interface SidebarItem {
    target: {
        type: SidebarItemTargetType;
        rules: BuildableRules;
    };
    progress: number;
    status: SidebarItemStatus;
    repeat?: RepeatState;
}
interface StringsSource {
    get(key: string, ...args: unknown[]): string;
}
/** Same formula as ProductionTrait, which only knows the time while something is being built. Zero means it cannot be told. */
export function estimateBuildSeconds(rules: BuildableRules, cost: number, production: BuildSpeedSource, general: BuildSpeedRules): number {
    const factoryType = production.getFactoryTypeForQueueType(production.getQueueTypeForObject(rules));
    const factoryBonus = Math.pow(general.multipleFactory, Math.max(0, production.getFactoryCount(factoryType) - 1));
    const wallBonus = rules.wall ? general.wallBuildSpeedCoefficient : 1;
    const ticksPerThousand = 60 * general.buildSpeed * GameSpeed.BASE_TICKS_PER_SECOND;
    const ticks = ((cost / 1000) * ticksPerThousand * factoryBonus * wallBonus * (rules.buildTimeMultiplier ?? 1)) / production.buildSpeedModifier;
    if (!Number.isFinite(ticks)) {
        return 0;
    }
    return Math.max(MIN_BUILD_TICKS, Math.floor(ticks / MIN_BUILD_TICKS) * MIN_BUILD_TICKS) / GameSpeed.BASE_TICKS_PER_SECOND;
}
function readTotalSeconds(item: SidebarItem, cost: number | undefined, sidebarModel: any): number {
    const rules = item.target.rules;
    if (item.target.type === SidebarItemTargetType.Special) {
        return 60 * (rules.rechargeTime ?? 0);
    }
    const production = sidebarModel.player?.production;
    const general = sidebarModel.game?.rules?.general;
    return cost !== undefined && production && general ? estimateBuildSeconds(rules, cost, production, general) : 0;
}
/** Name, price, power balance and time of a build icon. The time counts down while the item is in the works. */
export function describeSidebarItem(item: SidebarItem, sidebarModel: any, strings: StringsSource): TooltipDetails {
    const rules = item.target.rules;
    const details: TooltipDetails = { title: strings.get(rules.uiName), rows: [] };
    const cost = rules.cost === undefined ? undefined : sidebarModel.computePurchaseCost?.(rules) ?? rules.cost;
    if (cost !== undefined) {
        details.rows.push({ icon: PixelIcons.coin, text: "$" + cost, tone: "cost" });
    }
    const totalSeconds = readTotalSeconds(item, cost, sidebarModel);
    const working = item.status === SidebarItemStatus.Started || item.status === SidebarItemStatus.OnHold;
    if (totalSeconds > 0 && item.status !== SidebarItemStatus.Ready) {
        const seconds = Math.ceil(working ? (1 - item.progress) * totalSeconds : totalSeconds);
        details.rows.push({ icon: working ? PixelIcons.hourglass : PixelIcons.clock, text: formatTimeDuration(seconds, true), tone: "plain" });
    }
    if (rules.power) {
        details.rows.push({ icon: PixelIcons.bolt, text: rules.power > 0 ? "+" + rules.power : String(rules.power), tone: rules.power > 0 ? "good" : "bad" });
    }
    if (item.repeat === RepeatState.On) {
        details.note = { icon: PixelIcons.repeat, text: strings.get("TS:RepeatOn"), tone: "good" };
    }
    else if (item.repeat === RepeatState.Waiting) {
        details.note = { icon: PixelIcons.repeat, text: strings.get("TS:RepeatWaiting"), tone: "cost" };
    }
    return details;
}
