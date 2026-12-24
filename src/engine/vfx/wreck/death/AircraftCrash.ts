import type { CrashTrails } from "../damage/CrashTrails";
import type { WreckTools } from "../WreckTools";
import { CRASHES, type CrashFate } from "./aircraft/crashes";
import { CrashScene, type Craft } from "./aircraft/CrashScene";
import { getCrashChances } from "./aircraft/fates";
import type { MachineEnd } from "./machine/MachineScene";
import { Variety } from "./Variety";
const MAX_SCENES = 6;
/** Whatever is hit farther away from the screen than this only leaves a trail, in pixels. */
const MARGIN = 420;
/** Aircraft on their way down that break, burn and spin before the eyes of the player. */
export class AircraftCrash {
    readonly fates: Variety<CrashFate>;
    private scenes = new Map<object, CrashScene>();
    /** @param sink What to do with a craft that falls into the water */
    constructor(private tools: WreckTools, private trails: CrashTrails, private sink: (end: MachineEnd) => void) {
        this.fates = new Variety(tools.ctx.random);
    }
    get count(): number {
        return this.scenes.size;
    }
    /**
     * Takes over from the match. False if it cannot be shown here, then the match goes on showing its own picture.
     * @param key Anything that stands for this aircraft
     */
    start(key: object, craft: Craft, end: MachineEnd): boolean {
        const { ctx, art, solids } = this.tools;
        const { look, type = "", x, y, z } = end;
        if (!look || this.scenes.size >= MAX_SCENES || !solids.canShowMachines || !ctx.view.contains(x, y, z, MARGIN)) {
            return false;
        }
        const machine = art.getMachine(look);
        const row = machine && art.takeRow(solids.palette, look, machine.paints, end.color);
        if (!machine || row === undefined) {
            return false;
        }
        solids.makeRoom(4);
        const scene = CrashScene.start(this.tools, machine, row, end, craft, this.sink);
        if (!scene) {
            return false;
        }
        craft.hide();
        this.scenes.set(key, scene);
        const fate = this.fates.choose(type, getCrashChances(craft.kind, end.blow.cause, scene.hasRotor)) ?? "burst";
        CRASHES[fate](scene);
        ctx.signals.ruin.emit({
            x, y, z, fate, unit: key, locate: (front, left, up) => scene.isThere ? scene.locate(front, left, up) : undefined,
            // The people in an airship sit in its cabin, and that is on the ground when the match says so.
            isFalling: () => scene.isFlying && craft.kind !== "airship",
        });
        this.trails.follow(scene, {
            get place() {
                return scene.locate(scene.smokeFrom, 0, 0.6);
            },
            get direction() {
                return scene.heading;
            },
            get isFalling() {
                return scene.isFlying;
            },
            get isHidden() {
                return craft.isHidden;
            },
            length: (machine.max[0] - machine.min[0]) * 0.3, size: end.size, color: end.color,
        });
        return true;
    }
    /** The match has let it hit the ground. True if its end is shown here. */
    land(key: object): boolean {
        const scene = this.scenes.get(key);
        scene?.arrive();
        return !!scene;
    }
    update(dt: number): void {
        for (const [key, scene] of this.scenes) {
            scene.update(dt);
            if (!scene.isFlying && !scene.craft.isFalling) {
                this.scenes.delete(key);
            }
        }
    }
    clear(): void {
        this.scenes.clear();
    }
}
