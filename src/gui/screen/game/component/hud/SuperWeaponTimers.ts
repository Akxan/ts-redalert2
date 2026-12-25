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
import { TIMER_HEIGHT, TIMER_WIDTH, TimerPanel, type TimerEntry } from "@/gui/screen/game/component/hud/TimerPanel";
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
export class SuperWeaponTimers extends HudPart<SuperWeaponTimersProps> {
    private readonly rows: TimerRow[] = [];
    private readonly entry: TimerEntry = { label: "", seconds: 0, color: "", friendly: false };
    private lastUpdate?: number;
    private shownRows = 0;
    private lit = false;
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
        if (stalemateDetectTrait?.isStale()) {
            this.fillEntry(strings.get("TS:StalemateTimer"), stalemateDetectTrait.getCountdownTicks() / GameSpeed.BASE_TICKS_PER_SECOND, PixelRamps.red[5]);
            this.showEntry();
        }
        if (countdownTimer.isRunning()) {
            this.fillEntry(countdownTimer.text === undefined ? "" : strings.get(countdownTimer.text), countdownTimer.getSeconds(), toReadableColor(localPlayer?.color.asHexString() ?? "white"));
            this.showEntry();
        }
        for (const player of players) {
            player.horde && this.showHorde(player.horde);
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
        const { x, y } = this.getUiObject().getPosition(), { width, height } = this.props;
        const used = BOTTOM_MARGIN + this.shownRows * (TIMER_HEIGHT + ROW_SPACING);
        return this.shownRows ? { x: x + width - TIMER_WIDTH, y: y + height - used, width: TIMER_WIDTH, height: used } : undefined;
    }
    /** The next wave of the dead and the time until it comes, or how many of the present one are left. */
    private showHorde(horde: HordeTrait): void {
        const { strings } = this.props, { phase, wave, opts: { waves }, tick } = horde;
        if (phase === HordePhase.Over) {
            return;
        }
        this.fillEntry(waves ? strings.get("TS:ZombieWaveOf", wave, waves) : strings.get("TS:ZombieWave", wave), (horde.phaseEnd - tick) / GameSpeed.BASE_TICKS_PER_SECOND, toReadableColor(horde.owner.color.asHexString()));
        this.entry.progress = horde.getProgress(tick);
        this.entry.text = phase === HordePhase.Wave ? strings.get("TS:ZombieLeft", horde.left) : undefined;
        this.showEntry();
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
        const index = this.shownRows;
        if ((index + 1) * (TIMER_HEIGHT + ROW_SPACING) + BOTTOM_MARGIN > this.props.height) {
            return;
        }
        this.shownRows++;
        const row = this.rows[index] ?? this.createRow(index);
        row.panel.update(this.entry, this.lit);
        if (!row.object.isVisible()) {
            row.object.setVisible(true);
        }
    }
    private createRow(index: number): TimerRow {
        const { width, height, zIndex = 0 } = this.props;
        const panel = new TimerPanel();
        const object = new UiObject(panel.layer.mesh);
        object.setPosition(width - TIMER_WIDTH, height - BOTTOM_MARGIN - (index + 1) * (TIMER_HEIGHT + ROW_SPACING));
        object.setZIndex(zIndex);
        object.setVisible(false);
        const row: TimerRow = { panel, object };
        this.rows.push(row);
        this.getUiObject().add(object);
        return row;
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
        this.rows.forEach((row) => row.panel.dispose());
    }
}
