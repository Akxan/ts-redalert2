import { SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
export enum TabLamp {
    Off = 0,
    Idle = 1,
    Building = 2,
    OnHold = 3,
    Ready = 4
}
export interface TabActivity {
    lamp: TabLamp;
    /** Progress of the item that is furthest, 0..1. */
    progress: number;
}
interface TabItem {
    target: {
        type: SidebarItemTargetType;
    };
    status: SidebarItemStatus;
    progress: number;
}
function getLamp(item: TabItem): TabLamp {
    if (item.status === SidebarItemStatus.Ready) {
        return TabLamp.Ready;
    }
    // Super weapons charge all the time, that is not worth a lamp.
    if (item.target.type === SidebarItemTargetType.Special) {
        return TabLamp.Idle;
    }
    switch (item.status) {
        case SidebarItemStatus.OnHold:
            return TabLamp.OnHold;
        case SidebarItemStatus.Started:
            return TabLamp.Building;
        default:
            return TabLamp.Idle;
    }
}
/** What goes on behind a tab. The most urgent item decides the lamp. */
export function readTabActivity(items: readonly TabItem[], target: TabActivity): TabActivity {
    target.lamp = items.length ? TabLamp.Idle : TabLamp.Off;
    target.progress = 0;
    for (const item of items) {
        const lamp = getLamp(item);
        target.lamp = Math.max(target.lamp, lamp);
        if (lamp === TabLamp.Building || lamp === TabLamp.OnHold) {
            target.progress = Math.max(target.progress, item.progress);
        }
    }
    return target;
}
