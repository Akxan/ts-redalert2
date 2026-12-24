import type { HudSymbolName } from "@/gui/screen/game/component/hud/icons/hudSymbols";
import { CommandBarButtonType } from "./CommandBarButtonType";
export interface CommandButtonConfig {
    type: CommandBarButtonType;
    icon: string;
    symbol: HudSymbolName;
    /** The game has no picture for it, so the symbol is always drawn. */
    isOwnIdea?: boolean;
    tooltip: (e: {
        get: (key: string) => string;
    }) => string;
}
export const commandButtonConfigs: CommandButtonConfig[] = [
    {
        type: CommandBarButtonType.Team01,
        icon: "button00.shp",
        symbol: "team1",
        tooltip: (e) => e.get("tip:team01"),
    },
    {
        type: CommandBarButtonType.Team02,
        icon: "button01.shp",
        symbol: "team2",
        tooltip: (e) => e.get("tip:team02"),
    },
    {
        type: CommandBarButtonType.Team03,
        icon: "button02.shp",
        symbol: "team3",
        tooltip: (e) => e.get("tip:team03"),
    },
    {
        type: CommandBarButtonType.TypeSelect,
        icon: "button03.shp",
        symbol: "sameType",
        tooltip: (e) => e.get("tip:typeselect"),
    },
    {
        type: CommandBarButtonType.AttackMove,
        icon: "button04.shp",
        symbol: "attackMove",
        isOwnIdea: true,
        tooltip: (e) => e.get("TS:AttackMoveTip"),
    },
    {
        type: CommandBarButtonType.Deploy,
        icon: "button04.shp",
        symbol: "deploy",
        tooltip: (e) => e.get("tip:deploy"),
    },
    {
        type: CommandBarButtonType.Guard,
        icon: "button06.shp",
        symbol: "guard",
        tooltip: (e) => e.get("tip:guard"),
    },
    {
        type: CommandBarButtonType.Beacon,
        icon: "button07.shp",
        symbol: "beacon",
        tooltip: (e) => e.get("tip:beacon"),
    },
    {
        type: CommandBarButtonType.Stop,
        icon: "button08.shp",
        symbol: "stop",
        tooltip: (e) => e.get("tip:stop"),
    },
    {
        type: CommandBarButtonType.PlanningMode,
        icon: "button09.shp",
        symbol: "waypoints",
        tooltip: (e) => e.get("tip:planningmode"),
    },
    {
        type: CommandBarButtonType.Cheer,
        icon: "button10.shp",
        symbol: "cheer",
        tooltip: (e) => e.get("tip:cheer"),
    },
    {
        type: CommandBarButtonType.ReplayRewind,
        icon: "rewind.shp",
        symbol: "rewind",
        tooltip: (e) => e.get("tip:replayrewind"),
    },
    {
        type: CommandBarButtonType.ReplayPlay,
        icon: "play.shp",
        symbol: "play",
        tooltip: (e) => e.get("tip:play"),
    },
    {
        type: CommandBarButtonType.ReplayPause,
        icon: "pause.shp",
        symbol: "pause",
        tooltip: (e) => e.get("tip:pause"),
    },
    {
        type: CommandBarButtonType.ReplaySpeed,
        icon: "ffwd.shp",
        symbol: "speed",
        tooltip: (e) => e.get("tip:replayspeed"),
    },
];
