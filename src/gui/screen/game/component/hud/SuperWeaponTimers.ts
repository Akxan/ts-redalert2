import * as THREE from "three";
import { UiObject } from "@/gui/UiObject";
import type { UiComponentProps } from "@/gui/jsx/UiComponent";
import type { Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { HtmlContainer } from "@/gui/HtmlContainer";
import { GameSpeed } from "@/game/GameSpeed";
import { HordePhase, type HordeTrait } from "@/game/horde/HordeTrait";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { toReadableColor } from "@/engine/gfx/pixel/readableColor";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
import { LARGE_TIMER, TIMER_HEIGHT, TIMER_WIDTH, TimerPanel, type TimerEntry } from "@/gui/screen/game/component/hud/TimerPanel";
type Player = {
    defeated: boolean;
    /** Of the dead. */
    horde?: HordeTrait;
    color: {
        asHexString: () => string;
    };
    superWeaponsTrait?: {
        getAll: () => Array<{
            getTimerSeconds: () => number;
            getChargeProgress: () => number;
            status: SuperWeaponStatus;
            rules: {
                showTimer: boolean;
                uiName: string;
            };
        }>;
    };
    powerTrait?: {
        getBlackoutDuration: () => number;
    };
};
type CountdownTimer = {
    isRunning: () => boolean;
    getSeconds: () => number;
    text?: string;
};
type StalemateDetectTrait = {
    isStale: () => boolean;
    getCountdownTicks: () => number;
};
type SuperWeaponTimersProps = UiComponentProps & {
    x?: number;
    y?: number;
    zIndex?: number;
    width: number;
    height: number;
    players: Player[];
    localPlayer?: Player;
    countdownTimer: CountdownTimer;
    stalemateDetectTrait?: StalemateDetectTrait;
    strings: {
        get: (key: string, ...args: unknown[]) => string;
    };
};
type TimerRow = {
    panel: TimerPanel;
    object: UiObject;
    shownAt?: number;
};
const UPDATE_INTERVAL = 125;
const BLINK_INTERVAL = 250;
const ROW_SPACING = 2;
const BOTTOM_MARGIN = 6;
const REVEAL_STEPS = 4;
const REVEAL_INTERVAL = 45;
/** What the row of the waves says. In a break the countdown stands beside it, otherwise how many are left. */
export function tellWave(strings: SuperWeaponTimersProps["strings"], { phase, wave, left, opts: { waves } }: Pick<HordeTrait, "phase" | "wave" | "left" | "opts">): { label: string; text?: string } {
    const isBreak = phase === HordePhase.Break, of = waves ? [wave, waves] : [wave];
    return { label: strings.get(isBreak ? waves ? "TS:ZombieNext" : "TS:ZombieNextEndless" : waves ? "TS:ZombieWaveOf" : "TS:ZombieWave", ...of), text: isBreak ? undefined : strings.get("TS:ZombieLeft", left) };
}
export class SuperWeaponTimers extends HudPart<SuperWeaponTimersProps> {
    private readonly rows: TimerRow[] = [];
    private readonly entry: TimerEntry = { label: "", seconds: 0, color: "", friendly: false };
    private lastUpdate?: number;
    private shownRows = 0;
    private lit = false;
    private waveRow?: TimerRow;
    private isWaveShown = false;
    /** Height of all rows up to now, from below. */
    private used = BOTTOM_MARGIN;
    createUiObject() {
        const obj = new UiObject(new THREE.Object3D(), new HtmlContainer());
        obj.setPosition(this.props.x || 0, this.props.y || 0);
        return obj;
    }
    defineChildren() {
        return [];
    }
    protected animate(now: number): void {
        this.revealRows(now);
        if (this.lastUpdate !== undefined && now - this.lastUpdate < UPDATE_INTERVAL) {
            return;
        }
        this.lastUpdate = now;
        this.lit = !isUiMotionOn() || Math.floor(now / BLINK_INTERVAL) % 2 === 0;
        const { players, localPlayer, countdownTimer, stalemateDetectTrait, strings } = this.props;
        this.shownRows = 0;
        this.used = BOTTOM_MARGIN;
        // The waves have the lowest place, so that they always stand at the same one.
        const horde = players.find((player) => player.horde)?.horde;
        this.isWaveShown = !!horde && horde.phase !== HordePhase.Over;
        if (this.isWaveShown) {
            this.showHorde(horde!);
        }
        this.waveRow?.object.setVisible(this.isWaveShown);
        if (stalemateDetectTrait?.isStale()) {
            this.fillEntry(strings.get("TS:StalemateTimer"), stalemateDetectTrait.getCountdownTicks() / GameSpeed.BASE_TICKS_PER_SECOND, PixelRamps.red[5]);
            this.showEntry();
        }
        if (countdownTimer.isRunning()) {
            this.fillEntry(countdownTimer.text === undefined ? "" : strings.get(countdownTimer.text), countdownTimer.getSeconds(), toReadableColor(localPlayer?.color.asHexString() ?? "white"));
            this.showEntry();
        }
        for (const player of players) {
            if (!player.defeated) {
                this.showPlayer(player);
            }
        }
        for (let i = this.shownRows; i < this.rows.length; i++) {
            this.rows[i].object.setVisible(false);
            this.rows[i].shownAt = undefined;
        }
    }
    /** On the screen. */
    getBounds(): Rect | undefined {
        const { x, y } = this.getUiObject().getPosition(), { width, height } = this.props, { used, isWaveShown } = this, widest = isWaveShown ? LARGE_TIMER.width : TIMER_WIDTH;
        return isWaveShown || this.shownRows ? { x: x + width - widest, y: y + height - used, width: widest, height: used } : undefined;
    }
    /** The next wave of the dead and the time until it comes, or how many of the present one are left. */
    private showHorde(horde: HordeTrait): void {
        const { entry, props: { strings, height } } = this, { label, text } = tellWave(strings, horde);
        this.fillEntry(label, horde.secondsLeft, PixelRamps.olive[5]);
        entry.progress = horde.getProgress(horde.tick);
        entry.text = text;
        this.used += LARGE_TIMER.height + ROW_SPACING;
        this.waveRow ??= this.addRow(new TimerPanel(LARGE_TIMER), height - this.used);
        this.waveRow.panel.update(entry, this.lit);
    }
    private showPlayer(player: Player): void {
        const { localPlayer, strings } = this.props;
        const blackoutSeconds = (player.powerTrait?.getBlackoutDuration() ?? 0) / GameSpeed.BASE_TICKS_PER_SECOND;
        const superWeapons = player.superWeaponsTrait?.getAll();
        if (!superWeapons?.length && !blackoutSeconds) {
            return;
        }
        const color = toReadableColor(player.color.asHexString());
        for (const superWeapon of superWeapons ?? []) {
            if (superWeapon.rules.showTimer) {
                this.fillEntry(strings.get(superWeapon.rules.uiName), superWeapon.getTimerSeconds(), color);
                this.entry.progress = superWeapon.getChargeProgress();
                this.entry.friendly = player === localPlayer;
                this.entry.paused = superWeapon.status === SuperWeaponStatus.Paused;
                this.entry.dueText = strings.get("TXT_READY");
                this.showEntry();
            }
        }
        if (blackoutSeconds) {
            this.fillEntry(strings.get("MSG:BlackoutTimer"), blackoutSeconds, color);
            this.showEntry();
        }
    }
    private fillEntry(label: string, seconds: number, color: string): void {
        const { entry } = this;
        entry.label = label;
        entry.seconds = seconds;
        entry.color = color;
        entry.progress = undefined;
        entry.text = undefined;
        entry.friendly = false;
        entry.paused = false;
        entry.dueText = undefined;
    }
    /** Rows are stacked upwards and reused, `entry` only carries the values into the panel. */
    private showEntry(): void {
        const index = this.shownRows, { height } = this.props;
        if (this.used + TIMER_HEIGHT + ROW_SPACING > height) {
            return;
        }
        this.shownRows++;
        this.used += TIMER_HEIGHT + ROW_SPACING;
        const row = this.rows[index] ??= this.addRow(new TimerPanel(), 0);
        row.object.setPosition(row.object.getPosition().x, height - this.used);
        row.panel.update(this.entry, this.lit);
        if (!row.object.isVisible()) {
            row.object.setVisible(true);
        }
    }
    private addRow(panel: TimerPanel, y: number): TimerRow {
        const { width, zIndex = 0 } = this.props, object = new UiObject(panel.layer.mesh);
        object.setPosition(width - panel.style.width, y);
        object.setZIndex(zIndex);
        object.setVisible(false);
        this.getUiObject().add(object);
        return { panel, object };
    }
    private revealRows(now: number): void {
        for (let i = 0; i < this.shownRows; i++) {
            const row = this.rows[i];
            if (row.shownAt === undefined) {
                row.shownAt = isUiMotionOn() ? now : -Infinity;
            }
            const step = Math.min(REVEAL_STEPS, 1 + Math.floor((now - row.shownAt) / REVEAL_INTERVAL));
            row.panel.layer.setRevealedWidth((TIMER_WIDTH * step) / REVEAL_STEPS);
        }
    }
    onDispose() {
        [...this.rows, this.waveRow].forEach((row) => row?.panel.dispose());
    }
}
