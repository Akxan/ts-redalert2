import { UiObject } from "@/gui/UiObject";
import { ObjectType } from "@/engine/type/ObjectType";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { countFilledSegments, countSegments, drawPixelIcon, drawPixelText, drawSegmentBar, fitText, HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { measurePixelText } from "@/engine/gfx/pixel/PixelFont";
import { PixelIcons, type PixelIcon } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { toReadableColor } from "@/engine/gfx/pixel/readableColor";
import type { AiDifficulty } from "@/game/gameopts/GameOpts";
import { aiUiNames } from "@/game/gameopts/constants";
import { formatTimeDuration } from "@/util/format";
interface NamedRules {
    name: string;
    uiName?: string;
}
interface QueueItem {
    rules: NamedRules;
    quantity: number;
    progress: number;
}
export interface StatsPlayer {
    name: string;
    isAi?: boolean;
    isHorde?: boolean;
    aiDifficulty?: AiDifficulty;
    country?: {
        name: string;
    };
    credits: number;
    defeated: boolean;
    resigned: boolean;
    color: {
        asHexString: () => string;
    };
    powerTrait?: {
        power: number;
        drain: number;
    };
    superWeaponsTrait?: {
        getAll: () => Array<{
            getTimerSeconds: () => number;
            getChargeProgress: () => number;
            rules: {
                showTimer: boolean;
                uiName: string;
            };
        }>;
    };
    production?: {
        getAllQueues: () => Array<{
            type: QueueType;
            status: QueueStatus;
            getFirst: () => QueueItem | undefined;
            getAll: () => QueueItem[];
        }>;
    };
    getOwnedObjectsByType: (type: ObjectType) => readonly unknown[];
}
interface Strings {
    get: (key: string) => string;
    has?: (key: string) => boolean;
}
interface StatsRow {
    icon: PixelIcon;
    iconColor: string;
    label: string;
    value: string;
    valueColor: string;
    /** Lit segments, undefined shows no bar. */
    filled?: number;
}
const HEADER_HEIGHT = 20;
const ROW_HEIGHT = 16;
const MAX_ROWS = 12;
const BAR_WIDTH = 4;
const PADDING = 8;
const PROGRESS_WIDTH = 41;
const SEGMENT = 4;
const GAP = 1;
const SEGMENT_COUNT = countSegments(PROGRESS_WIDTH, SEGMENT, GAP);
const { ink, steel, amber, red, green } = PixelRamps;
const queueIcons: Partial<Record<QueueType, PixelIcon>> = {
    [QueueType.Structures]: PixelIcons.house,
    [QueueType.Armory]: PixelIcons.shield,
    [QueueType.Infantry]: PixelIcons.soldier,
    [QueueType.Vehicles]: PixelIcons.tank,
    [QueueType.Aircrafts]: PixelIcons.plane,
    [QueueType.Ships]: PixelIcons.ship,
};
const countedTypes: ReadonlyArray<readonly [
    ObjectType,
    PixelIcon
]> = [
    [ObjectType.Building, PixelIcons.house],
    [ObjectType.Infantry, PixelIcons.soldier],
    [ObjectType.Vehicle, PixelIcons.tank],
    [ObjectType.Aircraft, PixelIcons.plane],
];
/** Bots only have a technical name in the simulation. */
export function getPlayerTitle({ name, isAi, isHorde, aiDifficulty }: Pick<StatsPlayer, "name" | "isAi" | "isHorde" | "aiDifficulty">, strings: Strings): string {
    if (isHorde) {
        return strings.get("TS:Zombies");
    }
    if (!isAi) {
        return name;
    }
    return strings.get((aiDifficulty !== undefined && aiUiNames.get(aiDifficulty)) || "GUI:AIDummy");
}
export function getCountryTitle(country: StatsPlayer["country"], strings: Strings): string {
    const key = country ? "Name:" + country.name : "";
    return key && strings.has?.(key) ? strings.get(key) : "";
}
/** What an observer sees of one player: money, power, forces, production and super weapons. */
export class PlayerStatsCard {
    readonly object: UiObject;
    height = HEADER_HEIGHT;
    private readonly layer: CanvasLayer;
    private readonly color: string;
    private readonly title: string;
    private readonly country: string;
    private readonly counts = new Array<number>(countedTypes.length).fill(0);
    private key = "";
    constructor(readonly player: StatsPlayer, private readonly strings: Strings, private readonly width: number) {
        this.layer = new CanvasLayer(width, HEADER_HEIGHT + MAX_ROWS * ROW_HEIGHT + 2);
        this.object = new UiObject(this.layer.mesh);
        this.color = toReadableColor(player.color.asHexString());
        this.title = getPlayerTitle(player, strings);
        this.country = getCountryTitle(player.country, strings);
    }
    get isShown(): boolean {
        return !this.player.defeated && !this.player.resigned;
    }
    update(): void {
        if (!this.isShown) {
            return;
        }
        const { player, counts } = this;
        countedTypes.forEach(([type], index) => (counts[index] = player.getOwnedObjectsByType(type).length));
        const credits = Math.floor(player.credits);
        const power = player.powerTrait?.power ?? 0;
        const drain = player.powerTrait?.drain ?? 0;
        const rows = this.readRows();
        const key = `${credits},${power},${drain},${counts.join()},${rows.map((row) => `${row.label}|${row.value}|${row.filled}|${row.valueColor}`).join()}`;
        if (key !== this.key) {
            this.key = key;
            this.height = HEADER_HEIGHT + (2 + rows.length) * ROW_HEIGHT + 2;
            this.paint(credits, power, drain, rows);
        }
    }
    private readRows(): StatsRow[] {
        const rows: StatsRow[] = [];
        for (const queue of this.player.production?.getAllQueues() ?? []) {
            const first = queue.getFirst();
            if (!first || queue.status === QueueStatus.Idle) {
                continue;
            }
            const total = queue.getAll().reduce((sum, item) => sum + item.quantity, 0);
            const isReady = queue.status === QueueStatus.Ready;
            const isHeld = queue.status === QueueStatus.OnHold;
            rows.push({
                icon: isHeld ? PixelIcons.pause : isReady ? PixelIcons.check : queueIcons[queue.type] ?? PixelIcons.house,
                iconColor: isHeld ? amber[3] : isReady ? green[4] : steel[2],
                label: this.getName(first.rules),
                value: total > 1 ? "x" + total : "",
                valueColor: steel[2],
                filled: countFilledSegments(isReady ? 1 : first.progress, SEGMENT_COUNT),
            });
        }
        for (const superWeapon of this.player.superWeaponsTrait?.getAll() ?? []) {
            if (!superWeapon.rules.showTimer) {
                continue;
            }
            const seconds = Math.max(0, Math.floor(superWeapon.getTimerSeconds()));
            const color = seconds > 0 ? amber[4] : red[5];
            rows.push({
                icon: PixelIcons.nuke,
                iconColor: color,
                label: this.strings.get(superWeapon.rules.uiName),
                value: formatTimeDuration(seconds, true),
                valueColor: color,
                filled: countFilledSegments(superWeapon.getChargeProgress(), SEGMENT_COUNT),
            });
        }
        return rows.slice(0, MAX_ROWS - 2);
    }
    private getName({ name, uiName }: NamedRules): string {
        const label = uiName ? this.strings.get(uiName) : undefined;
        return label && label !== uiName ? label : name;
    }
    private paint(credits: number, power: number, drain: number, rows: readonly StatsRow[]): void {
        const { width, height, counts, color } = this;
        const { ctx } = this.layer;
        this.layer.clear();
        ctx.fillStyle = "rgba(5, 6, 8, 0.8)";
        ctx.fillRect(BAR_WIDTH, 0, width - BAR_WIDTH, height);
        ctx.fillStyle = ink[2];
        ctx.fillRect(BAR_WIDTH, 0, width - BAR_WIDTH, HEADER_HEIGHT - 2);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, BAR_WIDTH, height);
        ctx.fillRect(BAR_WIDTH, HEADER_HEIGHT - 2, width - BAR_WIDTH, 2);
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const total = String(counts.reduce((sum, count) => sum + count, 0));
        this.paintTitle(BAR_WIDTH + PADDING, width - 2 * PADDING - measurePixelText("small", total) * 2);
        drawPixelText(ctx, total, width - PADDING, 4, { color: steel[2], align: "right" });
        let y = HEADER_HEIGHT + 3;
        const left = BAR_WIDTH + PADDING;
        drawPixelIcon(ctx, PixelIcons.coin, left, y + 1, 1, [amber[3], amber[5]]);
        drawPixelText(ctx, String(credits), left + 12, y, { color: amber[4] });
        const powerColor = drain > power ? red[5] : green[4];
        const powerLeft = Math.floor((left + width) / 2);
        drawPixelIcon(ctx, PixelIcons.bolt, powerLeft, y + 1, 1, [powerColor]);
        drawPixelText(ctx, `${power}/${drain}`, powerLeft + 12, y, { color: powerColor });
        y += ROW_HEIGHT;
        const cellWidth = Math.floor((width - left - 2) / countedTypes.length);
        countedTypes.forEach(([, icon], index) => {
            const isEmpty = counts[index] === 0;
            drawPixelIcon(ctx, icon, left + index * cellWidth, y + 2, 1, [isEmpty ? steel[0] : steel[2], ink[0]]);
            drawPixelText(ctx, String(counts[index]), left + index * cellWidth + 11, y, { color: isEmpty ? steel[0] : steel[4] });
        });
        for (const row of rows) {
            y += ROW_HEIGHT;
            this.paintRow(row, left, y);
        }
        this.layer.commit();
    }
    /** The country follows the name where it fits: bots of the same level share one name. */
    private paintTitle(left: number, right: number): void {
        const { ctx } = this.layer;
        ctx.font = `600 12px ${HUD_FONT}`;
        const title = fitText(ctx, this.title, right - left);
        ctx.fillText(title, left, 10);
        const countryLeft = left + Math.ceil(ctx.measureText(title).width) + PADDING;
        ctx.font = `400 11px ${HUD_FONT}`;
        if (this.country && countryLeft + ctx.measureText(this.country).width <= right) {
            ctx.fillStyle = steel[2];
            ctx.fillText(this.country, countryLeft, 10);
        }
    }
    private paintRow({ icon, iconColor, label, value, valueColor, filled }: StatsRow, left: number, y: number): void {
        const { ctx } = this.layer;
        const barLeft = this.width - PADDING - PROGRESS_WIDTH + 2;
        drawPixelIcon(ctx, icon, left, y + 1, 1, [iconColor, ink[0]]);
        const valueRight = barLeft - 5;
        const valueWidth = value ? drawPixelText(ctx, value, valueRight, y, { color: valueColor, align: "right" }) : 0;
        ctx.font = `400 11px ${HUD_FONT}`;
        ctx.fillStyle = steel[3];
        ctx.fillText(fitText(ctx, label, valueRight - valueWidth - 5 - left - 12), left + 12, y + 6);
        if (filled !== undefined) {
            drawSegmentBar(ctx, {
                x: barLeft,
                y: y + 2,
                width: PROGRESS_WIDTH,
                height: 6,
                segment: SEGMENT,
                gap: GAP,
                progress: filled / SEGMENT_COUNT,
                on: this.color,
                off: ink[3],
            });
        }
    }
    dispose(): void {
        this.layer.dispose();
    }
}
