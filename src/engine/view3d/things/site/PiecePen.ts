import type { Figure } from '../../model/Figure';
/** Whatever takes pieces: the mesh that draws them, or a heap that they fall on. */
export interface PieceSink {
    /**
     * @param kind See `PIECE` @param paint Colour of the palette
     * @param fresh 1 = has just come .. 0, less than 0 = in red heat @param id Number for the outline, 0 = none
     */
    add(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number,
        qx: number, qy: number, qz: number, qw: number, team: number, fresh?: number, id?: number): void;
}
/** Length of a piece that leads so far along the three axes, and its rotation: its length lies along x, and it does not roll. */
export function findDirection(dx: number, dy: number, dz: number): { length: number; qx: number; qy: number; qz: number; qw: number } {
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001, turn = Math.atan2(-dz, dx) / 2, lean = Math.asin(Math.max(-1, Math.min(1, dy / length))) / 2;
    const sy = Math.sin(turn), cy = Math.cos(turn), sz = Math.sin(lean), cz = Math.cos(lean);
    return { length, qx: sy * sz, qy: sy * cz, qz: cy * sz, qw: cy * cz };
}
/** Puts pieces where a thing is, in the coordinates of its model. */
export class PiecePen {
    /** Sine and cosine of its angle, and of half of it. */
    private readonly sine: number;
    private readonly cosine: number;
    private readonly halfSine: number;
    private readonly halfCosine: number;
    /** @param figure Buildings stand straight, vehicles do not. Neither moves while somebody works on it @param heat 1 = what is new shines, -1 = it glows from welding */
    constructor(public pieces: PieceSink, private readonly figure: Figure, readonly heat: number) {
        const { angle } = figure;
        this.sine = Math.sin(angle);
        this.cosine = Math.cos(angle);
        this.halfSine = Math.sin(angle / 2);
        this.halfCosine = Math.cos(angle / 2);
    }
    /** A piece from one point of the model to another. */
    beam(kind: number, paint: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, thick: number, wide: number, fresh = 0): void {
        const { length, qx, qy, qz, qw } = findDirection(bx - ax, by - ay, bz - az);
        if (length > 1 && thick > 0) {
            this.add(kind, paint, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, length, thick, wide, qx, qy, qz, qw, fresh);
        }
    }
    /** A box that stands upright. @param angle Of its length around the vertical axis */
    crate(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number, angle: number): void {
        if (high > 0.5) {
            this.add(kind, paint, x, y, z, long, high, wide, 0, Math.sin(angle / 2), 0, Math.cos(angle / 2));
        }
    }
    add(kind: number, paint: number, x: number, y: number, z: number, long: number, high: number, wide: number, qx: number, qy: number, qz: number, qw: number, fresh = 0, id = 0): void {
        const { figure: { place, team }, pieces, heat, sine, cosine, halfSine: s, halfCosine: c } = this;
        if (s) {
            pieces.add(kind, paint, place.x + x * cosine + z * sine, place.y + y, place.z + z * cosine - x * sine, long, high, wide,
                c * qx + s * qz, c * qy + s * qw, c * qz - s * qx, c * qw - s * qy, team, fresh * heat, id);
        }
        else {
            pieces.add(kind, paint, place.x + x, place.y + y, place.z + z, long, high, wide, qx, qy, qz, qw, team, fresh * heat, id);
        }
    }
}
