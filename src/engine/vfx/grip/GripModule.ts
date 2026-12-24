import type { ChronoContext } from "../chrono/ChronoContext";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { ArmMesh } from "./ArmMesh";
import { Grip } from "./Grip";
/** Seconds in which somebody has to say that the hull goes down with the squid, else it lets go at once. */
const WAITING = 0.2;
/** World units between a ship that is lost and its wreck. */
const SAME_PLACE = 120;
interface Hold {
    readonly unit: any;
    readonly grip: Grip;
    /** The last shaking of the ship that it knows of. */
    rocking?: number;
    /** Seconds since the ship has been destroyed. */
    lost: number;
}
/** Squids that hold ships, in the 3D view: real arms instead of the flat picture that lies over the ship. */
export class GripModule implements VfxModule {
    readonly name = "grip";
    private ctx!: ChronoContext;
    private world?: VfxWorld;
    private mesh?: ArmMesh;
    private stage?: typeof viewFrame.stage;
    /** There is an animal of the sea in this match. */
    private isWanted = false;
    private readonly holds = new Map<any, Hold>();
    /** They let go, or the ship is gone. */
    private readonly others: Hold[] = [];
    init(ctx: VfxContext): void {
        this.ctx = ctx as ChronoContext;
        ctx.signals.founder.on(({ x, z, hull, seconds }) => {
            // It may be said before the ship is missed here.
            for (const { grip, unit, lost } of [...this.holds.values(), ...this.others]) {
                const { x: ux, z: uz } = unit.position.worldPosition;
                if (lost < WAITING && !grip.isLeaving && !grip.isDragging && Math.hypot(ux - x, uz - z) < SAME_PLACE) {
                    grip.drag(hull, seconds);
                }
            }
        });
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const objects = world.game.getWorld(), look = world.guard((thing: any) => {
            this.isWanted ||= !!thing.rules?.organic && !!thing.rules.naval;
        });
        objects.getAllObjects().forEach(look);
        objects.onObjectSpawned.subscribe(look);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(look));
    }
    update({ dt, time }: VfxFrame): void {
        const { world, holds, others } = this;
        if (!world || !this.isWanted || !this.prepare()) {
            return;
        }
        for (const unit of world.scan.vehicles) {
            if (!holds.has(unit) && isHeld(unit)) {
                this.begin(unit, world);
            }
        }
        const mesh = this.mesh!;
        mesh.begin();
        if (!holds.size && !others.length) {
            mesh.end();
            return;
        }
        for (const [unit, hold] of holds) {
            const figure = this.ctx.models.find(unit);
            if (!unit.isSpawned || unit.isDestroyed || !isHeld(unit) || !figure) {
                holds.delete(unit);
                others.push(hold);
                this.showPicture(unit, true);
                if (unit.isSpawned && !unit.isDestroyed) {
                    hold.grip.letGo();
                }
                continue;
            }
            const facing = unit.rocking?.facing;
            if (facing !== hold.rocking && (hold.rocking = facing) !== undefined) {
                hold.grip.squeeze();
            }
            this.showPicture(unit, false);
            hold.grip.follow(figure);
            hold.grip.update(dt, time);
            figure.isVisible && hold.grip.draw(mesh);
        }
        for (let i = others.length - 1; i >= 0; i--) {
            const { grip } = others[i];
            if ((others[i].lost += dt) > WAITING && !grip.isDragging) {
                grip.letGo();
            }
            grip.update(dt, time);
            grip.draw(mesh);
            if (grip.isGone) {
                grip.remove();
                others.splice(i, 1);
            }
        }
        mesh.end();
    }
    rehearse(): void {
        this.prepare();
    }
    dispose(): void {
        this.clear();
    }
    private begin(unit: any, world: VfxWorld): void {
        const { ctx } = this, figure = ctx.models.find(unit), { x, z } = unit.position.worldPosition;
        if (figure?.isInView && world.isRevealed(x, z)) {
            this.holds.set(unit, { unit, grip: new Grip(ctx, figure, unit.parasiteableTrait.getParasite(), ctx.quality.tier), rocking: unit.rocking?.facing, lost: 0 });
        }
    }
    /** The 3D view can come and go at any time. */
    private prepare(): boolean {
        const { stage } = viewFrame, isWanted = viewFrame.isSolid && !!stage && this.ctx.models.isShown;
        if (this.mesh && (!isWanted || this.stage !== stage)) {
            this.clear();
        }
        if (isWanted && !this.mesh) {
            this.mesh = new ArmMesh(stage!);
            this.stage = stage;
            stage!.prepareShaders();
        }
        return isWanted;
    }
    private clear(): void {
        this.holds.forEach(({ grip, unit }) => {
            grip.remove();
            this.showPicture(unit, true);
        });
        this.others.forEach(({ grip }) => grip.remove());
        this.holds.clear();
        this.others.length = 0;
        this.mesh?.dispose();
        this.mesh = undefined;
    }
    private showPicture(unit: any, isShown: boolean): void {
        const picture = this.world?.renderableManager.getRenderableByGameObject(unit)?.squidGrabAnim;
        if (picture) {
            picture.isOnlyHeard = !isShown;
        }
    }
}
/** The arms of an animal hold it. Machines that crawl into something are not seen. */
function isHeld(unit: any): boolean {
    const trait = unit.parasiteableTrait;
    return !!trait?.isInfested() && !!trait.getParasite()?.rules.organic;
}
