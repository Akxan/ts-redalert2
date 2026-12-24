import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import { currentWeather } from "../WeatherInfo";
import { GuardedFx } from "./GuardedFx";
import { PixelPuffs } from "./PixelPuffs";
import { PIXEL_ASIDE, type Point } from "./ScreenLine";
const MAX_PUFFS = 64;
const SMOKE_ORDER = 3;
const FLOOR_ORDER = -0.4;
/** Pixels per second that a storm carries smoke, and how high above its source it blows with full force. */
const WIND_SPEED = 40;
const WIND_HEIGHT = 350;
/** Sideways way of a puff per pixel that it rises: the whole column swings, and every puff goes a little astray. */
const SWING = 0.17;
const SWING_SPEED = 2.3;
const STRAY = 0.2;
/** Longest step of a frame. After a break the smoke goes on where it was. */
const MAX_STEP = 0.25;
export interface SmokeLook {
    /** Puffs per second at match speed 1. */
    rate: number;
    /** Life of a puff at match speed 1. */
    seconds: number;
    images: number;
    /** World units per second. */
    rise: number;
    /** 0 to 1, how much of a fresh puff is filled. */
    density: number;
    /** Share of its life after which a puff thins out. */
    fadesFrom: number;
    /** Lies on the ground or on water: neither rises nor drifts. */
    isFloor: boolean;
}
interface Puff {
    x: number;
    y: number;
    z: number;
    startY: number;
    age: number;
    pace: number;
    aside: number;
    isMirrored: boolean;
}
/** Trail of puffs behind something that burns or moves, drawn with an animation of the game. */
export abstract class SmokeFx extends GuardedFx<PixelPuffs> {
    /** Oldest first. */
    private puffs: Puff[] = [];
    private look?: SmokeLook;
    private due = 1;
    private last?: Point;
    private lastSeconds = 0;
    private swing = Math.random() * Math.PI * 2;
    private isOn = true;
    private isFinished = false;
    constructor(name: string, private file: ShpFile, private palette: Palette, private gameSpeed: { value: number }) {
        super(name);
    }
    /** No new puffs. The effect removes itself when the last one is gone. */
    finishAndRemove(): void {
        this.isFinished = true;
    }
    enable(): void {
        this.isOn = true;
    }
    disable(): void {
        this.isOn = false;
    }
    protected abstract createLook(): SmokeLook;
    /** Where the smoke comes from right now. */
    protected abstract getSource(): Point;
    protected createBatch(): PixelPuffs {
        this.look = this.createLook();
        const { isFloor } = this.look;
        return new PixelPuffs(MAX_PUFFS, this.file, this.palette, isFloor ? FLOOR_ORDER : SMOKE_ORDER, isFloor);
    }
    protected draw(batch: PixelPuffs, seconds: number): boolean {
        const look = this.look!;
        const { puffs } = this;
        const dt = Math.min(MAX_STEP, seconds - this.lastSeconds) * this.gameSpeed.value;
        this.lastSeconds = seconds;
        this.move(look, dt);
        this.emit(look, dt);
        while (puffs.length && (puffs[0].age >= look.seconds || puffs.length > MAX_PUFFS)) {
            puffs.shift();
        }
        const nearer = look.isFloor ? 1 : Math.max(this.file.width, this.file.height) / 2;
        // The 3D view has smoke, foam and wakes of its own.
        for (const { x, y, z, age, isMirrored } of viewFrame.isSolid ? [] : puffs) {
            const progress = age / look.seconds;
            const left = progress < look.fadesFrom ? 1 : (1 - progress) / (1 - look.fadesFrom);
            batch.add(x, y, z, Math.min(look.images - 1, Math.floor(progress * look.images)), look.density * left, nearer, isMirrored);
        }
        return !this.isFinished || puffs.length > 0;
    }
    private move({ rise, isFloor }: SmokeLook, dt: number): void {
        const drift = (currentWeather.value?.wind ?? 0) * WIND_SPEED * PIXEL_ASIDE * dt;
        for (const puff of this.puffs) {
            puff.age += dt;
            if (!isFloor) {
                const climb = rise * puff.pace * dt;
                puff.y += climb;
                const aside = drift * puff.pace * Math.min(1, 0.25 + (puff.y - puff.startY) / WIND_HEIGHT) +
                    (climb / PIXEL_RISE) * PIXEL_ASIDE * puff.aside;
                puff.x += aside;
                puff.z -= aside;
            }
        }
    }
    /** Spreads the new puffs evenly along the way since the last frame. */
    private emit({ rate, rise, isFloor }: SmokeLook, dt: number): void {
        const { x, y, z } = this.getSource();
        const last = this.last ?? { x, y, z };
        this.last = { x, y, z };
        if (!this.isOn || this.isFinished) {
            return;
        }
        this.swing += SWING_SPEED * dt;
        this.due = Math.min(MAX_PUFFS, this.due + rate * dt);
        while (this.due >= 1) {
            this.due--;
            const age = Math.min(dt, this.due / rate);
            const back = dt > 0 ? age / dt : 0;
            const pace = 0.85 + Math.random() * 0.3;
            const startY = y + (last.y - y) * back;
            this.puffs.push({
                x: x + (last.x - x) * back, y: startY + rise * pace * age, z: z + (last.z - z) * back, startY, age, pace,
                aside: Math.sin(this.swing) * SWING + (Math.random() - 0.5) * STRAY, isMirrored: !isFloor && Math.random() < 0.5,
            });
        }
    }
}
