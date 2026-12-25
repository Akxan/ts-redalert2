import * as THREE from 'three';
import type { Figure } from '../model/Figure';
import { countRows } from './furniture';
import { BAG_HEIGHT } from './kit';
import type { Lookout, Post } from './plan';
/** World units between the front of the wall and his head: he looks out of the shade. */
const HEAD_BACK = 5;
/** The same for who lies in a doorway: his arms rest behind the bags. */
const LYING_BACK = 21;
/** Radians by which he aims down, because whoever he shoots at stands lower. */
const TILT = -0.2;
/** World units between the uppermost bag and his rifle. */
const RIFLE_ROOM = 4;
/** How far he goes down to be out of sight. */
const DOWN = 14;
/** The clips of soldiers for this: he stands and lies, and what is between them is a crouch. */
const STANDING = 'FireUp', LYING = 'FireProne';
/** How much of him lies: the lower a window, the deeper he crouches. */
function getCrouch({ height, door }: Lookout): number {
    return door >= 0 ? 1 : height > 44 ? 0.45 : height > 32 ? 0.6 : 0.72;
}
const head = new THREE.Vector3(), muzzle = new THREE.Vector3(), angles = new THREE.Euler(0, 0, 0, 'YXZ');
/** How somebody stands at a window. */
export interface Stance {
    /** 0 = out of sight below the sill, 1 = he looks out over his rifle. */
    up: number;
    /** Radians that he looks aside, to the left for who stands behind him. */
    aside: number;
    /** 0..1 through the clip of a shot, the rifle kicks back in its first third. */
    kick: number;
}
/** Does he have the movements for this? */
export function canStand({ model }: Figure): boolean {
    return !!model.clip(STANDING) && !!model.clip(LYING);
}
/** Bends his body as the window wants it. */
export function crouch({ model, pose }: Figure, window: Lookout, kick: number): void {
    const standing = model.clip(STANDING)!, lying = model.clip(LYING)!;
    pose.playClip(standing, kick * (standing.frames.length - 1));
    pose.mix(lying.frames[Math.round(kick * (lying.frames.length - 1))], getCrouch(window));
    pose.compute();
}
/**
 * Puts him behind his sandbags.
 * @param house Origin of the house in the world
 */
export function place(figure: Figure, house: Readonly<{ x: number; y: number; z: number }>, window: Lookout, { along }: Post, { up, aside }: Stance): void {
    const { x, y, z, nx, nz, height, depth, door } = window, sill = y - height / 2, out = Math.max(0, depth) - (door < 0 ? HEAD_BACK : LYING_BACK) - (1 - up) * 14;
    figure.turn.setFromEuler(angles.set(0, Math.atan2(-nz, nx) + aside, door < 0 ? TILT * up : 0));
    figure.place.set(0, 0, 0);
    if (!figure.locate('head', head) || !figure.locate('muzzle', muzzle)) {
        head.set(0, 60, 0);
        muzzle.set(20, 56, 0);
    }
    const rifle = countRows(window) * BAG_HEIGHT + RIFLE_ROOM;
    figure.place.set(
        house.x + x + nx * out + nz * along - head.x,
        house.y + sill + rifle - muzzle.y - (1 - up) * (rifle + DOWN + head.y - muzzle.y),
        house.z + z + nz * out - nx * along - head.z,
    );
}
