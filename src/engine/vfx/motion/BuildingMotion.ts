import { Glide } from "./Glide";
import { PIXEL_RIGHT, type Motion } from "./Motion";
import type { MotionStage } from "./MotionStage";
import { Recoil } from "./Recoil";
import type { Shot } from "./Shot";
const RADIANS = Math.PI / 180;
/** Seconds between two steps of a shiver, and how long it lasts. */
const BEAT = 0.045;
const SHIVER_SECONDS = [0.18, 0.42] as const;
/** Weaker knocks do not move a wall. */
const NOTICEABLE = 0.55;
const VIOLENT = 1.7;
/** Seconds of rest between two shivers, a building under heavy fire must stay readable. */
const REST_SECONDS = 0.5;
/** Without a barrel of its own the whole turret gives way a little. */
const TURRET_SLIDE = 0.3;
/** A building trembles when something heavy hits it, and its turret works like the one of a tank. */
export class BuildingMotion implements Motion {
    private readonly gun = new Glide();
    private readonly recoil = new Recoil();
    private left = 0;
    private rest = 0;
    private force = 0;
    private shownX = 0;
    private aimed = false;
    /**
     * @param unit Game object, only read
     * @param drawn Its entity in the scene
     */
    constructor(private readonly unit: any, private readonly drawn: any) { }
    update(stage: MotionStage): void {
        this.rest = Math.max(0, this.rest - stage.dt);
        if (this.left > 0) {
            this.left = Math.max(0, this.left - stage.dt);
            const width = this.left === 0 ? 0 : this.force >= VIOLENT && this.left > SHIVER_SECONDS[0] ? 2 : 1;
            this.show(Math.ceil(this.left / BEAT) % 2 === 0 ? -width : width);
        }
        const { drawn } = this;
        if (drawn.turretRot && this.unit.turretTrait && this.unit.rules.turretAnimIsVoxel) {
            this.gun.follow(this.unit.turretTrait.facing, stage);
            this.recoil.step(stage.dt);
            drawn.recoil = this.recoil.offset;
            if (this.gun.behind !== 0 || this.recoil.offset !== 0 || this.aimed) {
                this.aim();
            }
        }
    }
    fire(shot: Shot): void {
        this.recoil.start(shot.slide, shot.seconds);
    }
    knock(_x: number, _z: number, force: number): void {
        if (force >= NOTICEABLE && (this.rest === 0 || force > this.force)) {
            this.force = force;
            this.left = Math.min(SHIVER_SECONDS[1], SHIVER_SECONDS[0] + force * 0.12);
            this.rest = this.left + REST_SECONDS;
        }
    }
    reset(): void {
        this.left = this.rest = 0;
        this.show(0);
        this.gun.reset();
        this.recoil.reset();
        if (this.aimed) {
            this.aim();
        }
    }
    leave(): undefined {
        this.show(0);
    }
    private show(right: number): void {
        if (right !== this.shownX) {
            this.shownX = right;
            const { poseObj } = this.drawn;
            poseObj.position.set(right * PIXEL_RIGHT, 0, -right * PIXEL_RIGHT);
            poseObj.updateMatrix();
        }
    }
    private aim(): void {
        const { turretRot, turretBarrel } = this.drawn;
        const { behind } = this.gun;
        const { offset } = this.recoil;
        const angle = (this.unit.turretTrait.facing + behind) * RADIANS;
        turretRot.rotation.y = angle;
        if (turretBarrel) {
            turretBarrel.position.z = offset;
            turretBarrel.updateMatrix();
        }
        else {
            turretRot.position.set(Math.sin(angle) * offset * TURRET_SLIDE, 0, Math.cos(angle) * offset * TURRET_SLIDE);
        }
        turretRot.updateMatrix();
        this.aimed = behind !== 0 || offset !== 0;
    }
}
