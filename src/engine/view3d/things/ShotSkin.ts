import * as THREE from 'three';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import type { Figure } from '../model/Figure';
import { ClipPlayer } from './ClipPlayer';
import type { Cover } from './Cover';
import { Grime } from './Grime';
import { hash } from './hash';
import { hideFire } from './look';
import { findPersonScale, findVehicleScale } from './proportions';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
/** Whoever leaps at a victim is a shot of the match for as long as the leap takes. */
const LEAPS: Record<string, { name: string; clip: string; findScale: typeof findPersonScale }> = {
    DRONP: { name: 'DRON', clip: 'Jump', findScale: findVehicleScale },
    DOGP: { name: 'DOG', clip: 'FireUp', findScale: findPersonScale },
    ADOGP: { name: 'ADOG', clip: 'FireUp', findScale: findPersonScale },
};
/** How far torpedoes run below the surface, in shares of their thickness: only the back shows. */
const SWIMMERS = /^(SUBT|TORPEDO)$/;
const DRAUGHT = 0.44;
/** These models stand upright, they fly straight up and down. */
const UPRIGHT = /^NKMSL/;
/** A living body does not point its head at the ground when it comes down. */
const LEAP_PITCH = 0.45;
/** World units per tick below which the way says nothing about the direction. */
const LEAST_WAY = 0.5;
/** Rockets leave their tube a little upwards and turn into their way, in shares of the rest per second. */
const LAUNCH_PITCH = 0.22;
const TURNING = 10;
/** Shells and rockets are bare steel, whoever has fired them. */
const STEEL = 0x858a8c;
const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(0, 0, 1);
const pitched = new THREE.Quaternion();
const goal = new THREE.Quaternion();
/** Shells, rockets, bombs and torpedoes on their way. */
export class ShotSkin extends FigureSkin {
    private readonly image: string;
    private readonly player?: ClipPlayer;
    private yaw: number;
    private isTurned = false;
    /** Of whoever leaps, he takes his snow and mud along. */
    private readonly cover?: Cover;
    private readonly grime = new Grime();
    constructor(wardrobe: Wardrobe, private readonly shot: any, private readonly drawn: any) {
        super(wardrobe);
        this.image = shot.art.imageName.toUpperCase();
        this.yaw = THREE.MathUtils.degToRad(shot.direction + 90);
        if (this.leap) {
            this.player = new ClipPlayer(hash(Number(shot.id) || 0, 7));
            this.cover = shot.fromObject && wardrobe.covers.recall(shot.fromObject);
        }
    }
    protected override get color(): number | undefined {
        return this.leap ? this.shot.fromPlayer?.color.asHex() : STEEL;
    }
    protected findName(): string | undefined {
        // Beams, bullets and waves of sound have no picture that could give way.
        const { drawn, image } = this, name = this.leap?.name ?? image;
        return (drawn.vxlRotWrapper || drawn.shpRenderable) && this.wardrobe.has(name) ? name : undefined;
    }
    protected showPicture(isShown: boolean): void {
        const { vxlRotWrapper, shpRenderable, blobShadow } = this.drawn;
        for (const picture of [vxlRotWrapper, shpRenderable?.get3DObject(), blobShadow?.get3DObject()]) {
            if (picture) {
                picture.visible = isShown;
            }
        }
    }
    protected dress(figure: Figure, { time, dt }: Moment): void {
        const { drawn, leap, player, shot: { velocity: { x, y, z } } } = this;
        figure.isVisible = drawn.get3DObject()?.visible ?? false;
        if (!figure.isVisible) {
            return;
        }
        figure.place.copy(drawn.getPosition());
        figure.scale = leap?.findScale(figure.model) ?? 1;
        if (SWIMMERS.test(this.image)) {
            const [, lowest, , , highest] = figure.model.def.bounds;
            figure.place.y -= (highest - lowest) * DRAUGHT;
        }
        figure.snow = figure.wet = 0;
        if (this.cover) {
            this.cover.update(dt);
            this.cover.apply(figure);
            figure.mud = dirtOf(this.shot.fromObject);
            this.grime.soften(figure, dt);
        }
        const way = Math.hypot(x, z);
        if (way > LEAST_WAY) {
            this.yaw = Math.atan2(-z, x);
        }
        if (!UPRIGHT.test(this.image)) {
            const pitch = Math.hypot(way, y) > LEAST_WAY ? Math.atan2(y, way) * (leap ? LEAP_PITCH : 1) : leap ? 0 : LAUNCH_PITCH;
            goal.setFromAxisAngle(UP, this.yaw).multiply(pitched.setFromAxisAngle(SIDE, pitch));
            figure.turn.slerp(goal, this.isTurned ? 1 - Math.exp(-dt * TURNING) : 1);
            this.isTurned = true;
        }
        const { pose } = figure;
        pose.reset();
        if (leap && player) {
            player.play(figure, leap.clip);
            player.step(dt, 0);
            player.apply(figure);
        }
        pose.animate({ time, way: 0 });
        hideFire(figure);
        pose.compute();
    }
    private get leap() {
        return LEAPS[this.image];
    }
}
