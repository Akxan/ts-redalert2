import type { Figure } from '../../model/Figure';
import { RAMP_START, TEAM_START } from '../../model/MasterPalette';
import { PIECE } from './members';
import { PiecePen, type PieceSink } from './PiecePen';
import type { Site } from './Site';
import { ease } from './SiteCrane';
/** Shares of the construction: legs hold the vehicle, its sides are laid down, then it is taken apart from the top while the yard goes up around it. */
const LEGS = [0, 0.045, 0.2, 0.26] as const;
const FLAPS = [0.025, 0.115, 0.24] as const;
const BODY = [0.1, 0.33] as const;
/** World units that the legs reach out, and share of the length and the height of the vehicle that a side has. */
const OUT = 46;
const FLAP_LONG = 0.6;
const FLAP_HIGH = 0.62;
/** Parts that a model may bring along for this. What it lacks is put there as pieces. */
const LEG = /^leg/;
const WALL = /^wall/;
const ARM = /^(jib|crane)/;
/** Shares in which its arm is raised, and how far, in radians. */
const ARMS = [0.02, 0.13] as const;
const RAISED = 0.85;
/** Share in which its wheels come to rest. */
const STOPPING = 0.02;
/** A construction vehicle that becomes a yard. A yard that is packed up does the same backwards. */
export class Unfolding {
    private readonly pen: PiecePen;
    private readonly legs: number[];
    private readonly walls: number[];
    /** The part of its crane that is raised, -1 = none. */
    private readonly arm: number;
    /** @param site The vehicle itself, which is taken apart like a building */
    constructor(readonly site: Site, pieces: PieceSink) {
        const { figure, plan: { side } } = site, names = figure.model.def.parts.map(({ name }) => name), find = (which: RegExp): number[] => names.flatMap((name, i) => (which.test(name) ? [i] : []));
        this.pen = new PiecePen(pieces, figure, side === 'soviet' ? -1 : 1);
        this.legs = find(LEG);
        this.walls = find(WALL);
        this.arm = find(ARM).pop() ?? -1;
        figure.pose.keep();
    }
    get figure(): Figure {
        return this.site.figure;
    }
    /** @param share Share of the yard that stands @returns Is there anything left of the vehicle? */
    show(share: number): boolean {
        const { site } = this, left = 1 - (share - BODY[0]) / (BODY[1] - BODY[0]);
        site.figure.isVisible = left > 0;
        if (left <= 0) {
            return false;
        }
        site.advance(Math.min(1, left));
        const out = ease((share - LEGS[0]) / (LEGS[1] - LEGS[0])) * (1 - ease((share - LEGS[2]) / (LEGS[3] - LEGS[2]))), down = ease((share - FLAPS[0]) / (FLAPS[1] - FLAPS[0]));
        this.pose(share, out, down);
        site.show();
        if (!this.legs.length && out > 0.02) {
            this.showLegs(out);
        }
        if (!this.walls.length && down > 0.02 && share < FLAPS[2]) {
            this.showFlaps(down);
        }
        return true;
    }
    private pose(share: number, out: number, down: number): void {
        const { figure: { pose, scale, model: { def: { parts } } }, legs, walls, arm, site: { plan: { shape } } } = this;
        pose.reset();
        for (const i of legs) {
            // Out to the side, then down to the ground.
            pose.shift(i, 0, -shape.parts[i].own.y0 / scale * Math.max(0, out * 2 - 1), Math.sign(parts[i].pivot[2]) * OUT * 0.7 / scale * Math.min(1, out * 2));
        }
        for (const i of walls) {
            pose.turn(i, 1, 0, 0, Math.sign(parts[i].pivot[2]) * down * Math.PI * 0.53);
        }
        if (arm >= 0) {
            const { x0, x1 } = shape.parts[arm].own, isAhead = x0 + x1 > shape.rest[arm * 3] * 2;
            pose.turn(arm, 0, 0, 1, (isAhead ? 1 : -1) * RAISED * ease((share - ARMS[0]) / (ARMS[1] - ARMS[0])));
        }
        pose.blend(share / STOPPING);
        pose.compute();
    }
    private showLegs(out: number): void {
        const { pen, site: { plan: { box: { x0, x1, z0, z1 } } } } = this;
        for (let i = 0; i < 4; i++) {
            const x = i & 1 ? x0 + (x1 - x0) * 0.2 : x0 + (x1 - x0) * 0.8, side = i & 2 ? 1 : -1, z = side < 0 ? z0 : z1, end = z + side * OUT * out;
            pen.beam(PIECE.girder, RAMP_START.gun + 4, x, 26, z - side * 14, x, 26, end, 13, 13);
            // The foot is pressed down once the arm is out.
            pen.beam(PIECE.tube, RAMP_START.steel + 6, x, 28, end, x, 28 - 25 * Math.max(0, out * 2 - 1), end, 9, 9);
            pen.crate(PIECE.plate, RAMP_START.gold + 4, x, 27 - 24 * Math.max(0, out * 2 - 1), end, 30, 6, 30, 0);
        }
    }
    private showFlaps(down: number): void {
        const { pen, site: { plan: { box: { x0, x1, y1, z0, z1 } } } } = this;
        // They turn around their lower edge, from upright to flat on the ground.
        const long = (x1 - x0) * FLAP_LONG, high = y1 * FLAP_HIGH, x = (x0 + x1) / 2, angle = down * Math.PI / 2, hinge = 16 * (1 - down) + 5;
        for (const side of [-1, 1]) {
            const z = side < 0 ? z0 : z1, half = side * angle / 2, up = Math.cos(angle) * high / 2, away = Math.sin(angle) * high / 2;
            pen.add(PIECE.block, TEAM_START + 5, x, hinge + up, z + side * away, long, high, 7, Math.sin(half), 0, 0, Math.cos(half));
            for (let i = -1; i <= 1; i++) {
                // Ribs on its inside.
                pen.add(PIECE.girder, RAMP_START.steel + 4, x + i * long * 0.36, hinge + up + Math.sin(angle) * 5, z + side * (away - Math.cos(angle) * 5), 9, high * 0.92, 5, Math.sin(half), 0, 0, Math.cos(half));
            }
        }
    }
}
